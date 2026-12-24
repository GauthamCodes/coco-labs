# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""
V9: what the chapters of Learn run in the page (src/lesson/model.ts), each a small scene of its own.

The scenes are made here; what happens in them is COCO's model (coco_lab), the same code as in Drive and Research.
tools/test_lesson_model.py runs every one of them.
"""
import json
import math
import random
from functools import lru_cache

from coco_lab.grid import Grid
from coco_lab.maps import LabMap
from coco_lab.rng import Rng
from coco_lab.search import search
from coco_lab.sketch import COCO_LIDAR, SketchMap, apply_delta, odom_delta, sample_delta, step_pose

SEED = 23
#: the room of the chapters that plan and map: 16 x 10 squares of half a metre
WIDTH, HEIGHT, CELL = 16, 10, 0.5


def cells(points):
    """Squares [column, row from the bottom] as a set; a room's rows count from its top."""
    return {(int(c), int(r)) for c, r in points}


def room_of(walls):
    """A room with a wall all round and these squares filled."""
    solid = cells(walls) | {(c, r) for c in range(WIDTH) for r in (0, HEIGHT - 1)} | {(c, r) for r in range(HEIGHT) for c in (0, WIDTH - 1)}
    occupied = bytearray((c, r) in solid for r in reversed(range(HEIGHT)) for c in range(WIDTH))
    return SketchMap(LabMap(WIDTH, HEIGHT, occupied, resolution=CELL, origin=(0, 0)))


# -- 1: two speeds, and what the wheels say ----------------------------------------------------------------------------

def wheels(options, spec):
    """Six seconds at two wheel speeds (rad/s): where COCO goes, and where it would be if its wheels were right."""
    robot = spec['robot']
    left, right = (options[side] * robot['wheel_radius'] for side in ('left', 'right'))
    speed, turn = (right + left) / 2, (right - left) / robot['wheel_separation']   # the inverse of Arena.wheel_speeds()
    truth = [(0, 0, math.pi / 2)]
    says = truth.copy()
    rng = random.Random(SEED)
    for _ in range(60):
        pose = step_pose(truth[-1], speed, turn, 0.1)
        says.append(apply_delta(says[-1], *sample_delta(*odom_delta(truth[-1], pose), [options['noise']] * 4, rng)))
        truth.append(pose)
    return {'truth': truth, 'says': says, 'speed': speed, 'turn': turn, 'off': math.dist(truth[-1][:2], says[-1][:2]),
            'left': left * 6, 'right': right * 6}


# -- 2: one scan of a room ---------------------------------------------------------------------------------------------

#: what stands in the laser's room, 8 x 5 m: [left, bottom, width, height]
FURNITURE = ((2.5, 0.5, 0.5, 2.0), (4.5, 3.0, 2.0, 0.5), (6.5, 1.5, 0.5, 1.0), (0.9, 4.1, 0.5, 0.5))


@lru_cache(maxsize=1)
def _laser_room(text):
    from coco_lab.arena import Arena

    spec = json.loads(text)
    kind = spec['boxes'][0]['kind']
    spec.update(world_to_map=[0, 0], bounds=dict(x_min=0, y_min=0, x_max=8, y_max=5), start=dict(x=1.2, y=2.5, theta=0))
    spec['arena'].update(resolution=0.05, margin=0)
    spec['ramps']['foot_x'] = -100   # outside this flat room
    spec['boxes'] = [dict(id=f'box-{i}', kind=kind, z=0, height=1, center=[x + w / 2, y + h / 2], size=[w, h])
                     for i, (x, y, w, h) in enumerate(FURNITURE)]
    return Arena(spec, SEED, lidar_every=4)


