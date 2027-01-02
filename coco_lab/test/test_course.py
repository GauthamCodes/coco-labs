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
R4 · the Learn course's grader (coco_lab.course; ADR 0015) and R4.7's grading integrity.

For every code exercise: the reference solution passes; every committed plausible wrong
solution (test/course_wrong/) fails with a message; and a file that hard-codes the public
scenarios' answers fails the hidden ones, because the hidden draw is seeded by the file itself.
"""
import json
import os
from pathlib import Path

from coco_lab import course as C
import pytest

os.environ.setdefault('COCO_WORLDS', str(Path(__file__).resolve().parents[2] / 'worlds'))

HERE = Path(__file__).parent
WRONG = sorted((HERE / 'course_wrong').glob('*.py'))
CODE = sorted(i for i, e in C.exercises().items() if e['type'] in ('code', 'benchmark'))


def _ex_of(path: Path) -> str:
    return path.stem.split('__')[0].replace('_', '-')


def test_the_exercise_file_loads_and_validates():
    ex = C.exercises()
    assert len(ex) >= 30
    for e in ex.values():
        C.validate(e)
    kinds = {t: sum(1 for e in ex.values() if e['type'] == t) for t in C.TYPES}
    assert all(kinds[t] >= 1 for t in C.TYPES), kinds
    assert sum(1 for e in ex.values() if e['type'] == 'code') >= 7


def test_every_predict_explains_every_wrong_option():
    for e in C.exercises().values():
        if e['type'] == 'predict' and 'options' in e:
            wrong = set(range(len(e['options']))) - {e['answer']}
            assert {int(k) for k in e['misconceptions']} == wrong, e['id']
            assert all(len(v) > 20 for v in e['misconceptions'].values()), e['id']


def test_a_predict_grades_its_answer_and_explains_a_wrong_one():
    e = C.exercise('p1-astar-cost')
    assert C.grade('p1-astar-cost', {'choice': e['answer']})['passed']
    g = C.grade('p1-astar-cost', {'choice': 0})
    assert not g['passed'] and g['results'][0]['message'] == e['misconceptions']['0']


#: grades that must not move when the grader is fixed (v8.0.1): an honest answer keeps its digest
PINNED = {
    'm1-heuristic': 'ae700493f29a71e20801f89c7342d28967b4984eeb807ccebf4446c3edcee374',
    'm3-nogo': 'b830b662ec1d9d8069fd014d7647abd30818a871d6f104a62d1c2259bbbd5001',
}


@pytest.mark.parametrize('ex_id', CODE)
def test_every_code_exercise_reference_passes(ex_id):
    e = C.exercise(ex_id)
    g = C.grade(ex_id, {'code': C.file_text(e['solution'])})
    assert g['passed'], [r['message'] for r in g['results'] if not r['passed']]
    assert any(r['which'] == 'hidden' for r in g['results']) or e['type'] == 'benchmark'
    if ex_id in PINNED:
        assert g['digest'] == PINNED[ex_id]


@pytest.mark.parametrize('ex_id', [i for i in CODE if i != 'm10-export'])
def test_every_starter_fails(ex_id):
    e = C.exercise(ex_id)
    assert not C.grade(ex_id, {'code': C.file_text(e['starter'])})['passed']


def test_every_code_exercise_has_three_wrong_solutions():
    by = {}
    for p in WRONG:
        by.setdefault(_ex_of(p), []).append(p.name)
    for ex_id in CODE:
        assert len(by.get(ex_id, [])) >= 3, (ex_id, by.get(ex_id))


@pytest.mark.parametrize('path', WRONG, ids=[p.stem for p in WRONG])
def test_wrong_solutions_fail_with_a_message(path):
    g = C.grade(_ex_of(path), {'code': path.read_text()})
    assert not g['passed'], path.name
    failed = [r for r in g['results'] if not r['passed']]
    assert failed and all(len(r['message']) > 10 for r in failed), failed


def test_grading_is_deterministic():
    e = C.exercise('m1-dijkstra')
    a = C.grade('m1-dijkstra', {'code': C.file_text(e['solution'])})
    b = C.grade('m1-dijkstra', {'code': C.file_text(e['solution'])})
    assert a['digest'] == b['digest']


def test_hidden_scenarios_change_with_the_file_and_public_ones_do_not():
    e = C.exercise('m1-heuristic')
    a, b = {'code': 'x = 1\n'}, {'code': 'x = 2\n'}
    assert C.scenarios(e, 'public', a) == C.scenarios(e, 'public', b)
    ha, hb = C.scenarios(e, 'hidden', a), C.scenarios(e, 'hidden', b)
    assert [s['start'] for s in ha] != [s['start'] for s in hb]
    pub = {tuple(s['start'][:2]) for s in C.scenarios(e, 'public', a)}
    assert not pub & {tuple(s['start'][:2]) for s in ha}


def test_a_slider_value_is_the_same_answer_as_an_integer_or_a_float():
    # R4.7: the browser's JSON says 3 where Python says 3.0; the grade must not differ
    assert C.answer_digest({'params': {'heuristic_weight': 3}}) == \
        C.answer_digest({'params': {'heuristic_weight': 3.0}})


def test_a_tune_exercise_keeps_one_hidden_set():
    e = C.exercise('m1-tune-weight')
    assert C.scenarios(e, 'hidden', {'params': {'heuristic_weight': 1.5}}) == \
        C.scenarios(e, 'hidden', {'params': {'heuristic_weight': 2.0}})


def _memoriser(ex_id: str) -> str:
    """Return a planner that knows the reference's paths on the PUBLIC scenarios only."""
    from coco_lab import experiments as ex
    e = C.exercise(ex_id)
    scen = C.scenarios(e, 'public', {})
    ref = C.run_set(e, C._user_algo(C.file_text(e['solution'])), scen)
    m = ex.world(e['world']).lab_map
    table = {}
    for r in ref:
        # plan() receives the start snapped to its free cell's centre: key on that
        x, y = m.cell_centre(*r['path_cells'][0])
        table[f'{x:.2f},{y:.2f}'] = [list(m.cell_centre(*c)) for c in r['path_cells']]
    return (
        'from coco_lab.api import Pose2D\n'
        f'PATHS = {json.dumps(table)}\n\n\n'
        'def plan(costmap, start, goal, ctx):\n'
        "    p = PATHS.get(f'{start.x:.2f},{start.y:.2f}')\n"
        '    if p is None:\n'
        '        return [Pose2D(start.x, start.y), Pose2D(goal.x, goal.y)]\n'
        '    return [Pose2D(x, y) for x, y in p]\n')


