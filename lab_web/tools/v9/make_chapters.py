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
    """A run's guesses at every update. Their order means nothing, so they are sorted to pack well: by strips of half a metre."""
    offsets, x, y = (a[f'run.{run}.particles.{k}'] for k in ('offset', 'x', 'y'))
    n = int(np.diff(offsets).max())
    assert (np.diff(offsets) == n).all()
    x, y = x.reshape(-1, n), y.reshape(-1, n)
    order = np.lexsort((y, np.round(2 * x)), axis=1)
    return {k: pack(np.take_along_axis(v, order, 1).T, 0.05) for k, v in (('x', x), ('y', y))}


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


ALL = {f.__name__: f for f in (arena, mapping, where, walls)}

if __name__ == '__main__':
    for name in sys.argv[1:] or ALL:
        ALL[name]()