def laser(options, text):
    """One scan from where COCO stands, and the same scan without any fault."""
    from dataclasses import replace

    arena = _laser_room(text)
    pose = (options['x'], options['y'], math.radians(options['heading']))
    gap = min(min(pose[0], 8 - pose[0], pose[1], 5 - pose[1]),
              *(math.hypot(max(x - pose[0], 0, pose[0] - x - w), max(y - pose[1], 0, pose[1] - y - h)) for x, y, w, h in FURNITURE))
    if gap < arena.radius:
        return {'blocked': True}
    rng = Rng(SEED)   # the same faults for every place, so that only what was changed changes the scan
    arena.noise_rng, arena.dropout_rng = rng.split(), rng.split()
    arena.pose = pose
    arena.lidar = replace(arena.lidar, range_max=options['range'])
    arena._config_arena('range_sigma', str(options['noise']))
    arena._config_arena('lidar_dropout', str(options['dropout']))
    true = arena.scan_smap.scan(pose, arena.lidar, arena.angles)
    got = arena._scan()
    mx, my, yaw = arena.lidar.mount
    c, s = math.cos(pose[2]), math.sin(pose[2])
    clean = lambda ranges: [round(v, 3) if math.isfinite(v) else None for v in ranges]
    return {'blocked': False, 'from': [pose[0] + c * mx - s * my, pose[1] + s * mx + c * my], 'angles': [pose[2] + yaw + a for a in arena.angles],
            'range': arena.lidar.range_max, 'true': clean(true), 'got': clean(got)}


# -- 3: a map from scans, by hand and by COCO's own rule ---------------------------------------------------------------

#: walls inside the room that is to be mapped
UNKNOWN_ROOM = ((5, 1), (5, 2), (5, 3), (5, 4), (9, 6), (10, 6), (11, 6), (12, 6), (13, 3), (13, 4))
FIRST_STOP = (2, 6)
SIGHT = 2.5   # how far the laser sees here, m: COCO's own would see most of this room at once
FINE = 5   # the map has 5 x 5 squares, of 10 cm, in each of the room's


class Mapper:
    """An occupancy grid that grows by one scan at each stop. A stop is the middle of one of the room's half-metre squares."""

    def __init__(self):
        from dataclasses import replace

        from coco_lab.occgrid import GridParams, OccupancyGrid

        self.room = room_of(UNKNOWN_ROOM)
        wide, high = WIDTH * FINE, HEIGHT * FINE
        self.belief = OccupancyGrid.like(LabMap(wide, high, bytearray(wide * high), resolution=CELL / FINE, origin=(0, 0)), GridParams(miss_range=SIGHT))
        # COCO turns once at every stop, so it sees all round
        self.lidar = replace(COCO_LIDAR.decimated(2), angle_min=-math.pi, angle_max=math.pi, range_max=SIGHT)
        self.stops = []

    def scan(self, stop):
        """Take a scan from a stop."""
        pose = (*self.room.cell_centre(*stop), 0.0)
        # a beam ends on the wall's face, which is the line between two squares: a little further is surely in the wall
        ranges = [r + 0.04 for r in self.room.scan(pose, self.lidar)]
        for _ in range(5):   # half a second of scans: one alone is not enough to be sure of a square
            self.belief.integrate(pose, ranges, self.lidar.angles(), self.lidar.mount, self.lidar.range_min, self.lidar.range_max)
        self.stops.append(tuple(stop))
        self.known = self.belief.to_labmap().occupancy

    def small(self, col, row):
        """The map's squares in one of the room's."""
        top = (HEIGHT - 1 - row) * FINE
        return [self.known[(top + i) * WIDTH * FINE + col * FINE + j] for i in range(FINE) for j in range(FINE)]

    def open(self, col, row):
        """COCO knows this square to be free, all of it: it can go there."""
        from coco_lab.maps import FREE

        return (col, row) in self.stops or all(k == FREE for k in self.small(col, row))

    def edges(self):
        """Open squares next to one that COCO has not seen all of."""
        from coco_lab.maps import OCCUPIED, UNKNOWN

        def unseen(c, r):
            k = self.small(c, r)
            return UNKNOWN in k and OCCUPIED not in k
        return [(c, r) for r in range(1, HEIGHT - 1) for c in range(1, WIDTH - 1) if (c, r) not in self.stops and self.open(c, r)
                and any(unseen(c + i, r + j) for i, j in ((1, 0), (-1, 0), (0, 1), (0, -1)))]

    def way(self, goal):
        """The shortest way there over open squares; none if there is none."""
        graph = Grid(WIDTH, HEIGHT, [not self.open(c, HEIGHT - 1 - r) for r in range(HEIGHT) for c in range(WIDTH)], connectivity=4)
        a, b = ((HEIGHT - 1 - r, c) for c, r in (self.stops[-1], goal))
        if not (graph.is_valid(a) and graph.is_valid(b)):
            return None
        found = search(graph, a, b, 'astar', 'manhattan')
        return [(c, HEIGHT - 1 - r) for r, c in found.path] if found.found else None

    def frame(self, way):
        """What the page draws: 0 free, 1 a wall, 2 not seen."""
        from coco_lab.maps import FREE, OCCUPIED

        code = {FREE: '0', OCCUPIED: '1'}
        floor = sum(k == FREE for k in self.known) / (FINE * FINE * sum(not b for b in self.room.blocked))
        return {'stop': self.stops[-1], 'way': way, 'map': ''.join(code.get(k, '2') for k in self.known),
                'open': [(c, r) for r in range(HEIGHT) for c in range(WIDTH) if self.open(c, r)], 'edges': self.edges(),
                'floor': min(1, floor), 'done': floor >= 0.995}   # the page knows the room; COCO would look on until no edge is left