@pytest.mark.parametrize('ex_id', ['m1-heuristic', 'm1-dijkstra', 'm3-nogo', 'm1-bench'])
def test_hard_coding_the_public_scenarios_fails_the_hidden_ones(ex_id):
    g = C.grade(ex_id, {'code': _memoriser(ex_id)})
    if C.exercise(ex_id).get('yours'):
        # v8.0.1: only heuristic() of an m1-heuristic answer runs, so a plan() that has the
        # paths by heart is not an answer at all
        assert not g['passed'] and [r['check'] for r in g['results']] == ['load']
        assert 'heuristic()' in g['results'][0]['message']
        return
    assert not g['passed']
    hidden = [r for r in g['results'] if r['which'] == 'hidden']
    if C.exercise(ex_id)['type'] != 'benchmark':
        public = [r for r in g['results'] if r['which'] == 'public']
        assert public and all(r['passed'] for r in public
                              if r['check'] != 'sum_ratio_max'), ex_id
    assert hidden and not all(r['passed'] for r in hidden)


def test_a_guess_that_is_right_only_for_the_public_goals_fails_the_hidden_trips():
    """What the test above cannot say about m1-heuristic, whose plan() is given (v8.0.1)."""
    from coco_lab import experiments as ex
    e = C.exercise('m1-heuristic')
    lab_map = ex.world(e['world']).lab_map
    goals = []
    for r in C.run_set(e, C._user_algo(C.file_text(e['solution'])), C.scenarios(e, 'public', {})):
        row, col = r['path_cells'][-1]
        goals.append((col, lab_map.height - 1 - row))   # as the Costmap counts: rows upwards
    right = C.file_text(e['solution'])
    fitted = right.replace('def heuristic(cell, goal):\n', 'def _octile(cell, goal):\n').replace(
        'def _octile(cell, goal):\n', 'def octile(cell, goal):\n') + (
        f'\n\nPUBLIC = {goals!r}\n\n\ndef heuristic(cell, goal):\n'
        '    return octile(cell, goal) if tuple(goal) in PUBLIC else 0.0\n')
    g = C.grade('m1-heuristic', {'code': fitted})
    public = [r for r in g['results'] if r['which'] == 'public']
    hidden = [r for r in g['results'] if r['which'] == 'hidden']
    assert public and all(r['passed'] for r in public), public
    assert hidden and not all(r['passed'] for r in hidden)
    assert not g['passed']


