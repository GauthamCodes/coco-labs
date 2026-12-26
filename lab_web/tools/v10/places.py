# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""
V10: what COCO's model holds at each place where a drive or a challenge begins (src/game/places.ts), before the live model has loaded.

The same model that drives in the browser runs here, with the same first inputs. Out comes its own scan (every one of its rays), where it stands,
and where people and forklifts are. The page draws them in the picture's own frame until the live model has something to say.

    python3 lab_web/tools/v10/places.py [PLACE ...]      -> lab_web/public/scene/at-PLACE.json
"""
import json
import math
import sys
from pathlib import Path

from coco_lab import arena, games

REPO = Path(__file__).resolve().parents[3]
OUT = REPO / 'lab_web' / 'public' / 'scene'
KIDNAP = {'tick': 0, 'kind': 'kidnap', 'has_theta': True}


def _setup(game, arg, rules, mode=None):
    return games.setup_inputs(game, arg, rules, mode=mode, yielding=None if game in games.GAMES else True)


#: place -> (world, the first inputs, ticks gone by): as src/arena/arena_glue.py and src/game/session.ts begin that drive
PLACES = {
    'aisle': ('coco_depot_v1', lambda: [{**KIDNAP, 'x': 27.5, 'y': 16.95, 'theta': 0.0}, *games.setup_inputs('fetch_rush', 1, 1, yielding=True)], 19),
    'hall': ('coco_depot_v1', lambda: games.setup_inputs('fetch_rush', 1, 1, yielding=True), 1),
    'proving': ('coco_arena_v1', list, 1),
    'rod': (games.FETCH_COLOUR_LEVEL, lambda: _setup('fetch_colour', 'red', games.FETCH_COLOUR_RULES), 1),
    'forklifts': ('coco_depot_v1', lambda: _setup('rush_hour', 'aisle_to_dispatch', 1), 1),
    'deliver': ('coco_depot_v1', lambda: _setup('fetch_rush', 1, games.FETCH_RUSH_RULES, 'phone'), 1),
}


def moment(a, t):
    """What is drawn of a tick: the place, the scan and who else is there."""
    lidar, acts = a.lidar, a.subsystems.get('actors')
    return {
        'tick': t.tick, 'pose': [round(v, 4) for v in t.pose],
        'lidar': {'min': lidar.angle_min, 'max': lidar.angle_max, 'samples': lidar.samples, 'range_max': lidar.range_max, 'mount': list(lidar.mount)},
        'ranges': [round(r, 3) if math.isfinite(r) else None for r in t.ranges],
        'actors': [[act['id'], *[round(v, 3) for v in p]] for act, p in zip(acts.actors, acts.poses())] if acts else [],
    }


def place(name):
    """Return the moment at which the drive at ``name`` begins."""
    world, first, ticks = PLACES[name]
    a = arena.Arena(json.loads((REPO / 'worlds' / f'{world}.json').read_text()), 1, hash_version=3)
    for k in range(ticks):
        t = a.step([arena.InputEvent(**e) for e in first()] if k == 0 else [])
    return {'about': 'coco_lab, the first moment of a drive (tools/v10/places.py)', **moment(a, t)}


if __name__ == '__main__':
    for name in sys.argv[1:] or PLACES:
        s = place(name)
        (OUT / f'at-{name}.json').write_text(json.dumps(s, separators=(',', ':')) + '\n')
        print(name, s['pose'], len(s['ranges']), 'rays,', sum(r is not None for r in s['ranges']), 'hits,', len(s['actors']), 'actors')
