# Copyright 2026 Gautham Anil
#
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
#
#     http://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.

"""
v8.0.1: the searches against a solver that shares nothing with them.

The property tests ask networkx for the best cost, but on a graph that coco_lab.grid built. Here
the squares next to each other and the price of a step are written once more, from the module
documentation alone: a rule that both got wrong together would show. A small form of the 7,500
searches and 250 replanning episodes that were checked by hand on 2026-12-27.
"""

import heapq
import math
from pathlib import Path
import random

from coco_lab import exp_user, experiments as E
from coco_lab.costmap import InflationParams
from coco_lab.dstarlite import DStarLite, grid_changes
from coco_lab.exp_families import COSTMAPS
from coco_lab.grid import Grid
from coco_lab.search import search
import pytest

REPO = Path(__file__).resolve().parents[2]


class Floor:
    """Free and blocked squares with a cost each, as the documentation describes them."""

    def __init__(self, rnd, w=14, h=11, walls=0.3, eight=True, weight=2.0):
        self.w, self.h, self.eight, self.weight = w, h, eight, weight
        self.wall = [rnd.random() < walls for _ in range(w * h)]
        self.cost = [rnd.choice((0, 0, rnd.randint(1, 252))) for _ in range(w * h)]

    def free(self, r, c):
        return 0 <= r < self.h and 0 <= c < self.w and not self.wall[r * self.w + c]

    def steps(self, a):
        """Yield ``(b, price)``: entering ``b`` costs the length times (1 + weight cost/252)."""
        r, c = a
        for dr in (-1, 0, 1):
            for dc in (-1, 0, 1):
                straight = abs(dr) + abs(dc) == 1
                if not (dr or dc) or not (straight or self.eight) or not self.free(r + dr, c + dc):
                    continue
                if not straight and not (self.free(r + dr, c) and self.free(r, c + dc)):
                    continue   # no squeezing past a corner
                length = 1.0 if straight else math.sqrt(2.0)
                cost = self.cost[(r + dr) * self.w + c + dc]
                yield (r + dr, c + dc), length * (1.0 + self.weight * cost / 252.0)

    def costs_from(self, start, count_steps=False):
        """Return the least cost (or number of steps) from ``start`` to every square."""
        best, heap = {start: 0.0}, [(0.0, start)]
        while heap:
            d, a = heapq.heappop(heap)
            if d > best[a]:
                continue
            for b, price in self.steps(a):
                n = d + (1 if count_steps else price)
                if n < best.get(b, math.inf) - 1e-12:
                    best[b] = n
                    heapq.heappush(heap, (n, b))
        return best

    def price(self, path):
        """Return what a path costs; an impossible step is a KeyError."""
        return sum(dict(self.steps(a))[b] for a, b in zip(path, path[1:]))

    def grid(self):
        """Return the same floor as coco_lab's own grid."""
        return Grid(self.w, self.h, blocked=self.wall, cost=self.cost,
                    connectivity=8 if self.eight else 4, cost_weight=self.weight)

    def ends(self, rnd):
        free = [(r, c) for r in range(self.h) for c in range(self.w) if self.free(r, c)]
        return rnd.choice(free), rnd.choice(free)


@pytest.mark.parametrize('eight', [True, False])
def test_five_searches_on_300_floors(eight):
    rnd, found = random.Random(801 + eight), 0
    for k in range(150):
        f = Floor(rnd, walls=rnd.choice((0.1, 0.3, 0.45)), eight=eight,
                  weight=rnd.choice((0.0, 2.0)))
        start, goal = f.ends(rnd)
        best = f.costs_from(start).get(goal)
        few = f.costs_from(start, count_steps=True).get(goal)
        near, w = 'octile' if eight else 'manhattan', rnd.choice((1.5, 3.0))
        for name, h, weight in (('bfs', 'zero', None), ('dijkstra', 'zero', None),
                                ('astar', near, None), ('greedy', near, None),
                                ('weighted_astar', near, w)):
            r = search(f.grid(), start, goal, name, h, weight)
            assert r.found == (best is not None), (name, k)
            if best is None:
                continue
            found += 1
            assert r.path[0] == start and r.path[-1] == goal
            assert f.price(r.path) == pytest.approx(r.cost, abs=1e-9)   # possible, and its price
            if name in ('dijkstra', 'astar'):
                assert r.cost == pytest.approx(best, abs=1e-9), (name, k)
            assert best - 1e-9 <= r.cost
            if name == 'weighted_astar':
                assert r.cost <= w * best + 1e-9
            if name == 'bfs':
                assert len(r.path) - 1 == few
    assert found > 400   # most floors have a way


