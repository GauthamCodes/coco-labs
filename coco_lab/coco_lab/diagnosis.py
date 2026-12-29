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

"""Explain observable experiment failures from a verified replay."""
from collections import deque
from typing import NamedTuple

from . import experiments, numerics
from .costmap import InflationParams, INSCRIBED, LETHAL
from .exp_families import COSTMAPS
from .grid import Grid
from .localise import OK_XY, OK_YAW
from .move_arena import PROGRESS_RADIUS, PROGRESS_TIME
from .numerics import math
from .search import collect, search_events

# Require several alternating steering decisions within the model's progress window.
STEERING_REVERSALS = 3


class _DriveSample(NamedTuple):
    time: float
    xy: tuple[float, float]
    turn: float | None
    cycle: int | None
    prefers_rotation: bool


def _prefers_rotation(decision):
    if decision is None or decision.status != 'ok' or decision.v != 0 or decision.w == 0:
        return False
    forward_costs = [c.cost for c in decision.candidates if c.valid and c.v > 0]
    return (decision.chosen >= 0 and bool(forward_costs)
            and decision.candidates[decision.chosen].cost < min(forward_costs))


def _drive_step(tick, decision):
    """Save a decision and measurements without retaining the full scan."""
    valid = [x for x in tick.ranges if math.isfinite(x) and x >= 0]
    return {
        'tick': tick.tick,
        'scan_min_m': min(valid, default=None),
        'scan_count': len(valid),
        'velocity': [tick.v, tick.w],
        'requested_velocity': None if decision is None else [decision.v, decision.w],
        'controller_status': None if decision is None else decision.status,
        'planner_statuses': [p.result.status for p in tick.plans],
    }


def _pose_error(state):
    if state.belief is None:
        return None
    x, y, yaw = state.pose
    bx, by, byaw = state.belief
    yaw_error = yaw - byaw
    return [math.hypot(x - bx, y - by), abs(math.atan2(math.sin(yaw_error), math.cos(yaw_error)))]


def _planning_facts(descriptor, status):
    """Inspect the same layers and test reachability with the safety margin removed."""
    if descriptor['family'] != 'planning' or descriptor.get('code_sha256'):
        return {}
    if status not in ('start_blocked', 'goal_blocked', 'no_path'):
        return {}
    world = experiments.world(descriptor['world'])
    lab_map = world.lab_map
    cfg = descriptor['params']
    params = InflationParams(
        cfg['inflation_radius'], cfg['cost_scaling_factor'], cfg['robot_radius'])
    layers, _ = COSTMAPS.get(world, params, cfg['connectivity'], cfg['cost_weight'])
    start = lab_map.cell_at(*descriptor['scenario']['start'][:2])
    goal = lab_map.cell_at(*descriptor['scenario']['goal'][:2])
    if status == 'no_path':
        if descriptor['name'] not in ('astar', 'dijkstra') or start is None or goal is None:
            return {}
        grid = Grid(lab_map.width, lab_map.height, blocked=[v == LETHAL for v in layers.static],
                    connectivity=cfg['connectivity'])
        if not grid.is_valid(start) or not grid.is_valid(goal):
            return {}
        base = collect(search_events(grid, start, goal, algorithm='dijkstra'))
        return {'path_without_inflation': base.status == 'found'}
    endpoint, cell = ('goal', goal) if status == 'goal_blocked' else ('start', start)
    if cell is None:
        return {'endpoint_cost': {'endpoint': endpoint, 'cell': None}}
    index = cell[0] * lab_map.width + cell[1]
    return {'endpoint_cost': {
        'endpoint': endpoint, 'cell': list(cell), 'static': layers.static[index],
        'inflation': layers.inflation[index], 'combined': layers.combined[index],
    }}


