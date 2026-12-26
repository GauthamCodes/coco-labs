"""
Driving, laser, wheels, ramps and walls of the model (Part 2, line 6) against exact formulas and geometry.

a. An arc at constant speed and turn against a numerical integration of dx = v cos, dy = v sin (scipy, tolerance 1e-12).
b. A circle of radius v / w closes, and the wheels' speeds give back v and w.
c. The laser: every beam from random places in three worlds against (1) my own crossing of the same squares and (2) the walls' true rectangles.
d. The ramps: height, pitch and roll against the plane of an 18 degree wedge.
e. How far COCO's body gets into a wall when it is driven straight at it.          usage: world.py [abcde]
"""
import json
import math
import os
from pathlib import Path
import random
import sys

import numpy as np
from scipy.integrate import solve_ivp

REPO = Path(__file__).resolve().parents[3]
os.environ['COCO_WORLDS'] = str(REPO / 'worlds')
from coco_lab.arena import Arena, InputEvent  # noqa: E402
from coco_lab.sketch import step_pose  # noqa: E402

rnd, PARTS = random.Random(801), sys.argv[1] if len(sys.argv) > 1 else 'abcde'
SPEC = {w: json.loads((REPO / f'worlds/{w}.json').read_text()) for w in ('coco_arena_v1', 'coco_arena_v2', 'coco_depot_v1')}

worst = 0.0
for k in range(3000 if 'a' in PARTS else 0):
    v, w = rnd.uniform(-.5, .5), rnd.choice((rnd.uniform(-2, 2), rnd.uniform(-1e-6, 1e-6), 0.0))
    p, dt = (rnd.uniform(-9, 9), rnd.uniform(-9, 9), rnd.uniform(-3, 3)), rnd.choice((.1, .1, 1.0))
    s = solve_ivp(lambda t, q: (v * math.cos(q[2]), v * math.sin(q[2]), w), (0, dt), p, rtol=1e-12, atol=1e-13).y[:, -1]
    q = step_pose(p, v, w, dt)
    worst = max(worst, abs(q[0] - s[0]), abs(q[1] - s[1]), abs(math.remainder(q[2] - s[2], 2 * math.pi)))
if 'a' in PARTS:
    print(f'a. 3,000 arcs against numerical integration: largest difference {worst:.1e} (m, rad)')

a = Arena(SPEC['coco_depot_v1'], 1, hash_version=3)
wheel = 0.0
for k in range(1000):
    a.v, a.w = rnd.uniform(-.3, .3), rnd.uniform(-1, 1)
    L, R = a.wheel_speeds()
    r, b = SPEC['coco_depot_v1']['robot']['wheel_radius'], SPEC['coco_depot_v1']['robot']['wheel_separation']
    wheel = max(wheel, abs((L + R) / 2 * r - a.v), abs((R - L) * r / b - a.w))
v, w = .3, .5
p, n = (0.0, 0.0, 0.0), 4000
far = 0.0
for k in range(n):
    p = step_pose(p, v, w, 2 * math.pi / w / n)
    far = max(far, abs(math.hypot(p[0], p[1] - v / w) - v / w))
if 'b' in PARTS:
    print(f'b. a circle of {v / w} m in {n} steps: off the circle by at most {far:.1e} m, and closed to {math.hypot(p[0], p[1]):.1e} m; wheel speeds give back v and w to {wheel:.1e}')


def crossings(x, y, dx, dy, blocked, ox, oy, res, far):
    H, W = blocked.shape
    fx, fy, n = (x - ox) / res, (y - oy) / res, far / res
    t = [np.array([0.0])]
    for f, d in ((fx, dx), (fy, dy)):
        if abs(d) > 1e-12:
            q = (np.arange(math.floor(f) - math.ceil(n) - 1, math.ceil(f) + math.ceil(n) + 2) - f) / d
            t.append(q[(q > 0) & (q <= n)])
    t = np.sort(np.concatenate(t))
    mid = (t + np.append(t[1:], t[-1] + 1e-6)) / 2
    i, j = np.floor(fx + mid * dx).astype(int), np.floor(fy + mid * dy).astype(int)
    off = (i < 0) | (j < 0) | (i >= W) | (j >= H)
    hit = (off | blocked[np.clip(j, 0, H - 1), np.clip(i, 0, W - 1)]) & np.append(np.diff(t) > 1e-9, True)
    k = np.nonzero(hit)[0]
    return t[k[0]] * res if len(k) else math.inf


