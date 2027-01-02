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
"""
R6.B3: a fleet of 2-4 COCOs in one world (MODEL only: no ROS, no Gazebo, no LIVE).

Each robot is its own Arena (the same differential-drive kinematic model, LiDAR, planner and
waypoint driver as one COCO); every robot sees the others as moving discs, in its scan and as
solid bodies it cannot drive into (the Arena's moving-body rule, M2.5). Its frames are
namespaced ``robot_<n>/odom``, ``robot_<n>/base_link`` (ROS's multi-robot convention) under one
``map``.

The fleet plan comes from :mod:`coco_lab.mapf` (a timed path per robot on the roadmap). It is
EXECUTED with an action-dependency rule (after Hoenig et al. 2019): a robot may drive into a
roadmap cell only after every robot the plan puts in that cell EARLIER has left it (reached
its next cell). Real robots never keep the plan's timing; this keeps its ORDER. A conflict-free
plan then cannot deadlock; plans that conflict (``independent``) can: a cycle of robots each
waiting for the next is reported as a deadlock, not hidden.

Free Drive: robot ``free`` is driven by its own input events (teleop); it is not in the plan,
and the planned robots do not know where it will go: they stop when it blocks them.
"""
import copy
import hashlib
import struct
from typing import Dict, List, Optional, Sequence, Tuple

from . import mapf, numerics
from .arena import Arena, InputEvent
from .numerics import math

#: a move counts as done when the robot is this close to the next cell's centre (m)
REACHED_M = 0.2
#: the roadmap's cell (m): two COCOs (radius 0.22) standing on the centres of adjacent cells
#: are 0.16 m apart; while they move between centres they can come closer
CELL_M = 0.6
#: and a robot enters a cell only when everyone the plan puts in that cell before it is this
#: far beyond the two radii from the cell's centre (m). It does not keep every two bodies apart:
#: it looks only at those robots and only at that centre, so robots that the plan keeps in
#: different cells can still touch on the way. Such a touch is counted (``contacts``) and not
#: hidden: in docs/v2/r6/bench/multi-depot-30 round m023 under ``prioritised`` has no clash in
#: its plan and one contact (v8.0.1)
ROOM_M = 0.04
#: no robot made progress for this long (s): stalled
STALL_S = 60.0


def frames(n: int) -> List[str]:
    """Return the fleet's TF frames: ``map`` and, per robot, its namespaced odom/base_link."""
    out = ['map']
    for i in range(n):
        out += [f'robot_{i + 1}/odom', f'robot_{i + 1}/base_link', f'robot_{i + 1}/laser']
    return out


class Peers:
    """An Arena subsystem: the other robots of the fleet, as moving discs (x, y, radius)."""

    def __init__(self, arena):
        """Start with no peers."""
        self.others: List[Tuple[float, float, float]] = []

    def config(self, key: str, value: str) -> None:
        """Peers take no configuration."""
        raise ValueError(f'fleet peers take no config ({key})')

    def discs(self):
        """Return the other robots' discs."""
        return list(self.others)

    def on_tick(self, arena) -> None:
        """Nothing per tick: the fleet sets the discs."""

    def on_reset(self, arena) -> None:
        """Nothing on reset."""

    def state_bytes(self) -> bytes:
        """Return the peers' discs, packed."""
        return b''.join(struct.pack('<ddd', *d) for d in self.others)


_ROADMAPS: Dict[Tuple[str, float], mapf.Roadmap] = {}


def roadmap(world, cell_m: float = CELL_M) -> mapf.Roadmap:
    """Give the world's roadmap, built once per world and cell size."""
    key = (world.id, cell_m)
    if key not in _ROADMAPS:
        _ROADMAPS[key] = mapf.roadmap_for(world, cell_m)
    return _ROADMAPS[key]


