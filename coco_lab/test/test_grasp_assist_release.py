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
v8.0.1 ninth look: Grasp Assist's put-down, when it is interrupted or has no room.

R1: driving, the stick, a goal, STOP or abort during the 6 s release ("Letting go")
used to leave the object 'carried' with nothing carrying it, so it could never be
grabbed or delivered again. The release is the assist's own action, so the person
interrupts it, and COCO goes on holding the object (phase 'carry'); a second press
puts it down.

R4: a release whose put-down point is inside a wall or shelf used to leave the
object inside it for good; it is refused with a reason, and COCO keeps holding it.

No committed record passes through either path (the release always ran its 6 s,
in front of open floor): the golden traces, rounds and play links are unchanged.
"""

import json
import os

from coco_lab import arm
from coco_lab import games
from coco_lab import grasp_assist as ga
from coco_lab.arena import Arena, InputEvent
from coco_lab.grasp import WINDOW
from coco_lab.numerics import math
import pytest
import yaml

HERE = os.path.dirname(__file__)
REPO = os.path.abspath(os.path.join(HERE, '..', '..'))
with open(os.path.join(HERE, 'fixtures', 'm6f', 'grasp_scenarios.json'), encoding='utf-8') as _f:
    SCEN = json.load(_f)
BY_NAME = {s['name']: s for s in SCEN['scenarios']}
with open(os.path.join(REPO, SCEN['spec']), encoding='utf-8') as _f:
    DEPOT = yaml.safe_load(_f)
#: pick_then_release_at_the_dock: carrying obj_dock from tick ~200, the release pressed at 250
DOCK = BY_NAME['pick_then_release_at_the_dock']
PRESS = 250
RELEASE_TICKS = round(arm.script_seconds() / 0.1)
MID = (WINDOW[0] + WINDOW[1]) / 2


def _carrying():
    """Return an Arena carrying obj_dock, at the tick the scenario presses to release."""
    a = Arena(DEPOT, DOCK['seed'], hash_version=DOCK.get('hash_version', 1))
    a.pose = tuple(DOCK['pose'])
    by = {}
    for e in DOCK['inputs']:
        if e['tick'] < PRESS:
            by.setdefault(e['tick'], []).append(InputEvent(**e))
    while a.tick < PRESS:
        a.step(by.get(a.tick, ()))
    sub = a.subsystems['assist']
    assert sub.phase == 'carry' and sub.carried() == 'obj_dock'
    return a, sub


def _press(a):
    a.step([InputEvent(a.tick, 'config', choice='assist.grasp=go')])


def _run(a, n, events=()):
    for k in range(n):
        a.step(list(events) if k == 0 else ())


INTERRUPTS = {
    'stick': [{'kind': 'teleop', 'linear': 0.0, 'angular': 0.3}],
    'stick_at_rest': [{'kind': 'teleop', 'linear': 0.0, 'angular': 0.0}],
    'stop': [{'kind': 'stop'}],
    'abort': [{'kind': 'config', 'choice': 'assist.abort=1'}],
    'goal': [{'kind': 'goal', 'x': 46.5, 'y': 4.5}],
}


@pytest.mark.parametrize('how', sorted(INTERRUPTS))
def test_an_interrupted_release_goes_on_holding(how):
    a, sub = _carrying()
    _press(a)
    _run(a, 3)
    assert sub.phase == 'release'
    _run(a, 1, [InputEvent(a.tick, **e) for e in INTERRUPTS[how]])
    o = sub.objects['obj_dock']
    assert sub.phase == 'carry' and sub.target == 'obj_dock'
    assert sub.carried() == 'obj_dock' and o['status'] == 'carried'
    assert 'still holding obj_dock' in sub.reason
    # it rides with COCO wherever it goes, as any carried object
    _run(a, 15)
    x, y, th = a.pose
    assert (o['x'], o['y']) == pytest.approx((x + MID * math.cos(th), y + MID * math.sin(th)))
    assert sub.carried() == 'obj_dock'


@pytest.mark.parametrize('how', ['stick', 'stop'])
def test_after_an_interrupted_release_a_second_press_puts_it_down(how):
    a, sub = _carrying()
    _press(a)
    _run(a, 3)
    _run(a, 1, [InputEvent(a.tick, **e) for e in INTERRUPTS[how]])
    _run(a, 1, [InputEvent(a.tick, 'teleop', linear=0.0, angular=0.0)])
    _press(a)
    assert sub.phase == 'release'
    _run(a, RELEASE_TICKS + 2)
    o = sub.objects['obj_dock']
    x, y, th = a.pose
    assert sub.phase == 'idle' and sub.carried() is None and o['status'] == 'placed'
    assert (o['x'], o['y']) == pytest.approx((x + MID * math.cos(th), y + MID * math.sin(th)))
    # and Grab finds it again
    assert [r['object_id'] for r in sub.candidates(a)] == ['obj_dock']


def test_an_uninterrupted_release_is_unchanged():
    a, sub = _carrying()
    _press(a)
    _run(a, RELEASE_TICKS + 2)
    assert sub.phase == 'idle' and sub.objects['obj_dock']['status'] == 'placed'
    assert sub.reason == 'released obj_dock'


def _facing_a_wall(a):
    """Return a pose near obj_dock whose put-down point is blocked and COCO's centre is not."""
    x0, y0, _ = a.pose
    for th in ga.headings(16):
        for k in range(1, 400):
            x, y = x0 + 0.01 * k * math.cos(th), y0 + 0.01 * k * math.sin(th)
            if a.smap.clearance(x, y) < a.radius * 0.5 + 0.01:
                break
            if a.smap.is_blocked(x + MID * math.cos(th), y + MID * math.sin(th)):
                return (x, y, th)
    raise AssertionError('no wall near the dock')


