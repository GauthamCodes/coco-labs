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
R6.B3: multi-agent path finding (MAPF) for a fleet of COCOs (MODEL only).

The fleet plans on a ROADMAP: a coarse 4-connected grid laid over the world's inflated costmap
(``cell_m`` = 0.5 m by default; a cell is a node when its centre is clear of the inscribed
cost, an edge when the straight segment between two centres is). Time is discrete: each step
an agent moves to a neighbour or waits. Conflicts are the classic two (Stern et al. 2019):

- vertex: two agents in one cell at one time step;
- edge: two agents swapping cells in one step.

An agent at its goal stays there (its last cell is held from its arrival onwards).

Planners (all deterministic: ties break on fixed orders, no randomness):

- ``independent``: each agent's shortest path alone. No coordination: the baseline that shows
  why coordination is needed (its plans may conflict).
- ``prioritised``: agents in index order; each plans a space-time A* around the reservations
  of the agents before it (Silver 2005, "cooperative A*"). Fast; incomplete (a later agent may
  find no path) and not optimal.
- ``cbs``: Conflict-Based Search (Sharon et al. 2015): a best-first search over constraint
  trees, each node's paths planned by space-time A* under its constraints; returns a plan
  with no conflicts and the least sum of costs, within a node budget (else ``budget``).

Costs: an agent's cost is its arrival time (the last step it is not already resting at its
goal); sum of costs (SOC) and makespan are over the agents.
"""
from collections import deque
import heapq
from typing import Dict, List, Optional, Sequence, Tuple

from . import numerics
from .numerics import math

#: the four moves and the wait, in a fixed order (ties break on it)
MOVES = ((1, 0), (0, 1), (-1, 0), (0, -1))
ALGORITHMS = ('independent', 'prioritised', 'cbs')
LABELS = {'independent': 'Independent A* (no coordination)',
          'prioritised': 'Prioritised planning', 'cbs': 'CBS'}


class Roadmap:
    """A coarse 4-connected grid over a costmap (``blocked(x, y)`` in the map frame)."""

    def __init__(self, width_m: float, height_m: float, cell_m: float, clear_segment,
                 origin: Tuple[float, float] = (0.0, 0.0)):
        """``clear_segment(x0, y0, x1, y1)``: True when a robot centre may travel the segment."""
        self.cell_m, self.origin = cell_m, (float(origin[0]), float(origin[1]))
        self.nx, self.ny = int(width_m / cell_m), int(height_m / cell_m)
        self.free: Dict[int, bool] = {}
        for j in range(self.ny):
            for i in range(self.nx):
                x, y = self.centre(j * self.nx + i)
                if clear_segment(x, y, x, y):
                    self.free[j * self.nx + i] = True
        self.adj: Dict[int, List[int]] = {}
        for c in sorted(self.free):
            i, j = c % self.nx, c // self.nx
            out = []
            for dx, dy in MOVES:
                ni, nj = i + dx, j + dy
                n = nj * self.nx + ni
                if 0 <= ni < self.nx and 0 <= nj < self.ny and n in self.free:
                    if clear_segment(*self.centre(c), *self.centre(n)):
                        out.append(n)
            self.adj[c] = out
        self._dist: Dict[int, Dict[int, int]] = {}

    def centre(self, c: int) -> Tuple[float, float]:
        """Return the map-frame centre of cell ``c``."""
        return (self.origin[0] + (c % self.nx + 0.5) * self.cell_m,
                self.origin[1] + (c // self.nx + 0.5) * self.cell_m)

    def cell_at(self, x: float, y: float) -> Optional[int]:
        """Return the free cell containing (x, y), else the nearest free one within a cell."""
        i = int(math.floor((x - self.origin[0]) / self.cell_m))
        j = int(math.floor((y - self.origin[1]) / self.cell_m))
        best = None
        for dj in (0, -1, 1):
            for di in (0, -1, 1):
                ni, nj = i + di, j + dj
                c = nj * self.nx + ni
                if 0 <= ni < self.nx and 0 <= nj < self.ny and c in self.free:
                    cx, cy = self.centre(c)
                    d = math.hypot(cx - x, cy - y)
                    if best is None or d < best[0]:
                        best = (d, c)
        return None if best is None else best[1]

    def distances(self, goal: int) -> Dict[int, int]:
        """Return the static step distance from every reachable cell to ``goal`` (BFS)."""
        hit = self._dist.get(goal)
        if hit is None:
            hit = {goal: 0}
            q = deque([goal])
            while q:
                c = q.popleft()
                for n in self.adj[c]:
                    if n not in hit:
                        hit[n] = hit[c] + 1
                        q.append(n)
            self._dist[goal] = hit
        return hit

    def component(self, c: int) -> List[int]:
        """Return the cells reachable from ``c``, sorted."""
        return sorted(self.distances(c))


class Constraints:
    """What one agent may not do: be in a cell at a time, or traverse an edge into a time."""

    def __init__(self):
        """Start empty."""
        self.vertex: Dict[Tuple[int, int], bool] = {}
        self.edge: Dict[Tuple[int, int, int], bool] = {}
        self.forever: Dict[int, int] = {}     # cell -> from this time on (a parked agent)
        self.last_vertex: Dict[int, int] = {}  # cell -> the latest time it is forbidden

    def add_vertex(self, c: int, t: int) -> None:
        """Forbid being in ``c`` at ``t``."""
        self.vertex[(c, t)] = True
        if t > self.last_vertex.get(c, -1):
            self.last_vertex[c] = t

    def add_edge(self, u: int, v: int, t: int) -> None:
        """Forbid moving ``u`` -> ``v`` arriving at ``t``."""
        self.edge[(u, v, t)] = True

    def add_forever(self, c: int, t: int) -> None:
        """Forbid ``c`` from ``t`` on."""
        if c not in self.forever or t < self.forever[c]:
            self.forever[c] = t

    def blocked(self, u: int, v: int, t: int) -> bool:
        """Return whether arriving in ``v`` at ``t`` (from ``u``) is forbidden."""
        if (v, t) in self.vertex or (u, v, t) in self.edge:
            return True
        f = self.forever.get(v)
        return f is not None and t >= f

    def copy(self) -> 'Constraints':
        """Return an independent copy."""
        c = Constraints()
        c.vertex, c.edge = dict(self.vertex), dict(self.edge)
        c.forever, c.last_vertex = dict(self.forever), dict(self.last_vertex)
        return c


def space_time_astar(rm: Roadmap, start: int, goal: int, cons: Constraints,
                     horizon: int, budget: int, counter: List[int]) -> Optional[List[int]]:
    """
    Return the cheapest timed path (one cell per step) honouring ``cons``, or None.

    The agent may finish at ``goal`` at time T only if it can then rest there for ever: no
    vertex constraint on the goal at or after T, and the goal is not forbidden for ever from
    any time <= T. ``counter[0]`` counts expansions against ``budget``.
    """
    h = rm.distances(goal)
    if start not in h:
        return None
    rest_from = cons.last_vertex.get(goal, -1) + 1
    if goal in cons.forever:
        return None    # someone parks on our goal: we could never rest there
    tie = 0
    openq = [(h[start], 0, tie, start, 0)]
    parent: Dict[Tuple[int, int], Tuple[int, int]] = {}
    seen = {(start, 0): True}
    while openq:
        f, g_neg, _, c, t = heapq.heappop(openq)
        counter[0] += 1
        if counter[0] > budget:
            return None
        if c == goal and t >= rest_from:
            path = [c]
            key = (c, t)
            while key in parent:
                key = parent[key]
                path.append(key[0])
            path.reverse()
            return path
        if t >= horizon:
            continue
        for n in [c] + rm.adj[c]:
            nt = t + 1
            if (n, nt) in seen or cons.blocked(c, n, nt):
                continue
            seen[(n, nt)] = True
            parent[(n, nt)] = (c, t)
            tie += 1
            heapq.heappush(openq, (nt + h.get(n, 1 << 30), -nt, tie, n, nt))
    return None


def at(path: Sequence[int], t: int) -> int:
    """Return where a path is at ``t`` (resting at its last cell afterwards)."""
    return path[t] if t < len(path) else path[-1]


def cost(path: Sequence[int]) -> int:
    """Return a path's arrival time (trailing rests at the goal are free)."""
    k = len(path) - 1
    while k > 0 and path[k - 1] == path[-1]:
        k -= 1
    return k