class Fleet:
    """2-4 COCOs stepped together; the planned ones follow the MAPF plan by its order."""

    def __init__(self, world, robots: Sequence[Dict], algorithm: str, seed: int,
                 cell_m: float = CELL_M, free: Optional[int] = None, node_budget: int = 2000):
        """``robots``: ``[{'start': [x, y, th], 'goal': [x, y]}, ...]`` in the world frame."""
        if not 1 <= len(robots) <= 4:
            raise ValueError('a fleet is 1 to 4 robots')
        self.world, self.n, self.free = world, len(robots), free
        self.dx, self.dy = world.spec['world_to_map']
        self.rm = roadmap(world, cell_m)
        planned = [i for i in range(self.n) if i != free]
        self.starts, self.goals = {}, {}
        for i, r in enumerate(robots):
            sx, sy = r['start'][0] - self.dx, r['start'][1] - self.dy
            gx, gy = r['goal'][0] - self.dx, r['goal'][1] - self.dy
            self.starts[i], self.goals[i] = self.rm.cell_at(sx, sy), self.rm.cell_at(gx, gy)
        with numerics.version(3):
            self.arenas: List[Arena] = []
            for i, r in enumerate(robots):
                spec = copy.deepcopy(world.spec)
                x, y = r['start'][0] - self.dx, r['start'][1] - self.dy
                if i != free and self.starts[i] is not None:
                    x, y = self.rm.centre(self.starts[i])
                spec['start'] = {'x': x, 'y': y, 'theta': float(r['start'][2])}
                a = Arena(spec, (seed + 7919 * i) % (1 << 64), planner='astar', hash_version=3)
                a.subsystems['fleet'] = Peers(a)
                self.arenas.append(a)
        bad = [i for i in planned if self.starts[i] is None or self.goals[i] is None]
        self.plan = {'status': 'blocked' if bad else 'found', 'paths': None, 'soc': None,
                     'makespan': None, 'plan_conflicts': None, 'expansions': 0, 'nodes': 0}
        from time import perf_counter
        t0 = perf_counter()
        if not bad:
            self.plan = mapf.plan(self.rm, [self.starts[i] for i in planned],
                                  [self.goals[i] for i in planned], algorithm,
                                  node_budget=node_budget)
        self.plan_ms = (perf_counter() - t0) * 1000
        self.planned = planned
        self.moves: Dict[int, List[Tuple[int, int]]] = {}
        if self.plan['paths'] is not None:
            for k, i in enumerate(planned):
                p = self.plan['paths'][k]
                mv = [(p[0], 0)]
                for t in range(1, len(p)):
                    if p[t] != mv[-1][0]:
                        mv.append((p[t], t))
                self.moves[i] = mv
        self.deps = self._dependencies()
        self.done = {i: 0 for i in self.moves}
        self.target = {i: 0 for i in self.moves}
        self.finish_tick: Dict[int, int] = {}
        self.ticks = 0
        self.last_progress = 0
        self.contacts = 0
        self._contact = [False] * self.n
        self.dist = [0.0] * self.n
        self.h = hashlib.sha256(b'coco.fleet.v1')

    def _dependencies(self) -> Dict[Tuple[int, int], List[Tuple[int, int]]]:
        """Return, per (robot, move k), the (other robot, its moves done) it must wait for."""
        intervals = {}   # robot -> [(cell, t_in, t_out, move index)]
        for i, mv in self.moves.items():
            iv = []
            for k, (c, t) in enumerate(mv):
                t_out = mv[k + 1][1] if k + 1 < len(mv) else None
                iv.append((c, t, t_out, k))
            intervals[i] = iv
        deps = {}
        for i, mv in self.moves.items():
            for k in range(1, len(mv)):
                c, t = mv[k]
                need = []
                for j in sorted(intervals):
                    if j == i:
                        continue
                    want = -1
                    for (cj, tin, tout, kj) in intervals[j]:
                        if cj == c and (tin < t or (tin == t and j < i)):
                            want = max(want, kj + 1 if tout is not None else 1 << 30)
                    if want >= 0:
                        need.append((j, want))
                deps[(i, k)] = need
        return deps

    def _ready(self, i: int, k: int) -> bool:
        # the plan's order, and room at the cell's centre from the robots due there first; no
        # other robot is looked at (ROOM_M)
        if not all(self.done[j] >= want for j, want in self.deps[(i, k)]):
            return False
        x, y = self.rm.centre(self.moves[i][k][0])
        for j, _ in self.deps[(i, k)]:
            p = self.arenas[j].pose
            if math.hypot(p[0] - x, p[1] - y) < (self.arenas[i].radius + self.arenas[j].radius
                                                 + ROOM_M):
                return False
        return True

    def poses(self) -> List[Tuple[float, float, float]]:
        """Return every robot's true pose (map frame)."""
        return [a.pose for a in self.arenas]

    def finished(self) -> bool:
        """Return whether every planned robot has completed its last move."""
        return all(self.done[i] == len(mv) - 1 for i, mv in self.moves.items())

    def _dispatch(self, i: int) -> List[InputEvent]:
        mv, k0 = self.moves[i], self.done[i]
        if self.target[i] > k0 or k0 >= len(mv) - 1 or not self._ready(i, k0 + 1):
            return []
        c0 = self.rm.centre(mv[k0][0])
        c1 = self.rm.centre(mv[k0 + 1][0])
        d = (round((c1[0] - c0[0]) / self.rm.cell_m), round((c1[1] - c0[1]) / self.rm.cell_m))
        m = k0 + 1
        while m + 1 < len(mv) and self._ready(i, m + 1):
            a, b = self.rm.centre(mv[m][0]), self.rm.centre(mv[m + 1][0])
            if (round((b[0] - a[0]) / self.rm.cell_m), round((b[1] - a[1]) / self.rm.cell_m)) != d:
                break
            m += 1
        self.target[i] = m
        x, y = self.rm.centre(mv[m][0])
        return [InputEvent(self.arenas[i].tick, 'goal', x=x, y=y)]

    def step(self, free_events: Sequence[InputEvent] = ()) -> List:
        """Advance every robot one tick; return their Ticks (the free robot takes its events)."""
        with numerics.version(3):
            ps = self.poses()
            r = [a.radius for a in self.arenas]
            for i, a in enumerate(self.arenas):
                a.subsystems['fleet'].others = [(ps[j][0], ps[j][1], r[j])
                                                for j in range(self.n) if j != i]
            ticks = []
            for i, a in enumerate(self.arenas):
                ev = list(free_events) if i == self.free else (
                    self._dispatch(i) if i in self.moves else [])
                before = a.pose
                t = a.step(ev)
                ticks.append(t)
                self.h.update(t.state_hash.encode())
                self.dist[i] += math.hypot(t.pose[0] - before[0], t.pose[1] - before[1])
                peer = t.contact and any(
                    math.hypot(t.pose[0] - ps[j][0], t.pose[1] - ps[j][1]) < r[i] + r[j] + 0.1
                    for j in range(self.n) if j != i)
                if peer and not self._contact[i]:
                    self.contacts += 1
                self._contact[i] = peer
            self.ticks += 1
            for i, mv in self.moves.items():
                while self.done[i] < self.target[i]:
                    x, y = self.rm.centre(mv[self.done[i] + 1][0])
                    p = self.arenas[i].pose
                    near = math.hypot(p[0] - x, p[1] - y) < REACHED_M
                    at_end = (self.done[i] + 1 == self.target[i] and ticks[i].arrived)
                    if not (near or at_end):
                        break
                    self.done[i] += 1
                    self.last_progress = self.ticks
                if self.done[i] == len(mv) - 1 and i not in self.finish_tick:
                    self.finish_tick[i] = self.ticks
            return ticks

    def deadlocked(self) -> bool:
        """Return whether no unfinished planned robot can ever move again (a wait cycle)."""
        waiting = [i for i, mv in self.moves.items() if self.done[i] < len(mv) - 1]
        if not waiting:
            return False
        for i in waiting:
            if self.target[i] > self.done[i] or self._ready(i, self.done[i] + 1):
                return False
        return True

    def stalled(self) -> bool:
        """Return whether no planned robot has completed a move for STALL_S."""
        return (self.ticks - self.last_progress) * self.arenas[0].dt >= STALL_S

    def chain(self) -> str:
        """Give the fleet's chain: every robot's tick hashes, in order."""
        return self.h.hexdigest()