def slab(x, y, dx, dy, B):
    """The nearest of the rectangles B (x0, x1, y0, y1) that a ray meets."""
    with np.errstate(divide='ignore', invalid='ignore'):
        t = np.stack([(B[:, 0] - x) / dx if dx else np.where((B[:, 0] <= x) & (x <= B[:, 1]), -np.inf, np.inf), (B[:, 1] - x) / dx if dx else np.where((B[:, 0] <= x) & (x <= B[:, 1]), np.inf, -np.inf),
                      (B[:, 2] - y) / dy if dy else np.where((B[:, 2] <= y) & (y <= B[:, 3]), -np.inf, np.inf), (B[:, 3] - y) / dy if dy else np.where((B[:, 2] <= y) & (y <= B[:, 3]), np.inf, -np.inf)])
    lo, hi = np.maximum(np.minimum(t[0], t[1]), np.minimum(t[2], t[3])), np.minimum(np.maximum(t[0], t[1]), np.maximum(t[2], t[3]))
    ok = (hi >= lo) & (hi >= 0) & (lo >= 0)
    return float(lo[ok].min()) if ok.any() else math.inf


for name, spec in SPEC.items() if 'c' in PARTS else ():
    a = Arena(spec, 1, hash_version=3)
    m = a.scan_smap.lab_map
    res, (ox, oy) = m.resolution, m.origin
    blocked = np.frombuffer(bytes(m.occupancy), np.uint8).reshape(m.height, m.width)[::-1] != 0
    tx, ty = spec['world_to_map']
    B = np.array([(b['center'][0] + tx - b['size'][0] / 2, b['center'][0] + tx + b['size'][0] / 2, b['center'][1] + ty - b['size'][1] / 2, b['center'][1] + ty + b['size'][1] / 2) for b in spec['boxes']])
    free = a.smap.free_cells(margin=.3)
    e1, e2, beams, miss = 0.0, [], 0, 0
    for k in range(40):
        i = free[rnd.randrange(len(free))]
        x, y = a.smap.cell_centre(*i)
        a.pose = (x + rnd.uniform(-.02, .02), y + rnd.uniform(-.02, .02), rnd.uniform(-3.1, 3.1))
        z, _, _ = a.tilt()
        got = a._scan()
        c, s = math.cos(a.pose[2]), math.sin(a.pose[2])
        mx, my = spec['robot']['lidar']['mount'][:2]
        lx, ly = a.pose[0] + c * mx - s * my, a.pose[1] + s * mx + c * my
        # what a beam as high as the sensor meets: the walls, and a ramp or a deck where it is higher than the beam
        above = []
        for e in spec.get('elevation') or []:
            h = z + spec['robot']['lidar']['mount'][2] + a.beam_height - spec['robot']['lidar']['mount'][2]
            if e['kind'] == 'wedge' and h <= e['rise']:
                d, u = (1 if math.cos(e['yaw']) > 0 else -1), max(0.0, h / e['rise'] * e['run'])
                q = sorted((e['foot'][0] + tx + d * u, e['foot'][0] + tx + d * e['run']))
                above.append((q[0], q[1], e['foot'][1] + ty - e['width'] / 2, e['foot'][1] + ty + e['width'] / 2))
            elif e['kind'] == 'platform' and e['size'][2] >= h:
                above.append((e['center'][0] + tx - e['size'][0] / 2, e['center'][0] + tx + e['size'][0] / 2, e['center'][1] + ty - e['size'][1] / 2, e['center'][1] + ty + e['size'][1] / 2))
        above = np.array(above) if above else np.zeros((0, 4))
        inside = ((above[:, 0] <= lx) & (lx <= above[:, 1]) & (above[:, 2] <= ly) & (ly <= above[:, 3])) if len(above) else np.zeros(0, bool)
        above = above[~inside]
        if spec['spec_version'].endswith('v1'):   # a flat world: its ramps are solid where the beam would meet them
            ra = spec['ramps']
        for b, g in zip(a.angles, got):
            dx, dy = math.cos(a.pose[2] + b), math.sin(a.pose[2] + b)
            w1 = min(crossings(lx, ly, dx, dy, blocked, ox, oy, res, 12.0), slab(lx, ly, dx, dy, above) if len(above) else math.inf)
            w1 = w1 if .15 <= w1 <= 12 else math.inf
            beams += 1
            if math.isinf(w1) != math.isinf(g):
                miss += 1
            elif not math.isinf(g):
                e1 = max(e1, abs(g - w1))
            if name != 'coco_arena_v1':
                w2 = min(slab(lx, ly, dx, dy, B), slab(lx, ly, dx, dy, above) if len(above) else math.inf)
                if math.isfinite(w2) and .15 <= w2 <= 12 and math.isfinite(g):
                    e2.append(g - w2)
    e2 = np.array(e2) if e2 else np.zeros(1)
    print(f'c. {name} (squares of {res * 100:.0f} cm): {beams} beams from 40 places: against my own crossing of the squares at most {e1:.1e} m, {miss} seen by one only' +
          ('' if name == 'coco_arena_v1' else f'; against the true walls: median {np.median(np.abs(e2)) * 100:.1f} cm, 95% within {np.quantile(np.abs(e2), .95) * 100:.1f} cm, {100 * (np.abs(e2) > .5).mean():.1f}% over 50 cm (a beam that passes a corner on the other side)'))

