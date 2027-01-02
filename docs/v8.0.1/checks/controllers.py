"""
Pure pursuit, Regulated Pure Pursuit, DWA and MPPI (Part 2, line 3).

A. The same moments of real drives, calculated once more by code written from the papers and Nav2's documentation (NumPy, SciPy): the local map from
   the laser scan, RPP's command, DWA's window, its 231 arcs, their scores and the choice, MPPI's weighted mean and the cost of every sample.
B. Exact solutions: on a straight path the robot stays on it; on a circular one the curvature is that of the circle, for any distance looked ahead.
C. No drive exceeds COCO's speeds or accelerations.
usage: controllers.py SHARD OF ROUTES      prints one JSON line
"""
import json
import math
import os
from pathlib import Path
import sys

import numpy as np
from scipy import ndimage

REPO = Path(__file__).resolve().parents[3]
os.environ['COCO_WORLDS'] = str(REPO / 'worlds')
from coco_lab import control as C, exp_user, experiments as E  # noqa: E402

shard, of, routes = int(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3])
out = {'moments': {}, 'worst': {}, 'limits': {}, 'choices': [0, 0]}


def note(name, err):
    out['moments'][name] = out['moments'].get(name, 0) + 1
    out['worst'][name] = max(out['worst'].get(name, 0.0), float(err))


# -- A: written from the documentation -------------------------------------------------------------------
def local_map(b, ranges, angles, mount, p, theirs=None):
    """A 3 m window of 5 cm squares round the robot; a mark where a beam ends within 2.5 m; Nav2's inflation (cost_values.hpp, inflation_layer.hpp)."""
    r, n = p.resolution, round(p.size / p.resolution)
    ox, oy = math.floor((b[0] - p.size / 2) / r) * r, math.floor((b[1] - p.size / 2) / r) * r
    c, s = math.cos(b[2]), math.sin(b[2])
    lx, ly, z, a = b[0] + c * mount[0] - s * mount[1], b[1] + s * mount[0] + c * mount[1], np.asarray(ranges, float), np.asarray(angles, float) + b[2] + mount[2]
    near = z <= p.mark_range
    ex, ey = (lx + z[near] * np.cos(a[near]) - ox) / r, (ly + z[near] * np.sin(a[near]) - oy) / r

    def marked(x, y):
        ix, iy = np.floor(x).astype(int), np.floor(y).astype(int)
        ok, m = (ix >= 0) & (iy >= 0) & (ix < n) & (iy < n), np.zeros((n, n), bool)
        m[iy[ok], ix[ok]] = True
        return m
    # Walls end on the edges of squares, so many beams do too, and there the last bit of a number says on which side: a beam's end closer to an edge
    # than a millionth of a square may mark either square. All other marks have to be the same.
    clear = (np.abs(ex - np.round(ex)) > 1e-6) & (np.abs(ey - np.round(ey)) > 1e-6)
    sure = marked(ex[clear], ey[clear])
    maybe = np.logical_or.reduce([marked(ex + i, ey + j) for i in (-1e-6, 1e-6) for j in (-1e-6, 1e-6)])
    if theirs is None:
        mark = marked(ex, ey)
    else:
        mark = theirs == 254
        note('local map: marks that no beam gives, or that are missing', int((mark & ~maybe).sum() + (sure & ~mark).sum()))
        out['on an edge'] = out.get('on an edge', 0) + int((maybe & ~sure).any())
    if not mark.any():
        return ox, oy, r, n, np.zeros((n, n), int)
    d = ndimage.distance_transform_edt(~mark) * r
    ins = (p.robot_radius + p.footprint_padding) * math.cos(math.pi / 16)
    cost = np.where(d == 0, 254, np.where(d <= ins, 253, np.where(d <= p.inflation_radius, np.floor(252 * np.exp(-p.cost_scaling_factor * (d - ins))), 0))).astype(int)
    return ox, oy, r, n, cost


def look(m, x, y):
    ox, oy, r, n, cost = m
    i, j = np.floor((x - ox) / r).astype(int), np.floor((y - oy) / r).astype(int)
    inside = (i >= 0) & (j >= 0) & (i < n) & (j < n)
    return np.where(inside, cost[np.clip(j, 0, n - 1), np.clip(i, 0, n - 1)], -1)