_mine = None   # the reader's map and its frames: the next stop goes on from here


def scans(options):
    """`stops`: the squares the reader chose, in order. Without them: COCO's rule, always the nearest edge of what it knows."""
    global _mine
    if options['stops'] is not None:
        stops = [tuple(stop) for stop in options['stops']]
        if _mine is None or _mine[0].stops[1:] != stops[:len(_mine[0].stops) - 1]:
            _mine = Mapper(), []
            _mine[0].scan(FIRST_STOP)
            _mine[1].append(_mine[0].frame([]))
        mapper, frames = _mine
        for stop in stops[len(mapper.stops) - 1:]:
            way = mapper.way(stop)
            if way is None:
                break
            mapper.scan(stop)
            frames.append(mapper.frame(way))
        return {'frames': frames}
    mapper = Mapper()
    mapper.scan(FIRST_STOP)
    frames = [mapper.frame([])]
    while not frames[-1]['done']:
        ways = [w for w in (mapper.way(e) for e in mapper.edges()) if w]
        if not ways:
            break
        way = min(ways, key=lambda w: (len(w), w[-1]))
        mapper.scan(way[-1])
        frames.append(mapper.frame(way))
    return {'frames': frames}


# -- 5: A*, one square at a time, by the reader ------------------------------------------------------------------------

#: a small room with a dead end in it, so that the sums fit into its squares on a phone too
HAND = {'columns': 9, 'rows': 6, 'start': (1, 2), 'goal': (7, 3), 'walls': ((3, 1), (3, 3), (4, 1), (4, 2), (4, 3))}


def hand(options):
    """The squares that wait once these have been checked, in this order: for each, the steps so far and the straight line to the goal."""
    wide, high = HAND['columns'], HAND['rows']
    turned = lambda cell: (high - 1 - cell[1], cell[0])
    solid = {turned(w) for w in HAND['walls']}
    grid = Grid(wide, high, blocked=[(r, c) in solid for r in range(high) for c in range(wide)], connectivity=8)
    start, goal = turned(HAND['start']), turned(HAND['goal'])
    waiting, checked, before = {start: (0.0, grid.heuristic('euclidean', start, goal))}, {}, {}
    for pick in options['picks']:
        cell = turned(pick)
        checked[cell] = so_far = waiting.pop(cell)[0]
        if cell == goal:
            break
        for near in grid.neighbours(cell):
            cost = so_far + grid.edge_cost(cell, near)
            if near not in checked and (near not in waiting or cost < waiting[near][0] - 1e-9):
                waiting[near], before[near] = (cost, grid.heuristic('euclidean', near, goal)), cell
    path = [goal] if goal in checked else []
    while path and path[-1] != start:
        path.append(before[path[-1]])
    order = sorted(waiting, key=lambda cell: (round(sum(waiting[cell]), 9), waiting[cell][1]))
    return {'waiting': [[c, high - 1 - r, *waiting[r, c]] for r, c in order], 'path': [(c, high - 1 - r) for r, c in reversed(path)],
            'cost': checked.get(goal), 'dijkstra': len(search(grid, start, goal, 'dijkstra').expanded), 'floor': sum(not grid.is_blocked((r, c)) for r in range(high) for c in range(wide))}


# -- 5: five searches on the reader's own walls ------------------------------------------------------------------------

START = (1, 1)


