#!/usr/bin/env python3
# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""
R6.B3: the native (CPython) records of the Fleet view's suite experiment, for the browser check.

    python tools/r6/fleet_native.py INDEX [INDEX ...]   ->  {index: {status, chain, metrics}}

The spec is the Fleet view's own (lab_web/src/fleet/fleet_model.ts fleetSpec with all three
planners), so a run index names the same run in both; tools/r6/fleet_e2e.mjs compares them.
"""
import json
import os
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / 'coco_lab'))
os.environ.setdefault('COCO_WORLDS', str(REPO / 'worlds'))

from coco_lab import experiments as ex  # noqa: E402

SPEC = {'schema': 'coco.experiment.v1', 'title': 'Fleet: planners compared', 'world': 'coco_depot_v1',
        'family': 'multirobot', 'seed': 1,
        'algorithms': [{'name': 'independent'}, {'name': 'prioritised'}, {'name': 'cbs'}],
        'scenarios': {'kind': 'suite', 'id': 'multi-depot-30', 'version': 1},
        'limits': {'max_ticks': 6000}}

if __name__ == '__main__':
    p = ex.plan(SPEC)
    out = {}
    for i in (int(x) for x in sys.argv[1:]):
        r = ex.run_one(p['runs'][i])
        out[i] = {'status': r['status'], 'chain': r['chain'],
                  'metrics': {k: v for k, v in r['metrics'].items() if k != 'compute_ms'}}
    print(json.dumps({'experiment': p['id'], 'runs': out}))