def test_a_line_of_the_given_part_is_told_where_it_stands_in_the_answer():
    """An error inside the given loop is on a line past the end of the visitor's file (v8.0.1)."""
    e = C.exercise('m1-heuristic')
    code = C.file_text(e['solution'])
    ran = C.run_code(e, code)
    mine, all_of_it = code.splitlines(), ran.splitlines()
    push = next(i for i, t in enumerate(mine, 1) if 'heappush(heap' in t)
    late = [i for i, t in enumerate(all_of_it, 1) if 'heappush(heap' in t][-1]
    assert late > len(mine) and C.own_line(code, ran, late) == push
    assert [C.own_line(code, ran, n) for n in (None, 3, len(mine))] == [None, 3, len(mine)]
    # a file without that line, or with it twice, has no such place
    alone = code[:code.index('def plan(')]
    ran = C.run_code(e, alone)
    late = [i for i, t in enumerate(ran.splitlines(), 1) if 'heappush(heap' in t][-1]
    assert C.own_line(alone, ran, late) is None


@pytest.mark.parametrize('ex_id', ['m2-inflation', 'm4-goal', 'm6-logodds'])
def test_a_lookup_table_of_the_public_cases_fails_the_hidden_ones(ex_id):
    e = C.exercise(ex_id)
    fn = e['functions'][0]
    ref = C._load(C.file_text(e['solution']), [fn])[0]
    table = {repr(list(a)): ref(*a) for a in C._cases(e, 'public', {})}
    src = (f'TABLE = {table!r}\n\n\n'
           f'def {fn}(*args):\n'
           '    return TABLE.get(repr(list(args)), 0)\n')
    g = C.grade(ex_id, {'code': src})
    public = [r for r in g['results'] if r['which'] == 'public']
    hidden = [r for r in g['results'] if r['which'] == 'hidden']
    assert all(r['passed'] for r in public), public
    assert hidden and not any(r['passed'] for r in hidden)


def test_inflation_solution_is_coco_labs_costmap_function():
    from coco_lab.costmap import InflationParams, inflation_cost
    e = C.exercise('m2-inflation')
    f = C._load(C.file_text(e['solution']), ['inflation_cost'])[0]
    for which in ('public', 'hidden'):
        for d, r, infl, k in C._cases(e, which, {'code': which}):
            assert f(d, r, infl, k) == inflation_cost(d, InflationParams(infl, k, r))


def test_logodds_solution_is_coco_labs_grid():
    from coco_lab.occgrid import GridParams, OccupancyGrid
    e = C.exercise('m6-logodds')
    f = C._load(C.file_text(e['solution']), ['update'])[0]
    p = GridParams()
    for l0, hits in C._cases(e, 'public', {}) + C._cases(e, 'hidden', {'code': 'x'}):
        g = OccupancyGrid(1, 1, 0.1, (0.0, 0.0), p)
        g.logodds[0] = l0
        for h in hits:
            g.add(0, 0, p.l_occ if h else p.l_free)
        assert f(l0, hits) == pytest.approx(g.logodds[0], abs=1e-12)


def test_resample_reference_is_the_filters_own_low_variance_step():
    from coco_lab.localise import low_variance_resample
    from coco_lab.rng import Rng
    from coco_lab import api
    e = C.exercise('m5-resample')
    f = C._load(C.file_text(e['solution']), ['resample'])[0]
    parts, w, seed = C._cases(e, 'public', {})[1]
    u = Rng(seed).random()
    out = f(parts, w, api.Random(Rng(seed)))
    assert out == [parts[i] for i in low_variance_resample(w, u)]


def test_the_failure_exercises_have_a_true_tick_and_grade_it():
    for ex_id in ('m7-failure-contact', 'm9-failure-stuck'):
        e = C.exercise(ex_id)
        t = C._truth_tick(e)
        assert t is not None and t > 10, ex_id
        assert C.grade(ex_id, {'tick': t})['passed']
        assert not C.grade(ex_id, {'tick': t + 5 * e['checks'][0]['window']})['passed']


def test_stall_start():
    poses = [(0, 0.0, 0.0), (1, 1.0, 0.0), (2, 2.0, 0.0), (3, 2.1, 0.0), (4, 2.05, 0.1)]
    assert C.stall_start(poses) == 2


def test_a_tune_exercise_has_a_passing_setting_and_its_default_fails():
    assert not C.grade('m1-tune-weight', {'params': {}})['passed']
    assert C.grade('m1-tune-weight', {'params': {'heuristic_weight': 3.0}})['passed']
    assert not C.grade('m2-tune-clearance', {'params': {}})['passed']
    good = {'cost_weight': 5.0, 'cost_scaling_factor': 5.0}
    assert C.grade('m2-tune-clearance', {'params': good})['passed']


