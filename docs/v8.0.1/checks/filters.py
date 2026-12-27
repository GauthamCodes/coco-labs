"""
The particle filter and the Kalman filter (Part 2, line 4) against a second implementation on the same data and the same random numbers.

Written from Probabilistic Robotics (tables 4.4, 5.6, 6.3, 7.1) and nav2_amcl's comments with NumPy and SciPy: distances from scipy.ndimage, laser rays by
sorting every crossing with a grid line, the Kalman update in information form. Then the question whether each filter's uncertainty fits its real error:
the normalised error squared (NEES) is on average the number of values estimated when it does, larger when the filter is too sure, smaller when it is
too careful.                      usage: filters.py SHARD OF DRIVES      prints one JSON line
"""
import json
import math
import os
from pathlib import Path
import random
import sys

import numpy as np
from scipy import ndimage

REPO = Path(__file__).resolve().parents[3]
os.environ['COCO_WORLDS'] = str(REPO / 'worlds')
from coco_lab import experiments as E  # noqa: E402
from coco_lab.localise import EKF, EKFParams, MCL, MCLParams  # noqa: E402
from coco_lab.sketch import Scenario, simulate  # noqa: E402

shard, of, drives = int(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3])
wrap = lambda a: np.arctan2(np.sin(a), np.cos(a))
wd = E.world('coco_arena_v1')
m, smap = wd.lab_map, wd.smap
res, (ox, oy), W, H = m.resolution, m.origin, m.width, m.height
blocked = np.frombuffer(bytes(m.occupancy), np.uint8).reshape(H, W)[::-1] != 0   # rows from the bottom up
dist = ndimage.distance_transform_edt(~blocked) * res


def ray(x, y, a, far):
    """Where a ray enters its first blocked square: every crossing with a line of the grid, in order."""
    dx, dy = math.cos(a), math.sin(a)
    fx, fy, n = (x - ox) / res, (y - oy) / res, far / res
    t = [np.array([0.0])]
    for f, d in ((fx, dx), (fy, dy)):
        if abs(d) > 1e-12:
            k = np.arange(math.floor(f) - math.ceil(n) - 1, math.ceil(f) + math.ceil(n) + 2)
            q = (k - f) / d
            t.append(q[(q > 0) & (q <= n)])
    t = np.sort(np.concatenate(t))
    mid = (t + np.append(t[1:], t[-1] + 1e-6)) / 2
    i, j = np.floor(fx + mid * dx).astype(int), np.floor(fy + mid * dy).astype(int)
    off = (i < 0) | (j < 0) | (i >= W) | (j >= H)
    hit = off | blocked[np.clip(j, 0, H - 1), np.clip(i, 0, W - 1)]
    real = np.append(np.diff(t) > 1e-9, True)   # an interval of no length is a corner: no square lies in it
    k = np.nonzero(hit & real)[0]
    return t[k[0]] * res if len(k) else math.inf


class Told(random.Random):
    """A random source that remembers what it gave."""

    def __init__(self, seed):
        super().__init__(seed)
        self.g, self.u = [], []

    def gauss(self, mu=0.0, sigma=1.0):
        v = super().gauss(mu, sigma)
        self.g.append(v)
        return v

    def random(self):
        v = super().random()
        self.u.append(v)
        return v


def delta(a, b):
    d = math.hypot(b[0] - a[0], b[1] - a[1])
    r1 = float(wrap(math.atan2(b[1] - a[1], b[0] - a[0]) - a[2])) if d > 1e-3 else 0.0
    return r1, d, float(wrap(b[2] - a[2] - r1))


def spread(r1, d, r2, al):
    f = lambda r: min(abs(r), abs(math.pi - abs(r)))
    return (al[0] * f(r1) ** 2 + al[1] * d * d, al[2] * d * d + al[3] * (f(r1) ** 2 + f(r2) ** 2), al[0] * f(r2) ** 2 + al[1] * d * d)