def arc(b, v, w, t):
    """Where a robot is after t seconds at constant v and w: the closed form of a circle's arc."""
    v, w = np.asarray(v, float), np.asarray(w, float)
    straight = np.abs(w) < 1e-12
    ww = np.where(straight, 1.0, w)
    x = np.where(straight, b[0] + v * t * math.cos(b[2]), b[0] + v / ww * (np.sin(b[2] + w * t) - math.sin(b[2])))
    y = np.where(straight, b[1] + v * t * math.sin(b[2]), b[1] - v / ww * (np.cos(b[2] + w * t) - math.cos(b[2])))
    return x, y, b[2] + w * t


def path_field(m, local):
    """Distance in squares from every square to the nearest one the path crosses at 5 cm steps."""
    ox, oy, r, n, _ = m
    on = np.zeros((n, n), bool)
    for q in C.densify(local, r):
        i, j = math.floor((q[0] - ox) / r), math.floor((q[1] - oy) / r)
        if 0 <= i < n and 0 <= j < n:
            on[j, i] = True
    return ndimage.distance_transform_edt(~on) if on.any() else np.full((n, n), np.inf)


def dwa(b, v, w, m, local, path, dt, p):
    vs = np.linspace(max(0, v + p.decel_x * p.period), min(p.v_max, v + p.acc_x * p.period), p.vx_samples)
    ws = np.linspace(max(-p.w_max, w - p.acc_theta * p.period), min(p.w_max, w + p.acc_theta * p.period), p.vtheta_samples)
    V, W = [a.ravel() for a in np.meshgrid(vs, ws, indexing='ij')]
    worst, bad = np.zeros(V.size, int), np.zeros(V.size, bool)
    for k in range(1, round(p.sim_time / dt) + 1):
        x, y, th = arc(b, V, W, k * dt)
        c = look(m, x, y)
        bad |= (c == -1) | (c >= 253)
        worst = np.maximum(worst, c)
    f, g = path_field(m, path), local[-1]
    at = lambda px, py: np.where(look((m[0], m[1], m[2], m[3], f), px, py) == -1, np.inf, look((m[0], m[1], m[2], m[3], f), px, py))
    fx, fy = x + p.forward_point_distance * np.cos(th), y + p.forward_point_distance * np.sin(th)
    s = [worst, at(x, y), np.hypot(x - g[0], y - g[1]) / m[2], at(fx, fy), np.hypot(fx - g[0], fy - g[1]) / m[2]]
    total = np.where(bad, np.inf, sum(k * a for k, a in zip(p.scales, s)))
    return V, W, total


def rpp(b, w, local, gd, dt, p):
    """nav2_regulated_pure_pursuit_controller: curvature 2y/L^2, slower in tight turns and near the end, turning on the spot beyond an angle."""
    d = [math.hypot(q[0] - b[0], q[1] - b[1]) for q in local]
    q = next((q for q, e in zip(local, d) if e >= p.lookahead_dist), local[-1])
    c, s = math.cos(-b[2]), math.sin(-b[2])
    x, y = c * (q[0] - b[0]) - s * (q[1] - b[1]), s * (q[0] - b[0]) + c * (q[1] - b[1])
    if abs(math.atan2(y, x)) > p.rotate_to_heading_min_angle:
        t = math.copysign(p.rotate_to_heading_angular_vel, math.atan2(y, x))
        return 0.0, min(max(t, w - p.max_angular_accel * dt), w + p.max_angular_accel * dt)
    k = 2 * y / (x * x + y * y) if x * x + y * y > 0 else 0.0
    v = p.desired_linear_vel
    R = abs(1 / k) if k else math.inf
    if R < p.regulated_linear_scaling_min_radius:
        v = max(v * (1 - abs(R - p.regulated_linear_scaling_min_radius) / p.regulated_linear_scaling_min_radius), p.regulated_linear_scaling_min_speed)
    if gd < p.approach_velocity_scaling_dist:
        v = min(v, max(v * gd / p.approach_velocity_scaling_dist, p.min_approach_linear_velocity))
    return v, v * k


