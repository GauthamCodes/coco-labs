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
import statistics
import sys
from pathlib import Path

import pytest

WEB = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(WEB / 'src/lesson')]
sys.dont_write_bytecode = True
import model  # noqa: E402

SPECS = {world: json.loads((WEB.parent / f'worlds/{world}.json').read_text()) for world in ('coco_depot_v1', 'coco_arena_v1')}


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


@pytest.mark.parametrize('left,right', [(-10, 10), (-10, 35)])
def test_a_coco_that_turns_is_off_by_the_same_share(left, right, monkeypatch):
    """On the spot each side rolls 60 cm: 10% of that cannot put COCO half a metre away (v8.0.1)."""
    off = []
    for seed in range(200):
        monkeypatch.setattr(model, 'SEED', seed)
        off.append(ask('wheels', left=left / 5.85, right=right / 5.85, noise=.1)['off'])
    rolled = max(abs(left), abs(right)) * 6 / 100
    assert .03 * rolled < math.sqrt(sum(d * d for d in off) / len(off)) < .15 * rolled


@pytest.mark.parametrize('percent', [1, 2, 5, 10])
def test_the_wheels_count_is_off_by_the_share_that_the_slider_says(percent, monkeypatch):
    """v8.0.1: at "10%" the counted way was off by 4%, because the slider's number went in as a variance of each step."""
    ways = []
    for seed in range(250):
        monkeypatch.setattr(model, 'SEED', seed)
        says = ask('wheels', left=5, right=5, noise=percent / 100)['says']
        ways.append(sum(math.dist(a[:2], b[:2]) * (1 if (b[0] - a[0]) * math.cos(a[2]) + (b[1] - a[1]) * math.sin(a[2]) > 0 else -1) for a, b in zip(says, says[1:])))
    true = 6 * 5 * 0.0585
    assert statistics.fmean(ways) == pytest.approx(true, rel=0.03)
    assert statistics.pstdev(ways) / true == pytest.approx(percent / 100, rel=0.15)


def test_the_tracks_on_the_floor_are_as_long_as_the_sides_have_rolled():
    side = constant('SIDE', page('Wheels'))
    assert 2 * side == pytest.approx(SPECS['coco_depot_v1']['robot']['wheel_separation'])
    got = ask('wheels', left=30 / 5.85, right=-4 / 5.85, noise=0)
    for metres, d in ((got['left'], side), (got['right'], -side)):
        track = [(x - d * math.sin(a), y + d * math.cos(a)) for x, y, a in got['truth']]
        assert sum(math.dist(a, b) for a, b in zip(track, track[1:])) == pytest.approx(abs(metres), rel=2e-3)


@pytest.mark.parametrize('kp,ki,kd', [(8, 0, 0), (3, 0, 0), (8, 2, 0.3), (0.2, 0, 5), (6, 0.5, 3)])
def test_the_weight_moves_as_the_equation_says(kp, ki, kd):
    """v8.0.1: coarse steps made it go up to 1.6 cm too far or too little. Its equation: u'' + (kd + 0.8) u' + kp u + ki (u added up) = 0, u = x - 1."""
    # its exact solution: the exponential of its matrix, for u added up, u and u' (the series for a small piece of the time, then squared up to the whole)
    def times(a, b):
        return [[sum(x * y for x, y in zip(row, column)) for column in zip(*b)] for row in a]

    def exponential(t, halves=12):
        piece = [[v * t / 2 ** halves for v in row] for row in ((0, 1, 0), (0, 0, 1), (-ki, -kp, -(kd + 0.8)))]
        term = total = [[float(i == j) for j in range(3)] for i in range(3)]
        for n in range(1, 14):
            term = [[v / n for v in row] for row in times(term, piece)]
            total = [[a + b for a, b in zip(*rows)] for rows in zip(total, term)]
        for _ in range(halves):
            total = times(total, total)
        return total
    for t, x in ask('push', kp=kp, ki=ki, kd=kd)['line'][::10]:
        assert x == pytest.approx(1 - exponential(t)[1][1], abs=1e-6)   # u is -1 at the start, and stands still


def test_the_best_place_for_one_scan_shows_about_80_percent():
    """The best there is, from every place 5 cm and every turn 5 degrees apart (docs/v8.0.1/checks/chapters.py)."""
    got = ask('laser', x=2.4, y=4.35, heading=-95, range=12, noise=0, dropout=0)
    r, a = [v if v is not None else 12.0 for v in got['true']], got['angles']
    floor = 40 - sum(w * h for _, _, w, h in model.FURNITURE)
    assert sum(0.5 * r[i] * r[i + 1] * math.sin(a[i + 1] - a[i]) for i in range(len(a) - 1)) / floor == pytest.approx(0.805, abs=0.005)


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



