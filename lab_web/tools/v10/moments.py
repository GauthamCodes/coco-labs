# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""
V10: the moments that the site's pictures show, from COCO's own model: the same coco_lab that drives in the browser.

Each one is a drive of its own: a world, COCO set down somewhere, a goal if it has one, and the time that has gone by. Out comes what the model then
holds: its scan, people and forklifts, the path its planner found, and for the chapters their subject (moment by moment below). tools/v10/scene_pictures.mjs
runs it and takes the pictures; nothing in them is drawn that is not in here.

    python3 lab_web/tools/v10/moments.py OUTDIR [NAME ...]      -> OUTDIR/NAME.json
"""
import json
import sys
from pathlib import Path

from coco_lab import arena, games
from coco_lab import worldspec_v3 as v3

sys.path.insert(0, str(Path(__file__).resolve().parent))
from places import KIDNAP, moment, REPO  # noqa: E402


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


MOMENTS = {
    # the Drive page: COCO at the crossing in front of the racks, a forklift passing; and at the foot of a ramp
    'depot': lambda: drive('coco_depot_v1', (25.0, 8.4, 1.75), 36.0, goal=(24.2, 17.3)),
    'proving': lambda: drive('coco_arena_v1', (1.5, 2.0, 0.0)),
    # Fetch a coloured rod: COCO in front of the four of them
    'rods': lambda: with_objects(games.FETCH_COLOUR_LEVEL, drive(games.FETCH_COLOUR_LEVEL, (21.55, 7.25, 1.35), 24.0)),
}

if __name__ == '__main__':
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    for name in sys.argv[2:] or MOMENTS:
        m = MOMENTS[name]()
        (out / f'{name}.json').write_text(json.dumps(m, separators=(',', ':')) + '\n')
        print(name, m['pose'], sum(r is not None for r in m['ranges']), 'hits', len(m.get('plan', [])), 'points of the path')
