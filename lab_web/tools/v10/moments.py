# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""
V10: the moments that the site's pictures show, from COCO's own model: the same coco_lab that drives in the browser.

Each one is a drive of its own: a world, COCO set down somewhere, a goal if it has one, and the time that has gone by. Out comes what the model then
holds: its scan, people and forklifts, the path its planner found, and for the chapters their subject (moment by moment below). tools/v10/scene_pictures.mjs
runs it and takes the pictures; nothing in them is drawn that is not in here.

    python3 lab_web/tools/v10/moments.py OUTDIR [NAME ...]      -> OUTDIR/NAME.json
"""
from dataclasses import replace
import json
import math
import sys
from pathlib import Path

from coco_config import robot
from coco_lab import arena, control, costmap, course, dstarlite, experiments, fleet, games, grasp, grasp_assist, localise, regionsearch, replan
from coco_lab import loc_arena, map_arena, move_arena  # noqa: F401  (each adds its part to the Arena)
from coco_lab import worldspec_v3 as v3

sys.path.insert(0, str(Path(__file__).resolve().parent))
from places import KIDNAP, moment, REPO  # noqa: E402
import search_floor  # noqa: E402


def world(name='coco_depot_v1', **kw):
    return arena.Arena(json.loads((REPO / 'worlds' / f'{name}.json').read_text()), 1, hash_version=3, **kw)


def drive(name, at, seconds=0.05, goal=None, planner=None):
    """COCO stands at ``at`` until ``seconds`` have gone by; then its planner finds a path to ``goal``."""
    a = world(name)
    n = max(1, round(seconds / a.dt))
    first = [{**KIDNAP, 'x': at[0], 'y': at[1], 'theta': at[2]}, *(games.setup_inputs('fetch_rush', 1, 1, yielding=True) if 'depot' in name else [])]
    if planner:
        first.append({'tick': 0, 'kind': 'planner', 'choice': planner})
    for k in range(n):
        t = a.step([arena.InputEvent(**e) for e in first] if k == 0 else [])
    out = moment(a, t)
    if goal:
        t = a.step([arena.InputEvent(tick=n, kind='goal', x=goal[0], y=goal[1])])
        for _ in range(40):
            if t.plans:
                break
            t = a.step([])
        out['plan'] = [[round(v, 3) for v in p] for p in a.waypoints]
    return out


def with_objects(name, m):
    """What lies there to be carried, as the browser model lists it."""
    spec = json.loads((REPO / 'worlds' / f'{name}.json').read_text())
    return {**m, 'objects': v3.objects(spec)}


# -- the chapters of Learn: each shows its own subject as data in the world ------------------------------------------------------------------------------


def start(name, at, *config, goal=None):
    """An Arena with COCO set down at ``at``, its people and forklifts, and the first inputs of ``config`` ('localise.filter=mcl' ...)."""
    a = world(name)
    first = [{**KIDNAP, 'x': at[0], 'y': at[1], 'theta': at[2]}, *(games.setup_inputs('fetch_rush', 1, 1, yielding=True) if 'depot' in name else [])]
    first += [{'tick': 0, 'kind': 'config', 'choice': c} for c in config]
    if goal:
        first.append({'tick': 0, 'kind': 'goal', 'x': goal[0], 'y': goal[1]})
    return a, a.step([arena.InputEvent(**e) for e in first])


def wheels():
    """1 Steering without a steering wheel: where the wheels on each side rolled, and how fast (0 to 0.4 m/s)."""
    a, t = start('coco_depot_v1', (28.0, 16.95, 0.12))
    legs = [(14, 0.28, 0.0), (22, 0.24, 0.9), (30, 0.24, -1.0), (8, 0.22, 0.6)]
    half, sides = robot.WHEEL_SEPARATION / 2, ([], [])
    for n, v, w in legs:
        for _ in range(n):
            t = a.step([arena.InputEvent(tick=a.tick, kind='teleop', linear=v, angular=w)])
            x, y, th = t.pose
            for side, sign in zip(sides, (1, -1)):
                side.append(((x - sign * half * math.sin(th), y + sign * half * math.cos(th)), t.v - sign * half * t.w))
    return {**moment(a, t), 'scale': [0, 0.4], 'data': {'lines': [{'at': [[round(q, 4) for q in p] for p, _ in side], 'values': [round(v / 0.4, 3) for _, v in side], 'wide': robot.WHEEL_WIDTH} for side in sides]}}


def guesses(at, seconds, updates=2, about=(0.5, 0.5, 0.26), many=400):
    """4 Where am I?: the guesses of COCO's own particle filter and what its laser makes of each, just before the unlikely ones are dropped.
    COCO was told roughly where it is: to half a metre and 15 degrees, as Nav2 takes a place that somebody points to on the map. (0: the least likely of them, 1: the most)"""
    kept, update = [], localise.MCL.update

    def watched(self, odom, z):
        out = update(self, odom, z)
        kept.append(out['particles'])
        return out
    localise.MCL.update = watched
    try:
        a, t = start('coco_depot_v1', at)
        for _ in range(round(seconds / a.dt)):
            t = a.step([])
        a.subsystems.get('localise') or a.step([arena.InputEvent(tick=a.tick, kind='config', choice='localise.filter=off')])
        a.subsystems['localise'].mcl_params = localise.MCLParams(particles=many, init_sigma=about)
        t = a.step([arena.InputEvent(tick=a.tick, kind='config', choice='localise.filter=mcl')])
        for _ in range(60):
            if len(kept) >= updates:
                break
            t = a.step([arena.InputEvent(tick=a.tick, kind='teleop', linear=0.28, angular=0.0)])
    finally:
        localise.MCL.update = update
    guess, weight = kept[-1]
    least, most = min(weight), max(weight)
    print('weights', len(weight), 'least', round(least / most, 3), 'of the most, updates', len(kept))
    return {**moment(a, t), 'scale': [round(least / most, 3), 1], 'guesses': many, 'data': {'arrows': {'long': 0.15, 'of': [[*(round(v, 3) for v in p), round((w - least) / (most - least), 3)] for p, w in zip(guess, weight)]}}}


def cost(at=(27.6, 17.3, 2.95), goal=(24.0, 17.3), area=(22.0, 14.2, 32.2, 21.2)):
    """6 Keeping away from walls: what each square costs (0 to 252, Nav2's formula), 5 cm wide, and the way the planner finds."""
    a, t = start('coco_depot_v1', at)
    m, params = a.lab_map, costmap.InflationParams()
    walls = [m.at((r, c)) == arena.OCCUPIED for r in range(m.height) for c in range(m.width)]
    layers, squares = costmap.build_layers(m.width, m.height, m.resolution, walls, params=params), []
    for i, v in enumerate(layers.combined):
        x, y = m.cell_centre(i // m.width, i % m.width)
        if v and v < costmap.LETHAL and area[0] < x < area[2] and area[1] < y < area[3]:
            squares.append([round(x, 3), round(y, 3), round(v / 252, 3)])
    print(len(squares), 'squares that cost something')
    t = a.step([arena.InputEvent(tick=a.tick, kind='goal', x=goal[0], y=goal[1])])
    t = a.step([])
    return {**moment(a, t), 'scale': [0, 252], 'data': {'squares': {'size': m.resolution, 'of': squares}, 'lines': [{'at': [[round(v, 3) for v in p] for p in a.waypoints], 'colour': '#ffffff', 'wide': 0.05}]}}


def follow():
    """7 Following a path: the ways ahead that COCO's sampling controller (MPPI) tried in one moment, by how good it found them, and the one it took."""
    kept, compute = [], control.MPPI.compute

    def watched(self, *args, **kw):
        kept.append(compute(self, *args, **kw))
        return kept[-1]
    control.MPPI.compute = watched
    try:
        a, t = start('coco_depot_v1', (24.9, 8.6, 0.35), 'move.controller=mppi', goal=(29.3, 10.9))
        engine = a.subsystems['move'].engine
        engine.params = replace(engine.params, emit=engine.params.batch_size)      # to be told of all of them, not of 24 (what it does stays the same)
        for _ in range(14):
            t = a.step([])
    finally:
        control.MPPI.compute = compute
    c = kept[-1]
    costs = sorted(k.cost for k in c.candidates if k.valid)
    lo, hi = costs[0], costs[int(0.95 * (len(costs) - 1))]
    print('ways', len(c.candidates), 'of', c.n_candidates, 'cost', round(costs[0], 1), 'to', round(costs[-1], 1), 'steps', len(c.candidates[0].traj))
    lines = [{'at': [[round(v, 4) for v in p] for p in k.traj], 'value': round(max(0.0, 1 - (k.cost - lo) / (hi - lo)), 3), 'wide': 0.011, 'z': 0.02 + 0.0001 * i, 'opacity': 0.9} for i, k in enumerate(sorted(c.candidates[:-1], key=lambda k: -k.cost)) if k.valid]
    lines.append({'at': [[round(v, 4) for v in p] for p in c.candidates[-1].traj], 'colour': '#ffffff', 'wide': 0.028, 'z': 0.04})
    return {**moment(a, t), 'scale': [round(hi, 2), round(lo, 2)], 'plan': [[round(v, 3) for v in p] for p in a.waypoints], 'data': {'lines': lines}}


def mapping():
    """3 Drawing a map while driving: what COCO's own mapping knows of the hall after a drive: from surely free (0) to surely a wall (1); nothing where it has not looked."""
    a, t = start('coco_depot_v1', (17.0, 17.3, 0.0), 'map.algorithm=occupancy', goal=(40.0, 8.0))
    for k in range(1300):
        t = a.step([])
        if t.arrived:
            break
    mapper, squares = a.subsystems['map'], []
    g, known = mapper.grid, mapper.grid.to_u8()
    for i, v in enumerate(known):
        if v <= 100:
            x, y = mapper.like.cell_centre(i // g.width, i % g.width)
            squares.append([round(x, 2), round(y, 2), round(v / 100, 2)])
    print('after', round(t.t_world, 1), 's', len(squares), 'squares known of', len(known), 'at', [round(v, 1) for v in t.pose])
    return {**moment(a, t), 'scale': [0, 100], 'data': {'squares': {'size': g.resolution, 'of': squares}}}


def blocked(at=(29.8, 17.3, math.pi), goal=(17.0, 17.3), pallet=((25.9, 16.3), (27.1, 17.6))):
    """8 When the way is blocked: a pallet across the aisle. The way that was planned, the squares that D* Lite looked at again, in their order, and the new way."""
    a, t = start('coco_depot_v1', at)
    m, known = a.plan_map, [a.plan_map.at((r, c)) == arena.OCCUPIED for r in range(a.plan_map.height) for c in range(a.plan_map.width)]
    grow, truth = a.spec['robot']['radius'], list(known)
    for r in range(m.height):
        for c in range(m.width):
            x, y = m.cell_centre(r, c)
            if math.hypot(max(pallet[0][0] - x, 0, x - pallet[1][0]), max(pallet[0][1] - y, 0, y - pallet[1][1])) < grow:
                truth[r * m.width + c] = True
    w = replan.ReplanWorld(m.width, m.height, known, truth, tuple(m.cell_at(*at[:2])), tuple(m.cell_at(*goal)), sense_radius=25.0)
    got = replan.run_replan(w)
    last = max(k for k, r in enumerate(got.rounds) if r.dstar_expansions)      # the repair that found the way round it
    c, order = got.trace.columns, {}
    for kind, row, col, rnd in zip(c['kind'], c['row'], c['col'], c['round']):
        if kind in (dstarlite.EXPAND, dstarlite.RAISE) and 1 <= rnd <= last:
            order.setdefault((row, col), len(order))
    print(got.status, [(r.step, r.dstar_expansions, r.astar_expansions, round(r.cost, 1)) for r in got.rounds][:4], len(order), 'squares looked at again')
    line = [[round(v, 3) for v in m.cell_centre(*p[:2])] for p in got.walk[:got.rounds[last].step + 1]] + [[round(v, 3) for v in m.cell_centre(*p[:2])] for p in got.rounds[last].path]
    old = [[round(v, 3) for v in m.cell_centre(*p[:2])] for p in got.rounds[0].path]
    # (the pallet as one that is carried about: wood, and cartons on it)
    (x0, y0), (x1, y1) = pallet
    props = [['wood', [x0, y0, 0], [x1, y1, 0.144]], ['carton', [x0 + 0.04, y0 + 0.04, 0.144], [x1 - 0.5, y1 - 0.05, 0.95]], ['carton', [x1 - 0.48, y0 + 0.05, 0.144], [x1 - 0.04, y1 - 0.4, 0.7]]]
    return {**moment(a, t), 'scale': [1, len(order)], 'props': props, 'data': {'squares': {'size': m.resolution, 'of': [[*(round(v, 3) for v in m.cell_centre(*cell)), round(k / len(order), 3)] for cell, k in order.items()]},
                                                      'lines': [{'at': old, 'colour': '#ffffff', 'wide': 0.03, 'z': 0.008, 'opacity': 0.45}, {'at': line, 'colour': '#ff7a1a', 'wide': 0.07, 'z': 0.012}]}}


def search():
    """5 Two ways to find a path: every square Dijkstra checked, by how far it is from the start (0 to 32 m), and the path. The record that Home runs."""
    meta, planes = search_floor.record()
    (w, h), size, (x0, y0) = meta['squares'], meta['size_m'], meta['first_square_m']
    dy = meta['row_step_m'] if 'row_step_m' in meta else -size
    far, last = meta['far_m'], meta['far_m'][-1]
    squares = [[round(x0 + (i % w) * size, 3), round(y0 + (i // w) * dy, 3), round(far[v - 1] / last, 3)] for i, v in enumerate(planes[w * h:]) if v]
    a, t = start('coco_depot_v1', (*meta['start_m'], math.pi))
    print(len(squares), 'squares, first at', meta['first_square_m'])
    return {**moment(a, t), 'scale': [0, last], 'data': {'squares': {'size': size, 'of': squares}, 'lines': [{'at': meta['dijkstra']['path'], 'colour': '#ffffff', 'wide': 0.22, 'z': 0.03}]}}


def moving(at=(24.6, 8.9, 1.62), seconds=83.4, ahead=4.0, every=0.5):
    """9 Things that move: where the forklift and the people will be during the next seconds, from now (red) to four seconds on (blue)."""
    a, t = start('coco_depot_v1', at)
    for _ in range(round(seconds / a.dt)):
        t = a.step([])
    now, acts = moment(a, t), a.subsystems['actors']
    seen = {act['id']: [] for act in acts.actors}
    for k in range(round(ahead / a.dt) + 1):
        if k % round(every / a.dt) == 0:
            for act, p in zip(acts.actors, acts.poses()):
                seen[act['id']].append((k * a.dt / ahead, p))
        t = a.step([])
    lines = []
    for act in acts.actors:
        size = act['footprint']
        for part, (x, y, th) in reversed(seen[act['id']]):
            c, s, (l, w) = math.cos(th), math.sin(th), (size[0] / 2, size[1] / 2)
            lines.append({'at': [[round(x + c * u - s * v, 3), round(y + s * u + c * v, 3)] for u, v in ((l, w), (-l, w), (-l, -w), (l, -w), (l, w))], 'value': round(1 - part, 3), 'wide': 0.035, 'z': 0.012})
    a, t = start('coco_depot_v1', at)
    a.step([arena.InputEvent(tick=a.tick, kind='goal', x=24.2, y=17.3)])
    a.step([])
    return {**now, 'scale': [ahead, 0], 'plan': [[round(v, 3) for v in p] for p in a.waypoints], 'data': {'lines': lines}}


def bays(at=(26.4, 8.6, 1.6), seconds=24.0, prior=(0.1, 0.2, 0.3, 0.4), sees=0.9, spots=((17.9, 14.1), (21.4, 14.1), (27.0, 14.1), (30.3, 14.1))):
    """10 Where to look first: four places, how likely the rod is at each (0 to 0.4), and the order that finds it soonest, with the planner's own ways between them."""
    a, t = start('coco_depot_v1', at)
    for _ in range(round(seconds / a.dt)):
        t = a.step([])
    ways, names = {}, [f'p{k}' for k in range(4)]
    for k, (name, xy) in enumerate([('start', at[:2]), *zip(names, spots)]):
        for other, to in zip(names, spots):
            if other != name:
                b, _ = start('coco_depot_v1', (*xy, 0.0))
                b.step([arena.InputEvent(tick=b.tick, kind='goal', x=to[0], y=to[1])])
                b.step([])
                ways[name, other] = [list(xy)] + [list(p) for p in b.waypoints]
    long = {k: sum(math.dist(p, q) for p, q in zip(w, w[1:])) for k, w in ways.items()}
    regions = tuple(regionsearch.Region(n, n, xy, (xy[0] - 0.8, xy[0] + 0.8, xy[1] - 0.5, xy[1] + 0.5), (*xy, 1.57), xy, 4.9) for n, xy in zip(names, spots))
    problem = regionsearch.SearchProblem(regions, 'start', at[:2], {f: {g: long[f, g] for g in names if g != f} for f in ('start', *names)}, (sees,) * 4, prior)
    order = regionsearch.optimal_order(problem, prior, 'start', range(4))
    print('order', order, {k: round(v, 1) for k, v in long.items() if k[0] == 'start'})
    legs = [[[round(v, 3) for v in p] for p in ways[f, g]] for f, g in zip(['start', *(names[i] for i in order)], [names[i] for i in order])]
    return {**moment(a, t), 'scale': [0, 0.4], 'order': order, 'prior': prior, 'data': {'boxes': [{'min': [x - 0.8, y - 0.5, 0.0], 'max': [x + 0.8, y + 0.5, round(4 * p, 3)], 'value': round(p / 0.4, 3), 'opacity': 0.55} for (x, y), p in zip(spots, prior)],
                                     'lines': [{'at': leg, 'colour': '#ff7a1a', 'wide': 0.07, 'z': 0.014} for leg in legs]}}


def picking(at=(24.6, 9.0, 0.4)):
    """11 Picking things up: where the can has to stand for the gripper to get it (the gate of COCO's software), and how far off every other place is (0 to 20 mm)."""
    a, t = start('coco_depot_v1', at)
    x, y, th = t.pose
    near, far = grasp.WINDOW
    c, s, squares, mm = math.cos(th), math.sin(th), [], 0.002
    for i in range(-22, 23):
        for j in range(-22, 23):
            u, v = (near + far) / 2 + i * mm, j * mm
            off = math.hypot(max(near - u, 0.0, u - far), max(abs(v) - grasp.MAX_LATERAL, 0.0))
            if off <= 0.02:      # the can stands 6 cm further on, so that this place can be seen
                squares.append([round(x + c * u - s * v, 5), round(y + s * u + c * v, 5), round(1 - off / 0.02, 3)])
    u = (near + far) / 2
    # the arm as its own script has it when the magnet takes hold
    thing = {**next(o for o in a.spec['catalog'] if o['id'] == 'canister'), 'z': 0.0, 'support': 'floor'}
    script, k = grasp_assist.pick_script(u, grasp_assist.band_height(thing, 0)), 0
    while grasp_assist.script_at(script, k / 10)['ee_z'] > grasp_assist.band_height(thing, 0) + 1e-6:      # down, and still open
        k += 1
    arm = {n: v for n, v in grasp_assist.script_at(script, k / 10).items() if n in ('joint1', 'joint2', 'finger_left', 'finger_right')}
    can = {'id': 'can', 'shape': 'cylinder', 'diameter': thing['diameter'], 'height': thing['height'], 'colour': 'blue', 'x': round(x + c * (u + 0.06), 5), 'y': round(y + s * (u + 0.06), 5)}
    return {**moment(a, t), 'scale': [20, 0], 'arm': arm, 'objects': [can], 'data': {'squares': {'size': mm, 'gap': 0.12, 'z': 0.002, 'turn': th, 'of': squares}}}


def aisle():
    """12 Two robots, one aisle: each planned alone. The colour of a plan is when the robot will be there (0 to its last second): where both have the same colour, they meet."""
    from coco_lab.exp_scenarios import World

    w = World(json.loads((REPO / 'worlds' / 'coco_depot_v1.json').read_text()))
    f = fleet.Fleet(w, [{'start': [17.1, 17.1, 0.0], 'goal': [23.1, 17.1]}, {'start': [23.1, 17.1, math.pi], 'goal': [17.1, 17.1]}], 'independent', 23)
    while not f.deadlocked() and f.ticks < 2000:
        f.step()
    (x, y, th), other = f.poses()
    a, t = start('coco_depot_v1', (x, y, th))
    lines = []
    for i, p in enumerate(f.plan['paths']):
        side = 0.09 if i else -0.09      # (both run down the same line; side by side they can be told apart)
        lines.append({'at': [[round(v + (side if k else 0), 3) for k, v in enumerate(f.rm.centre(c))] for c in p], 'values': [round(k / (len(p) - 1), 3) for k in range(len(p))], 'wide': 0.1})
    print('they stand at', [round(v, 2) for v in (x, y, *other)], 'after', f.ticks, 'ticks; plan', len(f.plan['paths'][0]), 'steps')
    return {**moment(a, t), 'scale': [1, len(f.plan['paths'][0]) - 1], 'data': {'lines': lines, 'robots': [[round(v, 4) for v in other]]}}


def stuck():
    """13 Finding out what went wrong: a drive that ends standing still, its way coloured by time from the first second to the last (the course's m9-failure-stuck)."""
    e, rows, kept = course.exercise('m9-failure-stuck'), [], {}

    def tick(a, t):
        rows.append(t.pose)
        kept['way'] = kept.get('way') or [[round(v, 3) for v in p] for p in a.waypoints]
        kept['now'] = moment(a, t)
    experiments.run_one(experiments.plan(course._spec(e, [e['run']], [e['scenario']]))['runs'][0], on_tick=tick, twice=False)
    n = len(rows)
    print('stands at', [round(v, 2) for v in rows[-1]], 'after', n, 'ticks; began at', [round(v, 2) for v in rows[0]])
    return {**kept['now'], 'scale': [0, round(n * 0.1, 1)], 'data': {'lines': [{'at': [[round(v, 3) for v in rows[0][:2]], *kept['way']], 'colour': '#ffffff', 'wide': 0.03, 'z': 0.008, 'opacity': 0.55}, {'at': [[round(p[0], 4), round(p[1], 4)] for p in rows], 'values': [round(k / (n - 1), 3) for k in range(n)], 'wide': 0.1, 'z': 0.014}],
                                     # where it began, where its controller first looked past the corner, and where it stands at the end
                                     'rings': [{'at': [round(v, 4) for v in rows[k][:2]], 'r': r, 'wide': 0.045, 'value': round(k / (n - 1), 3)} for k, r in ((0, 0.16), (93, 0.16), (n - 1, 0.3))]}}


MOMENTS = {
    'search': search, 'moving': moving, 'bays': bays, 'picking': picking, 'aisle': aisle, 'stuck': stuck,
    'wheels': wheels, 'cost': cost, 'follow': follow, 'mapping': mapping, 'blocked': blocked,
    'book': lambda: guesses((25.2, 9.0, 2.2), 36.0), 'guesses': lambda: guesses((27.2, 17.3, 3.1), 2.0),
    'laser': lambda: drive('coco_depot_v1', (29.0, 17.2, 0.0), 1.9),
    # the Drive page: COCO at the crossing in front of the racks, a forklift passing; and at the foot of a ramp
    'depot': lambda: drive('coco_depot_v1', (25.0, 8.4, 1.75), 36.0, goal=(24.2, 17.3)),
    'proving': lambda: drive('coco_arena_v1', (1.5, 2.0, 0.0)),
    # Fetch a coloured rod: COCO in front of the four of them
    'rods': lambda: with_objects(games.FETCH_COLOUR_LEVEL, drive(games.FETCH_COLOUR_LEVEL, (21.55, 7.25, 1.35), 24.0)),
}

if __name__ == '__main__':
    out, said = Path(sys.argv[1]), Path(__file__).with_name('moments.json')
    out.mkdir(parents=True, exist_ok=True)
    for name in sys.argv[2:] or MOMENTS:
        m = MOMENTS[name]()
        if 'scale' in m:      # what the pages say about it is held to this (test/v10_learn.test.ts)
            known = json.loads(said.read_text()) if said.exists() else {}
            said.write_text(json.dumps({**known, name: {k: m[k] for k in ('scale', 'guesses', 'order', 'prior') if k in m}}, indent=1, sort_keys=True) + '\n')
        (out / f'{name}.json').write_text(json.dumps(m, separators=(',', ':')) + '\n')
        print(name, m['pose'], sum(r is not None for r in m['ranges']), 'hits', len(m.get('plan', [])), 'points of the path')
