"""
The question "Which steering method bumps into fewer things near forklifts?" once more, with everybody's true shape (Part 2, lines 6 and 8).

The model makes a forklift of two discs that reach up to 25 cm beyond its rectangle, and a person of one that reaches 10 cm beyond the square they stand for.
Here COCO is its circle of 22 cm, a forklift the rectangle that is drawn, a person the circle that is drawn, a wall the squares it is made of.
A drive is the stored one: its chain of hashes must be the same.        usage: forklifts.py SHARD OF [DIR [DONE…]]     prints one JSON line per drive; those in the files DONE are left out
"""
import json
import math
import os
from pathlib import Path
import sys

import numpy as np

REPO = Path(__file__).resolve().parents[3]
os.environ['COCO_WORLDS'] = str(REPO / 'worlds')
from coco_lab import experiments as E  # noqa: E402

shard, of = int(sys.argv[1]), int(sys.argv[2])
done = {(r['name'], r['i']) for f in sys.argv[4:] for r in map(json.loads, Path(f).read_text().splitlines())}
d = REPO / (sys.argv[3] if len(sys.argv) > 3 else 'docs/v9/data/answers/forklift-contacts')
p = E.plan(json.loads((d / 'spec.json').read_text()))
stored = {r['index']: r for r in map(json.loads, (d / 'runs.jsonl').read_text().splitlines())}
m = E.world(p['spec']['world']).lab_map
occ = np.frombuffer(bytes(m.occupancy), np.uint8).reshape(m.height, m.width)
rr, cc = np.nonzero(occ != 0)
X, Y, half = m.origin[0] + (cc + .5) * m.resolution, m.origin[1] + (m.height - 1 - rr + .5) * m.resolution, m.resolution / 2
R = .22
from coco_lab import worldspec_v3 as v3  # noqa: E402
for i, run in enumerate(p['runs']):
    if i % of != shard or (run['name'], run['scenario_index']) in done:
        continue
    rows = []

    def look(a, t):
        x, y = t.pose[:2]
        act, near = a.subsystems.get('actors'), {}
        if act is not None:
            for k, actor in enumerate(act.actors):
                ax, ay, yaw = v3.actor_pose(actor, act.times()[k])
                q = complex(x - ax - act.offset[0], y - ay - act.offset[1]) * complex(math.cos(yaw), -math.sin(yaw))
                l, w = actor['footprint']
                gap = math.hypot(max(abs(q.real) - l / 2, 0), max(abs(q.imag) - w / 2, 0)) if actor['actor'] == 'forklift' else abs(q) - l / 2
                near[actor['actor']] = min(near.get(actor['actor'], 9e9), gap - R)
        rows.append((x, y, near.get('forklift', 9e9), near.get('walker', 9e9), bool(t.contact)))
    r = E.run_one(run, on_tick=look)
    q = np.array([(a, b) for a, b, *_ in rows])
    ok = (X > q[:, 0].min() - 1) & (X < q[:, 0].max() + 1) & (Y > q[:, 1].min() - 1) & (Y < q[:, 1].max() + 1)
    x, y = X[ok], Y[ok]
    wall = [float(np.hypot(np.maximum(np.abs(x - a) - half, 0), np.maximum(np.abs(y - b) - half, 0)).min(initial=1.0) - R) for a, b in q]
    times = lambda v: sum(b and not a for a, b in zip([False] + v[:-1], v))
    s = stored[run['index']]
    print(json.dumps({'name': run['name'], 'i': run['scenario_index'], 'same': s['chain'] == r['chain'], 'status': r['status'], 'said': s['metrics']['contacts'], 'said_ticks': sum(c for *_, c in rows),
                      'forklift': times([f < 0 for _, _, f, _, _ in rows]), 'walker': times([w < 0 for _, _, _, w, _ in rows]), 'wall': times([w < 0 for w in wall]),
                      'forklift_m': round(min(f for _, _, f, _, _ in rows), 4), 'walker_m': round(min(w for _, _, _, w, _ in rows), 4), 'wall_m': round(min(wall), 4), 'said_room': s['metrics']['min_clearance_m'], 'ticks': len(rows)}), flush=True)
