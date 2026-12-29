"""
Does RRT* get better with more samples (Part 2, line 1)? The same route and the same chance, with more and more samples: a longer run goes on where the
shorter one stopped, so its path must never be longer; and it should come near the shortest path there is (Lazy Theta* without the price of walls gives an
upper bound for that, the straight line a lower one). RRT, which does not rewire, stands beside it.       usage: rrt_star.py SHARD OF      prints one JSON line per route and chance
"""
import json
import math
import os
from pathlib import Path
import sys

REPO = Path(__file__).resolve().parents[3]
os.environ['COCO_WORLDS'] = str(REPO / 'worlds')
from coco_lab import api, exp_user, experiments as E  # noqa: E402
from coco_lab.algorithms import planner_rrt, planner_rrt_star, planner_theta_star  # noqa: E402
from coco_lab.costmap import InflationParams  # noqa: E402
from coco_lab.exp_families import COSTMAPS  # noqa: E402
from coco_lab.rng import Rng  # noqa: E402

shard, of = int(sys.argv[1]), int(sys.argv[2])
w = E.world('coco_arena_v1')
layers, _ = COSTMAPS.get(w, InflationParams(.5, 10.0, .25), 8, 2.0)
routes = E.suite('arena-nav-50')['scenarios'][:12]
N = (1000, 2000, 4000, 8000, 16000)
for k, (r, seed) in enumerate((r, s) for r in range(len(routes)) for s in range(3)):
    if k % of != shard:
        continue
    cm = exp_user.costmap_of(w.lab_map, layers)
    a, b = [api.Pose2D(*cm.map_to_world(*cm.world_to_map(*routes[r][e][:2])), 0.0) for e in ('start', 'goal')]
    if not (cm.is_free(*cm.world_to_map(a.x, a.y)) and cm.is_free(*cm.world_to_map(b.x, b.y))):
        continue
    def length(plan, **params):
        ctx = api.Context(Rng(seed + 1), api.Robot(), params=params, config={'cost_weight': 2.0})
        p = plan(exp_user.costmap_of(w.lab_map, layers), a, b, ctx)
        return None if p is None else sum(math.hypot(q.x - o.x, q.y - o.y) for o, q in zip(p, p[1:]))
    print(json.dumps({'route': r, 'seed': seed, 'star': [length(planner_rrt_star.plan, iterations=n, refine=n) for n in N], 'rrt': length(planner_rrt.plan), 'theta': length(planner_theta_star.plan, cost_weight=0.0), 'straight': math.hypot(a.x - b.x, a.y - b.y)}), flush=True)