def conflicts(paths: Sequence[Sequence[int]], first_only: bool = False) -> List[Tuple]:
    """
    Return every conflict ``('vertex', i, j, cell, t)`` / ``('edge', i, j, u, v, t)``.

    Ordered by time, then agent pair; ``first_only`` stops at the first.
    """
    out = []
    end = max(len(p) for p in paths) if paths else 0
    for t in range(end):
        for i in range(len(paths)):
            for j in range(i + 1, len(paths)):
                if at(paths[i], t) == at(paths[j], t):
                    out.append(('vertex', i, j, at(paths[i], t), t))
                elif t > 0 and at(paths[i], t) == at(paths[j], t - 1) \
                        and at(paths[j], t) == at(paths[i], t - 1):
                    out.append(('edge', i, j, at(paths[i], t - 1), at(paths[i], t), t))
                if first_only and out:
                    return out
    return out


def _horizon(rm: Roadmap, starts, goals) -> int:
    d = max(rm.distances(g).get(s, 0) for s, g in zip(starts, goals))
    return 4 * d + 20 * len(starts) + 20


def plan(rm: Roadmap, starts: Sequence[int], goals: Sequence[int], algorithm: str,
         node_budget: int = 2000, expansion_budget: int = 2_000_000) -> Dict:
    """
    Plan the fleet with ``algorithm``.

    Return ``{'status', 'paths', 'soc', 'makespan', 'plan_conflicts', 'expansions', 'nodes'}``
    (paths are cell lists, one per time step, or None).
    """
    if algorithm not in ALGORITHMS:
        raise ValueError(f'unknown MAPF algorithm {algorithm!r}')
    with numerics.version(3):
        counter = [0]
        out = {'status': 'found', 'paths': None, 'soc': None, 'makespan': None,
               'plan_conflicts': None, 'expansions': 0, 'nodes': 0}
        for s, g in zip(starts, goals):
            if g not in rm.distances(s):
                out['status'] = 'unreachable'
                return out
        horizon = _horizon(rm, starts, goals)
        paths = None
        if algorithm == 'independent':
            paths = [space_time_astar(rm, s, g, Constraints(), horizon, expansion_budget,
                                      counter) for s, g in zip(starts, goals)]
        elif algorithm == 'prioritised':
            paths = _prioritised(rm, starts, goals, horizon, expansion_budget, counter)
        else:
            paths, out['nodes'] = _cbs(rm, starts, goals, horizon, node_budget,
                                       expansion_budget, counter, out)
        out['expansions'] = counter[0]
        if paths is None or any(p is None for p in paths):
            if out['status'] == 'found':
                out['status'] = 'budget' if counter[0] > expansion_budget else 'no_solution'
            return out
        out['paths'] = paths
        costs = [cost(p) for p in paths]
        out['soc'], out['makespan'] = sum(costs), max(costs)
        out['plan_conflicts'] = len(conflicts(paths))
        return out