def _terminal_cause(record, descriptor, facts):
    status = record['status']
    endpoint = facts.get('endpoint_cost')
    if endpoint and endpoint.get('cell') is not None:
        if endpoint['endpoint'] == 'goal' and endpoint['static'] == LETHAL:
            return 'goal_in_lethal_cost'
        if endpoint['static'] == 0 and endpoint['inflation'] >= INSCRIBED:
            return 'blocked_by_inflation'
    if status == 'no_path' and facts.get('path_without_inflation') is True:
        return 'blocked_by_inflation'
    first, last = facts.get('initial_pose_error'), facts.get('final_pose_error')
    if status == 'not_localised' and first and last:
        outside_and_worsened = any(
            after > limit and after - before > limit
            for before, after, limit in zip(first, last, (OK_XY, OK_YAW))
        )
        if outside_and_worsened:
            return 'localisation_divergence'
    if (status == 'failed_to_make_progress'
            and facts.get('steering_reversals', 0) >= STEERING_REVERSALS
            and facts['progress_window_displacement_m'] <= PROGRESS_RADIUS):
        return 'oscillation'
    if status == 'failed_to_make_progress' and facts.get('rotation_only_cycles'):
        return 'turning_in_place'
    if status == 'deadlock' and facts.get('fleet_wait_cycle') is True:
        return 'deadlock'
    if status == 'timeout' and record['metrics'].get('ticks') == descriptor['max_ticks']:
        return 'timeout'
    return 'unknown'


def explain_failure(descriptor, expected_chain):
    """Re-run one descriptor, check its chain, and explain only recorded evidence."""
    samples = deque()
    facts = {}
    latest = []
    last_plan = None
    step_period = None

    def observe(arena, state):
        nonlocal last_plan, step_period
        step_period = arena.dt
        move = arena.subsystems.get('move')
        decision = move.last if move is not None else None
        step = _drive_step(state, decision)
        latest[:] = [step]
        if step['planner_statuses']:
            last_plan = {'tick': step['tick'], 'statuses': step['planner_statuses']}
        error = _pose_error(state)
        if error is not None:
            facts.setdefault('initial_pose_error', error)
            facts['final_pose_error'] = error
        samples.append(_DriveSample(
            state.t_world, state.pose[:2], None if decision is None else decision.w,
            None if move is None else move.cycle,
            move is not None and move.controller == 'dwa' and _prefers_rotation(decision)))
        while samples[0].time < state.t_world - PROGRESS_TIME:
            samples.popleft()

    def observe_fleet(fleet, states):
        facts['fleet_wait_cycle'] = fleet.deadlocked()
        latest[:] = [_drive_step(state, None) for state in states]

    callbacks = {'control': observe, 'localisation': observe, 'multirobot': observe_fleet}
    callback = callbacks.get(descriptor['family'])
    record = experiments.run_one(descriptor, on_tick=callback, twice=False)
    if record['chain'] != expected_chain or record['success']:
        raise ValueError('The replay did not match this failed run.')
    if descriptor['family'] == 'fulltask' and record.get('record'):
        from . import games
        with numerics.version(3):
            world = experiments.world(descriptor['world'])
            replay = games.play(world.spec, record['record'], observe)
        if replay['hash_chain'] != record['game_chain']:
            raise ValueError('The game trace did not match this failed run.')
    if samples:
        directions = [1 if sample.turn > 0 else -1 for sample in samples if sample.turn]
        facts['steering_reversals'] = sum(a != b for a, b in zip(directions, directions[1:]))
        x0, y0 = samples[0].xy
        displacement = max(math.hypot(x - x0, y - y0) for x, y in (s.xy for s in samples))
        facts['progress_window_displacement_m'] = displacement
        # Allow the two ticks at the progress-window boundaries to fall outside the samples.
        if (record['status'] == 'failed_to_make_progress' and displacement == 0
                and samples[-1].time - samples[0].time >= PROGRESS_TIME - 2 * step_period
                and len(set(directions)) == 1 and all(s.prefers_rotation for s in samples)
                and samples[-1].cycle - samples[0].cycle + 1 == len(samples)):
            facts['rotation_only_cycles'] = len(samples)
    if last_plan:
        facts['last_plan'] = last_plan
    if record['status'] == 'timeout':
        facts['tick_limit'] = descriptor['max_ticks']
    facts.update(_planning_facts(descriptor, record['status']))
    return {
        'version': 1,
        'cause': _terminal_cause(record, descriptor, facts),
        'tick': latest[-1]['tick'] if latest else record['fail_tick'],
        'failure_index': record['fail_tick'],
        'status': record['status'],
        'method': record['algorithm'],
        'chain': record['chain'],
        'steps': latest,
        'facts': facts,
    }
