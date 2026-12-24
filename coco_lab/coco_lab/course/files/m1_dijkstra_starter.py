"""
Dijkstra's algorithm: the loop in plan() is yours to write.

A step costs its length, 1 or about 1.41, and more near a wall: step_cost() works it out.
neighbours() leaves out every square that COCO cannot stand on.
"""
import heapq
import math

from coco_lab.api import INSCRIBED_INFLATED_OBSTACLE, Pose2D

MOVES = [(1, 0, 1.0), (-1, 0, 1.0), (0, 1, 1.0), (0, -1, 1.0),
         (1, 1, math.sqrt(2.0)), (1, -1, math.sqrt(2.0)),
         (-1, 1, math.sqrt(2.0)), (-1, -1, math.sqrt(2.0))]


WEIGHT = 2.0     # how much a cell's inflation cost adds to stepping into it


def step_cost(costmap, nxt, length):
    """What stepping into cell nxt costs: its length, made dearer near obstacles."""
    return length * (1.0 + WEIGHT * costmap.cost(*nxt) / 252.0)


def blocked(costmap, cell):
    return costmap.cost(*cell) >= INSCRIBED_INFLATED_OBSTACLE


def neighbours(costmap, cell):
    """The free neighbours of a cell and the length of the step to each."""
    for dx, dy, length in MOVES:
        nxt = (cell[0] + dx, cell[1] + dy)
        if blocked(costmap, nxt):
            continue
        if dx and dy and (blocked(costmap, (cell[0] + dx, cell[1]))
                          or blocked(costmap, (cell[0], cell[1] + dy))):
            continue
        yield nxt, length


def plan(costmap, start, goal, ctx):
    s = costmap.world_to_map(start.x, start.y)
    g = costmap.world_to_map(goal.x, goal.y)
    heap = [(0.0, s)]          # (g, cell): heapq always pops the smallest g
    best = {s: 0.0}
    parent = {s: None}
    done = set()
    while heap:
        # TODO: Dijkstra's loop
        #   1. pop the cheapest (gc, cell); skip it if it is already done
        #   2. mark it done; show it: x, y = costmap.map_to_world(*cell);
        #      ctx.emit('expand', x=x, y=y); ctx.step()
        #   3. stop when cell == g
        #   4. for nxt, length in neighbours(costmap, cell): the new cost is
        #      gc + step_cost(costmap, nxt, length); if it beats best.get(nxt, math.inf),
        #      store it in best and parent and push (new cost, nxt)
        break
    if g not in parent:
        return None
    cells = []
    while g is not None:
        cells.append(g)
        g = parent[g]
    return [Pose2D(*costmap.map_to_world(*c)) for c in reversed(cells)]
