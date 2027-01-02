"""
RRT* with the step that ours leaves out (Part 2, line 1): when a place becomes cheaper to reach, everything beyond it becomes cheaper too (Karaman and
Frazzoli 2011, the rewiring of the tree). What would change in the stored runs of docs/v2/r6/bench? Nothing is written there.
usage: rrt_star_passed_on.py SHARD OF SUITE[,SUITE] [DONE]   DONE holds lines of an earlier run, which are not run again; prints one JSON line per route: the stored run, the same again, and with the step
"""
import json
import math
import os
from pathlib import Path
import sys

REPO = Path(__file__).resolve().parents[3]
os.environ['COCO_WORLDS'] = str(REPO / 'worlds')
from coco_lab import experiments as E, exp_user  # noqa: E402

src = E.api_builtin_source('rrt_star')
for a, b in (
        ("    nodes, parent, cost, seen = [s], [-1], [0.0], {s}\n", "    nodes, parent, cost, seen = [s], [-1], [0.0], {s}\n    below, ends = [[]], []      # each place's children; the places that see the goal\n"),
        ("        cost.append(c_new)\n", "        cost.append(c_new)\n        below.append([])\n        below[p].append(len(nodes) - 1)\n"),
        ("                parent[i], cost[i] = k, through\n", "                less = cost[i] - through\n                below[parent[i]].remove(i)\n                below[k].append(i)\n                parent[i] = k\n                todo = [i]\n                while todo:\n                    j = todo.pop()\n                    cost[j] -= less\n                    todo += below[j]\n"),
        ("        if dist(new, g) <= step and clear(costmap, new, g) and c_new + dist(new, g) < best_cost:\n            best, best_cost = k, c_new + dist(new, g)\n", "        if dist(new, g) <= step and clear(costmap, new, g):\n            ends.append(k)\n"),
        ("    if best is None:\n        return None\n", "    if not ends:\n        return None\n    best = min(ends, key=lambda i: cost[i] + dist(nodes[i], g))\n")):
    assert src.count(a) == 1, a
    src = src.replace(a, b)
sha = exp_user.register(src)
shard, of = int(sys.argv[1]), int(sys.argv[2])
done = {(r['suite'], r['i']) for r in map(json.loads, open(sys.argv[4]))} if len(sys.argv) > 4 else set()
for suite in sys.argv[3].split(','):
    d = REPO / 'docs/v2/r6/bench' / suite / 'planning/public'
    spec = json.loads((d / 'spec.json').read_text())
    stored = {(r['name'], r['scenario_index']): r for r in map(json.loads, (d / 'runs.jsonl').read_text().splitlines())}
    ours = next(a for a in spec['algorithms'] if a['name'] == 'rrt_star')
    plan = E.plan(spec)
    fixed = E.plan(dict(spec, algorithms=[{'name': 'user', 'id': 'rrt_star', 'label': 'RRT*', 'api': 1, 'code_sha256': sha, 'params': {k: v for k, v in (ours.get('params') or {}).items()}}]))
    for a, b in zip([r for r in plan['runs'] if r['name'] == 'rrt_star'], fixed['runs']):
        if a['scenario_index'] % of != shard or (suite, a['scenario_index']) in done:
            continue
        assert a['scenario'] == b['scenario']
        now, new, was = E.run_one(a, twice=False), E.run_one(b, twice=False), stored[('rrt_star', a['scenario_index'])]
        print(json.dumps({'suite': suite, 'i': a['scenario_index'], 'same': now['chain'] == was['chain'], 'was': [was['status'], was['metrics']['path_length_m']], 'new': [new['status'], new['metrics']['path_length_m']], 'error': (new.get('report') or {}).get('error')}), flush=True)