def test_an_export_carries_the_file():
    e = C.exercise('m10-export')
    g = C.grade('m10-export', {'code': C.file_text(e['solution'])})
    assert [r for r in g['results'] if r['check'] == 'exports'][0]['passed']


def test_a_broken_answer_is_graded_not_raised():
    g = C.grade('m1-heuristic', {'code': 'def plan(:\n'})
    assert not g['passed'] and g['results'][0]['check'] == 'load'
    g = C.grade('m2-inflation', {'code': 'import os\n'})
    assert not g['passed'] and 'os' in g['results'][0]['message']


# -- v8.0.1: the resampling page judges every right method right --------------------------------

ONE_EACH = """import bisect
def resample(particles, weights, rng):
    edges, total = [], 0.0
    for w in weights:
        total += w
        edges.append(total)
    return [particles[min(bisect.bisect_right(edges, rng.random() * total), len(edges) - 1)]
            for _ in particles]
"""
PER_STRIP = """def resample(particles, weights, rng):
    n, out, i, c = len(particles), [], 0, weights[0]
    for k in range(n):
        u = (k + rng.random()) / n
        while u >= c and i < n - 1:
            i += 1
            c += weights[i]
        out.append(particles[i])
    return out
"""
WHEEL = """def resample(particles, weights, rng):
    n, beta, out = len(particles), 0.0, []
    index = int(rng.random() * n)
    for _ in range(n):
        beta += rng.random() * 2.0 * max(weights)
        while beta > weights[index]:
            beta -= weights[index]
            index = (index + 1) % n
        out.append(particles[index])
    return out
"""
SQUARED = ONE_EACH.replace('total += w\n', 'total += w * w\n')
NOISY = ONE_EACH.replace('    return [particles', '    for p in particles:\n        p[0] += 0.01\n'
                         '    return [particles')


def judge(code, seeds):
    """Return how many of the page's sets of weights an answer passes, for each seed."""
    e = C.exercise('m5-resample')
    fn = C._load(code, e['functions'])
    from coco_lab.rng import Rng
    out = []
    for s in seeds:
        rng = Rng(s)
        cases = [C.GENERATORS['weights'](rng) for _ in range(12)]
        r = C.check_resample(e['checks'][0], None, 'hidden', fns=(fn[0], None), cases=cases)
        out.append(r[0]['passed'])
    return out


@pytest.mark.parametrize('code', [ONE_EACH, PER_STRIP, WHEEL],
                         ids=['one draw each', 'one draw per strip', 'the wheel'])
def test_a_right_resampler_passes_whatever_its_luck(code):
    assert all(judge(code, range(60)))   # until v8.0.1 every eighth try was refused


@pytest.mark.parametrize('code', [SQUARED, NOISY], ids=['squared weights', 'moved guesses'])
def test_a_wrong_resampler_is_refused(code):
    assert not any(judge(code, range(40)))   # until v8.0.1 these passed


def test_an_answer_that_changes_its_arguments_spoils_only_its_own():
    e = C.exercise('m6-logodds')
    # right, but it empties the list it was given
    code = ('def update(l, hits):\n    while hits:\n'
            '        l = max(-4.0, min(4.0, l + (0.85 if hits.pop(0) else -0.4)))\n    return l\n')
    user = C._load(code, e['functions'])[0]
    ref = C._load(C.file_text(e['solution']), e['functions'])[0]
    cases = C._cases(e, 'public', {})
    was = json.dumps(cases)
    c = e['checks'][0]
    assert C.check_function_cases(c, None, 'public', fns=(user, ref), cases=cases)[0]['passed']
    assert json.dumps(cases) == was


@pytest.mark.parametrize('answer', ['x3', 'x18', 'x68'])
def test_every_closed_zone_can_be_driven_round(answer):
    """
    A trip must be possible: here the zone once closed every way, so nothing could pass.

    Three of 360 hidden trips were like that until v8.0.1, and with them one grading in forty
    refused a right answer (docs/v8.0.1/data/exercises.txt).
    """
    e = C.exercise('m3-nogo')
    trips = C.scenarios(e, 'hidden', {'code': answer})
    runs = C.run_set(e, C._user_algo(C.file_text(e['solution'])), trips)
    assert [r['status'] for r in runs] == ['found'] * 3


