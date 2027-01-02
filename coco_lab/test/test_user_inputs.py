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
v8.0.1: every call of an algorithm gets inputs of its own.

One costmap was made per map and handed to every run, so a file that inflated it changed what the
next one planned on. These files do what a visitor's file may well do, and the run after them must
not notice.
"""

import json
from pathlib import Path

from coco_lab import api, exp_user, experiments as E
import pytest

REPO = Path(__file__).resolve().parents[2]
TEMPLATES = Path(__file__).resolve().parents[1] / 'coco_lab' / 'templates'


@pytest.fixture(autouse=True)
def _worlds(monkeypatch):
    monkeypatch.setenv('COCO_WORLDS', str(REPO / 'worlds'))


def text(name):
    return (TEMPLATES / f'{name}.py').read_text()


def plan(files, family='planning', suite='arena-nav-50', ticks=80, own=(), params=None):
    """Return the runs of the visitor's ``files`` and of COCO's ``own`` methods, one per route."""
    algos = [dict({'name': 'user', 'id': f'v{i}', 'code_sha256': exp_user.register(s)},
                  **({'params': params} if params else {})) for i, s in enumerate(files)]
    algos += [{'name': n, 'id': n} for n in own]
    p = E.plan({'schema': E.SCHEMA, 'family': family, 'world': E.suite(suite)['world'],
                'algorithms': algos, 'scenarios': {'kind': 'suite', 'id': suite},
                'limits': {'max_ticks': ticks}})
    n = len(p['scenarios'])
    return [p['runs'][i * n:(i + 1) * n] for i in range(len(algos))]


def outcome(run, **kw):
    """Return what a run came out as, without its times."""
    r = E.run_one(run, **kw)
    return r['status'], r['chain'], E.counts(r)


FLATTENS = ('def plan(costmap, start, goal, ctx):\n'
            '    costmap.data = [0] * len(costmap.data)\n'
            '    costmap.metadata.resolution = 1.0\n'
            '    costmap.metadata.size_x = 3\n'
            '    costmap.metadata.origin.position.x = 99.0\n'
            '    costmap.header.frame_id = "mine"\n'
            '    start.x = goal.y = 7.0\n'
            '    return None\n')
#: what an honest visitor does: a wider margin round everything, then their own search
INFLATES = ('def plan(costmap, start, goal, ctx):\n'
            '    w, h, was = costmap.width, costmap.height, costmap.data\n'
            '    data = list(was)\n'
            '    for i, c in enumerate(was):\n'
            '        if c >= 253:\n'
            '            for j in (i - 1, i + 1, i - w, i + w):\n'
            '                if 0 <= j < w * h:\n'
            '                    data[j] = 254\n'
            '    costmap.data = data\n'
            '    return None\n')


@pytest.mark.parametrize('spoiler', [FLATTENS, INFLATES], ids=['flattens', 'inflates'])
def test_a_changed_costmap_stays_in_its_own_run(spoiler):
    bad, starter, theta, rrt = plan([spoiler, text('planner_astar')], own=('theta_star', 'rrt'))
    before = [outcome(r[0]) for r in (starter, theta, rrt)]
    assert [b[0] for b in before] == ['found'] * 3
    assert outcome(bad[0])[0] == 'no_path'
    assert [outcome(r[0]) for r in (starter, theta, rrt)] == before


def test_a_changed_map_stays_in_its_own_call():
    spoil = ('from coco_lab.api import PoseWithCovariance\n'
             'def localise(odom, scan, map, ctx):\n'
             '    n = ctx.memory["n"] = ctx.memory.get("n", 0) + 1\n'
             '    if n <= 3:\n'
             '        print(n, len(map.data), sum(map.data), map.info.resolution,\n'
             '              map.info.origin.position.x, scan.range_max, len(scan.ranges))\n'
             '    map.data = [0]\n'
             '    map.info.resolution = 1.0\n'
             '    map.info.origin.position.x = 99.0\n'
             '    scan.ranges = ()\n'
             '    scan.range_max = 0.0\n'
             '    odom.pose.pose.position.x = 99.0\n'
             '    p = ctx.initial_pose\n'
             '    return PoseWithCovariance.of(p.x, p.y, p.theta, 0.1, 0.1, 0.1)\n')
    bad, starter, scanmatch = plan([spoil, text('localiser_particle_filter')], 'localisation',
                                   own=('ekf_scanmatch',))
    before = [outcome(r[0]) for r in (starter, scanmatch)]
    r = E.run_one(bad[0])
    said = [line.split(' ', 1)[1] for line in r['report']['console'].splitlines()[:3]]
    assert len(said) == 3 and len(set(said)) == 1, 'the second call got what the first one changed'
    assert [outcome(r[0]) for r in (starter, scanmatch)] == before


def test_a_controller_cannot_change_its_path_its_goal_or_cocos_limits():
    spoil = ('from coco_lab.api import Twist\n'
             'def control(state, scan, path, ctx):\n'
             '    n = ctx.memory["n"] = ctx.memory.get("n", 0) + 1\n'
             '    if n <= 3:\n'
             '        first = ctx.memory.setdefault("config", dict(ctx.config))\n'
             '        print(path[-1], state.goal.x, ctx.robot, ctx.config == first)\n'
             '    for p in path:\n'
             '        p.x, p.y = p.x - state.pose.x, p.y - state.pose.y\n'
             '    state.goal.x = 99.0\n'
             '    ctx.robot.max_linear = 9.0\n'
             '    ctx.robot.radius = 0.0\n'
             '    ctx.config.clear()\n'
             '    return Twist.of(5.0, 0.0)\n')
    bad, = plan([spoil], 'control', ticks=30)
    speeds = []
    r = E.run_one(bad[0], on_tick=lambda a, t: speeds.append(a.v), twice=False)
    said = [x for x in r['report']['console'].splitlines() if x[0] != '(']
    assert len(said) == 3 and len(set(said)) == 1, 'the second call got what the first one changed'
    # and the reader is told, once each, that only ctx.memory stays
    told = [x.split()[2] for x in r['report']['console'].splitlines() if x[0] == '(']
    assert sorted(told) == ['ctx.config', 'ctx.robot'] and 'ctx.memory' in r['report']['console']
    assert max(speeds) <= 0.3 + 1e-12 and r['report']['clamped'] > 0
    before = outcome(plan([text('controller_pure_pursuit')], 'control', ticks=30)[0][0])
    E.run_one(bad[0], twice=False)
    assert outcome(plan([text('controller_pure_pursuit')], 'control', ticks=30)[0][0]) == before


def test_a_list_among_the_parameters_is_not_shared_with_the_experiment():
    src = ('def plan(costmap, start, goal, ctx):\n'
           '    print(ctx.params["nogo"])\n'
           '    ctx.params["nogo"].append(1.0)\n'
           '    ctx.params["nogo"][0] = 5.0\n'
           '    return None\n')
    runs, = plan([src], params={'user.nogo': [1.0, 2.0]})
    was = json.dumps(runs[0], sort_keys=True)
    r = E.run_one(runs[0])
    assert r['report']['console'] == '[1.0, 2.0]\n' and r['deterministic'] is True
    assert json.dumps(runs[0], sort_keys=True) == was


def test_a_changed_class_ends_with_its_run():
    patch = ('from coco_lab.api import Costmap, EVENT_KINDS, Pose2D\n'
             'from collections import Counter\n'
             'Costmap.cost = lambda self, mx, my: 0\n'
             'Pose2D.far = lambda self: 1.0\n'
             'Counter.most_common = lambda self, n=None: []\n'
             'EVENT_KINDS.clear()\n'
             'def plan(costmap, start, goal, ctx):\n'
             '    print(costmap.cost(0, 0), Pose2D(1, 2).far())\n'
             '    return None\n')
    counts = ('from collections import Counter\n'
              'from coco_lab.api import Pose2D\n'
              'def plan(costmap, start, goal, ctx):\n'
              '    ctx.emit("note", text="x")\n'
              '    print(Counter("aab").most_common(1), hasattr(Pose2D(), "far"))\n'
              '    return None\n')
    bad, starter, later, theta = plan([patch, text('planner_astar'), counts], own=('theta_star',))
    before = [outcome(r[0]) for r in (starter, theta)]
    r = E.run_one(bad[0])
    assert r['report']['error'] is None and r['report']['console'] == '0 1.0\n'
    assert E.run_one(later[0])['report']['console'] == "[('a', 2)] False\n"
    assert [outcome(r[0]) for r in (starter, theta)] == before


@pytest.mark.parametrize('line', ['costmap.data[3] = 254', 'costmap.data[0] += 1'])
def test_writing_into_the_given_numbers_says_what_to_write_instead(line):
    runs, = plan([f'def plan(costmap, start, goal, ctx):\n    {line}\n    return None\n'])
    e = E.run_one(runs[0])['report']['error']
    assert e['type'] == 'TypeError' and e['line'] == 2 and 'list(costmap.data)' in e['message']


# -- COCO's own methods and starters --------------------------------------------------------------

def frozen(v):
    """Return everything reachable from an input as plain, comparable data."""
    if isinstance(v, api._Msg):
        return (type(v).__name__, tuple(frozen(getattr(v, k)) for k in v._fields()))
    if isinstance(v, dict):
        return tuple((k, frozen(v[k])) for k in sorted(v))
    if isinstance(v, (list, tuple)):
        if len(v) > 5000:   # a map: the same tuple object is the same numbers
            return id(v) if isinstance(v, tuple) else tuple(v)
        return tuple(frozen(x) for x in v)
    return repr(v)


STARTERS = [p.stem for p in sorted(TEMPLATES.glob('*.py'))
            if p.stem.split('_')[0] in ('planner', 'controller', 'localiser')]
FAMILY = {'planner': 'planning', 'controller': 'control', 'localiser': 'localisation'}


@pytest.mark.parametrize('name', STARTERS + [
    'planning:' + n for n in E.API_BUILTINS['planning']] + ['localisation:ekf_scanmatch'])
def test_our_own_methods_and_starters_never_write_to_their_inputs(name, monkeypatch):
    calls = []
    real = exp_user._call

    def watched(alg, report, ctx, *args):
        given = (args, ctx.robot, ctx.params, ctx.config, ctx.initial_pose, ctx.dt)
        was = frozen(given)
        out = real(alg, report, ctx, *args)
        assert frozen(given) == was, f'{name} changed what it was given'
        assert (ctx.robot, ctx.params, ctx.config, ctx.initial_pose) == given[1:5]
        calls.append(1)
        return out
    monkeypatch.setattr(exp_user, '_call', watched)
    if ':' in name:
        family, method = name.split(':')
        runs, = plan([], family, own=(method,), ticks=120)
    else:
        family = FAMILY[name.split('_')[0]]
        runs, = plan([text(name)], family, ticks=120)
    for run in runs[:3]:
        r = E.run_one(run, twice=False)
        assert r['status'] != 'error', r
    assert calls
