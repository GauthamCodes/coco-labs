"""Why do the starter A* and the built-in A* check different numbers of squares at the same cost? For every route: the squares
only one of them checked, and their f = g + h (from an independent Dijkstra) against the best cost."""
import heapq, math, sys
from pathlib import Path
from coco_lab import exp_user, experiments as E
R = Path('/home/gautham/coco_labs_ws/worktrees/v6')
sha = exp_user.register((R / 'coco_lab/coco_lab/templates/planner_astar.py').read_text())
i0, of = int(sys.argv[1]), int(sys.argv[2])
p = E.plan({'schema': E.SCHEMA, 'family': 'planning', 'world': 'coco_arena_v1', 'algorithms': [{'name': 'user', 'id': 'u', 'code_sha256': sha}, {'name': 'astar'}],
            'scenarios': {'kind': 'suite', 'id': 'arena-nav-50'}})
from coco_lab.exp_families import COSTMAPS, InflationParams
w = E.world('coco_arena_v1'); m = w.lab_map
def true_costs(layers, src, weight):
    comb, W, H = layers.combined, m.width, m.height
    d = {src: 0.0}; q = [(0.0, src)]; done = set()
    while q:
        g, c = heapq.heappop(q)
        if c in done: continue
        done.add(c); r, k = c
        for dr in (-1, 0, 1):
            for dk in (-1, 0, 1):
                if not (dr or dk): continue
                a, b = r + dr, k + dk
                if not (0 <= a < H and 0 <= b < W) or comb[a * W + b] >= 253: continue
                if dr and dk and (comb[r * W + b] >= 253 or comb[a * W + k] >= 253): continue
                n = g + math.sqrt(dr * dr + dk * dk) * (1 + weight * comb[a * W + b] / 252)
                if n < d.get((a, b), 1e99): d[a, b] = n; heapq.heappush(q, (n, (a, b)))
    return d
rows = []
for i in range(i0, 50, of):
    seen = []
    for k in (0, 1):
        s = []
        ev = []
        r = E.run_one(p['runs'][k * 50 + i], sink=lambda row: s.append((row[1], row[2])) if row[0] == 1 else (ev.append((row[1], row[2])) if row[0] == 3 else None), twice=False)
        seen.append((r, s, ev))
    (a, sa, pa), (b, sb, pb) = seen
    par = p['runs'][i]['params']
    layers, grid = COSTMAPS.get(w, InflationParams(par['inflation_radius'], par['cost_scaling_factor'], par['robot_radius']), 8, 2.0)
    s, t = pa[0], pa[-1]
    g = true_costs(layers, s, 2.0); best = g[t]
    h = lambda c: max(abs(c[0] - t[0]), abs(c[1] - t[1])) + (math.sqrt(2) - 1) * min(abs(c[0] - t[0]), abs(c[1] - t[1]))
    A, B = set(sa), set(sb); only = A ^ B
    over = [c for c in A | B if g[c] + h(c) > best + 1e-6]
    under = [c for c, v in g.items() if v + h(c) < best - 1e-6 and (c not in A or c not in B)]
    offby = max([abs(g[c] + h(c) - best) for c in only] or [0])
    rows.append((i, a['metrics']['expansions'], b['metrics']['expansions'], abs(a['metrics']['path_cost'] - b['metrics']['path_cost']) < 1e-6, abs(best - b['metrics']['path_cost']) < 1e-6, len(only), offby, len(over), len(under)))
for r in rows: print(*r)