class Particles:
    def __init__(self, lidar, p, start, rng):
        self.p, self.lidar, self.start, self.rng, self.last = p, lidar, start, rng, None
        ang = np.linspace(lidar.angle_min, lidar.angle_max, lidar.samples)
        self.b = np.unique(np.round(np.arange(p.beams) * (lidar.samples - 1) / (p.beams - 1)).astype(int))
        self.a = ang[self.b] + lidar.mount[2]
        g = np.array(rng.g[:3 * p.particles]).reshape(-1, 3)
        self.P = np.array(start) + g
        self.P[:, 2] = wrap(self.P[:, 2])
        near = np.minimum(dist, p.max_dist)
        self.field = (p.z_hit * np.exp(-near ** 2 / (2 * p.sigma_hit ** 2)) + p.z_rand / lidar.range_max) ** 3
        self.off = (p.z_hit * math.exp(-p.max_dist ** 2 / (2 * p.sigma_hit ** 2)) + p.z_rand / lidar.range_max) ** 3

    def update(self, odom, z, g, u):
        p, P = self.p, self.P
        if self.last is not None:
            r1, d, r2 = delta(self.last, odom)
            s = np.sqrt(spread(r1, d, r2, p.alphas))
            e = np.array(g).reshape(-1, 3) * s
            h = P[:, 2] + r1 - e[:, 0]
            P = np.stack([P[:, 0] + (d - e[:, 1]) * np.cos(h), P[:, 1] + (d - e[:, 1]) * np.sin(h), wrap(h + r2 - e[:, 2])], 1)
        self.last = odom
        zz = np.array([z[i] for i in self.b])
        ok = np.isfinite(zz)
        c, s = np.cos(P[:, 2]), np.sin(P[:, 2])
        lx, ly = P[:, 0] + c * self.lidar.mount[0] - s * self.lidar.mount[1], P[:, 1] + s * self.lidar.mount[0] + c * self.lidar.mount[1]
        A = P[:, 2][:, None] + self.a[ok][None]
        i, j = np.floor((lx[:, None] + zz[ok] * np.cos(A) - ox) / res).astype(int), np.floor((ly[:, None] + zz[ok] * np.sin(A) - oy) / res).astype(int)
        inside = (i >= 0) & (j >= 0) & (i < W) & (j < H)
        w = 1 + np.where(inside, self.field[np.clip(j, 0, H - 1), np.clip(i, 0, W - 1)], self.off).sum(1)
        w /= w.sum()
        # the heaviest half-metre square, then everything within a metre of its middle
        key = np.floor(P[:, :2] / .5).astype(int)
        cells, idx = np.unique(key, axis=0, return_inverse=True)
        mass = np.bincount(idx.ravel(), w)
        k = idx.ravel() == mass.argmax()
        mid = (w[k, None] * P[k, :2]).sum(0) / w[k].sum()
        near = ((P[:, :2] - mid) ** 2).sum(1) <= 1
        q, v = P[near], w[near] / w[near].sum()
        yaw = math.atan2((v * np.sin(q[:, 2])).sum(), (v * np.cos(q[:, 2])).sum())
        est = np.array([v @ q[:, 0], v @ q[:, 1], yaw])
        D = q - est
        D[:, 2] = wrap(D[:, 2])
        C = np.array([v @ D[:, 0] ** 2, v @ (D[:, 0] * D[:, 1]), v @ D[:, 1] ** 2, v @ D[:, 2] ** 2])
        # one comb of N teeth over the summed weights
        self.P = P[np.minimum(np.searchsorted(np.cumsum(w), (u + np.arange(len(w))) / len(w)), len(w) - 1)]
        return est, C


