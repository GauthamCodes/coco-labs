# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""
v8.0.1: what "Test your own method" draws is what its table says (sandbox_glue.py in CPython).

The picture's scale ends at the number of squares that were checked. COCO's own methods behind the
algorithm API told of every square on two channels, so the picture said twice what the table said.
"""
import importlib.util
import json
from pathlib import Path

import pytest

REPO = Path(__file__).resolve().parents[2]
STARTER = REPO / 'coco_lab/coco_lab/templates/planner_astar.py'


def _glue():
    spec = importlib.util.spec_from_file_location('studio_test_glue', REPO / 'lab_web/src/studio/sandbox_glue.py')
    glue = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(glue)
    said = []
    glue.set_post(lambda text: said.append(json.loads(text)))
    glue.register_worlds(json.dumps({'coco_arena_v1': (REPO / 'worlds/coco_arena_v1.json').read_text()}))
    return glue, said


def _run(algorithms, code, index):
    glue, said = _glue()
    spec = {'schema': 'coco.experiment.v1', 'family': 'planning', 'world': 'coco_arena_v1', 'algorithms': algorithms,
            'scenarios': {'kind': 'suite', 'id': 'arena-nav-50'}, 'limits': {'max_ticks': 3000}}
    rec = json.loads(glue.run(json.dumps({'id': 1, 'op': 'scenario', 'spec': spec, 'code': code, 'indices': [index]})))
    drawn = {}
    for m in said:
        if m['k'] == 'chunk':
            for kind, events in m['events'].items():
                drawn.setdefault(kind, []).extend(events)
    return rec, drawn


@pytest.mark.parametrize('name', ['bfs', 'astar', 'dstar_lite', 'theta_star', 'rrt', 'rrt_star', 'prm', 'hybrid_astar'])
def test_the_picture_has_every_square_once(name):
    rec, drawn = _run([{'name': name}], [], 6)
    assert rec['status'] == 'found'
    assert len(drawn.get('expand', [])) == (rec['metrics']['expansions'] or 0)
    assert len(drawn.get('push', [])) == (rec['metrics']['pushes'] or 0)
    assert rec['draw']['events'] == sum(len(v) for v in drawn.values()) and rec['draw']['path_cells']


@pytest.mark.parametrize('name,index,own', [('astar', 0, True), ('rrt_star', 0, True), ('theta_star', 0, True), ('user', 0, False)])
def test_the_visitors_limit_is_for_the_visitors_code(name, index, own, monkeypatch):
    """COCO's own RRT* was stopped after 30 s, and its column said "a call to your algorithm"."""
    from coco_lab import exp_user
    glue, said = _glue()
    source = STARTER.read_text()
    algorithms = [{'name': name, **({'id': 'yours', 'api': 1, 'code_sha256': exp_user.register(source)} if name == 'user' else {})}]
    spec = {'schema': 'coco.experiment.v1', 'family': 'planning', 'world': 'coco_arena_v1', 'algorithms': algorithms,
            'scenarios': {'kind': 'suite', 'id': 'arena-nav-50'}, 'limits': {'max_ticks': 3000}}
    run = glue.experiments.plan(spec)['runs'][index]
    if own:   # COCO's own RRT* takes a while: what is asked is only whose clock runs
        monkeypatch.setattr(glue.experiments, 'run_one', lambda d, **seen: {})
    glue._run_one(run)
    clock = [m['own'] for m in said if m['k'] == 'beat']
    # the model's own work before, between and after the visitor's: loading the file, calling it and reading what it gives back, twice
    assert clock == ([True] if own else [True] + [False, True] * 6)


def test_a_visitors_file_has_every_square_once_beside_ours():
    from coco_lab import exp_user
    source = STARTER.read_text()
    algorithms = [{'name': 'user', 'id': 'yours', 'api': 1, 'code_sha256': exp_user.register(source)}, {'name': 'theta_star'}]
    for index in (0, 50):   # the visitor's run, then ours on the same route
        rec, drawn = _run(algorithms, [source], index)
        assert rec['status'] == 'found' and len(drawn['expand']) == rec['metrics']['expansions']


def _trip(code):
    """One public trip of "Your own guess for A*", as "Run it" on its page asks for it."""
    from coco_lab import course
    glue, _ = _glue()
    e = course.exercise('m1-heuristic')
    trip = course.scenarios(e, 'public', {})[0]
    return json.loads(glue.run(json.dumps({'id': 1, 'op': 'trip', 'exercise': e['id'], 'trip': trip, 'code': [code]})))


def test_run_it_and_test_it_run_the_same_file():
    """Of "Your own guess for A*" only heuristic() runs (coco_lab.course.run_code): in the test since v8.0.1's seventh look, and on "Run it" not."""
    from coco_lab import course
    right = course.file_text(course.exercise('m1-heuristic')['solution'])
    broken = right[:right.index('def plan(')] + 'def plan(costmap, start, goal, ctx):\n    return None\n'
    want = _trip(right)
    got = _trip(broken)
    assert (want['status'], got['status']) == ('found', 'found')
    assert got['metrics'] == dict(want['metrics'], compute_ms=got['metrics'].get('compute_ms'))
    # reporting every second square shows all of them
    half = (Path(course.__file__).resolve().parents[1] / 'test/course_wrong/m1_heuristic__half_the_expansions.py').read_text()
    assert _trip(half)['metrics']['expansions'] == _trip(course.file_text(course.exercise('m1-heuristic')['starter']))['metrics']['expansions']


def test_an_error_in_the_given_loop_names_the_readers_own_line():
    from coco_lab import course
    right = course.file_text(course.exercise('m1-heuristic')['solution'])
    nothing = right.replace('def heuristic(cell, goal):\n', 'def heuristic(cell, goal):\n    return None\n')
    error = _trip(nothing)['report']['error']
    assert error['type'] == 'TypeError' and 'heuristic(' in nothing.splitlines()[error['line'] - 1]
    # its own function without the loop: there is no line to name
    alone = nothing[:nothing.index('def plan(')]
    assert _trip(alone)['report']['error']['line'] is None
