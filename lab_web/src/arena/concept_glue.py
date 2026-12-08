# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""Small teaching scenes evaluated with the same Python model as the lab."""
import json
import math
import random
from functools import lru_cache

from coco_lab.arena import Arena
from coco_lab.grid import Grid
from coco_lab.maps import LabMap
from coco_lab.rng import Rng
from coco_lab.search import search
from coco_lab.sketch import COCO_LIDAR, SketchMap, apply_delta, observe, odom_delta, sample_delta, step_pose

SEED = 23
ROOM_WIDTH, ROOM_HEIGHT = 16, 10
CELL = 0.5
ROOM_WALLS = (
    *((col, row) for col in range(ROOM_WIDTH) for row in (0, ROOM_HEIGHT - 1)),
    *((col, row) for row in range(1, ROOM_HEIGHT - 1) for col in (0, ROOM_WIDTH - 1)),
    *((5, row) for row in (1, 2, 3, 4)),
    *((col, 6) for col in (9, 10, 11, 12)),
    (13, 3), (13, 4),
)


def motion(options, spec):
    robot = spec['robot']
    left, right = (options[side] * robot['wheel_radius'] for side in ('left', 'right'))
    # The inverse of Arena.wheel_speeds(). Input speeds are radians per second.
    speed = (right + left) / 2
    turn = (right - left) / robot['wheel_separation']
    truth = [(0, 0, 0)]
    estimate = truth.copy()
    rng = random.Random(SEED)
    for _ in range(60):
        pose = step_pose(truth[-1], speed, turn, 0.1)
        delta = odom_delta(truth[-1], pose)
        noisy = sample_delta(*delta, [options['drift']] * 4, rng)
        truth.append(pose)
        estimate.append(apply_delta(estimate[-1], *noisy))
    return {'truth': truth, 'estimate': estimate, 'speed': speed, 'turn': turn,
            'error': math.dist(truth[-1][:2], estimate[-1][:2])}


@lru_cache(maxsize=1)
def _room():
    occupancy = bytearray(ROOM_WIDTH * ROOM_HEIGHT)
    for col, row in ROOM_WALLS:
        occupancy[(ROOM_HEIGHT - 1 - row) * ROOM_WIDTH + col] = 1
    return SketchMap(LabMap(ROOM_WIDTH, ROOM_HEIGHT, occupancy, resolution=CELL, origin=(0, 0)))


@lru_cache(maxsize=1)
def _sensor_arena(spec_json):
    spec = json.loads(spec_json)
    spec['world_to_map'] = [0, 0]
    spec['bounds'] = dict(x_min=0, y_min=0, x_max=8, y_max=5)
    spec['start'] = dict(x=1.2, y=3.5, theta=0)
    spec['arena'].update(resolution=0.1, margin=0)
    spec['ramps']['foot_x'] = -100  # Outside this flat demo room.
    spec['boxes'] = [
        dict(id=f'wall-{i}', kind=spec['boxes'][0]['kind'], z=0, height=1,
             center=[x, y], size=[w, h])
        for i, (x, y, w, h) in enumerate(((2.75, 1.5, 0.5, 2),
                                           (5.5, 3.25, 2, 0.5), (6.75, 2, 0.5, 1)))
    ]
    return Arena(spec, SEED, lidar_every=12)


def sensing(options, spec_json):
    from dataclasses import replace

    arena = _sensor_arena(spec_json)
    # Reset the separate noise/dropout streams so changing just range or heading
    # gives the same experiment. Arena supplies the real per-beam noise and dropout.
    rng = Rng(SEED)
    arena.noise_rng, arena.dropout_rng = rng.split(), rng.split()
    arena.pose = (*arena.start[:2], math.radians(options['heading']))
    arena.lidar = replace(arena.lidar, range_max=options['range'])
    arena._config_arena('range_sigma', str(options['noise']))
    arena._config_arena('lidar_dropout', str(options['dropout']))
    ideal = arena.scan_smap.scan(arena.pose, arena.lidar, arena.angles)
    measured = arena._scan()
    x, y, heading = arena.pose
    mx, my, yaw = arena.lidar.mount
    origin = [x + math.cos(heading)*mx - math.sin(heading)*my,
              y + math.sin(heading)*mx + math.cos(heading)*my]
    smap = arena.scan_smap
    walls = []
    for row in range(smap.height):
        col = 0
        while col < smap.width:
            if not smap.blocked[row * smap.width + col]:
                col += 1
                continue
            start = col
            while col < smap.width and smap.blocked[row * smap.width + col]:
                col += 1
            walls.append([start * smap.resolution, row * smap.resolution,
                          (col - start) * smap.resolution, smap.resolution])
    return {'angles': [heading + yaw + a for a in arena.angles], 'origin': origin,
            'pose': arena.pose, 'walls': walls, 'range': arena.lidar.range_max,
            'ideal': [v if math.isfinite(v) else None for v in ideal],
            'measured': [v if math.isfinite(v) else None for v in measured]}


