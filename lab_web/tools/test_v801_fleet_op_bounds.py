# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""
v8.0.1, the seventh look at shared links: the Fleet view's replay of one run (arena_glue._fleet_op) refuses a run index
the experiment does not have, as the diagnosis op does. Before, ``xrun=-1`` replayed the last run while the page said
"run -1", and a word gave a raw Python error.
"""
import importlib.util
import json
from pathlib import Path

import pytest

REPO = Path(__file__).resolve().parents[2]
SPEC = json.dumps({'schema': 'coco.experiment.v1', 'title': 'Fleet: planners compared', 'world': 'coco_depot_v1',
                   'family': 'multirobot', 'seed': 1, 'algorithms': [{'name': 'cbs'}],
                   'scenarios': {'kind': 'suite', 'id': 'multi-depot-30', 'version': 1}, 'limits': {'max_ticks': 6000}})


def _glue():
    spec = importlib.util.spec_from_file_location('v801_fleet_glue', REPO / 'lab_web/src/arena/arena_glue.py')
    glue = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(glue)
    return glue


@pytest.mark.parametrize('index', [-1, 30, 10 ** 9, '3', True, 1.5, None])
def test_a_run_the_experiment_does_not_have_is_refused(index):
    glue = _glue()
    n = json.loads(glue.experiment('plan', SPEC))['n_runs']
    assert n == 30
    with pytest.raises(ValueError, match='Invalid run index'):
        glue.experiment('fleet_replay', SPEC, json.dumps({'index': index}))
