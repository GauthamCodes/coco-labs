#!/usr/bin/env python3
# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""
V9: what the chapters of Learn play back (src/lesson/data/*.json), taken from the recordings and runs in this repository.

    python tools/v9/make_chapters.py [NAME ...]      in lab_web/, with coco_lab on PYTHONPATH and the site's data generated

Nothing is worked out that the recording does not have, except where a function says so. Numbers are packed as 16-bit
columns of differences from one row to the next (src/lesson/data.ts undoes it). test/v9_chapters.test.ts holds every file
to the recording it was made from.
"""
import base64
import gzip
import json
from pathlib import Path
import sys

import numpy as np

WEB = Path(__file__).resolve().parents[2]
GENERATED, OUT = WEB / 'public/generated', WEB / 'src/lesson/data'
TYPES = {'u8': np.uint8, 'i32': np.int32, 'f64': np.float64, 'f32': np.float32}


def bundle(path):
    """A recording as the site ships it: its manifest and its arrays by name."""
    folder = GENERATED / path
    manifest, raw = json.loads((folder / 'manifest.json').read_text()), gzip.decompress((folder / 'arrays.bin.gz').read_bytes())
    return manifest, {a['name']: np.frombuffer(raw, TYPES[a['dtype']], count=a['byte_length'] // np.dtype(TYPES[a['dtype']]).itemsize, offset=a['offset']) for a in manifest['arrays']}


def pack(rows, unit):
    """Rows of numbers in steps of `unit`, as text. A number that is not finite is written as the largest one."""
    rows = np.asarray(rows, float)
    rows = rows.reshape(len(rows), -1)
    whole = np.where(np.isfinite(rows), np.round(np.nan_to_num(rows, posinf=0, neginf=0) / unit), 32767).astype(np.int64)
    assert np.abs(whole).max() <= 32767, 'too large for 16 bits'
    steps = np.diff(whole, axis=0, prepend=0).astype(np.int64) & 0xffff
    flat = steps.T.reshape(-1)   # one column after another: neighbours are alike
    data = np.concatenate([(flat & 255).astype(np.uint8), (flat >> 8).astype(np.uint8)]).tobytes()
    return {'rows': rows.shape[0], 'columns': rows.shape[1], 'unit': unit, 'data': base64.b64encode(gzip.compress(data, 9, mtime=0)).decode()}


def write(name, value):
    OUT.mkdir(parents=True, exist_ok=True)
    text = json.dumps(value, separators=(',', ':'), ensure_ascii=False) + '\n'
    (OUT / f'{name}.json').write_text(text)
    print(f'{name}.json: {len(text) / 1000:.0f} kB')


def rounded(rows, places=3):
    return [[round(float(v), places) for v in row] for row in rows]


def arena():
    """What stands in COCO's arena, seen from above, in the map's frame: [left, bottom, width, height]."""
    spec = json.loads((GENERATED / 'arena/coco_arena_v1.json').read_text())
    dx, dy = spec['world_to_map']
    boxes = [[b['center'][0] + dx - b['size'][0] / 2, b['center'][1] + dy - b['size'][1] / 2, *b['size'][:2]] for b in spec['boxes']]
    r = spec['ramps']
    ramps = [[r['foot_x'] + dx, y + dy - r['width'] / 2, r['run'] + r['platform_length'], r['width']] for y in r['centres_y']]
    write('arena', {'boxes': rounded(boxes), 'ramps': rounded(ramps)})


def mapping():
    """One drive through the arena in Gazebo (docs/labs/LAB3_MAP.md): its scans, where COCO was, and where the wheels and the matching of scans put it."""
    manifest, a = bundle('map/s1_tour')
    lidar, updates = manifest['world']['lidar'], a['world.updates']
    poses = {'truth': [a[f'world.gt_{k}'][updates] for k in ('x', 'y', 'yaw')],
             **{name: [a[f'run.{run}.col.est_{k}'] for k in ('x', 'y', 'yaw')] for name, run in (('wheels', 'odometry'), ('matched', 'pose_graph'))}}
    ranges = a['world.ranges'].reshape(len(updates), -1).copy()
    ranges[ranges >= lidar['range_max']] = np.inf
    time = a['world.t'][updates]
    write('mapping', {'from': 'map/s1_tour', 'lidar': {k: lidar[k] for k in ('angle_min', 'angle_max', 'mount')},
                      'time': pack(time - time[0], 0.1), 'ranges': pack(ranges, 0.01),
                      **{name: {'place': pack(np.stack(p[:2], 1), 0.01), 'heading': pack(np.unwrap(p[2]), 0.002)} for name, p in poses.items()}})


def boxes_of(manifest, occupied):
    """The filled squares of a map as a few rectangles in metres: [left, bottom, width, height]."""
    m, geo = manifest['map'], manifest['map']['geo']
    left = occupied.reshape(m['height'], m['width']) == 1
    out, res, (ox, oy) = [], geo['resolution'], geo['origin']
    left = left.copy()
    for r in range(m['height']):
        for c in range(m['width']):
            if not left[r, c]:
                continue
            w = 1
            while c + w < m['width'] and left[r, c + w]:
                w += 1
            h = 1
            while r + h < m['height'] and left[r + h, c:c + w].all():
                h += 1
            left[r:r + h, c:c + w] = False
            out.append([ox + c * res, oy + (m['height'] - r - h) * res, w * res, h * res])
    return rounded(out)


def cloud(a, run):
    """A run's guesses at every update, and how well each fits, the best being 1. Their order means nothing, so they are sorted to pack well: by strips of half a metre."""
    offsets, x, y, w = (a[f'run.{run}.particles.{k}'] for k in ('offset', 'x', 'y', 'w'))
    n = int(np.diff(offsets).max())
    assert (np.diff(offsets) == n).all()
    x, y, w = x.reshape(-1, n), y.reshape(-1, n), w.reshape(-1, n)
    order = np.lexsort((y, np.round(2 * x)), axis=1)
    return {k: pack(np.take_along_axis(v, order, 1).T, unit) for k, v, unit in (('x', x, 0.05), ('y', y, 0.05), ('fits', w / w.max(1, keepdims=True), 0.1))}


def where():
    """COCO is carried away after 40 seconds: the same drive for a filter with its own guesses only, for one that adds random ones, and for a Kalman filter. And one scan in a room with two corners that look the same."""
    manifest, a = bundle('loc/loc_kidnap')
    at = a['world.updates']
    pose = lambda prefix, rows: {'place': pack(np.stack([a[prefix + 'x'][rows], a[prefix + 'y'][rows]], 1), 0.01), 'heading': pack(np.unwrap(a[prefix + 'yaw'][rows]), 0.002)}
    every = slice(None)
    runs = {name: {**pose(f'run.{run}.est_', every), 'off': pack(a[f'run.{run}.err_xy'], 0.01)} for name, run in (('own', 'mcl_coco'), ('random', 'mcl'), ('kalman', 'ekf'))}
    for name, run in (('own', 'mcl_coco'), ('random', 'mcl')):
        runs[name]['guesses'] = cloud(a, run)
    runs['kalman']['spread'] = pack(np.stack([a[f'run.ekf.cov_{k}'] for k in ('xx', 'xy', 'yy')], 1), 0.0005)
    scenario = manifest['scenario']
    twins, b = bundle('loc/loc_twins')
    k = 0
    lidar = twins['scenario']['lidar']
    ranges = b['world.ranges'].reshape(len(b['world.updates']), -1)[k]
    row = b['world.updates'][k]
    angles = np.linspace(lidar['angle_min'], lidar['angle_max'], len(ranges))
    x, y, yaw = lidar['mount']
    ok = np.isfinite(ranges)
    dots = [[x + r * np.cos(yaw + t), y + r * np.sin(yaw + t)] for r, t in zip(ranges[ok], angles[ok])]
    write('where', {'from': 'loc/loc_kidnap', 'boxes': boxes_of(manifest, a['map.occupancy']), 'time': pack(a['world.t'][at], 0.1), 'carried': int(np.searchsorted(at, manifest['world']['kidnap_row'])), 'at': scenario['kidnap']['t'],
                    'truth': pose('world.gt_', at), 'runs': runs,
                    'twins': {'from': 'loc/loc_twins', 'boxes': boxes_of(twins, b['map.occupancy']), 'dots': rounded(dots), 'pose': [round(float(b[f'world.gt_{c}'][row]), 3) for c in ('x', 'y', 'yaw')],
                              'ended': round(float(b['run.mcl.err_xy'][-1]), 2), 'seconds': round(float(b['world.t'][b['world.updates'][-1]]), 1)}})


#: a step from one square to the next, as one digit: clockwise from north
STEPS = [(-1, 0), (-1, 1), (0, 1), (1, 1), (1, 0), (1, -1), (0, -1), (-1, -1)]
STEEP, WEIGHT = (1, 2, 3, 5, 7, 10, 14, 20), (0, 0.5, 1, 2, 3, 5, 8, 12, 20)


def _edge(setting):
    """The exercise's three trips with one soft edge: [length, closest, mean distance, squares checked, first square, steps] each."""
    from coco_lab import experiments

    steep, weight = setting
    exercise = json.loads((GENERATED / 'course.json').read_text())['exercises']['m2-tune-clearance']
    plan = experiments.plan({'schema': 'coco.experiment.v1', 'title': 'lesson', 'world': exercise['world'], 'family': 'planning', 'seed': 1,
                             'algorithms': [{'name': 'astar', 'params': {'cost_scaling_factor': steep, 'cost_weight': weight, **exercise['fixed_params']}}],
                             'scenarios': {'kind': 'inline', 'scenarios': exercise['public_scenarios']}})
    width, trips = experiments.world(exercise['world']).lab_map.width, []
    for run in plan['runs']:
        events = []
        m = experiments.run_one(run, sink=events.append, twice=False)['metrics']
        path = [(r[1], r[2]) for r in events if r[0] == 3]   # coco_lab.trace's kind for the path
        trips.append([round(m['path_length_m'], 3), round(m['min_clearance_m'], 3), round(m['mean_clearance_m'], 4), m['expansions'], path[0][0] * width + path[0][1],
                      ''.join(str(STEPS.index((b[0] - a[0], b[1] - a[1]))) for a, b in zip(path, path[1:]))])
    return trips


def hand():
    """Chapter 5, "Be A* yourself": COCO's own A* in a small room with a dead end, one square after another, with the squares that wait before each."""
    from coco_lab.grid import Grid
    from coco_lab.search import search, search_events
    from coco_lab.trace import EXPAND, PUSH, RELAX

    wide, high, start, goal, walls = 9, 6, (1, 2), (7, 3), ((3, 1), (3, 3), (4, 1), (4, 2), (4, 3))   # small, so that numbers fit into its squares on a phone
    turned = lambda cell: (high - 1 - cell[1], cell[0])
    solid = {turned(w) for w in walls}
    grid = Grid(wide, high, blocked=[(r, c) in solid for r in range(high) for c in range(wide)], connectivity=8)
    waiting, order, before = {}, [], []
    for kind, r, c, _, g, h, *_ in search_events(grid, turned(start), turned(goal), 'astar', 'euclidean'):
        if kind in (PUSH, RELAX):
            waiting[r, c] = g, h
        elif kind == EXPAND:
            before.append([[q[1], high - 1 - q[0], round(v[0], 4), round(v[1], 4)] for q, v in sorted(waiting.items())])
            order.append([c, high - 1 - r])
            del waiting[r, c]
    found = search(grid, turned(start), turned(goal), 'astar', 'euclidean')
    write('hand', {'columns': wide, 'rows': high, 'start': start, 'goal': goal, 'walls': walls, 'order': order, 'waiting': before, 'left': [[c, high - 1 - r] for r, c in waiting],
                   'path': [[c, high - 1 - r] for r, c in found.path], 'cost': round(found.cost, 4),
                   'dijkstra': len(search(grid, turned(start), turned(goal), 'dijkstra').expanded), 'floor': wide * high - len(solid)})


def walls():
    """COCO's model plans the exercise's three trips with every soft edge that the two sliders can set."""
    from multiprocessing import Pool

    from coco_lab import experiments
    from coco_lab.sketch import edt

    floor = experiments.world('coco_depot_v1').lab_map
    far = np.asarray(edt([bool(v) for v in floor.occupancy], floor.width, floor.height)) * floor.resolution
    near = np.minimum(np.round(far / 0.01), 125).astype(np.uint8)   # in cm; only the edge matters, and it ends at one metre
    with Pool(5) as pool:
        runs = pool.map(_edge, [(k, w) for k in STEEP for w in WEIGHT])
    n = len(WEIGHT)
    write('walls', {'width': floor.width, 'height': floor.height, 'resolution': floor.resolution, 'steep': STEEP, 'weight': WEIGHT,
                    'near': base64.b64encode(gzip.compress(near.tobytes(), 9, mtime=0)).decode(), 'runs': [runs[i * n:(i + 1) * n] for i in range(len(STEEP))]})


AHEAD = (0.2, 0.3, 0.45, 0.6, 0.8, 1.0, 1.15, 1.3, 1.6, 2.0)


def _aim(ahead):
    """The course's own pure pursuit (exercise m4-lookahead) on its second route, with one look-ahead distance."""
    from coco_lab import course, experiments

    exercise = json.loads((GENERATED / 'course.json').read_text())['exercises']['m4-lookahead']
    code = exercise['starter_code'].replace('LOOKAHEAD = 2.0', f'LOOKAHEAD = {ahead}')
    assert ahead == 2.0 or code != exercise['starter_code']
    run = experiments.plan(course._spec(course.exercise('m4-lookahead'), [course._user_algo(code)], [exercise['public_scenarios'][1]]))['runs'][0]
    rows, aims, ways = [], {}, []

    def tick(a, t):
        rows.append([*t.pose])
        ways[:] = [list(p) for p in a.waypoints] if not ways else ways

    def event(kind, data, *_):
        if kind == 'lookahead':
            aims[len(rows)] = [data['x'], data['y']]
    record = experiments.run_one(run, on_tick=tick, on_event=event, twice=False)
    m, last = record['metrics'], None
    for i, row in enumerate(rows):
        last = aims.get(i, last)
        row += last or row[:2]
    return {'ahead': ahead, 'arrived': record['status'] == 'succeeded', 'status': record['status'], 'seconds': round(len(rows) / 10, 1), 'closest': round(m['min_clearance_m'], 3), 'rows': rows, 'way': ways}


def follow():
    """Pure pursuit in the model with ten look-ahead distances; and fifteen drives round one wall, recorded in Gazebo (docs/labs/LAB5_MOVE.md)."""
    from multiprocessing import Pool

    with Pool(5) as pool:
        aims = pool.map(_aim, AHEAD)
    way = [list(aims[0]['rows'][0][:2])] + aims[0]['way']   # from where COCO starts
    for a in aims:
        rows = np.asarray(a.pop('rows'))[::2]
        a.pop('way')
        rows[:, 2] = np.unwrap(rows[:, 2])
        a.update(place=pack(rows[:, [0, 1]], 0.005), heading=pack(rows[:, 2], 0.002), aim=pack(rows[:, 3:], 0.01))
    manifest, a = bundle('move/drive/static_room')
    drives = []
    for run in manifest['runs']:
        rows = a[f"run.{run['id']}.gt"].reshape(-1, 4)
        start, stop = run['window']
        keep = rows[(rows[:, 0] >= start) & (rows[:, 0] <= stop)][::10]
        drives.append({'by': run['controller'], 'arrived': run['outcome'] == 'succeeded', 'seconds': round(stop - start, 1), 'place': pack(keep[:, 1:3], 0.005), 'heading': pack(np.unwrap(keep[:, 3]), 0.002)})
    path = a['path'].reshape(-1, 3)
    write('follow', {'way': rounded(way), 'step': 0.2, 'aims': aims, 'from': 'move/drive/static_room', 'path': rounded(path[::3, :2].tolist() + [path[-1, :2].tolist()]), 'drives': drives})


def blocked():
    """A person stops on COCO's path: two costmaps of Nav2 from Gazebo, and both searches on the second (docs/labs/LAB5_MOVE.md, experiment C). And 200 random worlds."""
    from coco_lab.grid import Grid
    from coco_lab.search import search

    manifest, a = bundle('move/replan/arena_c')
    w = manifest['world']
    width, height = w['width'], w['height']
    table = json.loads((WEB.parent / 'docs/data/lab5/replan_c.json').read_text())
    first, second = table['rounds']
    # turned by a quarter, so that the way runs from left to right: south is right, east is up
    turn = lambda r, c: (width - 1 - c) * height + r
    kinds = lambda cost, solid: [3 if s and v >= 254 else 2 if v >= 253 or s else 1 if v else 0 for v, s in zip(cost, solid)]
    floors = []
    for cost, solid in ((a['cost'], a['known']), (a['truth_cost'], a['truth'])):
        k, out = kinds(cost, solid), bytearray(width * height)
        for r in range(height):
            for c in range(width):
                out[turn(r, c)] = k[r * width + c]
        floors.append(base64.b64encode(gzip.compress(bytes(out), 9, mtime=0)).decode())
    start, goal = tuple(second['robot']), tuple(w['goal'])
    grid = Grid(width, height, blocked=[bool(v) for v in a['truth']], cost=[float(v) for v in a['truth_cost']], connectivity=w['connectivity'],
                **{k: w[k] for k in ('corner_cutting', 'cost_weight') if k in w})
    again = search(grid, start, goal, 'astar', w['heuristic'])
    looked = [turn(r, c) for r, c, _ in again.expanded]
    trace = {k: a[f'trace.{k}'] for k in ('kind', 'row', 'col', 'round')}
    pick = (trace['round'] == 1) & np.isin(trace['kind'], (0, 1))   # coco_lab.dstarlite: expand, raise
    repaired = [turn(int(r), int(c)) for r, c in zip(trace['row'][pick], trace['col'][pick])]
    assert [len(looked), len(repaired)] == [second['astar_expansions'], second['dstar_expansions']], (len(looked), second['astar_expansions'], len(repaired))
    assert abs(again.cost - second['astar_cost']) < 1e-9
    on = trace['kind'] == 4   # path
    way = lambda n: [turn(int(r), int(c)) for r, c in zip(trace['row'][on & (trace['round'] == n)], trace['col'][on & (trace['round'] == n)])]
    stats = json.loads((WEB.parent / 'docs/data/lab5/replan_sketch_stats.json').read_text())
    write('blocked', {'from': 'move/replan/arena_c', 'width': height, 'height': width, 'resolution': 0.05, 'before': floors[0], 'after': floors[1], 'start': turn(*start), 'goal': turn(*goal),
                      'plan': way(0), 'first': first['dstar_expansions'], 'cost': round(second['cost'], 2), 'known': manifest['summary']['reexpansions'],
                      'again': {'seen': pack(looked, 1), 'path': [turn(r, c) for r, c in again.path]}, 'repair': {'seen': pack(repaired, 1), 'path': way(1)},
                      'worlds': sorted(round(r['ratio'], 3) for r in stats['rows']), 'replans': [stats['replans_dstar_more'], stats['replans']]})


def depot_spec():
    return json.loads((GENERATED / 'arena/coco_depot_v1.json').read_text())


def standing(spec):
    dx, dy = spec['world_to_map']
    return rounded([[b['center'][0] + dx - b['size'][0] / 2, b['center'][1] + dy - b['size'][1] / 2, *b['size'][:2]] for b in spec['boxes']])


def _meeting(case):
    """COCO's model drives towards a forklift, or across its lane. `rule`: who gives way."""
    from coco_lab.arena import Arena, InputEvent
    from coco_lab.games import RUSH_HOUR, YIELD_SETUP

    scene, rule = case
    spec = depot_spec()
    arena = Arena(spec, 23, lidar_every=12, hash_version=3)
    dx, dy = spec['world_to_map']
    if scene == 'head on':   # the tested set-up in which the forklift has to stop for COCO
        (x, y), heading, (gx, gy) = (24.0, 11.0), np.pi, (18.0, 11.0)
    else:
        crossing = RUSH_HOUR['aisle_to_dispatch']
        (x, y), heading, (gx, gy) = crossing['staging'], -np.pi / 2, crossing['across']
    setup = ['actors.on=1', *{'both': YIELD_SETUP, 'forklift': YIELD_SETUP[:1], 'nobody': ()}[rule]]
    arena.step([InputEvent(tick=arena.tick, kind='kidnap', x=x + dx, y=y + dy, theta=heading, has_theta=True),
                *(InputEvent(tick=arena.tick, kind='config', choice=line) for line in setup)])
    actors, avoid = arena.subsystems['actors'], arena.subsystems.get('avoid')
    forks = [i for i, a in enumerate(actors.actors) if a['actor'] == 'forklift']
    rows, state, arrived, plans = [], [], False, 0
    for i in range(400):
        tick = arena.step([InputEvent(tick=arena.tick, kind='goal', x=gx + dx, y=gy + dy)] if i == 0 else [])
        view = avoid.view() if avoid else {}
        rows.append([*tick.pose, *(v for f in forks for v in actors.poses()[f])])
        state.append(int(bool(tick.contact)) + 2 * int(any(actors.holding()[f] for f in forks)) + 4 * int(view.get('state') == 'waiting'))
        plans = view.get('replans', 0)
        if tick.arrived:
            arrived = True
            break
    rows = np.asarray(rows, float)
    rows[:, 2::3] = np.unwrap(rows[:, 2::3], axis=0)
    return {'scene': scene, 'rule': rule, 'goal': [gx + dx, gy + dy], 'size': list(actors.actors[forks[0]]['footprint']), 'forklifts': len(forks), 'arrived': arrived, 'plans': plans,
            'rows': pack(rows, 0.005), 'state': ''.join(map(str, state))}


def _touching():
    """The recorded drive of the exercise m7-failure-contact, with everyone who moves in it. Its first six columns are the course's own timeline."""
    from coco_lab import course, experiments

    e = course.exercise('m7-failure-contact')
    run = experiments.plan(course._spec(e, [e['run']], [e['scenario']]))['runs'][0]
    rows, people, speed, first = [], [], [], []

    def tick(a, t):
        who = a.subsystems['actors']
        if t.contact:
            first.append(t.tick)
        rows.append([*t.pose, *(v for p in who.poses() for v in p)])
        speed.append([t.v, a.smap.clearance(t.pose[0], t.pose[1]) - a.radius])
        people[:] = [{'is': x['actor'], 'size': list(x['footprint'])} for x in who.actors]
    experiments.run_one(run, on_tick=tick, twice=False)
    line = json.loads((GENERATED / 'course.json').read_text())['exercises']['m7-failure-contact']['timeline']['series']
    assert len(line) == len(rows) and all(abs(a[1] - b[0]) < 2e-3 and abs(a[2] - b[1]) < 2e-3 for a, b in zip(line, rows))
    rows = np.asarray(rows, float)
    rows[:, 2::3] = np.unwrap(rows[:, 2::3], axis=0)
    return {'first': first[0], 'who': people, 'rows': pack(rows, 0.005), 'speed': pack(speed, 0.001), 'goal': [e['scenario']['goal'][k] for k in (0, 1)]}


def meet():
    """Chapter 9: a forklift under three rules, in two places, and the drive in which the reader looks for the first touch."""
    from multiprocessing import Pool

    with Pool(5) as pool:
        last = pool.apply_async(_touching)
        runs = pool.map(_meeting, [(s, r) for s in ('head on', 'crossing') for r in ('nobody', 'forklift', 'both')])
        write('meet', {'boxes': standing(depot_spec()), 'runs': runs, 'touch': last.get()})


def _aisle(case):
    """Robots at both ends of an aisle between shelves want to change places: each plans alone, one after another, or all together. The four are the benchmark's (multi-depot-30, its third job)."""
    from coco_lab import bench_v1, fleet
    from coco_lab.exp_scenarios import World

    n, plan = case
    world = World(depot_spec())
    robots = [{'start': [17.1, 17.1, 0.0], 'goal': [23.1, 17.1]}, {'start': [23.1, 17.1, np.pi], 'goal': [17.1, 17.1]}] if n == 2 else bench_v1.generate('multi-depot-30', n=3)[2]['robots']
    dx, dy = world.spec['world_to_map']
    rows = [[v for r in robots for v in (r['start'][0] - dx, r['start'][1] - dy, r['start'][2])]]
    got = fleet.run(world, robots, plan, 23, 2000, on_tick=lambda model, ticks: rows.append([v for t in ticks for v in t.pose]))
    rows = np.asarray(rows, float)[::2 if n == 2 else 4]
    rows[:, 2::3] = np.unwrap(rows[:, 2::3], axis=0)
    m = got['metrics']
    return {'robots': n, 'plan': plan, 'goals': [[r['goal'][0] - dx, r['goal'][1] - dy] for r in robots], 'status': got['status'], 'stuck': m['deadlocked_robots'], 'clashes': m['plan_conflicts'], 'rows': pack(rows, 0.005)}


def aisle():
    """Chapter 12: two and four robots in the Depot's shelf aisles, planned in three ways."""
    from multiprocessing import Pool

    with Pool(5) as pool:
        runs = pool.map(_aisle, [(n, p) for n in (2, 4) for p in ('independent', 'prioritised', 'cbs')])
    write('aisle', {'boxes': standing(depot_spec()), 'step': {2: 0.2, 4: 0.4}, 'runs': runs})


def bays():
    """Chapter 10: what every order of the four bays costs in four situations (the old puzzle search-the-bays), the ways between them, and what a miss changes."""
    import itertools
    import sys as _sys

    from coco_lab import regionsearch as rs
    from coco_lab.search import search
    from coco_lab.sketch import _inflated_grid_map, _nearest_free, SketchMap

    _sys.path.insert(0, str(WEB / 'tools'))
    import build_search

    levels = json.loads((GENERATED / 'play/levels.json').read_text())['challenges']['search-the-bays']['levels']
    out = []
    for level in levels:
        problem, prior = rs.SearchProblem.from_dict(level['problem']), level['problem']['prior']
        costs = {''.join(map(str, o)): round(rs.plan_cost(problem, prior, problem.start, o)['expected'], 3) for o in itertools.permutations(range(4))}
        reference = {k: ''.join(map(str, level['reference'][f'{k}_order'])) for k in ('nearest', 'most_likely', 'optimal')}
        assert abs(costs[reference['optimal']] - level['reference']['optimal_expected']) < 1e-3 and min(costs.values()) == costs[reference['optimal']]
        out.append({'id': level['id'], 'prior': prior, 'sees': level['problem']['detection'][0], 'costs': costs, **reference})
    # the ways, on the map and with the margin that the travel table was made with (regionsearch.travel_costs)
    problem = rs.SearchProblem.from_dict(levels[0]['problem'])
    spawn = build_search._robot().SPAWN_XY
    lab_map, radius, offset = build_search.load_nav2(build_search.NAV_YAML, 'coco_navigation'), 0.20, (-spawn[0], -spawn[1])   # as build_search.arena_problem
    inflated = _inflated_grid_map(SketchMap(lab_map), radius)
    grid = inflated.to_grid(connectivity=8)
    places = {'home': problem.start_xy, **{r.id: r.approach for r in problem.regions}}
    cells = {k: _nearest_free(grid, inflated.cell_at(x + offset[0], y + offset[1])) for k, (x, y) in places.items()}
    ways = {}
    for a, b in itertools.combinations(places, 2):
        got = search(grid, cells[a], cells[b], 'astar', 'octile')
        assert abs(got.cost * lab_map.resolution - problem.travel[a][b]) < 1e-5
        points = [lab_map.cell_centre(r, c) for r, c in got.path]
        bends = [p for i, p in enumerate(points) if i in (0, len(points) - 1) or abs((points[i + 1][0] - p[0]) - (p[0] - points[i - 1][0])) + abs((points[i + 1][1] - p[1]) - (p[1] - points[i - 1][1])) > 1e-6]
        ways[f'{a} {b}'] = rounded(bends, 2)
    # what COCO believes after looking in vain, up to twice in each bay, starting from "no idea"
    believes = {}
    for looks in itertools.product(range(3), repeat=4):
        belief = tuple(levels[0]['problem']['prior'])
        for i, n in enumerate(looks):
            for _ in range(n):
                belief = rs.update(belief, i, False, levels[0]['problem']['detection'][i])
        believes[''.join(map(str, looks))] = [round(b, 4) for b in belief]
    write('bays', {'levels': out, 'ways': ways, 'look': problem.regions[0].survey_cost, 'believes': believes,
                   'bays': [{'at': [r.approach[0] + offset[0], r.approach[1] + offset[1]], 'top': [r.survey_pose[0] + offset[0], r.survey_pose[1] + offset[1]]} for r in problem.regions],
                   'home': [problem.start_xy[0] + offset[0], problem.start_xy[1] + offset[1]]})


def stuck():
    """Chapter 13: the drive of the exercise m9-failure-stuck in COCO's model, with the end of the piece of path that its controller looks at, and what the controller tried when it stood still."""
    from math import dist

    from coco_lab import control, course, experiments

    e = course.exercise('m9-failure-stuck')
    run = experiments.plan(course._spec(e, [e['run']], [e['scenario']]))['runs'][0]
    rows, way, looked, compute = [], [], [], control.DWA.compute

    def look(self, belief, v, w, window, local, dt):
        cycle = compute(self, belief, v, w, window, local, dt)
        looked.append((belief, local[-1], cycle))
        return cycle

    def tick(a, t):
        rows.append([*t.pose, t.v, *looked[-1][1]])
        way[:] = way or [list(p) for p in a.waypoints]
    control.DWA.compute = look
    try:
        experiments.run_one(run, on_tick=tick, twice=False)
    finally:
        control.DWA.compute = compute
    line = json.loads((GENERATED / 'course.json').read_text())['exercises']['m9-failure-stuck']['timeline']['series']
    assert len(line) == len(rows) == len(looked) and all(abs(a[1] - b[0]) < 2e-3 and abs(a[2] - b[1]) < 2e-3 for a, b in zip(line, rows))
    belief, end, cycle = looked[199]   # after 20 seconds it stands still
    free = [c for c in cycle.candidates if c.valid and c.v > 0.02]
    tried = {'all': len(cycle.candidates), 'free': len(free), 'nearer': sum(dist(c.traj[-1], end) < dist(belief[:2], end) for c in free), 'chosen': cycle.v}
    round_the_corner = next(i for i, (a, b) in enumerate(zip(looked, looked[1:])) if dist(a[1], b[1]) > 1) + 2   # the ticks count from 1
    stuck = course.stall_start([(i + 1, r[0], r[1]) for i, r in enumerate(rows)])
    rows = np.asarray(rows, float)
    rows[:, 2] = np.unwrap(rows[:, 2])
    write('stuck', {'boxes': standing(depot_spec()), 'way': rounded([list(rows[0, :2])] + way), 'corner': round_the_corner, 'stuck': stuck, 'tried': tried, 'rows': pack(rows, 0.002)})


ALL = {f.__name__: f for f in (arena, mapping, where, hand, walls, follow, blocked, meet, aisle, bays, stuck)}

if __name__ == '__main__':
    for name in sys.argv[1:] or ALL:
        ALL[name]()
