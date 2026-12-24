#!/usr/bin/env python3
# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""
V9 Research: the real route of every scenario in COCO-Bench v1, so that a set of routes can be shown as what it is.

Each route is the reference A* path the set's own features were measured on (coco_lab.bench_v1.reference): MODEL evidence.
The whole-job rounds use the routes stored with the rounds. Only points where a route bends are kept, in centimetres, map
frame. Written to docs/v9/data/sets/routes.json; build_arena_assets.mjs adds each floor's walls and ships it.

    python lab_web/tools/v9/make_set_routes.py [--check]
"""
import argparse
import json
import os
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

REPO = Path(__file__).resolve().parents[3]
OUT = REPO / 'docs' / 'v9' / 'data' / 'sets' / 'routes.json'
SETS = REPO / 'coco_lab' / 'coco_lab' / 'benchmarks'
LEVELS = REPO / 'coco_lab' / 'coco_lab' / 'levels'
sys.path.insert(0, str(REPO / 'coco_lab'))
os.environ.setdefault('COCO_WORLDS', str(REPO / 'worlds'))

from coco_lab import bench_v1, experiments as ex  # noqa: E402


def bends(cells):
    """The first cell, the last one, and every cell where the route changes direction."""
    keep = [cells[0]]
    for a, b, c in zip(cells, cells[1:], cells[2:]):
        if (b[0] - a[0], b[1] - a[1]) != (c[0] - b[0], c[1] - b[1]):
            keep.append(b)
    return keep + [cells[-1]] if len(cells) > 1 else keep


def cm(points):
    return [round(v * 100) for p in points for v in p[:2]]


def planned(world, start, goal):
    cells, _, _ = bench_v1.reference(world, start, goal)
    return cm([world.lab_map.cell_centre(r, c) for r, c in bends(cells)])


def rounds(scenarios):
    """The whole job: COCO's start, to each thing and on to where it goes, as stored with the round."""
    rush = json.loads((LEVELS / 'coco_depot_v1.fetch_rush.r5.json').read_text())['rounds']['phone']
    colour = json.loads((LEVELS / 'coco_depot_colours_v1.fetch_colour.json').read_text())['rounds']
    return [[cm(route) for route in (colour[s['colour']] if s.get('colour') else rush[str(s['round'])])['routes']] for s in scenarios]


def one(path):
    s = json.loads(Path(path).read_text())
    if s['world'] is None:
        return s['id'], {'world': 'coco_depot_v1', 'routes': rounds(s['scenarios'])}
    w = ex.world(s['world'])
    out = {'world': s['world'], 'routes': [
        [planned(w, r['start'], r['goal']) for r in x.get('robots', [x])] for x in s['scenarios']]}
    if any('kidnap' in x for x in s['scenarios']):
        out['put_down'] = [cm([x['kidnap']]) for x in s['scenarios']]
    return s['id'], out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--check', action='store_true')
    args = ap.parse_args()
    with ProcessPoolExecutor(3) as pool:
        sets = dict(sorted(pool.map(one, sorted(SETS.glob('*.v1.json')))))
    text = '{"about": "Reference A* routes of COCO-Bench v1 (tools/v9/make_set_routes.py): MODEL, map frame, centimetres", "sets": {\n' + ',\n'.join(
        f'{json.dumps(k)}: {json.dumps(v, separators=(",", ":"))}' for k, v in sets.items()) + '\n}}\n'
    if args.check:
        same = OUT.read_text() == text
        print('the committed routes are' + ('' if same else ' NOT') + ' what the planner gives')
        sys.exit(0 if same else 1)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(text)
    print({k: len(v['routes']) for k, v in sets.items()}, len(text), 'bytes')


if __name__ == '__main__':
    main()
