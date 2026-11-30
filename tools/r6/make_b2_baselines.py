#!/usr/bin/env python3
# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""
R6.B2: COCO-Bench v1 baselines for the API built-ins (MODEL), by R3.2's procedure.

    python tools/r6/make_b2_baselines.py [--workers N] [--only SUITE/FAMILY ...] [--list]

tools/r3/make_baselines.py, unchanged, with two differences: only the R6.B2 built-ins
(experiments.API_BUILTINS) run, at their defaults, and the export goes to docs/v2/r6/bench/ so
the committed R3 baselines are untouched. The same public scenarios and the same reference
held-out draw (``leaderboard.held_out_seed(suite, 'reference-v1')``); tiers.json alike.
loc-global-20 is skipped (EKF + scan matching is a tracker: it needs a start pose).
"""
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / 'tools' / 'r3'))

import make_baselines as mb  # noqa: E402

mb.OUT = REPO / 'docs' / 'v2' / 'r6' / 'bench'
_jobs = mb.jobs


def algorithms(sid, family):
    allowed = mb.B.SUITES.get(sid, {}).get('algorithms')
    names = [n for n in mb.ex.API_BUILTINS.get(family, ()) if not allowed or n in allowed]
    return [{'name': n} for n in names]


def jobs():
    return [(sid, fam) for sid, fam in _jobs()
            if fam in mb.ex.API_BUILTINS and sid != 'loc-global-20' and algorithms(sid, fam)]


mb.algorithms, mb.jobs = algorithms, jobs

if __name__ == '__main__':
    sys.exit(mb.main())
