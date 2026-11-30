#!/usr/bin/env python3
# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""
R6.B3: COCO-Bench v1 baselines for the multi-robot suite (MODEL), by R3.2's procedure.

    python tools/r6/make_b3_baselines.py [--workers N]

tools/r3/make_baselines.py, unchanged, for multi-depot-30 / multirobot only: the three fleet
planners at their defaults, the public scenarios and the reference held-out draw
(``leaderboard.held_out_seed(suite, 'reference-v1')``), tiers.json alike; into docs/v2/r6/bench/.
"""
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / 'tools' / 'r3'))

import make_baselines as mb  # noqa: E402

mb.OUT = REPO / 'docs' / 'v2' / 'r6' / 'bench'
SUITE, FAMILY = 'multi-depot-30', 'multirobot'


def algorithms(sid, family):
    return [{'name': n} for n in mb.ex.ALGORITHMS[family]]


def jobs():
    return [(SUITE, FAMILY)]


def spec(sid, family, which, held=None):
    s = _spec(sid, family, which, held)
    s['limits'] = {'max_ticks': 6000}   # a 4-robot fleet drives ~70 s (700 ticks); room for slow ones
    return s


_spec = mb.spec
mb.algorithms, mb.jobs, mb.spec = algorithms, jobs, spec

if __name__ == '__main__':
    sys.exit(mb.main())