def paths(options):
    """The same walls and goal for five methods: which squares each looked at, in order, and its path."""
    from coco_lab.algorithms import planner_rrt, planner_theta_star
    from coco_lab.api import Context, Costmap, CostmapMetaData, Pose2D, Robot

    goal = tuple(options['goal'])
    walls = cells(options['walls']) - {START, goal}
    blocked = [(c, r) in walls for r in range(HEIGHT) for c in range(WIDTH)]
    out = {}
    for name in ('bfs', 'dijkstra', 'astar'):
        got = search(Grid(WIDTH, HEIGHT, blocked=blocked, connectivity=8), START[::-1], goal[::-1], name, 'octile')
        path = [(c + 0.5, r + 0.5) for r, c in got.path]
        out[name] = {'seen': [(c + 0.5, r + 0.5) for r, c, _ in got.expanded], 'path': path}
    costmap = Costmap(metadata=CostmapMetaData(resolution=1, size_x=WIDTH, size_y=HEIGHT), data=[254 if b else 0 for b in blocked])
    for name, planner, kind in (('theta', planner_theta_star, 'expand'), ('rrt', planner_rrt, 'push')):
        context = Context(Rng(SEED), Robot(), params={'iterations': 1200, 'step_m': 2})
        got = planner.plan(costmap, Pose2D(*costmap.map_to_world(*START)), Pose2D(*costmap.map_to_world(*goal)), context)
        out[name] = {'seen': [(e['x'], e['y']) for k, e in context.events if k == kind], 'path': [(p.x, p.y) for p in got or ()]}
    for got in out.values():
        got['metres'] = CELL * sum(math.dist(a, b) for a, b in zip(got['path'], got['path'][1:])) if got['path'] else None
    return out


# -- 6: a way through mud, drawn by the reader -------------------------------------------------------------------------

#: S to G over floors where some squares cost more to enter: the larger the digit, the more (coco_lab.play.parse_grid)
MUD = {
    'two-fields': ('................', '..S.............', '...9999.........', '...9999...4444..', '...9999...4444..',
                   '..........4444..', '..........4444..', '................', '............G...', '................'),
    'bog': ('................', '..S.............', '...777777777....', '...777777777....', '...777777777....',
            '...777777777....', '...777777777....', '................', '...........G....', '................'),
    'mud-field': ('................', '..S.............', '....99999999....', '....99999999....', '....99999999....',
                  '....99999999....', '....99999999....', '....99999999....', '............G...', '................'),
}


def mud(options):
    """What the reader's way costs so far, and the cheapest there is, by A*."""
    from coco_lab.play import parse_grid

    grid, marks = parse_grid(MUD[options['field']])
    high = grid.height
    path = [(high - 1 - r, c) for c, r in options['path']]
    best = search(grid, marks['S'], marks['G'], 'astar', 'octile')
    step = {digit: grid.edge_cost((r, c - 1), (r, c)) for r, row in enumerate(MUD[options['field']]) for c, digit in enumerate(row) if digit.isdigit()}
    return {'cost': math.fsum(grid.edge_cost(a, b) for a, b in zip(path, path[1:])), 'cheapest': best.cost,
            'best': [(c, high - 1 - r) for r, c in best.path], 'step': step}


# -- 7: one decision of DWA, and a PID controller ----------------------------------------------------------------------

def moves(options):
    """One decision of the DWA controller: every move it tried, which would touch something, and the one it chose."""
    from coco_lab.control import DWA, LocalWindow, WindowParams, densify

    pose = (1.45, 3.25, 0.0)
    crate = [(4, 6)] if options['crate'] else []
    room = room_of(list(UNKNOWN_ROOM) + crate)
    lidar = COCO_LIDAR.decimated(6)
    path = densify([(pose[0], pose[1]), (1.7, 3.25), (2.15, 3.65), (3.4, 3.65)], 0.05)
    window = LocalWindow(pose, room.scan(pose, lidar), lidar.angles(), lidar.mount, path, WindowParams(size=4))
    cycle = DWA().compute(pose, 0.16, 0, window, path, 0.1)
    return {'pose': pose, 'path': path, 'chosen': cycle.candidates[cycle.chosen].traj if cycle.chosen >= 0 else [],
            'free': [c.traj for c in cycle.candidates if c.valid], 'touching': [c.traj for c in cycle.candidates if not c.valid]}