def planning(options):
    width, height = ROOM_WIDTH, ROOM_HEIGHT
    algorithm = options['algorithm']
    start, goal = (1, 1), tuple(options['goal'])
    walls = {tuple(c) for c in options['walls']}
    walls.discard(start)
    walls.discard(goal)
    occupancy = [(x, y) in walls for y in range(height) for x in range(width)]
    if algorithm in ('bfs', 'dijkstra', 'astar'):
        graph = Grid(width, height, blocked=occupancy, connectivity=4)
        result = search(graph, start[::-1], goal[::-1], algorithm, 'manhattan')
        visited = [(col + 0.5, row + 0.5) for row, col, _ in result.expanded]
        path = [(col + 0.5, row + 0.5) for row, col in result.path]
        return {'visited': visited, 'path': path, 'length': result.cost, 'limited': False}

    from coco_lab.api import Context, Costmap, CostmapMetaData, Pose2D, Robot
    from coco_lab.algorithms import planner_rrt, planner_theta_star

    planner = planner_rrt if algorithm == 'rrt' else planner_theta_star
    # Each grid cell is one unit in all five algorithms. No terrain costs.
    metadata = CostmapMetaData(resolution=1, size_x=width, size_y=height)
    costmap = Costmap(metadata=metadata, data=[254 if hit else 0 for hit in occupancy])
    context = Context(Rng(SEED), Robot(), params={'iterations': 1200, 'step_m': 2})
    result = planner.plan(costmap, Pose2D(*costmap.map_to_world(*start)),
                          Pose2D(*costmap.map_to_world(*goal)), context)
    visited = [(data['x'], data['y']) for kind, data in context.events
               if kind == ('push' if algorithm == 'rrt' else 'expand')]
    path = [(pose.x, pose.y) for pose in result or ()]
    return {'visited': visited, 'path': path, 'length': sum(math.dist(a, b) for a, b in zip(path, path[1:])) if path else None,
            'limited': algorithm == 'rrt' and not path}


def localisation(options):
    from coco_lab.localise import EKF, EKFParams, MCL, MCLParams

    room = _room()
    lidar = COCO_LIDAR.decimated(12)
    truth = odom = (1.2, 3.5, 0.0)
    broad = options['start'] == 'spread'
    particle = MCL(room, lidar, MCLParams(particles=300, beams=30, aggregate='product',
                   init='global' if broad else 'tracking', injection='fixed', inject_fraction=0.12),
                   truth, random.Random(42))
    kalman = EKF(room, lidar, EKFParams(init='global' if broad else 'tracking'), truth)
    scan_rng = random.Random(SEED + 1)
    frames = []

    def frame(mcl, ekf):
        return {'truth': truth, 'particles': [p[:2] for p in particle.P],
                'mcl': mcl, 'ekf': ekf,
                'mclError': math.dist(truth[:2], mcl[:2]) if mcl is not None else None,
                'ekfError': math.dist(truth[:2], ekf[:2])}

    frames.append(frame(None, kalman.mu))
    jump = 6
    for step in range(1, 17):
        if options['kidnap'] and step == jump:
            truth = (6.0, 1.25, math.pi / 2)
        else:
            next_pose = step_pose(truth, 0.18, 0.18, 0.45)
            # The capture compares identical body motion in each frame. The
            # relocation itself is deliberately absent from wheel odometry.
            odom = apply_delta(odom, *odom_delta(truth, next_pose))
            truth = next_pose
        scan = observe(room.scan(truth, lidar), lidar, 0.035, scan_rng)
        frames.append(frame(particle.update(odom, scan)['est'], kalman.update(odom, scan)['est']))
    return {'frames': frames, 'jump': jump if options['kidnap'] else None, 'walls': ROOM_WALLS}


