"""
A* with the octile distance as its guess.

On squares, the cheapest way on an empty floor goes diagonally as long as it can, and then
straight. Walls only make it dearer, so this guess is never too high.
"""
import heapq
import math

from coco_lab.api import INSCRIBED_INFLATED_OBSTACLE, Pose2D


def heuristic(cell, goal):
    """A guess of what it still costs to get from cell to goal. Both are (column, row)."""
    dx, dy = abs(cell[0] - goal[0]), abs(cell[1] - goal[1])
    # octile distance: diagonal steps cost sqrt(2), straight steps 1 -- never an overestimate
    return max(dx, dy) + (math.sqrt(2.0) - 1.0) * min(dx, dy)


def plan(costmap, start, goal, ctx):
    s = costmap.world_to_map(start.x, start.y)
    g = costmap.world_to_map(goal.x, goal.y)
    heap = [(heuristic(s, g), 0.0, s)]
    best = {s: 0.0}
    parent = {s: None}
    done = set()
    while heap:
        _, gc, cell = heapq.heappop(heap)
        if cell in done:
            continue
        done.add(cell)
        x, y = costmap.map_to_world(*cell)
        ctx.emit('expand', x=x, y=y)
        ctx.step()
        if cell == g:
            break
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                if not (dx or dy):
                    continue
                nxt = (cell[0] + dx, cell[1] + dy)
                if costmap.cost(*nxt) >= INSCRIBED_INFLATED_OBSTACLE:
                    continue
                if dx and dy and (costmap.cost(cell[0] + dx, cell[1]) >= INSCRIBED_INFLATED_OBSTACLE
                                  or costmap.cost(cell[0], cell[1] + dy) >= INSCRIBED_INFLATED_OBSTACLE):
                    continue
                ng = gc + (math.sqrt(2.0) if dx and dy else 1.0)
                if ng < best.get(nxt, math.inf):
                    best[nxt] = ng
                    parent[nxt] = cell
                    heapq.heappush(heap, (ng + heuristic(nxt, g), ng, nxt))
    if g not in parent:
        return None
    cells = []
    while g is not None:
        cells.append(g)
        g = parent[g]
    return [Pose2D(*costmap.map_to_world(*c)) for c in reversed(cells)]
