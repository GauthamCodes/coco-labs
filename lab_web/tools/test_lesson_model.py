# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""
V9: what the chapters of Learn say about COCO's model, held to the model (src/lesson/model.py).

The numbers that stand on the pages are read from the pages' own files, so neither side can change alone. What the pages
say about recordings is in test/v9_chapters.test.ts.
"""
import json
import math
import re
import sys
from pathlib import Path

import pytest

WEB = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(WEB / 'src/lesson')]
sys.dont_write_bytecode = True
import model  # noqa: E402

SPECS = {world: json.loads((WEB / f'public/generated/arena/{world}.json').read_text()) for world in ('coco_depot_v1', 'coco_arena_v1')}


def DATA(name):
    return json.loads((WEB / f'src/lesson/data/{name}.json').read_text(encoding='utf-8'))


def page(name):
    return (WEB / f'src/lesson/{name}.tsx').read_text(encoding='utf-8')


def constant(name, source):
    """One of a page's numbers, as Python: ``export const X = { a: 1, b: [2, 3] } as const``."""
    text = re.search(rf'export const {name}[^=]*= ([\s\S]*?)(?: as const)?;\n', source).group(1)
    return json.loads(re.sub(r"([{,]\s*)(\w+):", r'\1"\2":', text))


def ask(kind, **options):
    """One request as the page sends it."""
    world = 'coco_arena_v1' if kind == 'laser' else 'coco_depot_v1'   # as src/arena/arena.worker.ts does
    return json.loads(model.run(kind, json.dumps(options), json.dumps(SPECS[world])))


def test_every_mark_to_park_on_can_be_reached_with_the_sliders():
    marks = constant('MARKS', page('Wheels'))
    assert len(marks) == 3
    for m in marks:
        got = ask('wheels', left=m['left'] / 5.85, right=m['right'] / 5.85, noise=0)   # cm/s on the floor, for wheels of 58.5 mm
        assert math.dist(got['truth'][-1][:2], m['at']) < 0.03, m


def test_without_slip_the_wheels_are_right_and_with_it_they_are_not():
    assert ask('wheels', left=4, right=3, noise=0)['off'] < 1e-9
    assert ask('wheels', left=4, right=3, noise=0.1)['off'] > 0.01


def test_the_laser_stops_at_what_stands_in_the_room():
    clear = ask('laser', x=1.2, y=2.5, heading=0, range=12, noise=0, dropout=0)
    assert not clear['blocked'] and clear['got'] == clear['true'] and all(clear['true'])
    ahead = min(range(len(clear['angles'])), key=lambda i: abs(clear['angles'][i]))
    x, y = clear['from']
    assert x + clear['true'][ahead] == pytest.approx(8, abs=0.06) or clear['true'][ahead] < 8 - x
    assert ask('laser', x=2.6, y=1.0, heading=0, range=12, noise=0, dropout=0) == {'blocked': True}
    assert None in ask('laser', x=1.2, y=2.5, heading=0, range=12, noise=0, dropout=0.5)['got']


def test_cocos_own_rule_maps_the_room_as_the_page_says():
    rule = constant('RULE', page('Mapping'))
    frames = ask('scans', stops=None)['frames']
    assert frames[-1]['done'] and not frames[-2]['done']
    assert len(frames) - 1 == rule['stops']
    assert round(0.5 * sum(max(0, len(f['way']) - 1) for f in frames)) == rule['metres']


def test_the_reader_can_do_what_the_rule_does():
    frames = ask('scans', stops=None)['frames']
    stops = [f['stop'] for f in frames[1:]]
    mine = ask('scans', stops=stops)['frames']
    assert mine[-1]['done'] and [f['map'] for f in mine] == [f['map'] for f in frames]
    assert len(ask('scans', stops=stops[:2])['frames']) == 3   # one stop taken back


def test_the_search_by_hand_is_cocos_own_search():
    from coco_lab.grid import Grid
    from coco_lab.search import search

    room = constant('ROOM', page('ByHand').replace(' as { columns: number; rows: number; start: Cell; goal: Cell; walls: Cell[] };', ';'))
    assert room == json.loads(json.dumps(model.HAND))
    picks = [room['start']]
    while not (now := ask('hand', picks=picks))['path']:
        sums = [w[2] + w[3] for w in now['waiting']]
        assert sums == sorted(sums, key=lambda s: round(s, 9))
        shown = {f'{s:.1f}' for s in sums if s > sums[0] + 1e-6}
        assert f'{sums[0]:.1f}' not in shown   # no other square looks as good as the best ones
        picks.append(now['waiting'][0][:2])
    turned = lambda c: (room['rows'] - 1 - c[1], c[0])
    solid = {turned(w) for w in room['walls']}
    grid = Grid(room['columns'], room['rows'], blocked=[(r, c) in solid for r in range(room['rows']) for c in range(room['columns'])], connectivity=8)
    own = search(grid, turned(room['start']), turned(room['goal']), 'astar', 'euclidean')
    assert now['cost'] == pytest.approx(own.cost) and len(picks) == len(own.expanded)
    assert now['path'][0] == room['start'] and now['path'][-1] == room['goal']
    trap = json.loads(re.search(r'const TRAP: Cell = (\[[\d, ]+\]);', page('ByHand')).group(1))
    assert trap in picks and trap not in now['path']   # A* goes in there, and finds nothing


