"""
Every stored control drive once more, with COCO's body and the walls as they are (Part 2, line 6).

The model counts a touch against a wall when COCO's middle comes within half its radius of a blocked square's middle. Here COCO is the circle of 22 cm
that the model says it is, and a blocked square is a square. A drive is the stored one: its chain of hashes must be the same.
usage: walls.py SHARD OF METHOD[,METHOD] [DONE…]      prints one JSON line per drive; those in the files DONE are left out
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

shard, of, names = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3].split(',')
BENCH = REPO / 'docs/v2/r3/bench'
done = {(r['suite'], r['name'], r['i']) for f in sys.argv[4:] for r in map(json.loads, Path(f).read_text().splitlines())}
k = -1
for suite in sorted(d.name for d in BENCH.iterdir() if (d / 'control/public/spec.json').exists()):
    d = BENCH / suite / 'control/public'
    p = E.plan(json.loads((d / 'spec.json').read_text()))
    stored = {r['index']: r for r in map(json.loads, (d / 'runs.jsonl').read_text().splitlines())}
    m = E.world(p['spec']['world']).lab_map
    occ = np.frombuffer(bytes(m.occupancy), np.uint8).reshape(m.height, m.width)
    rr, cc = np.nonzero(occ != 0)
    w = E.world(p['spec']['world']).spec      # the walls and shelves as they are drawn: upright boxes, in the map's frame (map = world + ...)
    tx, ty = w['world_to_map']
    B = np.array([(b['center'][0] + tx, b['center'][1] + ty, b['size'][0] / 2, b['size'][1] / 2) for b in w['boxes']])
    X, Y, half = m.origin[0] + (cc + .5) * m.resolution, m.origin[1] + (m.height - 1 - rr + .5) * m.resolution, m.resolution / 2
    for run in p['runs']:
        if run['name'] not in names or (suite, run['name'], run['scenario_index']) in done:
            continue
        k += 1
        if k % of != shard:
            continue
        poses = []
        r = E.run_one(run, on_tick=lambda a, t: poses.append((t.pose[0], t.pose[1], a.radius)))
        q = np.array(poses)
        near = (X > q[:, 0].min() - 1) & (X < q[:, 0].max() + 1) & (Y > q[:, 1].min() - 1) & (Y < q[:, 1].max() + 1)
        x, y = X[near], Y[near]
        room = np.array([np.hypot(np.maximum(np.abs(x - a) - half, 0), np.maximum(np.abs(y - b) - half, 0)).min(initial=1.0) - c for a, b, c in q])      # a metre: no wall is near
        drawn = min(float(np.hypot(np.maximum(np.abs(B[:, 0] - a) - B[:, 2], 0), np.maximum(np.abs(B[:, 1] - b) - B[:, 3], 0)).min()) - c for a, b, c in q)
        s = stored[run['index']]
        print(json.dumps({'suite': suite, 'name': run['name'], 'i': run['scenario_index'], 'same': s['chain'] == r['chain'], 'status': r['status'], 'contacts': s['metrics']['contacts'],
                          'said_room': s['metrics']['min_clearance_m'], 'room': round(float(room.min()), 4), 'room_drawn': round(drawn, 4), 'inside_ticks': int((room < 0).sum()), 'times': int(((room[1:] < 0) & (room[:-1] >= 0)).sum()) + int(room[0] < 0), 'ticks': len(room)}), flush=True)