def test_dstar_lite_on_25_changing_floors():
    rnd, rounds = random.Random(803), 0
    for _ in range(25):
        f = Floor(rnd, walls=0.25)
        at, goal = f.ends(rnd)
        engine = DStarLite(f.grid(), at, goal, heuristic='octile')
        engine.compute()
        for _ in range(8):
            best = f.costs_from(at).get(goal)
            path = engine.path() if best is not None else None
            assert (engine.g_of(at) < math.inf) == (best is not None)
            if path is not None:
                assert path[0] == at and path[-1] == goal
                assert f.price(path) == pytest.approx(best, abs=1e-9)
                rounds += 1
                if len(path) > 1:
                    at = path[1]
                    engine.move_to(at)
            old = f.grid()
            for _ in range(4):   # doors open and close, prices change
                i = rnd.randrange(f.w * f.h)
                if i not in (at[0] * f.w + at[1], goal[0] * f.w + goal[1]):
                    f.wall[i], f.cost[i] = not f.wall[i], rnd.randint(0, 252)
            new = f.grid()
            engine.apply_changes(new, grid_changes(old, new)[1])
            engine.compute()
    assert rounds > 100


@pytest.mark.parametrize('route', [6, 27])
def test_the_starter_and_our_astar_differ_only_in_ties(route, monkeypatch):
    """
    What the page says under the two numbers of squares.

    Every square that only one of them checked promises exactly the best path's cost (from the
    solver above); none is dearer, and both checked every square that promises a cheaper one.
    """
    monkeypatch.setenv('COCO_WORLDS', str(REPO / 'worlds'))
    source = (REPO / 'coco_lab/coco_lab/templates/planner_astar.py').read_text()
    p = E.plan({'schema': E.SCHEMA, 'family': 'planning', 'world': 'coco_arena_v1',
                'algorithms': [{'name': 'user', 'code_sha256': exp_user.register(source)},
                               {'name': 'astar'}],
                'scenarios': {'kind': 'suite', 'id': 'arena-nav-50'}})
    checked, paths, records = [], [], []
    for run in (p['runs'][route], p['runs'][50 + route]):
        rows = []
        records.append(E.run_one(run, sink=rows.append, twice=False)['metrics'])
        checked.append({row[1:3] for row in rows if row[0] == 1})
        paths.append([row[1:3] for row in rows if row[0] == 3])
    m = E.world('coco_arena_v1').lab_map
    ip = {k: p['runs'][route]['params'][k] for k in ('inflation_radius', 'cost_scaling_factor',
                                                     'robot_radius')}
    layers, _ = COSTMAPS.get(E.world('coco_arena_v1'), InflationParams(**ip), 8, 2.0)
    f = Floor(random.Random(0), w=m.width, h=m.height)
    f.wall, f.cost = [v >= 253 for v in layers.combined], list(layers.combined)
    start, goal = paths[0][0], paths[0][-1]
    from_start, best = f.costs_from(start), records[1]['path_cost']

    def promise(cell):
        dr, dc = abs(cell[0] - goal[0]), abs(cell[1] - goal[1])
        return from_start[cell] + max(dr, dc) + (math.sqrt(2.0) - 1.0) * min(dr, dc)
    assert from_start[goal] == pytest.approx(best, abs=1e-6)
    assert records[0]['path_cost'] == pytest.approx(best, abs=1e-6)
    assert records[0]['expansions'] > records[1]['expansions']
    assert checked[0] ^ checked[1]
    assert all(abs(promise(c) - best) < 1e-9 for c in checked[0] ^ checked[1])
    cheaper = {c for c in from_start if promise(c) < best - 1e-9}
    assert cheaper <= checked[0] and cheaper <= checked[1]
