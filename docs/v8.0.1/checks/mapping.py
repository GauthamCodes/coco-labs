"""
Occupancy grid, pose graph and SLAM (Part 2, line 5): examples worked out by hand, SciPy as the second solver, and whether a closed loop really helps.

a. One beam, then five, over a row of squares: every number by hand.
b. A pose graph of three places on a line, whose answer is x1 = 0.9, x2 = 1.8 by hand; then 40 random graphs against scipy.optimize.least_squares on an error
   written here.
c. A drive round a room with a block in its middle, for many seeds: how far off the whole drive is with the wheels alone, with scan matching, and with the loop
   closed; the same for the two methods with landmarks and particles.             usage: mapping.py SHARD OF SEEDS     (shard 0 also does a and b)
"""
from dataclasses import replace
import json
import math
from pathlib import Path
import sys

import numpy as np
from scipy.optimize import least_squares

REPO = Path(__file__).resolve().parents[3]
from coco_lab import map_teaching, mapping, slam  # noqa: E402
from coco_lab.mapworld import from_sketch  # noqa: E402
from coco_lab.occgrid import GridParams, OccupancyGrid  # noqa: E402
from coco_lab.posegraph import Edge, optimise, PoseGraphParams  # noqa: E402

shard, of, seeds = map(int, sys.argv[1:4])
say = []
if shard == 0:
    # a. squares of half a metre; the sensor in the first, a wall seen 2.0 m ahead: four squares passed, the fifth hit
    g = OccupancyGrid(8, 1, .5, (0.0, 0.0), GridParams())
    shot = lambda: g.integrate((.25, .25, 0.0), [2.0], [0.0], (0, 0, 0), .1, 10.0)
    shot()
    odds = lambda l: 1 / (1 + math.exp(-l))
    want = [-.4] * 4 + [.85] + [0] * 3
    ok1 = np.allclose(list(g.logodds), want, atol=1e-12) and abs(g.prob(4, 0) - .7005671424739729) < 1e-12 and abs(g.prob(0, 0) - .401312339887548) < 1e-12 and g.prob(6, 0) == .5
    u8 = list(g.to_u8())
    for _ in range(4):
        shot()
    ok2 = np.allclose(list(g.logodds), [-2.0] * 4 + [4.0] + [0] * 3, atol=1e-12)   # 5 x -0.4; 5 x 0.85 = 4.25 is held at 4
    say.append(f'a. one beam: {want[:6]} as by hand: {ok1}; in percent {u8[:6]} (40, 70, never seen 255); five beams, held at 4: {ok2}')
    # b. by hand: minimise (x1-1)^2 + (x2-x1-1)^2 + (x2-1.7)^2  ->  2 x1 = x2 and 2 x2 - x1 = 2.7
    I = [[1.0, 0, 0], [0, 1.0, 0], [0, 0, 1.0]]
    x, _ = optimise([(0, 0, 0), (1, 0, 0), (2, 0, 0)], [Edge(0, 1, (1, 0, 0), I, 'odom'), Edge(1, 2, (1, 0, 0), I, 'odom'), Edge(0, 2, (1.7, 0, 0), I, 'loop')])
    say.append(f'b. three places on a line: {x[1][0]:.9f} and {x[2][0]:.9f}; by hand 0.9 and 1.8')
    rng = np.random.default_rng(801)
    wrap = lambda a: math.atan2(math.sin(a), math.cos(a))
    rel = lambda a, b: (math.cos(a[2]) * (b[0] - a[0]) + math.sin(a[2]) * (b[1] - a[1]), -math.sin(a[2]) * (b[0] - a[0]) + math.cos(a[2]) * (b[1] - a[1]), wrap(b[2] - a[2]))
    worst, costs = 0.0, 0.0
    for _ in range(40):
        n = int(rng.integers(5, 25))
        true = [(3 * math.cos(6.0 * k / n), 3 * math.sin(6.0 * k / n), wrap(6.0 * k / n + math.pi / 2)) for k in range(n)]
        pairs = [(k, k + 1) for k in range(n - 1)] + [tuple(sorted(rng.choice(n, 2, replace=False))) for _ in range(int(rng.integers(1, 5)))]
        edges, L = [], []
        for i, j in pairs:
            z = rel(true[i], true[j])
            z = tuple(float(v) for v in np.array(z) + rng.normal(0, (.05, .05, .02)))
            A = rng.normal(size=(3, 3))
            W = A @ A.T * 50 + np.diag((400.0, 400.0, 2500.0))
            edges.append(Edge(int(i), int(j), z, W.tolist(), 'icp'))
            L.append(np.linalg.cholesky(W).T)
        at = [true[0]]
        for k in range(n - 1):
            q, z = at[-1], edges[k].z
            at.append((q[0] + math.cos(q[2]) * z[0] - math.sin(q[2]) * z[1], q[1] + math.sin(q[2]) * z[0] + math.cos(q[2]) * z[1], wrap(q[2] + z[2])))

        def miss(v):
            p = [true[0]] + [tuple(v[3 * k:3 * k + 3]) for k in range(n - 1)]
            return np.concatenate([l @ np.array(rel(e.z, rel(p[e.i], p[e.j]))) for e, l in zip(edges, L)])
        s = least_squares(miss, np.array(at[1:]).ravel(), xtol=1e-14, ftol=1e-14, gtol=1e-14)
        ours, hist = optimise(at, edges, 30)
        v = np.array(ours[1:]).ravel()
        d = v - s.x
        d[2::3] = [wrap(a) for a in d[2::3]]
        worst, costs = max(worst, float(np.abs(d).max())), max(costs, abs(float((miss(v) ** 2).sum()) / (2 * s.cost) - 1))
    say.append(f'b. 40 random graphs of 5 to 24 places: largest difference from SciPy {worst:.1e} (m, rad), in what is left of the error {costs:.1e}')
rows = []
where = map_teaching.worlds() if hasattr(map_teaching, 'worlds') else None
name, sc = 'map_loop', None
for attr in ('SCENARIOS', 'scenarios', 'teaching_scenarios'):
    o = getattr(map_teaching, attr, None)
    if o is not None:
        sc = (o() if callable(o) else o)['map_loop']
        break
sc = sc[1] if isinstance(sc, tuple) else sc
m = map_teaching.loop_map()
off = lambda est, gt: math.sqrt(sum((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 for a, b in zip(est, gt)) / len(gt))
for seed in range(shard, seeds, of):
    w = from_sketch(m, replace(sc, seed=100 + seed))
    inp, gt = w.inputs(), w.true_poses()
    row = {'seed': seed, 'n': len(gt), 'wheels': off(slam.dead_reckon(inp), gt)}
    for tag, alg, p in (('matched', 'pose_graph', PoseGraphParams(loop_closure=False, snapshots=0)), ('closed', 'pose_graph', PoseGraphParams(snapshots=0)), ('ekf_slam', 'ekf_slam', None), ('fastslam', 'fastslam', None)):
        t = mapping.run(alg, inp, m, p)
        row[tag] = off(t.final_trajectory(), gt)
        if tag == 'closed':
            row['loops'] = int(sum(t.columns['loops']))
    rows.append(row)
print(json.dumps({'say': say, 'rows': rows}))
