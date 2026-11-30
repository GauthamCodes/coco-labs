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
"""R6.B3: multi-robot (MODEL): MAPF reference tests, the fleet's execution, the family."""
import os
from pathlib import Path

os.environ.setdefault('COCO_WORLDS', str(Path(__file__).resolve().parents[2] / 'worlds'))

from coco_lab import experiments as ex, fleet, mapf  # noqa: E402
from coco_lab.rng import Rng  # noqa: E402
import pytest  # noqa: E402,I100


def grid(rows):
    """Build a Roadmap from ASCII rows ('.' free, '#' wall), 1 m cells, row 0 at the top."""
    h, w = len(rows), len(rows[0])

    def free(x, y):
        i, j = int(x), h - 1 - int(y)
        return 0 <= i < w and 0 <= j < h and rows[j][i] == '.'

    def clear(x0, y0, x1, y1):
        return free(x0, y0) and free(x1, y1)
    return mapf.Roadmap(w, h, 1.0, clear)


def cell(rm, x, y):
    return rm.cell_at(x + 0.5, y + 0.5)


CORRIDOR = ['#####.###',
            '.........']


def optimal_soc_two(rm, s, g):
    """
    Return the exact least sum of costs for two agents (Dijkstra over the joint states).

    A state is (a, b, a_done, b_done): a done agent rests at its goal for ever and costs
    nothing more; each step costs one per agent not done. Vertex and swap conflicts are
    forbidden, as in coco_lab.mapf. Independent of mapf's search: the reference CBS must meet.
    """
    import heapq
    start = (s[0], s[1], False, False)
    best = {start: 0}
    q = [(0, start)]
    while q:
        c, (a, b, da, db) = heapq.heappop(q)
        if c > best[(a, b, da, db)]:
            continue
        if da and db:
            return c
        for na in ([a] if da else [a] + rm.adj[a]):
            for nb in ([b] if db else [b] + rm.adj[b]):
                if na == nb or (na == b and nb == a):
                    continue
                for fa in ((True,) if da else ((False, True) if na == g[0] else (False,))):
                    for fb in ((True,) if db else ((False, True) if nb == g[1] else (False,))):
                        nc = c + (0 if da else 1) + (0 if db else 1)
                        st = (na, nb, fa, fb)
                        if nc < best.get(st, 1 << 30):
                            best[st] = nc
                            heapq.heappush(q, (nc, st))
    return None


def test_corridor_swap_needs_the_alcove():
    """
    Swap two agents' ends of a corridor with one alcove.

    Independent's plans conflict; prioritised and CBS's do not; CBS's sum of costs is the exact
    optimum (one agent ducks into the alcove and waits: 8 + 11 = 19).
    """
    rm = grid(CORRIDOR)
    s, g = [cell(rm, 0, 0), cell(rm, 8, 0)], [cell(rm, 8, 0), cell(rm, 0, 0)]
    ind = mapf.plan(rm, s, g, 'independent')
    assert ind['plan_conflicts'] > 0
    for alg in ('prioritised', 'cbs'):
        r = mapf.plan(rm, s, g, alg)
        assert r['status'] == 'found' and r['plan_conflicts'] == 0
        assert not mapf.conflicts(r['paths'])
    cbs = mapf.plan(rm, s, g, 'cbs')
    assert cbs['soc'] == optimal_soc_two(rm, s, g) == 19
    assert any(cell(rm, 5, 1) in p for p in cbs['paths'])


@pytest.mark.parametrize('seed', range(20))
def test_cbs_meets_the_exact_optimum_for_two_agents(seed):
    rm, s, g = random_instance(3 * seed)   # seed % 3 == 0: two agents
    best = optimal_soc_two(rm, s, g)
    r = mapf.plan(rm, s, g, 'cbs')
    if best is None:
        assert r['paths'] is None
    else:
        assert r['status'] == 'found' and r['soc'] == best


def test_no_alcove_no_solution():
    """No room to pass: CBS proves there is none (within its budget it reports no_solution)."""
    rm = grid(['.....'])
    r = mapf.plan(rm, [cell(rm, 0, 0), cell(rm, 4, 0)], [cell(rm, 4, 0), cell(rm, 0, 0)], 'cbs',
                  node_budget=200)
    assert r['status'] in ('no_solution', 'budget') and r['paths'] is None


def random_instance(seed):
    rng = Rng(seed)
    rows = [''.join('#' if rng.random() < 0.2 else '.' for _ in range(8)) for _ in range(8)]
    rm = grid(rows)
    cells = sorted(rm.free)
    k = 2 + seed % 3
    picks = []
    while len(picks) < 2 * k:
        c = cells[rng.randrange(len(cells))]
        if c not in picks:
            picks.append(c)
    return rm, picks[:k], picks[k:]