class Kalman:
    def __init__(self, lidar, p, start):
        self.p, self.lidar, self.mu, self.last = p, lidar, np.array(start, float), None
        self.C = np.diag(np.array(p.init_sigma) ** 2)
        self.ang = np.linspace(lidar.angle_min, lidar.angle_max, lidar.samples)
        self.b = np.unique(np.round(np.arange(p.beams) * (lidar.samples - 1) / (p.beams - 1)).astype(int))

    def expect(self, q, b):
        c, s = math.cos(q[2]), math.sin(q[2])
        x, y = q[0] + c * self.lidar.mount[0] - s * self.lidar.mount[1], q[1] + s * self.lidar.mount[0] + c * self.lidar.mount[1]
        return ray(x, y, q[2] + self.lidar.mount[2] + self.ang[b], self.lidar.range_max)

    def update(self, odom, z):
        p = self.p
        if self.last is not None:
            r1, d, r2 = delta(self.last, odom)
            t = self.mu[2] + r1
            G = np.array([[1, 0, -d * math.sin(t)], [0, 1, d * math.cos(t)], [0, 0, 1]])
            V = np.array([[-d * math.sin(t), math.cos(t), 0], [d * math.cos(t), math.sin(t), 0], [1, 0, 1]])
            self.C = G @ self.C @ G.T + V @ np.diag(spread(r1, d, r2, p.alphas)) @ V.T + 1e-9 * np.eye(3)
            self.mu = np.array([self.mu[0] + d * math.cos(t), self.mu[1] + d * math.sin(t), wrap(t + r2)])
        self.last = odom
        A, h, st = [], [], np.diag(p.fd_step)
        for b in self.b:
            e = self.expect(self.mu, b)
            up, dn = [self.expect(self.mu + s, b) for s in st], [self.expect(self.mu - s, b) for s in st]
            if not np.isfinite([z[b], e] + up + dn).all():
                continue
            J = (np.array(up) - dn) / (2 * np.array(p.fd_step))
            nu = z[b] - e
            if nu * nu / (J @ self.C @ J + p.sigma_hit ** 2) <= p.gate:
                A.append(J), h.append(nu)
        if A:
            A, h = np.array(A), np.array(h)
            I = np.linalg.inv(self.C) + A.T @ A / p.sigma_hit ** 2
            self.C = np.linalg.inv(I)
            self.mu = self.mu + self.C @ (A.T @ h) / p.sigma_hit ** 2
            self.mu[2] = wrap(self.mu[2])
        return self.mu, self.C


suite = E.suite('arena-nav-50')['scenarios']
out = {'drives': 0, 'updates': 0, 'mcl': [0.0, 0.0], 'ekf': [0.0, 0.0], 'parted': [0, 0], 'nees_ekf': [], 'nees_ekf_xy': [], 'nees_mcl_xy': [], 'nees_mcl_yaw': [], 'err': {'mcl': [], 'ekf': []}}
for k in range(shard, drives, of):
    s = suite[k]
    try:
        run = simulate(smap, Scenario(tuple(s['start']), [tuple(s['goal'][:2])], seed=1000 + k))
    except ValueError:
        continue
    out['drives'] += 1
    rng, li = Told(k), run.scenario.lidar
    a = MCL(smap, li, MCLParams(seed=k), s['start'], rng)
    mine = Particles(li, a.params, s['start'], rng)
    b, own = EKF(smap, li, EKFParams(), s['start']), Kalman(li, EKFParams(), s['start'])
    apart = [False, False]
    for n, row in enumerate(run.updates):
        odom, z, gt = run.odom[row], run.ranges[n], np.array(run.gt[row])
        rng.g, rng.u = [], []
        A = a.update(odom, z)
        est, C = mine.update(odom, z, rng.g, rng.u[-1])   # (gauss draws from random() too: the comb is the last draw)
        B = b.update(odom, z)
        mu, S = own.update(odom, z)
        out['updates'] += 1
        for i, (name, x, y, c, d) in enumerate((('mcl', A['est'], est, A['cov'], C), ('ekf', B['est'], mu, np.ravel(B['P']), np.ravel(S)))):
            e = max(abs(x[0] - y[0]), abs(x[1] - y[1]), abs(float(wrap(x[2] - y[2]))))
            if e > 1e-6 and not apart[i]:
                apart[i] = True
                out['parted'][i] += 1
            if not apart[i]:
                out[name][0], out[name][1] = max(out[name][0], float(e)), max(out[name][1], float(np.abs(np.array(c) - d).max()))
        if n >= 10:
            e = gt - np.array(B['est'])
            e[2] = wrap(e[2])
            out['nees_ekf'].append(float(e @ np.linalg.solve(np.array(B['P']), e)))
            out['nees_ekf_xy'].append(float(e[:2] @ np.linalg.solve(np.array(B['P'])[:2, :2], e[:2])))      # the oval that the page draws
            out['err']['ekf'].append(float(math.hypot(e[0], e[1])))
            e = gt - np.array(A['est'])
            e[2] = wrap(e[2])
            c = A['cov']
            out['nees_mcl_xy'].append(float(e[:2] @ np.linalg.solve(np.array([[c[0], c[1]], [c[1], c[2]]]), e[:2])))
            out['nees_mcl_yaw'].append(float(e[2] ** 2 / c[3]))
            out['err']['mcl'].append(float(math.hypot(e[0], e[1])))
print(json.dumps(out))