def run(world, robots: Sequence[Dict], algorithm: str, seed: int, max_ticks: int,
        cell_m: float = CELL_M, on_tick=None) -> Dict:
    """Plan and execute a fleet scenario; return ``{'status', 'success', 'metrics'}``."""
    f = Fleet(world, robots, algorithm, seed, cell_m)
    plan_ms = f.plan_ms
    p = f.plan
    metrics = {'robots': len(robots), 'soc_steps': p['soc'], 'makespan_steps': p['makespan'],
               'plan_conflicts': p['plan_conflicts'], 'expansions': p['expansions'],
               'cbs_nodes': p['nodes'], 'makespan_s': None, 'sum_of_times_s': None,
               'contacts': 0, 'deadlocked_robots': 0, 'path_length_m': None,
               'plan_ms': plan_ms}
    if p['paths'] is None:
        return {'status': p['status'], 'success': False, 'metrics': metrics, 'chain': f.chain()}
    status = None
    while status is None:
        if f.finished():
            status = 'succeeded'
            break
        if f.deadlocked():
            status = 'deadlock'
            break
        if f.stalled():
            status = 'stalled'
            break
        if f.ticks >= max_ticks:
            status = 'timeout'
            break
        ticks = f.step()
        if on_tick is not None:
            on_tick(f, ticks)
    dt = f.arenas[0].dt
    if f.finish_tick and len(f.finish_tick) == len(f.moves):
        metrics['makespan_s'] = max(f.finish_tick.values()) * dt
        metrics['sum_of_times_s'] = sum(f.finish_tick.values()) * dt
    metrics['contacts'] = f.contacts
    metrics['deadlocked_robots'] = (sum(1 for i, mv in f.moves.items()
                                        if f.done[i] < len(mv) - 1)
                                    if status in ('deadlock', 'stalled') else 0)
    metrics['path_length_m'] = math.fsum(f.dist)
    return {'status': status, 'success': status == 'succeeded', 'metrics': metrics,
            'chain': f.chain(), 'ticks': f.ticks}