def test_the_mud_is_the_old_puzzles_and_costs_what_it_did():
    source = page('Mud')
    levels = {lv['id']: lv for lv in json.loads((WEB / 'public/generated/play/levels.json').read_text())['challenges']['beat-the-planner']['levels']}
    assert set(levels) == set(model.MUD)
    for name, rows in model.MUD.items():
        assert list(rows) == levels[name]['grid']
        got = ask('mud', field=name, path=[])
        assert got['cheapest'] == pytest.approx(levels[name]['reference']['optimal_cost'])
        again = ask('mud', field=name, path=got['best'])
        assert again['cost'] == pytest.approx(got['cheapest'])
        # the page draws the same floor: boxes of mud, COCO and the ring
        text = re.search(rf"'?{name}'?: \{{ name: .*", source).group(0)
        drawn = [['.'] * 16 for _ in range(10)]
        for box, deep in re.findall(r"\{ at: (\[[\d, ]+\]), deep: '(\d)' \}", text):
            x, y, w, h = json.loads(box)
            for r in range(y, y + h):
                drawn[9 - r][x:x + w] = [deep] * w
        for mark, key in (('S', 'start'), ('G', 'goal')):
            c, r = json.loads(re.search(rf'{key}: (\[[\d, ]+\])', text).group(1))
            drawn[9 - r][c] = mark
        assert [''.join(r) for r in drawn] == list(rows)


def test_five_searches_agree_on_what_they_should():
    room = dict(goal=[14, 8], walls=[[6, r] for r in range(7)] + [[7, 6], [8, 6], [10, 3], [11, 3]])
    got = ask('paths', **room)
    assert got['dijkstra']['metres'] == pytest.approx(got['astar']['metres'])
    assert len(got['astar']['seen']) < len(got['dijkstra']['seen'])
    assert got['theta']['metres'] < got['astar']['metres']
    assert got['rrt']['path']
    shut = ask('paths', goal=[14, 8], walls=[[8, r] for r in range(10)])
    assert all(s['metres'] is None for s in shut.values())


def test_dwa_goes_round_the_crate():
    free, crate = ask('moves', crate=False), ask('moves', crate=True)
    assert free['chosen'] and crate['chosen'] and free['chosen'] != crate['chosen']
    assert len(crate['touching']) > len(free['touching'])


def test_the_line_can_be_reached_within_the_limits_but_not_with_the_first_setting():
    limits, source = constant('LINE', page('Follow')), page('Follow')
    first = {k: float(v) for k, v in re.search(r'useState\(\{ kp: ([\d.]+), ki: ([\d.]+), kd: ([\d.]+) \}\)', source).groups() and
             zip(('kp', 'ki', 'kd'), re.search(r'useState\(\{ kp: ([\d.]+), ki: ([\d.]+), kd: ([\d.]+) \}\)', source).groups())}

    def good(**s):
        got = ask('push', **s)
        return got['settled'] is not None and got['settled'] <= limits['seconds'] and 100 * got['over'] <= limits['over']
    assert not good(**first)
    assert any(good(kp=kp, ki=0, kd=kd) for kp in range(2, 21, 2) for kd in range(0, 9))


def test_the_readers_floor_has_the_shelves_the_page_draws():
    source = page('Blocked')
    columns, rows = (json.loads(v) for v in re.search(r'SHELVES = (\[[\d, ]+\])\.flatMap\(\(c\) => (\[[\d, ]+\])', source).groups())
    assert [list(s) for s in model.SHELVES] == [[c, r, 2, 7] for c in columns for r in rows]


def test_repairing_finds_as_cheap_a_path_as_starting_again():
    free = ask('repair', crate=[])
    assert free['plan'] and 'again' not in free
    middle = free['plan'][len(free['plan']) // 2]
    got = ask('repair', crate=[[middle[0] + i, middle[1] + j] for i in (0, 1) for j in (0, 1)])
    assert got['repair']['cost'] == pytest.approx(got['again']['cost'])
    assert got['repair']['seen'] and got['again']['seen']


@pytest.mark.parametrize('item,why', [('canister', []), ('plastic_bottle', ['not_magnetic']), ('paint_tin', ['too_wide']), ('low_tin', ['out_of_reach'])])
def test_what_the_arm_can_pick_up(item, why):
    got = ask('pick', item=item, offset=0, height=0)
    assert set(why) <= set(got['reasons']) and bool(got['reasons']) == bool(why)
    assert bool(got['frames']) != bool(why)
    window = constant('WINDOW', page('Grasp'))
    assert [round(1000 * got['near'], 1), round(1000 * got['far'], 1)] == [window['near'], window['far']]


def test_a_few_millimetres_decide():
    assert ask('pick', item='canister', offset=2, height=0)['frames']
    for offset in (-4, 4):
        assert ask('pick', item='canister', offset=offset, height=0)['reasons'] == ['outside_window']


@pytest.mark.parametrize('exercise,data', [('m7-failure-contact', lambda: DATA('meet')['touch']['first']), ('m9-failure-stuck', lambda: DATA('stuck')['stuck'])])
def test_the_moment_to_find_is_the_one_the_course_finds(exercise, data):
    from coco_lab import course

    assert course._truth_tick(course.exercise(exercise)) == data()