def _prioritised(rm, starts, goals, horizon, budget, counter):
    cons = Constraints()
    paths = []
    for s, g in zip(starts, goals):
        p = space_time_astar(rm, s, g, cons, horizon, budget, counter)
        if p is None:
            return paths + [None]
        paths.append(p)
        for t in range(len(p)):
            cons.add_vertex(p[t], t)
            if t > 0:
                cons.add_edge(p[t], p[t - 1], t)    # no swapping with it
        cons.add_forever(p[-1], len(p))
    return paths


def _cbs(rm, starts, goals, horizon, node_budget, budget, counter, out):
    n = len(starts)
    root_cons = [Constraints() for _ in range(n)]
    root = []
    for i in range(n):
        p = space_time_astar(rm, starts[i], goals[i], root_cons[i], horizon, budget, counter)
        if p is None:
            return None, 1
        root.append(p)
    tie = 0
    openq = [(sum(cost(p) for p in root), len(conflicts(root)), tie, root_cons, root)]
    nodes = 0
    while openq:
        _, _, _, cons, paths = heapq.heappop(openq)
        nodes += 1
        first = conflicts(paths, first_only=True)
        if not first:
            return paths, nodes
        if nodes >= node_budget or counter[0] > budget:
            out['status'] = 'budget'
            return None, nodes
        c = first[0]
        if c[0] == 'vertex':
            _, i, j, cell, t = c
            splits = ((i, ('v', cell, t)), (j, ('v', cell, t)))
        else:
            _, i, j, u, v, t = c
            splits = ((i, ('e', u, v, t)), (j, ('e', v, u, t)))
        for agent, con in splits:
            child = list(cons)
            ac = cons[agent].copy()
            if con[0] == 'v':
                # a parked agent's conflict at its goal: forbid it there at t (it must arrive
                # later); for the moving one, the same vertex constraint
                ac.add_vertex(con[1], con[2])
            else:
                ac.add_edge(con[1], con[2], con[3])
            child[agent] = ac
            p = space_time_astar(rm, starts[agent], goals[agent], ac, horizon, budget, counter)
            if p is None:
                continue
            cp = list(paths)
            cp[agent] = p
            tie += 1
            heapq.heappush(openq, (sum(cost(q) for q in cp), len(conflicts(cp)), tie, child, cp))
    out['status'] = 'no_solution'
    return None, nodes


def roadmap_for(world, cell_m: float = 0.5) -> Roadmap:
    """Return the world's roadmap: clear = every lab-map cell on the segment, robot inflated."""
    from .costmap import INSCRIBED, InflationParams, build_layers
    m = world.lab_map
    radius = float(world.spec['robot']['radius'])
    ip = InflationParams(max(0.55, radius + 0.05), 3.0, radius)
    layers = build_layers(m.width, m.height, m.resolution, [v != 0 for v in m.occupancy], (), ip)
    comb, res, w, h = layers.combined, m.resolution, m.width, m.height

    def ok(x, y):
        rc = m.cell_at(x, y)
        return rc is not None and comb[rc[0] * w + rc[1]] < INSCRIBED

    def clear_segment(x0, y0, x1, y1):
        d = math.hypot(x1 - x0, y1 - y0)
        k = max(1, int(math.ceil(d / (res * 0.5))))
        return all(ok(x0 + (x1 - x0) * s / k, y0 + (y1 - y0) * s / k) for s in range(k + 1))
    return Roadmap(w * res, h * res, cell_m, clear_segment, origin=m.origin)
