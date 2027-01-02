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
"""R5.5: the world editor's live check (coco_lab.level_check) on levels built from scratch."""
import copy
from pathlib import Path

from coco_lab.level_check import check
from coco_lab.sketch import WAYPOINT_TOL
import pytest
import yaml

REPO = Path(__file__).resolve().parents[2]
DEPOT = yaml.safe_load((REPO / 'worlds/coco_depot_v1.yaml').read_text(encoding='utf-8'))


def small(extra=(), start=(2.0, 2.0)):
    """Make a 10 x 8 m room, as the editor makes one: four walls, a start, the Depot's robot."""
    kit = [
        {
            'id': 'w_s',
            'kind': 'wall',
            'from': [0, 0],
            'to': [10, 0],
            'thickness': 0.15,
            'height': 2.0,
        },
        {
            'id': 'w_n',
            'kind': 'wall',
            'from': [0, 8],
            'to': [10, 8],
            'thickness': 0.15,
            'height': 2.0,
        },
        {
            'id': 'w_w',
            'kind': 'wall',
            'from': [0, 0],
            'to': [0, 8],
            'thickness': 0.15,
            'height': 2.0,
        },
        {
            'id': 'w_e',
            'kind': 'wall',
            'from': [10, 0],
            'to': [10, 8],
            'thickness': 0.15,
            'height': 2.0,
        },
    ]
    return {
        'spec_version': 'coco.world_spec.v3',
        'id': 'editor_test',
        'title': 'Editor test',
        'frame': 'world',
        'world_to_map': [0.0, 0.0],
        'bounds': {'x_min': 0.0, 'x_max': 10.0, 'y_min': 0.0, 'y_max': 8.0},
        'robot': copy.deepcopy(DEPOT['robot']),
        'start': {'x': start[0], 'y': start[1], 'theta': 0.0},
        'arena': {'resolution': 0.1, 'margin': 0.5, 'dt': 0.1, 'unknown': 'blocked'},
        'kit': kit + list(extra),
    }


def test_an_open_room_reaches_its_goals():
    r = check(small(), [[8, 6], [5, 4]])
    assert r['ok'], r['errors']
    assert r['start']['fits']
    assert [g['reachable'] for g in r['goals']] == [True, True]
    assert 6.0 < r['goals'][0]['path_m'] < 9.0  # ~ the straight line (7.2 m), on 8-connected cells
    # the lowered spec it returns is accepted by the reader as it is (the derived keys equal the
    # kit's)
    assert check(r['spec'], [[8, 6]])['ok'] and r['spec']['boxes']


def test_a_sealed_room_makes_a_goal_unreachable():
    inner = [
        {
            'id': 'c_s',
            'kind': 'wall',
            'from': [6, 4],
            'to': [10, 4],
            'thickness': 0.15,
            'height': 2.0,
        },
        {
            'id': 'c_w',
            'kind': 'wall',
            'from': [6, 4],
            'to': [6, 8],
            'thickness': 0.15,
            'height': 2.0,
        },
    ]
    r = check(small(inner), [[8, 6]])
    assert not r['ok'] and not r['goals'][0]['reachable']
    assert any('not reachable' in e for e in r['errors'])
    # a door wide enough for COCO opens it
    door = {'id': 'd', 'kind': 'door', 'wall': 'c_w', 'at': 2.0, 'width': 1.2}
    assert check(small(inner + [door]), [[8, 6]])['ok']


def test_coco_must_fit_at_its_start():
    box = {'id': 'b', 'kind': 'bench', 'center': [2.0, 2.0], 'size': [1.0, 1.0], 'height': 0.8}
    r = check(small([box]), [[8, 6]])
    assert not r['ok'] and not r['start']['fits']
    assert any('does not fit at the start' in e for e in r['errors'])


def test_the_validators_refusals_come_through_in_its_words():
    bad = small()
    bad['kit'].append(
        {
            'id': 'w_s',
            'kind': 'wall',
            'from': [1, 1],
            'to': [2, 1],
            'thickness': 0.15,
            'height': 2.0,
        }
    )
    r = check(bad, [[8, 6]])
    assert not r['ok'] and r['errors'] and r['goals'] == []
    off = check(small(), [[30, 30]])
    assert not off['ok'] and 'outside the map' in off['errors'][0]


BOX = {'id': 'b', 'kind': 'box', 'center': [6.0, 5.0], 'size': [1.0, 1.0], 'height': 1.0}


@pytest.mark.parametrize('goal,why', [
    ((6.0, 5.0), 'inside'),    # in the middle of the box
    ((6.0, 8.0), 'inside'),    # on the outer wall
    ((5.4, 5.0), 'inside')])   # beside the box, where COCO's body has no room
def test_a_goal_inside_something_is_no_goal(goal, why):
    """COCO drove against the box and got stuck, after the page had said that it can get there."""
    r = check(small([BOX]), [goal, (3.0, 3.0)])
    assert not r['ok'] and [g['reachable'] for g in r['goals']] == [False, True]
    assert len(r['errors']) == 1
    assert r['errors'][0].startswith('goal 1 (') and why in r['errors'][0]
    assert r['goals'][0]['snapped_m'] > WAYPOINT_TOL


def test_a_goal_one_square_from_room_is_reached_where_it_is():
    """A square is 10 cm, and COCO has arrived within 12 cm of its goal."""
    r = check(small([BOX]), [(5.32, 5.0)])
    assert r['goals'][0]['snapped_m'] <= WAYPOINT_TOL and r['ok']


# -- v8.0.1: levels as the world editor writes them (lab_web/src/editor/model.ts, toSpec) ---

