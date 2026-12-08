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
    else:
        raise ValueError(f'Unknown concept: {kind}')
    return json.dumps(result, allow_nan=False, separators=(',', ':'))
