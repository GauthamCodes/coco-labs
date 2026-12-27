"""
Lazy Theta*, RRT, RRT*, PRM and Hybrid-A* against checks of their own (Part 2, line 1).

For every returned path: does a straight piece between two poses cut through a blocked square (exact geometry, the separating
axes of a segment and a square, not the runner's or the planners' own walk over the squares)? Does it start and end where it
should? Where a planner says "no path": is there really none (connected areas from scipy.ndimage)? Hybrid-A*: its arcs again,
from outside: no point turns tighter than its circle, and each arc goes on in the direction the last one ended.
usage: planners.py SHARD OF [ROUTES PER SET] [closed]      prints one JSON line
closed: a ring of blocked squares, 0.8 m from the goal, is put on every map first, so that there is no way at all.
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
from coco_lab import exp_user, experiments as E  # noqa: E402
from coco_lab.algorithms import planner_hybrid_astar as H  # noqa: E402

shard, of, per = int(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3]) if len(sys.argv) > 3 else 1000
CLOSED = 'closed' in sys.argv
NAMES = ('theta_star', 'rrt', 'rrt_star', 'prm', 'hybrid_astar')
returned, arcs = [], []
real = exp_user._call


def call(alg, report, ctx, costmap, start, goal):
    arcs.clear()
    if CLOSED:
        w, h = costmap.metadata.size_x, costmap.metadata.size_y
        data = np.asarray(costmap.data, np.int32).reshape(h, w)
        gx, gy = costmap.world_to_map(goal.x, goal.y)
        far, Y, X = round(.8 / costmap.metadata.resolution), *np.mgrid[0:h, 0:w]
        data[np.maximum(abs(X - gx), abs(Y - gy)) == far] = 254
        costmap.data = tuple(data.ravel().tolist())
    out = real(alg, report, ctx, costmap, start, goal)
    returned.append((costmap, start, goal, out))
    return out


exp_user._call = call
load = exp_user.load


def cuts(P, Q, X, Y):
    """Blocked squares (centres X, Y, side 1) whose inside the segment P-Q cuts, and those it only touches."""
    dx, dy = Q[0] - P[0], Q[1] - P[1]
    gap = np.maximum.reduce([np.minimum(P[0], Q[0]) - (X + .5), (X - .5) - np.maximum(P[0], Q[0]),
                             np.minimum(P[1], Q[1]) - (Y + .5), (Y - .5) - np.maximum(P[1], Q[1])])
    n = math.hypot(dx, dy)
    if n:
        gap = np.maximum(gap, (np.abs(dx * (Y - P[1]) - dy * (X - P[0])) - .5 * (abs(dx) + abs(dy))) / n)
    return int((gap < -1e-9).sum()), int((np.abs(gap) <= 1e-9).sum())


def hybrid_arcs(cm, start, goal, out, params):
    """Follow the returned squares with arcs of Hybrid-A*'s three kinds from the start pose; report the tightest turn and the largest kink."""
    res = cm.metadata.resolution
    R, step = params.get('turn_radius_m', .5) / res, params.get('step_m', .25) / res
    n = max(2, math.ceil(step))
    cells = [cm.world_to_map(p.x, p.y) for p in out]
    x, y, th = float(cells[0][0]), float(cells[0][1]), start.theta
    at, chain = 0, []
    # depth first over the three arcs: the squares of the right one are the next squares of the path
    def go(x, y, th, at, chain):
        if at >= len(cells) - 1:
            return chain
        for k in (1 / R, 0.0, -1 / R):
            pts = [(x, y)]
            for i in range(1, n + 1):
                s = step * i / n
                pts.append((x + s * math.cos(th), y + s * math.sin(th)) if k == 0 else
                           (x + (math.sin(th + s * k) - math.sin(th)) / k, y - (math.cos(th + s * k) - math.cos(th)) / k))
            sq = []
            for px, py in pts:
                c = (math.floor(px + .5), math.floor(py + .5))
                if not sq or sq[-1] != c:
                    sq.append(c)
            if tuple(sq) == tuple(cells[at:at + len(sq)]):
                r = go(pts[-1][0], pts[-1][1], th + step * k, at + len(sq) - 1, chain + [(pts, k)])
                if r is not None:
                    return r
        # the last hop, straight to the goal
        a, b = cells[at], cells[-1]
        if at == len(cells) - 2:
            d, turn = math.hypot(b[0] - x, b[1] - y), math.atan2(b[1] - y, b[0] - x) - th
            return chain + [('hop', d * res, abs(math.atan2(math.sin(turn), math.cos(turn))))]
        return None
    sys.setrecursionlimit(20000)
    chain = go(x, y, th, 0, [])
    if chain is None:
        return None
    pts, hop = [], None
    for c in chain:
        if c[0] == 'hop':
            hop = c[1:]
        else:
            pts += c[0] if not pts else c[0][1:]
    tight = math.inf
    for a, b, c in zip(pts, pts[1:], pts[2:]):   # the circle through three neighbouring points
        A, B, C = math.dist(a, b), math.dist(b, c), math.dist(a, c)
        area = abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2
        if area > 1e-9:
            tight = min(tight, A * B * C / (4 * area) * res)
    return {'arcs': len(chain), 'tightest_m': tight, 'hop': hop}