for name in ('coco_arena_v2', 'coco_depot_v1') if 'd' in PARTS else ():
    spec = SPEC[name]
    a = Arena(spec, 1, hash_version=3)
    tx, ty = spec['world_to_map']
    e = next(x for x in spec['elevation'] if x['kind'] == 'wedge' and math.cos(x['yaw']) > 0)
    slope, bad = math.radians(18), [0.0, 0.0, 0.0]
    for k in range(2000):
        u, y, th = rnd.uniform(.3, e['run'] - .3), rnd.uniform(-.8, .8), rnd.uniform(-3.1, 3.1)
        a.pose = (e['foot'][0] + tx + u, e['foot'][1] + ty + y, th)
        z, pitch, roll = a.tilt()
        # a plane that rises by tan(18 deg) along x: nose up is a negative pitch (REP-103), the left side up a positive roll
        bad = [max(bad[0], abs(z - u * math.tan(slope))), max(bad[1], abs(pitch + math.atan(math.tan(slope) * math.cos(th)))), max(bad[2], abs(roll - math.atan(-math.tan(slope) * math.sin(th))))]
    print(f'd. {name}, {e["id"]}: height, pitch and roll at 2,000 places on the ramp off by at most {bad[0]:.1e} m, {bad[1]:.1e} rad, {bad[2]:.1e} rad')

for name in ('coco_arena_v1', 'coco_depot_v1') if 'e' in PARTS else ():
    spec = SPEC[name]
    deep, a = [], Arena(spec, 1, hash_version=3, lidar_every=48)
    free = a.smap.free_cells(margin=.6)
    for k in range(40):
        i, a.v, a.w = free[rnd.randrange(len(free))], 0.0, 0.0
        a.pose = (*a.smap.cell_centre(*i), rnd.choice((0, math.pi / 2, math.pi, -math.pi / 2)) + rnd.uniform(-.3, .3))
        touched = None
        for t in range(700):
            r = a.step([InputEvent(a.tick, 'teleop', linear=.3)] if t % 5 == 0 else [])
            if r.contact:
                touched = True
                break
        if touched:
            m = a.lab_map
            occ = np.frombuffer(bytes(m.occupancy), np.uint8).reshape(m.height, m.width)
            rr, cc = np.nonzero(occ != 0)
            X, Y = m.origin[0] + (cc + .5) * m.resolution, m.origin[1] + (m.height - 1 - rr + .5) * m.resolution
            d = np.hypot(np.maximum(np.abs(X - a.pose[0]) - m.resolution / 2, 0), np.maximum(np.abs(Y - a.pose[1]) - m.resolution / 2, 0)).min()
            deep.append(a.radius - d)
    deep = np.array(deep)
    print(f'e. {name}: driven at a wall {len(deep)} times: when the model says "touched", COCO\'s body (radius 22 cm) is {deep.min() * 100:.1f} to {deep.max() * 100:.1f} cm inside it, {deep.mean() * 100:.1f} cm on average')