maps = []
real_map = C.LocalWindow.__init__


def watched_map(self, belief, ranges, angles, mount, path, params=C.WindowParams()):
    real_map(self, belief, ranges, angles, mount, path, params)
    self.given = (belief, list(ranges), list(angles), mount, path, params)


C.LocalWindow.__init__ = watched_map
real_dwa, real_rpp, real_mppi, real_scores = C.DWA.compute, C.RPP.compute, C.MPPI.compute, C.MPPI._scores
every = [0]


def mine_of(window):
    b, ranges, angles, mount, path, p = window.given
    n = round(p.size / p.resolution)
    theirs = np.frombuffer(bytes(window.cost_grid), np.uint8).reshape(n, n)
    m = local_map(b, ranges, angles, mount, p, theirs)
    note('local map: squares whose cost differs', int((m[4] != theirs).sum()))
    return m


def on_dwa(self, b, v, w, window, local, dt):
    cy = real_dwa(self, b, v, w, window, local, dt)
    every[0] += 1
    if local and every[0] % 7 == 0:
        m = mine_of(window)
        V, W, total = dwa(b, v, w, m, local, window.given[4], dt, self.params)
        theirs = np.array([c.cost for c in cy.candidates])
        same = np.isfinite(theirs) == np.isfinite(total)
        # a point within rounding of a square's edge may fall on either side of it: those arcs are counted, not hidden
        out['edge'] = out.get('edge', 0) + int((~same).sum()) + int((np.abs(theirs - total)[np.isfinite(theirs) & np.isfinite(total)] > 1e-6).sum())
        out['arcs'] = out.get('arcs', 0) + total.size
        note('DWA, speeds of the arcs', max(np.abs(V - [c.v for c in cy.candidates]).max(), np.abs(W - [c.w for c in cy.candidates]).max()))
        if cy.status == 'ok':
            k = int(np.argmin(total))
            out['choices'][0] += 1
            out['choices'][1] += abs(cy.v - V[k]) < 1e-9 and abs(cy.w - W[k]) < 1e-9
    return cy


def on_rpp(self, b, v, w, window, local, dt, goal_dist=math.inf):
    cy = real_rpp(self, b, v, w, window, local, dt, goal_dist=goal_dist)
    if local and cy.status == 'ok':
        V, W = rpp(b, w, local, goal_dist, dt, self.params)
        note('RPP, speed', abs(V - cy.v)), note('RPP, turn', abs(W - cy.w))
    return cy


samples = []


def on_scores(self, poses, window, local, goal, goal_yaw, goal_dist):
    sc = real_scores(self, poses, window, local, goal, goal_yaw, goal_dist)
    samples.append((poses, sc))
    return sc


def on_mppi(self, b, v, w, window, local, dt, **k):
    samples.clear()
    was = list(self.u)
    cy = real_mppi(self, b, v, w, window, local, dt, **k)
    every[0] += 1
    if local and cy.status == 'ok' and every[0] % 7 == 0:
        p, m = self.params, mine_of(window)
        cost = np.array([sum(a * s for a, s in zip(p.weights, sc)) for _, sc in samples])
        # the commands of each sample, back from its poses; then Williams et al. (2017): weights exp(-(S - min S) / lambda), and their mean
        first = np.array([[math.hypot(q[0][0] - b[0], q[0][1] - b[1]), 0] for q, _ in samples])
        u = []
        for q, _ in samples:
            pts, seq = [b] + list(q), []
            for a, c in zip(pts, pts[1:]):
                dth = math.atan2(math.sin(c[2] - a[2]), math.cos(c[2] - a[2]))
                chord = math.hypot(c[0] - a[0], c[1] - a[1])
                seq.append((chord * (dth / 2) / math.sin(dth / 2) / p.model_dt if abs(dth) > 1e-9 else chord / p.model_dt, dth / p.model_dt))
            u.append(seq)
        u, z = np.array(u), np.exp(-(cost - cost.min()) / p.temperature)
        mean = (z[:, None, None] * u).sum(0) / z.sum()
        note('MPPI, first speed', abs(mean[0, 0] - cy.v)), note('MPPI, first turn', abs(mean[0, 1] - cy.w))
        for q, sc in samples[::16]:
            x, y = np.array([a[0] for a in q[::2]]), np.array([a[1] for a in q[::2]])
            c = look(m, x, y)
            mine = 1e6 if ((c == -1) | (c >= 253)).any() else c.sum() / (254 * len(c))
            note('MPPI, cost of a sample beside things', abs(mine - sc[0]))
    return cy