def test_the_reader_can_press_only_a_square_that_coco_can_drive_to():
    """V8.0.1: a free square behind the unknown is not offered, so a press never breaks the map (after (6, 8), (8, 5) was)."""
    stops = [[6, 8]]
    frames = ask('scans', stops=stops)['frames']
    assert len(frames) == 2 and [8, 5] not in frames[-1]['open']
    mapper = model._mine[0]
    assert all(mapper.way(tuple(c)) for c in frames[-1]['open'] if list(c) != list(frames[-1]['stop']))
    assert all(e in frames[-1]['open'] for e in frames[-1]['edges'])
    first = frames[0]['open']
    assert [6, 8] in first and len(ask('scans', stops=stops + [frames[-1]['open'][0]])['frames']) == 3

def test_the_search_by_hand_is_cocos_own_search():
    from coco_lab.grid import Grid
    from coco_lab.search import search

    data = DATA('hand')
    turned = lambda c: (data['rows'] - 1 - c[1], c[0])
    solid = {turned(w) for w in data['walls']}
    grid = Grid(data['columns'], data['rows'], blocked=[(r, c) in solid for r in range(data['rows']) for c in range(data['columns'])], connectivity=8)
    own = search(grid, turned(data['start']), turned(data['goal']), 'astar', 'euclidean')
    assert [turned(c) for c in data['order']] == [(r, c) for r, c, _ in own.expanded]
    assert [turned(c) for c in data['path']] == own.path and data['cost'] == pytest.approx(own.cost, abs=1e-3)
    assert data['dijkstra'] == len(search(grid, turned(data['start']), turned(data['goal']), 'dijkstra').expanded)
    for took, waiting in zip(data['order'], data['waiting']):
        sums = {(c, r): g + h for c, r, g, h in waiting}
        least = min(sums.values())
        assert sums[tuple(took)] == pytest.approx(least, abs=1e-3)   # always the smallest number, as the page says
        assert f'{least:.1f}' not in {f'{v:.1f}' for v in sums.values() if v > least + 1e-3}   # and no other square looks as good
    trap = json.loads(re.search(r'const TRAP: Cell = (\[[\d, ]+\]);', page('ByHand')).group(1))
    assert trap in data['order'] and trap not in data['path']   # A* goes in there, and finds nothing


def test_the_mud_is_the_old_puzzles_and_costs_what_it_did():
    source = page('Mud')
    levels = {lv['id']: lv for lv in json.loads((WEB / 'play/levels.json').read_text())['challenges']['beat-the-planner']['levels']}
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


def test_a_grey_move_is_as_near_as_the_page_says_and_no_free_one_is():
    """
    Measured from the moves that the page draws to the squares that it draws, and not from the 25.5 cm in the controller's settings.

    That is the distance between two squares of its 5 cm grid, so on the floor it can be a few centimetres more (v8.0.1).
    """
    says = re.search(r'less than about (\d+)&nbsp;cm from COCO’s middle', page('Follow'))
    crate, shut = ask('moves', crate=True), model.room_of([*model.UNKNOWN_ROOM, (4, 6)])
    solid = [(c * .5, r * .5) for r in range(shut.height) for c in range(shut.width) if shut.blocked[r * shut.width + c]]   # (its rows run upwards)

    def near(move):
        return min(math.hypot(max(x0 - x, 0, x - x0 - .5), max(y0 - y, 0, y - y0 - .5)) for x, y, *_ in move for x0, y0 in solid)

    grey, free = [near(m) for m in crate['touching']], [near(m) for m in crate['free']]
    assert len(grey) > 100 and len(free) > 100
    assert max(grey) < float(says[1]) / 100 < min(free)
    assert sum(d > .27 for d in grey) > 10   # (25 would be wrong for a good many of them)


def test_the_line_can_be_reached_within_the_limits_but_not_with_the_first_setting():
    limits = constant('LINE', page('Follow'))
    first = dict(zip(('kp', 'ki', 'kd'), map(float, re.search(r'\{ kp: ([\d.]+), ki: ([\d.]+), kd: ([\d.]+) \}', page('Follow')).groups())))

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
