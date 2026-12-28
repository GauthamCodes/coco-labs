"""
Does everything that a visitor can start from run as it is delivered (Part 2, line 10)?

The nine files of "Start from" in "Test your own method", each on routes of every set that the page offers for its kind, twice; and the ten files of the pages
where one writes code, each handed to that page's grader untouched: it has to run, and to be refused for what the page asks for, not for a mistake in it.
What each ought to do comes from its own first lines: A* finds every path at COCO's own A*'s cost; greedy checks fewer squares than
A* and pays more; the A* whose guess is left to the
reader looks for the shortest path and leaves costs out, so it is as long as A*'s where costs count nothing; the empty planner is a straight line, which is a
path only where nothing stands in it (looked at here with exact geometry).
usage: starters.py SHARD OF [ROUTES PER SET [ONLY THIS FILE]]      prints one JSON line
"""
import json
import os
from pathlib import Path
import sys

import numpy as np

REPO = Path(__file__).resolve().parents[3]
os.environ['COCO_WORLDS'] = str(REPO / 'worlds')
from coco_lab import course, exp_user, experiments as E  # noqa: E402

shard, of, per = int(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3]) if len(sys.argv) > 3 else 6
# what the page offers for each kind (lab_web/src/workbench/meta.json)
SUITES = json.loads((REPO / 'lab_web/src/workbench/meta.json').read_text())['suites']
SETS = {fam: [s['id'] for s in SUITES if fam in s['families']] for fam in ('planning', 'control', 'localisation')}
KIND = {'planner': 'planning', 'controller': 'control', 'localiser': 'localisation', 'teach_heuristic': 'planning', 'teach_tune_dwa': 'control'}
rows, jobs, only = [], [], sys.argv[4] if len(sys.argv) > 4 else ''
for f in sorted((REPO / 'coco_lab/coco_lab/templates').glob('*.py')):
    if only not in ('', f.stem):
        continue
    fam = KIND.get(f.stem) or KIND[f.stem.split('_')[0]]
    jobs += [(f, fam, s, k) for s in SETS[fam] for k in range(per)]


asked = []
real = exp_user._call


def call(alg, report, ctx, costmap, *rest):
    asked[:] = [costmap, *rest]
    return real(alg, report, ctx, costmap, *rest)


exp_user._call = call


def straight():
    """Does the straight line between the start and the goal that were asked for last cut no square that is blocked for a planner?"""
    m, start, goal = asked
    data = np.asarray(m.data).reshape(m.metadata.size_y, m.metadata.size_x)
    (x0, y0), (x1, y1) = m.world_to_map(start.x, start.y), m.world_to_map(goal.x, goal.y)
    Y, X = np.nonzero(data >= 253)
    dx, dy = x1 - x0, y1 - y0
    gap = np.maximum.reduce([min(x0, x1) - (X + .5), (X - .5) - max(x0, x1), min(y0, y1) - (Y + .5), (Y - .5) - max(y0, y1),
                             (np.abs(dx * (Y - y0) - dy * (X - x0)) - .5 * (abs(dx) + abs(dy))) / max(np.hypot(dx, dy), 1e-9)])
    return bool(not (gap < -1e-9).any())


for k, (f, fam, name, i) in enumerate(jobs):
    if k % of != shard:
        continue
    suite = E.suite(name)
    text = f.read_text()
    algos = [{'name': 'user', 'id': 'u', 'code_sha256': exp_user.register(text)}] + ([{'name': 'astar', 'params': {'cost_weight': 0.0} if f.stem == 'teach_heuristic' else {}}] if fam == 'planning' else [])
    p = E.plan({'schema': E.SCHEMA, 'family': fam, 'world': suite['world'], 'algorithms': algos, 'scenarios': {'kind': 'suite', 'id': name}, 'limits': {'max_ticks': 3000}})
    n = len(p['scenarios'])
    r = E.run_one(p['runs'][i])
    row = {'file': f.stem, 'set': name, 'i': i, 'status': r['status'], 'same': r['deterministic'], 'error': (r.get('report') or {}).get('error')}
    if fam == 'planning':
        if f.stem == 'planner_empty':
            row['free'] = straight()
        what = 'path_length_m' if f.stem == 'teach_heuristic' else 'path_cost'
        own = E.run_one(p['runs'][n + i])['metrics']
        row.update(cost=r['metrics'][what], least=own[what], squares=r['metrics']['expansions'], squares_astar=own['expansions'])
    rows.append(row)
for k, e in enumerate(x for x in course.data()['exercises'] if x.get('starter')):
    if k % of == shard and not only:
        g = course.grade(e['id'], {'code': course.file_text(e['starter'])})
        no = [x for x in g['results'] if not x['passed']]
        rows.append({'page': e['id'], 'passed': g['passed'], 'loads': not any(x['check'] == 'load' for x in no), 'says': no[0]['message'][:300] if no else ''})
print(json.dumps(rows))
