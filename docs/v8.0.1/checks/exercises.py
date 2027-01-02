"""
The ten Python pages (Part 2, line 10): right answers written in another way than ours, and plausible wrong ones that are not in the tests already.

Every answer goes through coco_lab.course.grade, the grader of the page, several times: a comment at its end gives it other hidden trips each time.
usage: exercises.py SHARD OF [TIMES [EXERCISE,... or "all" [right|wrong]]]      prints one JSON line
"""
import json
import os
from pathlib import Path
import sys

REPO = Path(__file__).resolve().parents[3]
os.environ['COCO_WORLDS'] = str(REPO / 'worlds')
from coco_lab import course  # noqa: E402

shard, of, times = int(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3]) if len(sys.argv) > 3 else 3
F = REPO / 'coco_lab/coco_lab/course/files'
start = lambda n: (F / f'{n}_starter.py').read_text()


def put(name, *changes):
    s = start(name)
    for a, b in changes:
        assert s.count(a) == 1, (name, a)
        s = s.replace(a, b)
    return s


H = "    # TODO: a better guess than nothing at all\n    return 0.0\n"
heur = lambda body: put('m1_heuristic', (H, body))
D = start('m1_dijkstra')
LOOP = D[D.index('        # TODO: Dijkstra'):D.index('        break\n') + len('        break\n')]
dijk = lambda body: D.replace(LOOP, body)
INFL = "    # TODO: the four cases, the wall itself first\n    return 0\n"
infl = lambda body: put('m2_inflation', (INFL, body))
Z = "    # TODO: compare x with xmin and xmax, and y with ymin and ymax\n    return False\n"
zone = lambda body: put('m3_nogo', (Z, body))
G = "    # TODO: how far apart are they, and how differently do they face? (use angle_diff)\n    return False\n"
goal = lambda body: put('m4_goal', (G, body))
R = "    # TODO: this keeps every guess once, whatever its weight\n    return list(particles)\n"
res = lambda body, top='': top + put('m5_resample', (R, body))
U = "    # TODO: go through hits, and keep l between L_MIN and L_MAX after every single one\n    return l\n"
odds = lambda body: put('m6_logodds', (U, body))
ahead = lambda n: put('m4_lookahead', ('LOOKAHEAD = 2.0 ', f'LOOKAHEAD = {n} '))