def push(options):
    """A mass of 1 kg with drag, pushed towards a line one metre away by a PID controller, for six seconds."""
    dt = 0.02
    x = v = area = 0.0
    line = [[0, x]]
    for i in range(1, 301):
        error = 1.0 - x
        area += error * dt
        # the derivative of the measured place: no kick at the start
        force = options['kp'] * error + options['ki'] * area - options['kd'] * v
        v += (force - 0.8 * v) * dt
        x += v * dt
        line.append([round(i * dt, 2), x])
    settled = next((t for i, (t, _) in enumerate(line) if all(abs(p - 1) <= 0.02 for _, p in line[i:])), None)
    return {'line': line, 'over': max(0, max(p for _, p in line) - 1), 'settled': settled}


# -- 8: block a path, then repair the search or start it again ---------------------------------------------------------

FLOOR_WIDTH, FLOOR_HEIGHT = 32, 20
#: shelves on it: [first column, first row, columns, rows], rows from the bottom
SHELVES = tuple((c, r, 2, 7) for c in (5, 11, 17, 23) for r in (2, 12))
FROM, TO = (1, 4), (30, 16)


def repair(options):
    """COCO has a plan; the reader's crate lands on the floor; it plans again, by repairing its search and from scratch."""
    from coco_lab.dstarlite import DStarLite, EXPAND, grid_changes, RAISE

    solid = {(c + i, r + j) for c, r, w, h in SHELVES for i in range(w) for j in range(h)}
    crate = cells(options['crate']) - {FROM, TO}
    grid = lambda more: Grid(FLOOR_WIDTH, FLOOR_HEIGHT, blocked=[(c, r) in solid or (c, r) in more for r in range(FLOOR_HEIGHT) for c in range(FLOOR_WIDTH)], connectivity=8)
    start, goal = FROM[::-1], TO[::-1]
    turned = lambda path: [(c, r) for r, c in path]
    before = grid(())
    keeps = DStarLite(before, start, goal, 'octile')
    keeps.compute()
    out = {'plan': turned(keeps.path()), 'first': keeps.expansions}
    if not crate:
        return out
    after = grid(crate)
    again = search(after, start, goal, 'astar', 'octile')
    keeps.apply_changes(after, grid_changes(before, after)[1])
    found = keeps.compute()
    c = keeps.trace.columns
    looked = [(c['col'][i], c['row'][i]) for i, kind in enumerate(c['kind']) if kind in (EXPAND, RAISE) and c['round'][i] == 1]
    out.update(again={'seen': [(col, row) for row, col, _ in again.expanded], 'path': turned(again.path), 'cost': again.cost if again.found else None},
               repair={'seen': looked, 'path': turned(keeps.path()), 'cost': keeps.path_cost(keeps.path()) if found else None})
    return out


# -- 11: will the gripper hold it? -------------------------------------------------------------------------------------

def pick(options, spec):
    """One of the Depot's things on a table in front of COCO: whether the arm can pick it up, and if so how it moves."""
    from coco_lab import arm, grasp_assist as assist

    item = next(o for o in spec['catalog'] if o['id'] == options['item'])
    thing = dict(item, z=options['height'], support='rack')
    band = assist.band_height(thing, 0)
    reasons = assist.static_check(thing)
    near, far = assist.WINDOW
    ahead = (near + far) / 2 + options['offset'] / 1000
    if not reasons and not near <= ahead <= far:
        reasons.append('outside_window')
    script = assist.pick_script(ahead, band) if not reasons else None
    if not reasons and script is None:
        reasons.append('out_of_reach')
    frames = []   # ten a second: shoulder, elbow, both fingers, the magnet
    while script and (now := assist.script_at(script, len(frames) / 10)):
        frames.append([now['joint1'], now['joint2'], now['finger_left'], now['finger_right'], int(now['magnet_on'])])
    return {'ahead': ahead, 'width': assist.width(thing), 'tall': item['height'], 'near': near, 'far': far, 'reasons': reasons, 'frames': frames}


def run(kind, options, spec):
    """One request of the page, as text; the answer is text too."""
    options = json.loads(options)
    if kind in ('scans', 'hand', 'paths', 'mud', 'moves', 'push', 'repair'):
        result = globals()[kind](options)
    elif kind in ('wheels', 'pick'):
        result = globals()[kind](options, json.loads(spec))
    elif kind == 'laser':   # it keeps its room from one request to the next
        result = laser(options, spec)
    else:
        raise ValueError(f'No such scene: {kind}')
    return json.dumps(result, allow_nan=False, separators=(',', ':'))
