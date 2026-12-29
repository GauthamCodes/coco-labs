"""
v8.0.1: "Does Nav2 find the same path as the textbook?" (Recordings), once more with SciPy.

The page says: on one copy of Nav2's map of costs, Nav2's own A* (SmacPlanner2D) and ours found ways that cost exactly the same in 36 of the 36 pairs where Nav2's reached
the goal's square; in the other 14 of 50 its path stopped one or two squares before the goal and was the cheapest as far as it went. And of the recorded searches: A* checked
7,100 squares and Dijkstra 33,374 for a path that costs the same.

The map is Nav2's (docs/data/lab1c/conformance/S0_costmap_raw.bin.gz, bytes as it published them), the cost of a step is the one in Nav2's source (node_2d.cpp): its length
times 1 + 2 c / 252, c being the cost of the square that is entered; 253 and more cannot be entered. The cheapest way comes from SciPy's Dijkstra. Nothing here comes from coco_lab.

    python3 docs/v8.0.1/checks/nav2_same_path.py > docs/v8.0.1/data/nav2_same_path.txt
"""
import gzip
import json
import math
from pathlib import Path

import numpy as np
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import dijkstra

D = Path(__file__).resolve().parents[3] / 'docs/data/lab1c/conformance'
doc = json.loads((D / 'conformance.json').read_text())
W, H = doc['S0']['width'], doc['S0']['height']
cost = np.frombuffer(gzip.decompress((D / 'S0_costmap_raw.bin.gz').read_bytes()), np.uint8).reshape(H, W).astype(float)
free = cost < 253
rows, cols, vals = [], [], []
ids = np.arange(W * H).reshape(H, W)
for dy in (-1, 0, 1):
    for dx in (-1, 0, 1):
        if dx or dy:
            a = (slice(max(0, -dy), H - max(0, dy)), slice(max(0, -dx), W - max(0, dx)))
            b = (slice(max(0, dy), H - max(0, -dy)), slice(max(0, dx), W - max(0, -dx)))
            ok = free[b]
            rows.append(ids[a][ok]); cols.append(ids[b][ok]); vals.append(math.hypot(dx, dy) * (1 + 2 * cost[b][ok] / 252))
graph = csr_matrix((np.concatenate(vals), (np.concatenate(rows), np.concatenate(cols))), shape=(W * H, W * H))


def cheapest(start, ends):
    d = dijkstra(graph, indices=start[1] * W + start[0])
    return [d[e[1] * W + e[0]] for e in ends]


same = ours = short = 0
worst = 0.0
squares = []
for p in doc['pairs']:
    raw, goal, start = p['smac_raw'], p['goal_cell'], p['start_cell']
    to_goal, to_end = cheapest(start, [goal, raw['end_cell']])
    lab = p['lab']['C1_astar']
    assert lab['status'] == 'found' and abs(lab['E'] - to_goal) < 1e-9 * to_goal, p['draw']
    ours += 1
    gap = abs(raw['E'] - to_end) / to_end
    worst = max(worst, gap)
    if raw['end_cell'] == goal:
        same += gap < 1e-6
    else:
        short += gap < 1e-6
        squares.append(max(abs(raw['end_cell'][0] - goal[0]), abs(raw['end_cell'][1] - goal[1])))
print(f'{len(doc["pairs"])} pairs on Nav2\'s own costmap, {W} by {H} squares')
print(f'our A* costs what SciPy says is the cheapest: {ours} of {len(doc["pairs"])}')
print(f'Nav2\'s A* reached the goal\'s square in {len(doc["pairs"]) - len(squares)}; there it costs the cheapest: {same}')
print(f'it stopped before the goal in {len(squares)}, by {sorted(set(squares))} squares; as far as it went it is the cheapest: {short}')
print(f'largest difference to SciPy: {worst:.1e} of the cost (Nav2 calculates with 32 bits)')
m = doc['m3_analogue']
c = cheapest(m['start_cell'], [m['goal_cell']])[0]
print(f'\nThe drive\'s own path: SciPy {c:.6f}; ' + '; '.join(f'{k} {v["E"]:.6f} after {v["expansions"]:,} squares' for k, v in m['lab'].items() if k.startswith('C1')))