def test_a_release_into_a_wall_is_refused_and_coco_keeps_holding():
    a, sub = _carrying()
    x, y, th = _facing_a_wall(a)
    _run(a, 1, [InputEvent(a.tick, 'kidnap', x=x, y=y, theta=th, has_theta=True)])
    assert a.pose == pytest.approx((x, y, th))
    _press(a)
    o = sub.objects['obj_dock']
    assert sub.phase == 'carry' and sub.carried() == 'obj_dock' and o['status'] == 'carried'
    assert 'no room to put obj_dock down' in sub.reason
    assert a.smap.is_blocked(o['x'], o['y'])      # it is still held there, not put down
    # back on open floor, the release goes through
    x1, y1, th1 = DOCK['pose']
    _run(a, 1, [InputEvent(a.tick, 'kidnap', x=x1, y=y1, theta=th1, has_theta=True)])
    _press(a)
    _run(a, RELEASE_TICKS + 2)
    assert sub.phase == 'idle' and o['status'] == 'placed'
    assert not a.smap.is_blocked(o['x'], o['y'])


def test_the_reported_round_can_still_be_finished():
    """The phone round of seed 1 (rules 5): the stick during the release, then Drop again."""
    path = games.rounds_file('coco_depot_v1', 5)
    with open(path, encoding='utf-8') as f:
        rec = json.load(f)['rounds']['phone']['1']['reference']['record']
    with open(os.path.join(REPO, 'worlds', 'coco_depot_v1.yaml'), encoding='utf-8') as f:
        spec = yaml.safe_load(f)
    a = Arena(spec, rec['seed'], hash_version=rec.get('hash_version', 1))
    rules = games._rules(rec['game'], rec['arg'], rec.get('rules', 1), rec.get('mode'),
                         rec.get('level'))
    by = {}
    for e in rec['inputs']:
        by.setdefault(e['tick'], []).append(InputEvent(**e))
    sub = None

    def step(events):
        t = a.step(events)
        if not rules.started:
            rules.start(a)
        rules.observe(a, t)
    while sub is None or sub.phase != 'release':
        step(by.get(a.tick, ()))
        sub = a.subsystems.get('assist')
    oid = sub.target
    step(())
    step(())
    step([InputEvent(a.tick, 'teleop', linear=0.0, angular=0.0)])
    assert sub.carried() == oid and rules.scorecard()['deliveries'] == 0
    step([InputEvent(a.tick, 'config', choice='assist.grasp=go')])
    for _ in range(RELEASE_TICKS + 2):
        step(())
    assert sub.objects[oid]['status'] == 'placed' and rules.scorecard()['deliveries'] == 1