def run_concept(kind, options_json, spec_json='{}'):
    options = json.loads(options_json)
    if kind == 'motion':
        result = motion(options, json.loads(spec_json))
    elif kind == 'sensing':
        result = sensing(options, spec_json)
    elif kind == 'planning':
        result = planning(options)
    elif kind == 'localisation':
        result = localisation(options)
    elif kind == 'maps':
        result = maps(options)
    elif kind == 'control':
        result = control(options)
    elif kind == 'exploration':
        result = exploration(options)
    elif kind == 'grasping':
        result = grasping(options, json.loads(spec_json))
    elif kind == 'dynamic':
        result = dynamic(options, json.loads(spec_json))
    elif kind == 'multirobot':
        result = multirobot(options, spec_json)
    else:
        raise ValueError(f'Unknown concept: {kind}')
    return json.dumps(result, allow_nan=False, separators=(',', ':'))


def maps(options):
    from dataclasses import replace

    from coco_lab.costmap import InflationParams, build_layers
    from coco_lab.occgrid import OccupancyGrid

    room = _room()
    occupancy = OccupancyGrid.like(room.lab_map)
    lidar = replace(COCO_LIDAR.decimated(6), range_max=4.0)
    viewpoints = [(1.25, 3.25, 0), (2, 3.25, -0.8), (3.75, 3.25, -0.6),
                  (5, 2.25, 1), (6.25, 3.75, -1), (6.25, 1.5, 3.14)]
    scans = [list(occupancy.to_u8())]
    for pose in viewpoints:
        occupancy.integrate(pose, room.scan(pose, lidar), lidar.angles(),
                            lidar.mount, lidar.range_min, lidar.range_max)
        scans.append(list(occupancy.to_u8()))
    col, row = options['obstacle']
    layers = build_layers(ROOM_WIDTH, ROOM_HEIGHT, CELL, room.blocked, [row * ROOM_WIDTH + col],
                          InflationParams(inflation_radius=options['inflation'], cost_scaling_factor=2.0))
    return {'viewpoints': viewpoints, 'scans': scans, 'layers': {
        key: list(getattr(layers, key)) for key in ('static', 'obstacle', 'inflation', 'combined')
    }}


def _pid_response(options):
    # Teaching plant: a unit mass, with viscous drag, trying to move one metre.
    # Gains affect only this stated plant, not a COCO motor or the Nav2 stack.
    dt = 0.02
    x = v = area = 0.0
    samples = [[0, x]]
    for i in range(1, 301):
        error = 1.0 - x
        area += error * dt
        # Derivative on measured position avoids a kick when the target steps.
        force = options['kp'] * error + options['ki'] * area - options['kd'] * v
        v += (force - 0.8 * v) * dt
        x += v * dt
        samples.append([i * dt, x])
    return {'mode': 'pid', 'samples': samples, 'overshoot': max(0, max(x for _, x in samples) - 1.0)}


def control(options):
    from coco_lab.control import DWA, LocalWindow, RPP, RPPParams, WindowParams, densify

    mode = options['mode']
    if mode == 'pid':
        return _pid_response(options)
    pose = (1.45, 3.25, 0.0)
    lidar = COCO_LIDAR.decimated(6)
    path = densify([(pose[0], pose[1]), (1.7, 3.25), (2.15, 3.65), (3.4, 3.65)], 0.05)
    walls = ROOM_WALLS + (((4, 6),) if options['obstacle'] else ())
    blocked = set(walls)
    occ = [(x, y) in blocked for y in reversed(range(ROOM_HEIGHT)) for x in range(ROOM_WIDTH)]
    room = SketchMap(LabMap(ROOM_WIDTH, ROOM_HEIGHT, occ, resolution=CELL, origin=(0, 0)))
    ranges = room.scan(pose, lidar)
    window = LocalWindow(pose, ranges, lidar.angles(), lidar.mount, path, WindowParams(size=4))
    method = DWA() if mode == 'dwa' else RPP(RPPParams(lookahead_dist=options['lookahead']))
    cycle = method.compute(pose, 0.16, 0, window, path, 0.1)
    first = cycle.candidates[cycle.chosen].traj if cycle.chosen >= 0 else []
    return {'mode': mode, 'pose': pose, 'path': path, 'chosen': first, 'target': cycle.lookahead,
            'all': [c.traj for c in cycle.candidates if c.valid],
            'rejected': [c.traj for c in cycle.candidates if not c.valid],
            'valid': cycle.n_valid, 'total': cycle.n_candidates, 'walls': walls}


