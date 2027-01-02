# Copyright 2026 Gautham Anil
#
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
#
#     http://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.

"""Diagnoses use the same COCO-Bench run chains as the failure records."""
import json
from pathlib import Path

from coco_lab import experiments
from coco_lab.diagnosis import explain_failure
import pytest

DOCS = Path(__file__).resolve().parents[2] / 'docs' / 'v2'


def _recorded_case(root, scenario, status):
    path = DOCS / root
    p = experiments.plan(json.loads((path / 'spec.json').read_text()))
    rows = (json.loads(line) for line in (path / 'runs.jsonl').read_text().splitlines())
    row = next(r for r in rows if r['scenario'] == scenario and r['status'] == status)
    return p['runs'][row['index']], row['chain']


@pytest.mark.parametrize('root, scenario, status, cause', [
    ('r6/bench/multi-depot-30/multirobot/public', 'm002', 'deadlock', 'deadlock'),
    ('r6/bench/loc-kidnap-20/localisation/public',
     'q001', 'not_localised', 'localisation_divergence'),
    ('r3/bench/ctrl-dynamic-30/control/public', 'd001_yield', 'timeout', 'timeout'),
    ('r3/bench/ctrl-corners-30/control/public', 't026', 'failed_to_make_progress', 'oscillation'),
    ('r3/bench/arena-nav-50/control/public', 's001', 'failed_to_make_progress',
     'turning_in_place'),
    ('r3/bench/arena-nav-50/control/public', 's005', 'failed_to_make_progress',
     'turning_in_place'),
    ('r3/bench/ctrl-corridor-30/control/public', 'k025', 'failed_to_make_progress', 'unknown'),
    ('r3/bench/ctrl-corridor-30/control/public', 'k026', 'failed_to_make_progress', 'unknown'),
    ('r3/bench/ctrl-corridor-30/control/public', 'k009', 'no_valid_control', 'unknown'),
])
def test_recorded_failure(root, scenario, status, cause):
    descriptor, chain = _recorded_case(root, scenario, status)
    answer = explain_failure(descriptor, chain)
    assert answer['chain'] == chain
    assert answer['status'] == status
    assert answer['cause'] == cause
    assert answer['steps'][0]['tick'] == answer['tick']
    if cause == 'turning_in_place':
        assert answer['facts']['rotation_only_cycles'] > 0
        assert answer['facts']['progress_window_displacement_m'] == 0


def _planning_case(world, scenarios, radius):
    plan = experiments.plan({
        'schema': 'coco.experiment.v1', 'family': 'planning', 'world': world,
        'algorithms': [{'name': 'astar', 'params': {
            'robot_radius': radius, 'inflation_radius': radius,
        }}],
        'scenarios': scenarios,
    })
    descriptor = plan['runs'][0]
    r = experiments.run_one(descriptor)
    assert not r['success']
    return explain_failure(descriptor, r['chain'])


def test_bench_narrow_route_blocked_by_inflation():
    answer = _planning_case('coco_depot_v1', {
        'kind': 'suite', 'id': 'depot-narrow-30', 'version': 1,
    }, radius=1.0)
    assert answer['cause'] == 'blocked_by_inflation'
    assert answer['facts']['path_without_inflation'] is True
    assert answer['tick'] is None  # this family records search events, not drive ticks


def test_bench_route_with_goal_inside_lethal_map_cell():
    suite = experiments.suite('arena-nav-50', version=1)
    source = suite['scenarios'][0]
    world = experiments.world(suite['world'])
    # Probe an occupied boundary cell on the same benchmark map and keep the start and seed.
    goal = world.lab_map.cell_centre(379, 258)
    answer = _planning_case(suite['world'], {'kind': 'inline', 'scenarios': [{
        'id': source['id'] + '-blocked-goal', 'start': source['start'],
        'goal': list(goal), 'seed': source['seed'],
    }]}, radius=1.0)
    assert answer['status'] == 'goal_blocked'
    assert answer['cause'] == 'goal_in_lethal_cost'
    assert answer['facts']['endpoint_cost']['static'] == 254