TRIM = 1e-6  # model.ts TRIM: each drawn piece a millionth of a metre smaller at its edges
RACK = {'size': [3.0, 1.1], 'height': 2.2}  # model.ts DEFAULTS


def editor(pieces, start=(1.5, 1.5), w=12.0, h=9.0):
    """
    Make the World Spec model.ts toSpec(level, depot, {trim: true}) writes for these pieces.

    Pieces as the editor keeps them: ``('wall', id, from, to)``, ``('door', id, wall, at, width)``,
    ``('rack', id, center)``, ``('box', id, center, size)``. Its walls here have no door flush with
    an end (model.ts trimmable), so every wall is trimmed.
    """
    def wall(i, a, b):
        return {'id': i, 'kind': 'wall', 'from': list(a), 'to': list(b), 'thickness': 0.15,
                'height': 2.0}

    kit = [wall('outer_s', [0, 0], [w, 0]), wall('outer_n', [0, h], [w, h]),
           wall('outer_w', [0, 0], [0, h]), wall('outer_e', [w, 0], [w, h])]
    for p in pieces:
        if p[0] == 'wall':
            a, b = list(p[2]), list(p[3])
            k = 0 if a[1] == b[1] else 1
            sign = 1.0 if b[k] > a[k] else -1.0
            a[k] += sign * TRIM
            b[k] -= sign * TRIM
            kit.append(wall(p[1], a, b))
        elif p[0] == 'door':
            kit.append({'id': p[1], 'kind': 'door', 'wall': p[2], 'at': p[3] - TRIM,
                        'width': p[4] + 2 * TRIM})
        elif p[0] == 'rack':
            kit.append({'id': p[1], 'kind': 'rack', 'center': list(p[2]),
                        'size': [v - 2 * TRIM for v in RACK['size']], 'height': RACK['height'],
                        'shelves': [0.3, 1.0, 1.7], 'aisle': 1.2, 'aisles': ['+y']})
        else:
            kit.append({'id': p[1], 'kind': 'box', 'center': list(p[2]),
                        'size': [v - 2 * TRIM for v in p[3]], 'height': 1.0})
    s = small(start=start)
    s.update(id='editor_test', bounds={'x_min': 0.0, 'x_max': w, 'y_min': 0.0, 'y_max': h},
             kit=kit)
    return s


def test_a_goal_inside_something_or_too_close_to_it_is_refused():
    """A goal in a box, on the outer wall or beside a wall is no goal COCO can reach (v8.0.1)."""
    box = ('box', 'box_1', (6.0, 1.5), (1.0, 1.0))
    r = check(editor([box]), [[6.0, 1.5], [6.0, 9.0], [11.9, 4.5], [10.5, 4.5]])
    assert not r['ok']
    for k, g in enumerate(r['goals'][:3]):
        assert not g['reachable'] and g['path_m'] is None and g['snapped_m'] > 0.12, g
        assert any(e.startswith(f'goal {k + 1} ') and 'lies inside or too close to something' in e
                   for e in r['errors']), r['errors']
    assert r['goals'][3] == {'goal': [10.5, 4.5], 'reachable': True,
                             'path_m': r['goals'][3]['path_m'], 'snapped_m': 0.0}
    assert len(r['errors']) == 3


def test_the_editors_drawings_have_their_goals_on_free_floor():
    """The four drawings one can start from (lab_web/src/editor/templates.ts): every goal free."""
    drawings = {
        'Corridor': ([('wall', 'wall_1', (0.5, 3), (11.5, 3)),
                      ('wall', 'wall_2', (0.5, 6), (11.5, 6))], (1.5, 4.5), [[10.5, 4.5]]),
        'Warehouse aisle': ([('rack', f'rack_{k + 1}', c)
                             for k, c in enumerate([(3, 2.5), (8, 2.5), (3, 6.5), (8, 6.5)])],
                            (1.5, 4.5), [[10.5, 4.5]]),
        'Maze': ([('wall', 'wall_1', (4, 0.5), (4, 6.5)), ('wall', 'wall_2', (8, 2.5), (8, 8.5))],
                 (1.5, 1.5), [[10.5, 7.5]]),
    }
    for name, (pieces, start, goals) in drawings.items():
        r = check(editor(pieces, start), goals)
        assert r['ok'], (name, r['errors'])
        assert [g['snapped_m'] for g in r['goals']] == [0.0], name


def test_a_half_metre_gap_is_wide_enough_wherever_it_is():
    """
    A 0.5 m gap in a wall across the floor passes at every place (v8.0.1).

    Without the editor's trim, the reader's rasteriser filled one more 0.1 m row where a wall's end
    lies exactly between two squares, as floating point fell: 10 of the first 32 were refused.
    """
    for x in (3.0, 6.5):
        for k in range(1, 17):
            y0 = k * 0.5
            pieces = [('wall', 'wall_1', (x, 0), (x, y0)),
                      ('wall', 'wall_2', (x, y0 + 0.5), (x, 9))]
            r = check(editor(pieces), [[10.5, 4.5]])
            assert r['ok'], (x, y0, r['errors'])
    # and along x, with a door in one of the walls: the reader takes the wider door as it is
    for k in range(1, 22):
        x0 = k * 0.5
        pieces = [('wall', 'wall_1', (0, 4.5), (x0, 4.5)),
                  ('wall', 'wall_2', (x0 + 0.5, 4.5), (12, 4.5))]
        if x0 >= 3:
            pieces.append(('door', 'door_3', 'wall_1', 1.5, 1.2))
        r = check(editor(pieces), [[6.0, 7.5]])
        assert r['ok'], (x0, r['errors'])
