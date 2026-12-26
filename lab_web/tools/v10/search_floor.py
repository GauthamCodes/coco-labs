# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""
V10: A* and Dijkstra on the Depot's floor, as COCO's own planner runs them while somebody drives.

The browser model's Arena, its planning grid (squares of 10 cm, the walls grown by COCO's radius) and its two planners, from one place to another. What
is kept: when each square was checked (its place in the order, in 255 steps), how far a square is from the start, the path, and the true numbers. The pages
paint the squares over a picture of the hall in this order (src/design/search_hall.ts). lab_web/tools/test_v10_search.py runs it again and compares.

    python3 lab_web/tools/v10/search_floor.py      -> lab_web/public/scene/search.json, search.bin.gz
"""
import gzip
import json
import math
from pathlib import Path

from coco_lab.arena import Arena, PLANNERS, _nearest_free
from coco_lab.search import collect, search_events
from coco_lab.trace import EXPAND

REPO = Path(__file__).resolve().parents[3]
OUT = REPO / 'lab_web' / 'public' / 'scene'
WORLD = 'coco_depot_v1'
#: from the corner by the docks to an aisle between the racks (m)
START, GOAL = (44.0, 2.6), (24.0, 24.0)
STEPS = 255


def record():
    """Return (meta, bytes): two planes, row by row from the map's top: when A* and when Dijkstra checked each square (1 to 255; 0: never)."""
    a = Arena(json.loads((REPO / 'worlds' / f'{WORLD}.json').read_text()), 1)
    m = a.plan_map
    start, goal = (_nearest_free(a.grid, m.cell_at(*p)) for p in (START, GOAL))
    n, planes, sides, far = m.width * m.height, [], {}, None
    for name in ('astar', 'dijkstra'):
        res = collect(search_events(a.grid, start, goal, **PLANNERS[name]))
        cols, plane = res.trace.events, bytearray(n)
        rows = [i for i, k in enumerate(cols['kind']) if k == EXPAND]
        cells = res.expanded
        assert len(cells) == res.trace.summary['expansions'] == len(set((c[0], c[1]) for c in cells))
        for k, c in enumerate(cells):
            plane[c[0] * m.width + c[1]] = 1 + (k * STEPS) // len(cells)
        planes.append(bytes(plane))
        path = [m.cell_centre(c[0], c[1]) for c in res.path]
        corners = [p for i, p in enumerate(path) if i in (0, len(path) - 1) or _turns(path[i - 1], p, path[i + 1])]
        sides[name] = {'checked': len(cells), 'cost_m': round(res.cost * m.resolution, 2), 'path': [[round(v, 3) for v in p] for p in corners]}
        if name == 'dijkstra':
            # Dijkstra checks squares in the order of their distance from the start, so the distance at each step says it for every square
            g = [cols['g'][i] for i in rows]
            assert len(g) == len(cells) and all(x <= y + 1e-9 for x, y in zip(g, g[1:]))
            far = [round(g[min(len(g) - 1, ((2 * s + 1) * len(g)) // (2 * STEPS))] * m.resolution, 2) for s in range(STEPS)]
    assert abs(sides['astar']['cost_m'] - sides['dijkstra']['cost_m']) < 1e-9
    origin = m.cell_centre(0, 0)
    meta = {'schema': 'coco_lab.search_floor', 'version': 1, 'evidence': 'MODEL', 'world': WORLD, 'squares': [m.width, m.height], 'size_m': m.resolution, 'first_square_m': [round(v, 3) for v in origin],
            'start_m': [round(v, 3) for v in m.cell_centre(*start[:2])], 'goal_m': [round(v, 3) for v in m.cell_centre(*goal[:2])], 'steps': STEPS, 'far_m': far, **sides}
    return meta, b''.join(planes)


def _turns(a, b, c):
    return abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) > 1e-9 or math.hypot(c[0] - a[0], c[1] - a[1]) < 1e-9


if __name__ == '__main__':
    meta, data = record()
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / 'search.json').write_text(json.dumps(meta, separators=(',', ':')) + '\n')
    packed = gzip.compress(data, 9, mtime=0)
    (OUT / 'search.bin.gz').write_bytes(packed)
    print({k: v for k, v in meta.items() if k not in ('far_m', 'astar', 'dijkstra')}, {k: (meta[k]['checked'], meta[k]['cost_m'], len(meta[k]['path'])) for k in ('astar', 'dijkstra')}, 'far', meta['far_m'][0], meta['far_m'][-1], len(packed), 'bytes')