# a planner in somebody else's hand: a class, a counter in the heap, no early exit, its own map of prices
OWN = '''
from collections import defaultdict
from heapq import heappush, heappop
from itertools import count
from math import hypot, inf
from coco_lab.api import Pose2D

class Node:
    def __init__(self, at, cost, before=None):
        self.at, self.cost, self.before = at, cost, before

class Search:
    def __init__(self, cm):
        self.cm, self.tick = cm, count()
    def free(self, c):
        return self.cm.in_bounds(*c) and self.cm.cost(*c) < 253
    def around(self, c):
        for i in range(9):
            dx, dy = i % 3 - 1, i // 3 - 1
            n = (c[0] + dx, c[1] + dy)
            if i != 4 and self.free(n) and self.free((c[0] + dx, c[1])) and self.free((c[0], c[1] + dy)):
                yield n, hypot(dx, dy) * (1 + 2 * self.cm.cost(*n) / 252)
    def run(self, a, b, guess):
        dear = defaultdict(lambda: inf)
        dear[a] = 0.0
        heap = [(guess(a, b), next(self.tick), Node(a, 0.0))]
        shut = set()
        while heap:
            _, _, node = heappop(heap)
            if node.at in shut:
                continue
            if node.at == b:
                return node
            shut.add(node.at)
            for n, price in self.around(node.at):
                c = node.cost + price
                if n not in shut and c < dear[n]:
                    dear[n] = c
                    heappush(heap, (c + guess(n, b), next(self.tick), Node(n, c, node)))
        return None

def plan(costmap, start, goal, ctx):
    s = Search(costmap)
    end = s.run(costmap.world_to_map(start.x, start.y), costmap.world_to_map(goal.x, goal.y), GUESS)
    way = []
    while end is not None:
        way.insert(0, Pose2D(*costmap.map_to_world(*end.at)))
        end = end.before
    return way or None
'''
NONE, STRAIGHT = 'GUESS = lambda a, b: 0.0\n', 'GUESS = lambda a, b: hypot(a[0] - b[0], a[1] - b[1])\n'
RIGHT = {
    'm1-heuristic': {'octile, added up the other way': heur('    return (dx + dy) - (2 - math.sqrt(2)) * min(dx, dy)\n'),
                     'octile by steps': heur('    diagonal = min(dx, dy)\n    straight = max(dx, dy) - diagonal\n    return math.sqrt(2) * diagonal + straight\n'),
                     'straight line': heur('    return math.hypot(dx, dy)\n'),
                     # never too much, and enough to pass: a weaker answer, not a wrong one
                     'only across': heur('    return float(dx)\n')},
    'm1-dijkstra': {'another hand': OWN + NONE,
                    'marks when it pushes back, checks its price': dijk('''        gc, cell = heapq.heappop(heap)
        if gc > best[cell]:
            continue
        x, y = costmap.map_to_world(*cell)
        ctx.emit('expand', x=x, y=y)
        for nxt, length in neighbours(costmap, cell):
            c = gc + step_cost(costmap, nxt, length)
            if nxt not in best or c < best[nxt]:
                best[nxt], parent[nxt] = c, cell
                heapq.heappush(heap, (c, nxt))
''')},
    'm1-bench': {'A* in another hand': OWN + STRAIGHT, 'Dijkstra in another hand': OWN + NONE,
                 'Lazy Theta* from the leaderboard': (REPO / 'leaderboard/submissions/depot-nav-100/theta_star/algorithm.py').read_text()},
    'm2-inflation': {'from the far end': infl('''    if distance > inflation_radius:
        return 0
    if distance > robot_radius:
        return math.floor(252 * math.exp(cost_scaling_factor * (robot_radius - distance)))
    return 254 if not distance else 253
'''), 'in one line': infl('    return 254 if distance == 0 else 253 if distance <= robot_radius else 0 if distance > inflation_radius else int(252.0 * math.e ** (-cost_scaling_factor * (distance - robot_radius)))\n')},
    'm3-nogo': {'chained': zone('    a, b, c, d = zone\n    return a <= x <= c and b <= y <= d\n'),
                'closes the squares on a map of its own': OWN.replace('''    s = Search(costmap)
''', '''    left, low, right, top = ctx.params['nogo']
    data = list(costmap.data)
    for my in range(costmap.height):
        for mx in range(costmap.width):
            x, y = costmap.map_to_world(mx, my)
            if left <= x <= right and low <= y <= top:
                data[costmap.index(mx, my)] = 254
    costmap.data = data
    s = Search(costmap)
''') + STRAIGHT},
    'm4-goal': {'hypot and a turn by hand': goal('''    far = math.hypot(goal[0] - pose[0], goal[1] - pose[1])
    turn = abs(pose[2] - goal[2]) % (2 * math.pi)
    turn = min(turn, 2 * math.pi - turn)
    return far <= xy_tolerance and turn <= yaw_tolerance
'''), 'two early exits': goal('''    if math.dist(pose[:2], goal[:2]) > xy_tolerance:
        return False
    return abs(angle_diff(goal[2], pose[2])) <= yaw_tolerance
''')},
    'm4-lookahead': {'0.3 m': ahead(0.3), '0.4 m': ahead(0.4), '0.5 m': ahead(0.5), '0.6 m': ahead(0.6)},   # the hint: "between 0.3 and 0.6"
    'm5-resample': {'one draw each': res('''    edges, total = [], 0.0
    for w in weights:
        total += w
        edges.append(total)
    return [particles[min(bisect.bisect_right(edges, rng.random() * total), len(particles) - 1)] for _ in particles]
''', 'import bisect\n'), 'one draw per strip': res('''    n, out, i, c = len(particles), [], 0, weights[0]
    for k in range(n):
        u = (k + rng.random()) / n
        while u >= c and i < n - 1:
            i += 1
            c += weights[i]
        out.append(particles[i])
    return out
'''), 'whole copies first, then draws for the rest': res('''    n = len(particles)
    out = []
    rest = []
    for p, w in zip(particles, weights):
        k = int(n * w)
        out += [p] * k
        rest.append(n * w - k)
    left = sum(rest)
    while len(out) < n:
        u, i = rng.random() * left, 0
        while u >= rest[i] and i < n - 1:
            u -= rest[i]
            i += 1
        out.append(particles[i])
    return out
'''), 'the wheel of the course by Thrun': res('''    n = len(particles)
    index = int(rng.random() * n)
    beta, top, out = 0.0, max(weights), []
    for _ in range(n):
        beta += rng.random() * 2.0 * top
        while beta > weights[index]:
            beta -= weights[index]
            index = (index + 1) % n
        out.append(particles[index])
    return out
''')},
    'm6-logodds': {'sorted into the range': odds('    for h in hits:\n        l = sorted((L_MIN, l + (L_OCC if h else L_FREE), L_MAX))[1]\n    return l\n'),
                   'step by step': odds('''    for hit in hits:
        if hit is True:
            l = l + L_OCC
        else:
            l = l + L_FREE
        if l > L_MAX:
            l = L_MAX
        elif l < L_MIN:
            l = L_MIN
    return l
''')},
    'm10-export': {'A* in another hand': OWN + STRAIGHT},
}
WRONG = {
    'm1-heuristic': {'a fifth too much': heur('    return 1.2 * (max(dx, dy) + (math.sqrt(2) - 1) * min(dx, dy))\n'), 'squared': heur('    return dx * dx + dy * dy\n'),
                     'the wrong way round': heur('    return -math.hypot(dx, dy)\n')},
    'm1-dijkstra': {'the first price stays': dijk('''        gc, cell = heapq.heappop(heap)
        if cell == g:
            break
        x, y = costmap.map_to_world(*cell)
        ctx.emit('expand', x=x, y=y)
        for nxt, length in neighbours(costmap, cell):
            if nxt not in best:
                best[nxt], parent[nxt] = gc + step_cost(costmap, nxt, length), cell
                heapq.heappush(heap, (best[nxt], nxt))
'''), 'the last pushed first': dijk('''        gc, cell = heap.pop()
        if cell in done:
            continue
        done.add(cell)
        x, y = costmap.map_to_world(*cell)
        ctx.emit('expand', x=x, y=y)
        if cell == g:
            break
        for nxt, length in neighbours(costmap, cell):
            c = gc + step_cost(costmap, nxt, length)
            if c < best.get(nxt, math.inf):
                best[nxt], parent[nxt] = c, cell
                heap.append((c, nxt))
'''), 'pays for the square it leaves': dijk('''        gc, cell = heapq.heappop(heap)
        if cell in done:
            continue
        done.add(cell)
        x, y = costmap.map_to_world(*cell)
        ctx.emit('expand', x=x, y=y)
        if cell == g:
            break
        for nxt, length in neighbours(costmap, cell):
            c = gc + length + 0.0 * step_cost(costmap, cell, length)
            if c < best.get(nxt, math.inf):
                best[nxt], parent[nxt] = c, cell
                heapq.heappush(heap, (c, nxt))
''')},
    'm1-bench': {'gives up after 20,000 squares': (OWN + NONE).replace('        while heap:\n', '        while heap and len(shut) < 20000:\n'), 'cuts corners': (OWN + STRAIGHT).replace(' and self.free((c[0] + dx, c[1])) and self.free((c[0], c[1] + dy))', '').replace('self.cm.cost(*c) < 253', 'self.cm.cost(*c) < 255'),
                 'returns squares, not places': (OWN + STRAIGHT).replace('Pose2D(*costmap.map_to_world(*end.at))', 'Pose2D(*end.at)'), 'forgets the goal': (OWN + STRAIGHT).replace('return way or None', 'return way[:-1] or None')},
    'm2-inflation': {'a number with a comma': infl('    if distance == 0:\n        return 254\n    if distance <= robot_radius:\n        return 253\n    if distance > inflation_radius:\n        return 0\n    return 252 * math.exp(-cost_scaling_factor * (distance - robot_radius))\n'),
                     'the edge of the robot is free': infl('    if distance == 0:\n        return 254\n    if distance < robot_radius:\n        return 253\n    if distance > inflation_radius:\n        return 0\n    return int(252 * math.exp(-cost_scaling_factor * (distance - robot_radius)))\n'),
                     'never ends': infl('    if distance == 0:\n        return 254\n    if distance <= robot_radius:\n        return 253\n    return int(252 * math.exp(-cost_scaling_factor * (distance - robot_radius)))\n'),
                     'falls in a straight line': infl('    if distance == 0:\n        return 254\n    if distance <= robot_radius:\n        return 253\n    if distance > inflation_radius:\n        return 0\n    return int(252 * (inflation_radius - distance) / (inflation_radius - robot_radius))\n')},
    'm3-nogo': {'either side is enough': zone('    return zone[0] <= x <= zone[2] or zone[1] <= y <= zone[3]\n'), 'left, right, bottom, top': zone('    a, c, b, d = zone\n    return a <= x <= c and b <= y <= d\n'),
                'the outside': zone('    return not (zone[0] <= x <= zone[2] and zone[1] <= y <= zone[3])\n'), 'only its corner': zone('    return abs(x - zone[0]) < 0.05 and abs(y - zone[1]) < 0.05\n')},
    'm4-goal': {'or for and': goal('    return math.dist(pose[:2], goal[:2]) <= xy_tolerance or abs(angle_diff(pose[2], goal[2])) <= yaw_tolerance\n'),
                'the turn may be negative': goal('    return math.dist(pose[:2], goal[:2]) <= xy_tolerance and angle_diff(pose[2], goal[2]) <= yaw_tolerance\n'),
                'forgets the root': goal('    return (pose[0] - goal[0]) ** 2 + (pose[1] - goal[1]) ** 2 <= xy_tolerance and abs(angle_diff(pose[2], goal[2])) <= yaw_tolerance\n'),
                'tolerances swapped and doubled': goal('    return math.dist(pose[:2], goal[:2]) <= 2 * yaw_tolerance and abs(angle_diff(pose[2], goal[2])) <= xy_tolerance\n')},
    'm4-lookahead': {'2.5 m': ahead(2.5), '5 m': ahead(5.0), '1.8 m': ahead(1.8)},
    'm5-resample': {'one draw for all': res('    u, c, i = rng.random(), weights[0], 0\n    while u >= c and i < len(weights) - 1:\n        i += 1\n        c += weights[i]\n    return [particles[i]] * len(particles)\n'),
                    'one too few': res('    out, n = [], len(particles)\n    for k in range(n - 1):\n        u, i, c = (k + rng.random()) / n, 0, weights[0]\n        while u >= c and i < n - 1:\n            i += 1\n            c += weights[i]\n        out.append(particles[i])\n    return out\n'),
                    'squares the weights': res('    w = [v * v for v in weights]\n    s, out, n = sum(w), [], len(w)\n    for k in range(n):\n        u, i, c = (k + rng.random()) / n * s, 0, w[0]\n        while u >= c and i < n - 1:\n            i += 1\n            c += w[i]\n        out.append(particles[i])\n    return out\n'),
                    'adds a little noise to each': res('    out, n = [], len(particles)\n    for k in range(n):\n        u, i, c = (k + rng.random()) / n, 0, weights[0]\n        while u >= c and i < n - 1:\n            i += 1\n            c += weights[i]\n        p = particles[i]\n        p[0] += 0.01\n        out.append(p)\n    return out\n')},
    'm6-logodds': {'only the ceiling': odds('    for h in hits:\n        l = min(l + (L_OCC if h else L_FREE), L_MAX)\n    return l\n'), 'starts from nothing': odds('    l = 0.0\n    for h in hits:\n        l = max(L_MIN, min(L_MAX, l + (L_OCC if h else L_FREE)))\n    return l\n'),
                   'the last beam decides': odds('    return max(L_MIN, min(L_MAX, l + (L_OCC if hits[-1] else L_FREE)))\n'), 'takes the free ones twice': odds('    for h in hits:\n        l = max(L_MIN, min(L_MAX, l + (L_OCC if h else 2 * L_FREE)))\n    return l\n')},
    'm10-export': {'finds nothing': 'def plan(costmap, start, goal, ctx):\n    return None\n', 'two methods in one file': OWN + STRAIGHT + 'def control(state, scan, path, ctx):\n    return None\n', 'needs numpy': 'import numpy as np\n' + OWN + STRAIGHT},
}
jobs = [(kind, ex, name, code, k) for kind, group in (('right', RIGHT), ('wrong', WRONG)) for ex, answers in group.items() for name, code in answers.items() for k in range(times)]
jobs.sort(key=lambda j: (j[1], j[4]))
if len(sys.argv) > 4 and sys.argv[4] != 'all':
    jobs = [j for j in jobs if j[1] in sys.argv[4].split(',')]
if len(sys.argv) > 5:
    jobs = [j for j in jobs if j[0] == sys.argv[5]]
rows = []
for kind, ex, name, code, k in jobs[shard::of]:
    g = course.grade(ex, {'code': code + f'\n# {k}\n'})
    first = next((c['message'] for c in g.get('results', []) if not c['passed']), g.get('error', '')) if not g['passed'] else ''
    rows.append([kind, ex, name, k, g['passed'], str(first)[:200]])
print(json.dumps(rows))