SETS = [('arena-nav-50', 'planning'), ('depot-nav-100', 'planning'), ('depot-narrow-30', 'planning')]
rows = []
for suite, fam in SETS:
    s = E.suite(suite)
    p = E.plan({'schema': E.SCHEMA, 'family': fam, 'world': s['world'], 'algorithms': [{'name': n} for n in NAMES],
                'scenarios': {'kind': 'suite', 'id': suite}})
    n = len(p['scenarios'])
    for k, d in enumerate(p['runs']):
        if k % of != shard or d['scenario_index'] >= per:
            continue
        returned.clear()
        r = E.run_one(d, twice=False)
        cm, start, goal, out = returned[0]
        w, h = cm.metadata.size_x, cm.metadata.size_y
        data = np.asarray(cm.data, np.int32).reshape(h, w)
        blocked = data >= 253
        areas, _ = ndimage.label(~blocked)   # squares joined at a side: a corner alone lets nobody through
        a, b = cm.world_to_map(start.x, start.y), cm.world_to_map(goal.x, goal.y)
        way = areas[a[1], a[0]] == areas[b[1], b[0]] and areas[a[1], a[0]] > 0
        row = {'set': suite, 'name': d['name'], 'i': d['scenario_index'], 'status': r['status'], 'way': bool(way)}
        if out:
            Y, X = np.nonzero(blocked)
            c = [((q.x - cm.metadata.origin.position.x) / cm.metadata.resolution - .5, (q.y - cm.metadata.origin.position.y) / cm.metadata.resolution - .5) for q in out]
            cut = touch = 0
            for P, Q in zip(c, c[1:]):
                near = (X >= min(P[0], Q[0]) - 1) & (X <= max(P[0], Q[0]) + 1) & (Y >= min(P[1], Q[1]) - 1) & (Y <= max(P[1], Q[1]) + 1)
                u, v = cuts(P, Q, X[near].astype(float), Y[near].astype(float))
                cut += u; touch += v
            length = sum(math.dist(P, Q) for P, Q in zip(c, c[1:])) * cm.metadata.resolution
            row.update(cut=cut, touch=touch, ends=math.dist((out[0].x, out[0].y), (start.x, start.y)) < 1e-9 and math.dist((out[-1].x, out[-1].y), (goal.x, goal.y)) < 1e-9,
                       length=length, said=r['metrics']['path_length_m'])
            if d['name'] == 'hybrid_astar':
                row['hybrid'] = hybrid_arcs(cm, start, goal, out, {})
        rows.append(row)
print(json.dumps(rows))