C.DWA.compute, C.RPP.compute, C.MPPI.compute, C.MPPI._scores = on_dwa, on_rpp, on_mppi, on_scores

# -- C: the limits, in every tick of every drive; A runs along --------------------------------------------
STARTER = exp_user.register((REPO / 'coco_lab/coco_lab/templates/controller_pure_pursuit.py').read_text())
p = E.plan({'schema': E.SCHEMA, 'family': 'control', 'world': 'coco_arena_v1', 'algorithms': [{'name': 'dwa'}, {'name': 'rpp'}, {'name': 'mppi'}, {'name': 'builtin'},
            {'name': 'user', 'id': 'pure pursuit (starter)', 'code_sha256': STARTER}], 'scenarios': {'kind': 'suite', 'id': 'arena-nav-50'}, 'limits': {'max_ticks': 1200}})
n = len(p['scenarios'])
for k, d in enumerate(p['runs']):
    if d['scenario_index'] >= routes or (d['scenario_index'] + k // n) % of != shard:
        continue
    seen = []
    r = E.run_one(d, on_tick=lambda a, t: seen.append((a.v, a.w)), twice=False)
    a = np.array(seen)
    dv, dw = np.abs(np.diff(a[:, 0])) / .1, np.abs(np.diff(a[:, 1])) / .1
    L = out['limits'].setdefault(d['algorithm'], {'drives': 0, 'ticks': 0, 'v': 0, 'w': 0, 'dv': 0, 'dw': 0})
    L['drives'] += 1; L['ticks'] += len(a)
    for key, val in (('v', np.abs(a[:, 0]).max()), ('w', np.abs(a[:, 1]).max()), ('dv', dv.max()), ('dw', dw.max())):
        L[key] = max(L[key], float(val))

# -- B: exact solutions ------------------------------------------------------------------------------------
if shard == 0:
    empty = [math.inf] * 11
    ang = [i * .2 - 1 for i in range(11)]
    b = {}
    for look_ahead in (.4, .6, .9):
        e = C.RPP(C.RPPParams(lookahead_dist=look_ahead))
        for R in (1.0, 1.5, 3.0):   # a path round a circle of radius R, the robot on it: the curvature must be 1/R
            pts = [(R * math.sin(t / 400), R - R * math.cos(t / 400)) for t in range(0, 700)]
            pose, worst, off = (0.0, 0.0, 0.0), 0.0, 0.0
            tr = C.PathTracker(pts)
            w0 = v0 = 0.0
            for _ in range(int(1.2 * R / .03)):
                win = C.LocalWindow(pose, empty, ang, (0, 0, 0), tr.path[tr.i:tr.i + 200])
                cy = e.compute(pose, v0, w0, win, tr.local(pose, win), .1)
                worst = max(worst, abs(cy.w / cy.v - 1 / R))
                x, y, th = arc(pose, cy.v, cy.w, .1)
                pose, v0, w0 = (float(x), float(y), float(th)), cy.v, cy.w
                off = max(off, abs(math.hypot(pose[0], pose[1] - R) - R))
            b[f'circle R={R} L={look_ahead}'] = [worst, off]
        pts, pose, worst = [(i * .05, 0.0) for i in range(100)], (0.0, 0.0, 0.0), 0.0
        tr = C.PathTracker(pts)
        for _ in range(100):
            win = C.LocalWindow(pose, empty, ang, (0, 0, 0), tr.path[tr.i:tr.i + 200])
            cy = e.compute(pose, .3, 0.0, win, tr.local(pose, win), .1)
            worst = max(worst, abs(cy.w))
            x, y, th = arc(pose, cy.v, cy.w, .1)
            pose = (float(x), float(y), float(th))
        b[f'straight L={look_ahead}'] = [worst, abs(pose[1])]
    out['exact'] = b
print(json.dumps(out, default=float))