def exploration(options):
    from dataclasses import replace
    from coco_lab.maps import FREE, UNKNOWN
    from coco_lab.occgrid import GridParams, OccupancyGrid

    room = _room()
    belief = OccupancyGrid.like(room.lab_map, GridParams(miss_range=1.5))
    lidar = replace(COCO_LIDAR.decimated(6), angle_min=-math.pi, angle_max=math.pi,
                    range_max=options['range'])
    col, row = (2, 6)
    visited = set()
    frames = []
    for _ in range(32):
        x, y = room.cell_centre(col, row)
        pose = (x, y, 0.0)
        belief.integrate(pose, room.scan(pose, lidar), lidar.angles(),
                         lidar.mount, lidar.range_min, lidar.range_max)
        image = list(belief.to_u8())
        known = belief.to_labmap().occupancy
        index = (ROOM_HEIGHT - 1 - row) * ROOM_WIDTH + col
        visited.add(index)
        # A frontier is a known free cell next to unexplored space. Rank only
        # reachable frontiers, by the actual shortest path through known free space.
        graph = Grid(ROOM_WIDTH, ROOM_HEIGHT, [c != FREE for c in known], connectivity=4)
        start = divmod(index, ROOM_WIDTH)
        frontier = []
        for i, state in enumerate(known):
            if state != FREE or i in visited:
                continue
            r, c = divmod(i, ROOM_WIDTH)
            neighbors = ((r, c - 1), (r, c + 1), (r - 1, c), (r + 1, c))
            if any(0 <= a < ROOM_HEIGHT and 0 <= b < ROOM_WIDTH and known[a * ROOM_WIDTH + b] == UNKNOWN for a, b in neighbors):
                frontier.append((r, c))
        route = None
        if graph.is_valid(start):
            for target in sorted(frontier, key=lambda rc: (abs(rc[0]-start[0]) + abs(rc[1]-start[1]), rc)):
                result = search(graph, start, target, 'astar', 'manhattan')
                if result.found and (route is None or result.cost < route.cost):
                    route = result
        path = [room.cell_centre(c, ROOM_HEIGHT - 1 - r) for r, c in route.path] if route else []
        # Motion between grid centres is only authorised by the physical room.
        # The map and destination selection still only use scans.
        blocked = any(room.is_blocked(*p) for p in path)
        frames.append({'pose': pose, 'cells': image, 'path': path,
                       'frontiers': len(frontier), 'blocked': blocked})
        if not path or blocked:
            break
        row, col = room.grid(*path[-1])[::-1]
    return {'frames': frames}


def grasping(options, spec):
    from coco_lab import arm, grasp_assist as assist

    item = next(o for o in spec['catalog'] if o['id'] == options['item'])
    obj = dict(item, z=options['height'], support='rack')
    band = assist.band_height(obj, 0)
    reasons = assist.static_check(obj)
    near, far = assist.WINDOW
    ahead = (near + far) / 2 + options['offset'] / 1000
    if not reasons and not near <= ahead <= far:
        reasons.append('outside_window')
    script = assist.pick_script(ahead, band) if not reasons else None
    if not reasons and script is None:
        reasons.append('out_of_reach')
    path = [] if script is None else [arm.fk(*waypoint[1]) for waypoint in script]
    return {'ahead': ahead, 'width': assist.width(obj), 'band': band, 'near': near, 'far': far,
            'reasons': reasons, 'path': path}


