# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""
V9: the searches that the lesson "A* against Dijkstra" draws beside its exercise and at its end.

COCO's model (coco_lab) runs them here, once, into lab_web/src/lesson/runs.json, so the picture answers while the reader
moves the slider. The model gives the same every time: test/v9_lesson.test.ts runs some of them again and compares.

- depot: weighted A* on the exercise's three routes, for every w the slider can have. For each w: the squares it checked
  on all three routes together (one bit each, as the change from the w before), and each route's length, count and path.
- octile: A* on the recorded floor of the race with a better guess than the straight line, the one the next lesson asks for.

From the repository's root:
  PYTHONPATH=coco_lab:coco_config:coco_schemas:coco_schemas/coco_schemas/gen python3 lab_web/tools/v9/make_lesson_runs.py
"""

import base64
import gzip
import json
from pathlib import Path

from coco_lab import exp_families, experiments
from coco_lab.grid import Grid
from coco_lab.search import collect, search_events

LAB_WEB = Path(__file__).resolve().parents[2]
GENERATED = LAB_WEB / 'public' / 'generated'
EXERCISE = 'm1-tune-weight'
EXPAND, PATH = 1, 3  # coco_lab.trace's kinds
LETHAL = 254
#: a step from one square to the next, as one digit: clockwise from north
STEPS = [(-1, 0), (-1, 1), (0, 1), (1, 1), (1, 0), (1, -1), (0, -1), (-1, -1)]


def packed(data):
    """Bytes for a JSON file: compressed (the same every time), as text."""
    return base64.b64encode(gzip.compress(bytes(data), 9, mtime=0)).decode()


def bits(cells, n):
    """One bit per square, the first square in the highest bit."""
    out = bytearray((n + 7) // 8)
    for i in cells:
        out[i >> 3] |= 128 >> (i & 7)
    return out


def rows(events, width):
    """The squares a search checked, and its path, as indices into the map."""
    return [[r[1] * width + r[2] for r in events if r[0] == kind] for kind in (EXPAND, PATH)]


def depot():
    """Weighted A* on the course's own scenarios, once for every step of the slider."""
    course = json.loads((GENERATED / 'course.json').read_text())
    exercise = course['exercises'][EXERCISE]
    slider = exercise['params']['heuristic_weight']
    steps = round((slider['max'] - slider['min']) / slider['step'])
    floor = experiments.world(exercise['world']).lab_map
    width, n = floor.width, floor.width * floor.height
    before, changes, runs = bytearray((n + 7) // 8), bytearray(), []
    for k in range(steps + 1):
        weight = round(slider['min'] + k * slider['step'], 1)
        plan = experiments.plan({
            'schema': 'coco.experiment.v1', 'title': 'lesson', 'world': exercise['world'], 'family': 'planning', 'seed': 1,
            'algorithms': [{'name': 'weighted_astar', 'params': {'heuristic_weight': weight}}],
            'scenarios': {'kind': 'inline', 'scenarios': exercise['public_scenarios']}})
        seen, routes = set(), []
        for run in plan['runs']:
            events = []
            metrics = experiments.run_one(run, sink=events.append, twice=False)['metrics']
            checked, path = rows(events, width)
            seen.update(checked)
            walk = ''.join(str(STEPS.index((b // width - a // width, b % width - a % width))) for a, b in zip(path, path[1:]))
            routes.append([round(metrics['path_length_m'], 3), metrics['expansions'], path[0], walk])
        now = bits(seen, n)
        changes += bytes(a ^ b for a, b in zip(now, before))
        before = now
        runs.append(routes)
    # what stands on each square, as every map of the lesson has it (search_race.ts, Floor)
    layers, _ = next(iter(exp_families.COSTMAPS.items.values()))
    kinds = [3 if here else 2 if cost >= 253 else 1 if cost else 0 for here, cost in zip(floor.occupancy, layers.combined)]
    return {'world': exercise['world'], 'width': width, 'height': floor.height, 'resolution': floor.resolution,
            'kinds': packed(kinds), 'checked': packed(changes), 'runs': runs}


def octile():
    """The race's trip once more, on its recorded costmap, with the shortest way over open squares as the guess."""
    race = json.loads((GENERATED / 'v9' / 'search_race.json').read_text())
    n = race['width'] * race['height']
    raw = gzip.decompress((GENERATED / 'v9' / 'search_race.bin.gz').read_bytes())
    grid = Grid(race['width'], race['height'], blocked=[bool(v) for v in raw[:n]], cost=[float(v) for v in raw[n:2 * n]],
                connectivity=8, corner_cutting=True, cost_weight=2.0)
    events = []
    out = collect(search_events(grid, tuple(race['start']), tuple(race['goal']), 'astar', 'octile'), events.append)
    checked, _ = rows(events, race['width'])
    return {'squares': len(checked), 'cost': out.cost, 'checked': packed(bits(checked, n))}


if __name__ == '__main__':
    out = {'schema': 'coco_lab.lesson_runs', 'version': 1, 'evidence': 'MODEL: coco_lab, on the Depot and on the costmap recorded for the race',
           'depot': depot(), 'octile': octile()}
    (LAB_WEB / 'src' / 'lesson' / 'runs.json').write_text(json.dumps(out, separators=(',', ':')) + '\n')
    print({k: len(json.dumps(v)) for k, v in out.items()}, out['octile']['squares'], out['octile']['cost'])
