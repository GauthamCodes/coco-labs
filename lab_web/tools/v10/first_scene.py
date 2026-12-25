# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""
V10: what COCO measures at the start of Home's first scene, before the live model has loaded.

The same model that drives in the browser runs here for one tick: the Depot, a free drive, COCO set down in the
aisle. Out comes its own scan (every one of its rays), where it stands and where people and forklifts are.

    python3 lab_web/tools/v10/first_scene.py X Y THETA OUT.json [--ticks N]
"""

import argparse
import json
import math
from pathlib import Path

from coco_lab import arena, games

REPO = Path(__file__).resolve().parents[3]


def scene(x: float, y: float, theta: float, ticks: int = 1):
    """Set COCO down at (x, y, theta), let ``ticks`` go by, and return what its model then holds."""
    spec = json.loads((REPO / 'worlds' / 'coco_depot_v1.json').read_text())
    a = arena.Arena(spec, 1, hash_version=3)
    first = [{'tick': 0, 'kind': 'kidnap', 'x': x, 'y': y, 'theta': theta, 'has_theta': True},
             *games.setup_inputs('fetch_rush', 1, 1, yielding=True)]
    for k in range(ticks):
        t = a.step([arena.InputEvent(**e) for e in first] if k == 0 else [])
    lidar = a.lidar
    acts = a.subsystems.get('actors')
    return {
        'about': 'coco_lab, one free drive in the Depot (tools/v10/first_scene.py)', 'tick': t.tick,
        'pose': [round(v, 4) for v in t.pose],
        'lidar': {'min': lidar.angle_min, 'max': lidar.angle_max, 'samples': lidar.samples,
                  'range_max': lidar.range_max, 'mount': list(lidar.mount)},
        'ranges': [round(r, 3) if math.isfinite(r) else None for r in t.ranges],
        'actors': [[act['id'], *[round(v, 3) for v in p]] for act, p in zip(acts.actors, acts.poses())] if acts else [],
    }


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('at', nargs=3, type=float)
    p.add_argument('out')
    p.add_argument('--ticks', type=int, default=1)
    o = p.parse_args()
    s = scene(*o.at, ticks=o.ticks)
    Path(o.out).write_text(json.dumps(s, separators=(',', ':')) + '\n')
    print(s['pose'], len(s['ranges']), 'rays,', sum(r is not None for r in s['ranges']), 'hits,', s['actors'])