@pytest.mark.parametrize('seed', range(30))
def test_cbs_is_never_worse_than_prioritised_and_both_are_conflict_free(seed):
    rm, s, g = random_instance(seed)
    pr = mapf.plan(rm, s, g, 'prioritised')
    cbs = mapf.plan(rm, s, g, 'cbs')
    if cbs['status'] == 'found':
        assert not mapf.conflicts(cbs['paths'])
        assert cbs == mapf.plan(rm, s, g, 'cbs')            # deterministic
        if pr['status'] == 'found':
            assert cbs['soc'] <= pr['soc']
    if pr['status'] == 'found':
        assert not mapf.conflicts(pr['paths'])
    if pr['status'] == 'found' and cbs['status'] != 'found':
        assert cbs['status'] == 'budget'                    # never 'no_solution' when one exists


def test_paths_respect_the_roadmap():
    rm, s, g = random_instance(4)
    r = mapf.plan(rm, s, g, 'cbs')
    for p, a, b in zip(r['paths'], s, g):
        assert p[0] == a and p[-1] == b
        for u, v in zip(p, p[1:]):
            assert v == u or v in rm.adj[u]


AISLE = [{'start': [17.1, 17.1, 0.0], 'goal': [23.1, 17.1]},
         {'start': [23.1, 17.1, 3.14159], 'goal': [17.1, 17.1]}]


def test_fleet_uncoordinated_deadlocks_and_cbs_drives_through():
    """
    Swap two COCOs' ends of a rack aisle (MODEL).

    The independent plans conflict and their execution is reported as a deadlock; CBS's drives
    to completion with no contact.
    """
    w = ex.world('coco_depot_v1')
    ind = fleet.run(w, AISLE, 'independent', 1, 3000)
    assert ind['status'] == 'deadlock' and ind['metrics']['plan_conflicts'] > 0
    assert ind['metrics']['deadlocked_robots'] == 2
    cbs = fleet.run(w, AISLE, 'cbs', 1, 3000)
    assert cbs['status'] == 'succeeded'
    assert cbs['metrics']['contacts'] == 0 and cbs['metrics']['plan_conflicts'] == 0
    assert cbs['chain'] == fleet.run(w, AISLE, 'cbs', 1, 3000)['chain']


def test_frames_are_namespaced():
    assert fleet.frames(2) == ['map', 'robot_1/odom', 'robot_1/base_link', 'robot_1/laser',
                               'robot_2/odom', 'robot_2/base_link', 'robot_2/laser']


def test_multirobot_family_refuses_files_and_fidelity():
    base = {'schema': ex.SCHEMA, 'world': 'coco_depot_v1', 'family': 'multirobot', 'seed': 1,
            'scenarios': {'kind': 'inline', 'scenarios': [{'id': 'a', 'seed': 1,
                                                           'robots': AISLE}]}}
    p = ex.plan(dict(base, algorithms=[{'name': 'cbs'}]))
    assert p['runs'][0]['scenario']['robots'] == AISLE
    with pytest.raises(ex.SpecError):
        ex.plan(dict(base, algorithms=[{'name': 'user', 'code_sha256': '0' * 64}]))
    with pytest.raises(ex.SpecError):
        ex.plan(dict(base, algorithms=[{'name': 'cbs'}], fidelity={'cmd_latency': 2}))
    with pytest.raises(ex.SpecError):
        ex.plan(dict(base, algorithms=[{'name': 'cbs'}],
                     scenarios={'kind': 'inline', 'scenarios': [{'id': 'a', 'seed': 1,
                                                                 'robots': AISLE[:1]}]}))


def test_multirobot_export_has_a_row_per_run_with_its_fleet():
    """Export a fleet experiment: results.csv names every robot's start and goal."""
    spec = {'schema': ex.SCHEMA, 'world': 'coco_depot_v1', 'family': 'multirobot', 'seed': 1,
            'algorithms': [{'name': 'independent'}],
            'scenarios': {'kind': 'inline',
                          'scenarios': [{'id': 'a', 'seed': 1, 'robots': AISLE}]},
            'limits': {'max_ticks': 400}}
    p = ex.plan(spec)
    recs = ex.run_all(p)
    csv = ex.results_csv(p, recs).splitlines()
    assert len(csv) == 2 and 'starts' in csv[0]
    assert csv[1].split(',')[csv[0].split(',').index('robots')] == '2'
    files = ex.export(p, recs, {'machine': 'test'})
    assert 'summary.json' in files and 'results.csv' in files