def _map_rects(spec):
    dx, dy = spec['world_to_map']
    return [[b['center'][0] + dx - b['size'][0] / 2, b['center'][1] + dy - b['size'][1] / 2,
             *b['size'][:2]] for b in spec['boxes']]


def dynamic(options, spec):
    from coco_lab.arena import InputEvent
    from coco_lab.games import RUSH_HOUR, YIELD_SETUP

    arena = Arena(spec, SEED, lidar_every=12, hash_version=3)
    crossing = RUSH_HOUR['aisle_to_dispatch']
    dx, dy = spec['world_to_map']
    if options['scene'] == 'lane':
        # The tested head-on setup that hands the robot right of way.
        x, y, heading = 24.0, 11.0, math.pi
        gx, gy = 18.0, 11.0
    else:
        x, y = crossing['staging']
        gx, gy = crossing['across']
        heading = -math.pi / 2
    goal = (gx + dx, gy + dy)
    setup = ['actors.on=1']
    if options['rule'] == 'both':
        setup.extend(YIELD_SETUP)
    elif options['rule'] == 'stop':
        setup.append(YIELD_SETUP[0])
    arena.step([InputEvent(tick=arena.tick, kind='kidnap', x=x+dx, y=y+dy, theta=heading, has_theta=True),
                *(InputEvent(tick=arena.tick, kind='config', choice=setting) for setting in setup)])
    actor = arena.subsystems['actors']
    avoid = arena.subsystems.get('avoid')
    frames = []
    contacts = holds = waits = 0
    start_at = options['delay']
    for i in range(400 + start_at):
        inputs = [InputEvent(tick=arena.tick, kind='goal', x=goal[0], y=goal[1])] if i == start_at else []
        tick = arena.step(inputs)
        contacts += tick.contact
        held = actor.holding()
        holds += any(h for h, a in zip(held, actor.actors) if a['actor'] == 'forklift')
        view = avoid.view() if avoid else {}
        waits += view.get('state') == 'waiting'
        if i % 4 == 0 or tick.arrived:
            forklifts = [{'pose': pos, 'held': h, 'size': a['footprint']}
                         for pos, h, a in zip(actor.poses(), held, actor.actors) if a['actor'] == 'forklift']
            frames.append({'time': tick.t_world, 'pose': tick.pose, 'forklifts': forklifts,
                           'waiting': view.get('state') == 'waiting',
                           'replans': view.get('replans', 0), 'route': arena.waypoints[arena.wp_index:],
                           'contacts': contacts, 'holds': holds, 'waits': waits})
        if tick.arrived:
            break
    return {'frames': frames, 'goal': goal, 'walls': _map_rects(spec)}


@lru_cache(maxsize=1)
def _fleet_world(spec_json):
    from coco_lab.exp_scenarios import World

    return World(json.loads(spec_json))


def multirobot(options, spec_json):
    from coco_lab import fleet

    world = _fleet_world(spec_json)
    swap = options['swap']
    # This is the rack-aisle swap fixture covered by the fleet's model tests.
    robots = [{'start': [17.1, 17.1, 0.0], 'goal': [23.1, 17.1] if swap else [21.3, 17.1]},
              {'start': [23.1, 17.1, math.pi], 'goal': [17.1, 17.1] if swap else [26.7, 17.1]},
              {'start': [17.1, 13.5, 0.0], 'goal': [22.5, 13.5]},
              {'start': [28.5, 13.5, math.pi], 'goal': [23.7, 13.5]}][:options['count']]
    dx, dy = world.spec['world_to_map']
    frames = [[(r['start'][0] - dx, r['start'][1] - dy, r['start'][2]) for r in robots]]

    def capture(model, ticks):
        if model.ticks % 5 == 0 or model.finished() or model.deadlocked():
            frames.append([tick.pose for tick in ticks])

    data = fleet.run(world, robots, options['algorithm'], SEED, 1000, on_tick=capture)
    metrics = data['metrics']
    return {'frames': frames, 'goals': [(r['goal'][0]-dx, r['goal'][1]-dy) for r in robots],
            'walls': _map_rects(world.spec), 'status': data['status'],
            'deadlocked': metrics['deadlocked_robots'], 'conflicts': metrics['plan_conflicts']}