def test_the_trips_that_were_possible_stay_the_same():
    e = C.exercise('m3-nogo')
    zones = [t['zone'] for t in C.scenarios(e, 'public')]
    assert zones == [[10.775, 2.975, 11.975, 4.175], [8.625, -0.825, 9.825, 0.375]]
    zones = [t['zone'] for t in C.scenarios(e, 'hidden', {'code': 'x0'})]
    assert zones == [[2.775, 3.425, 3.975, 4.625], [4.775, -4.725, 5.975, -3.525],
                     [4.775, -4.475, 5.975, -3.275]]
    # only the impossible one is another trip now
    zones = [t['zone'] for t in C.scenarios(e, 'hidden', {'code': 'x3'})]
    assert [10.775, 7.775, 11.975, 8.975] not in zones
    assert zones[:2] == [[10.775, -4.675, 11.975, -3.475], [-0.175, 0.675, 1.025, 1.875]]


def test_a_path_that_jumps_over_the_zone_is_inside_it():
    """
    The cells between two waypoints count, as they do for walls (v8.0.1).

    Until v8.0.1 only the waypoints were tested, so a path that left out the ones in the zone
    passed (test/course_wrong/m3_nogo__skips_the_zone.py).
    """
    from coco_lab import experiments
    e = C.exercise('m3-nogo')
    m = experiments.world(e['world']).lab_map
    r0, c0 = m.cell_at(5.0, 0.0)
    x, y = m.cell_centre(r0, c0 + 5)
    zone = [x - 0.01, y - 0.01, x + 0.01, y + 0.01]
    c = {'kind': 'zone_avoid'}
    run = {'scenario': 'x1', 'success': True, 'status': 'found', '_world': e['world']}
    jump = dict(run, path_cells=[[r0, c0], [r0, c0 + 10]])
    walk = dict(run, path_cells=[[r0, c0 + k] for k in range(11)])
    round_it = dict(run, path_cells=[[r0, c0 + k] for k in range(5)] + [[r0 + 1, c0 + 5]]
                    + [[r0, c0 + k] for k in range(6, 11)])
    scen = [{'id': 'x1', 'zone': zone}]
    for path, inside in ((jump, 1), (walk, 1), (round_it, 0)):
        got = C.check_zone_avoid(c, {'user': [path]}, 'public', scen=scen)[0]
        assert (got['measured'], got['passed']) == (inside, not inside)


def test_only_the_heuristic_of_a_heuristic_answer_runs():
    """
    m1-heuristic counts the expansions of the given loop, not those a file reports (v8.0.1).

    The file's own plan() is replaced by the starter's, so emitting every second expansion
    (test/course_wrong/m1_heuristic__half_the_expansions.py) no longer halves the count.
    """
    e = C.exercise('m1-heuristic')
    assert e['yours'] == ['heuristic']
    code = (HERE / 'course_wrong' / 'm1_heuristic__half_the_expansions.py').read_text()
    run = C.run_code(e, code)
    assert run.startswith(code.rstrip('\n'))
    starter_plan = C.file_text(e['starter']).split('def plan(', 1)[1]
    assert run.endswith('def plan(' + starter_plan)
    assert 'len(done) % 2' not in run.split(code.rstrip('\n'), 1)[1]
    # one function from the answer, everything else from the starter: the solution is unchanged
    sol = C.file_text(e['solution'])
    assert C._load(C.run_code(e, sol), ['heuristic'])[0]((0, 0), (3, 4)) == \
        C._load(sol, ['heuristic'])[0]((0, 0), (3, 4))
    # an exercise without "yours" runs the file as written
    assert C.run_code(C.exercise('m3-nogo'), 'x = 1\n') == 'x = 1\n'


def test_a_heuristic_answer_without_a_heuristic_is_told_so():
    g = C.grade('m1-heuristic', {'code': 'def plan(c, s, g, ctx):\n    return None\n'})
    assert not g['passed']
    assert g['results'][0]['check'] == 'load' and 'heuristic()' in g['results'][0]['message']


def test_the_contact_hints_point_at_the_contact_not_the_clearance():
    """clearance_m is to the map's walls only; it never drops at this run's contact (v8.0.1)."""
    e = C.exercise('m7-failure-contact')
    t = C.inspect('m7-failure-contact')
    col = {k: i for i, k in enumerate(t['columns'])}
    first = next(r for r in t['series'] if r[col['contact']])
    assert first[col['tick']] == C._truth_tick(e) and first[col['v']] == 0.0
    assert first[col['clearance_m']] > 3.0   # nothing on the map is near
    h1, h2, _ = e['hints']
    assert 'contact' in h1 and 'clearance' not in h2.lower()
    assert 'contact' in h2 or 'speed' in h2