#: where multi-depot-30 draws (world frame, m: x0, y0, x1, y1): the open hall, the three rack
#: aisles and the loading dock; the office (0.9 m doors: no 0.6 m roadmap cell centre fits one)
#: and the mezzanine stay out
DEPOT_BOXES = ((14.6, 0.6, 35.6, 31.4), (35.6, 0.6, 47.4, 23.4))
#: the Depot's three east-west rack aisles: (y centre, half-width of the robots' lanes), and the
#: x ranges just beyond their west and east ends (world frame, m)
DEPOT_AISLES = ((17.3, 0.95), (21.9, 0.95), (26.5, 0.95))
DEPOT_AISLE_ENDS = ((14.8, 15.9), (31.8, 33.2))
MODES = ('aisle', 'swap', 'random')


def sample_fleet(world, n: int, seed: int, boxes=DEPOT_BOXES, min_sep_m: float = 1.5,
                 min_steps: int = 12, cell_m: float = CELL_M) -> List[Dict]:
    """
    Draw ``n`` fleet scenarios, deterministic in ``seed``.

    Robots 2, 3, 4 in turn; the mode by threes, in turn: ``aisle`` (the robots start at
    alternate ends of one rack aisle and must pass through it head-on: the Depot only),
    ``swap`` (each goal beside another robot's start), ``random``. Each scenario:
    ``{'id', 'seed', 'robots': [{'start': [x, y, th], 'goal': [x, y]}], 'features'}`` (world
    frame), every start and goal a roadmap cell centre.
    """
    from .rng import Rng
    rm = roadmap(world, cell_m)
    dx, dy = world.spec['world_to_map']

    def world_xy(c):
        x, y = rm.centre(c)
        return x + dx, y + dy
    inside = [c for c in sorted(rm.free)
              if any(b[0] <= world_xy(c)[0] <= b[2] and b[1] <= world_xy(c)[1] <= b[3]
                     for b in boxes)]
    member = dict.fromkeys(inside, True)
    best: List[int] = []
    seen: Dict[int, bool] = {}
    for c in inside:   # the boxes' largest connected part
        if c in seen:
            continue
        comp = [k for k in rm.component(c) if k in member]
        for k in comp:
            seen[k] = True
        if len(comp) > len(best):
            best = comp
    cells = best
    depot = world.id.startswith('coco_depot')
    ends = {}
    for a, (yc, hw) in enumerate(DEPOT_AISLES):
        for e, (x0, x1) in enumerate(DEPOT_AISLE_ENDS):
            ends[(a, e)] = [c for c in cells if x0 <= world_xy(c)[0] <= x1
                            and abs(world_xy(c)[1] - yc) <= hw]
    rng = Rng(seed ^ 0xF1EE7)
    out: List[Dict] = []
    tries = 0

    def far(c, others):
        ax, ay = rm.centre(c)
        return all(math.hypot(ax - rm.centre(o)[0], ay - rm.centre(o)[1]) >= min_sep_m
                   for o in others)

    def pick(pool, others):
        for _ in range(80):
            c = pool[rng.randrange(len(pool))]
            if far(c, others):
                return c
        return None
    while len(out) < n:
        tries += 1
        if tries > 200 * n:
            raise ValueError(f'only {len(out)} of {n} fleet scenarios drawn')
        k = 2 + len(out) % 3
        mode = MODES[(len(out) // 3) % 3]
        if mode == 'aisle' and not depot:
            mode = 'random'
        starts: List[int] = []
        goals: List[int] = []
        if mode == 'aisle':
            a = rng.randrange(len(DEPOT_AISLES))
            for r in range(k):
                e = r % 2
                s0 = pick(ends[(a, e)], starts)
                g0 = pick(ends[(a, 1 - e)], goals)
                if s0 is None or g0 is None:
                    break
                starts.append(s0)
                goals.append(g0)
        else:
            while len(starts) < k:
                c = pick(cells, starts)
                if c is None:
                    break
                starts.append(c)
            for r in range(len(starts)):
                got = None
                for _ in range(60):
                    if mode == 'swap':   # beside the next robot's start
                        sx, sy = rm.centre(starts[(r + 1) % k])
                        near = [c for c in cells if c not in starts and math.hypot(
                            rm.centre(c)[0] - sx, rm.centre(c)[1] - sy) <= 1.5 * cell_m]
                        if not near:
                            break
                        c = near[rng.randrange(len(near))]
                    else:
                        c = cells[rng.randrange(len(cells))]
                    d = rm.distances(c).get(starts[r])
                    if d is not None and d >= min_steps and far(c, goals) and \
                            c not in starts and (mode == 'swap' or far(c, starts)):
                        got = c
                        break
                if got is None:
                    break
                goals.append(got)
        if len(starts) < k or len(goals) < k:
            continue
        indep = mapf.plan(rm, starts, goals, 'independent')
        if indep['paths'] is None:
            continue
        robots = []
        for s0, g0 in zip(starts, goals):
            sx, sy = world_xy(s0)
            gx, gy = world_xy(g0)
            th = math.atan2(gy - sy, gx - sx)
            robots.append({'start': [round(sx, 6), round(sy, 6), round(th, 6)],
                           'goal': [round(gx, 6), round(gy, 6)]})
        out.append({'id': f'm{len(out) + 1:03d}', 'seed': rng.next_u64() >> 1,
                    'robots': robots,
                    'features': {'robots': k, 'mode': mode,
                                 'static_soc_steps': indep['soc'],
                                 'independent_conflicts': indep['plan_conflicts']}})
    return out
