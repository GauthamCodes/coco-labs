"""
Fleet, search for the rod, grasping (Part 2, line 7): on small cases against trying out every possibility.

a. Several robots on small random floors. The best plan there is comes from a search over the places of all robots at once, written here (no constraint
   trees, no reservations); the plans are looked through for two robots on one square or two that change places by a check of its own.
b. The search for the rod. Every order is tried, and what each costs on average is added up here from the possible cases (where the rod stands, which look
   finds it) instead of from the formula; a second answer lets the robot decide anew after every miss.
c. The arm. Where the gripper is comes from COCO's URDF, joint by joint; whether a point can be reached at all, and how, from trying all angles.
d. The way to the rod. From many places in front of it: where does the rod stand, seen from COCO, when the arm picks it up?
usage: fleet.py PART URDF [SHARD OF]
"""
import heapq
import itertools
import json
import math
from pathlib import Path
import random
import sys
import xml.etree.ElementTree as ET

import numpy as np

REPO = Path(__file__).resolve().parents[3]
part, urdf = sys.argv[1], sys.argv[2]
shard, of = (int(sys.argv[3]), int(sys.argv[4])) if len(sys.argv) > 4 else (0, 1)
out = {}


def best_together(adj, starts, goals):
    """Least sum of arrival times: Dijkstra over (all places, who has stopped for good)."""
    n = len(starts)
    first = (tuple(starts), 0)
    dist, q = {first: 0}, [(0, first)]
    full = (1 << n) - 1
    while q:
        d, s = heapq.heappop(q)
        if d > dist[s]:
            continue
        pos, stop = s
        if stop == full:
            return d
        for i in range(n):          # stopping costs nothing and is for good
            if not stop >> i & 1 and pos[i] == goals[i]:
                t = (pos, stop | 1 << i)
                if d < dist.get(t, 1e9):
                    dist[t] = d
                    heapq.heappush(q, (d, t))
        cost = d + sum(1 for i in range(n) if not stop >> i & 1)
        for new in itertools.product(*[(pos[i],) if stop >> i & 1 else (pos[i], *adj[pos[i]]) for i in range(n)]):
            if len(set(new)) < n or any(new[i] == pos[j] and new[j] == pos[i] for i in range(n) for j in range(i)):
                continue
            t = (new, stop)
            if cost < dist.get(t, 1e9):
                dist[t] = cost
                heapq.heappush(q, (cost, t))
    return None


if part == 'a':
    from coco_lab import mapf
    rng = random.Random(801 + shard)
    R = []
    want = 40
    while len(R) < want:
        k = 2 if len(R) % 3 else 3
        nx, ny = (4, 3) if k == 3 else (5, 4)
        free = {(i, j) for i in range(nx) for j in range(ny) if rng.random() > .3}
        inside = lambda x, y: (math.floor(x), math.floor(y)) in free
        rm = mapf.Roadmap(nx, ny, 1.0, lambda a, b, c, d: inside(a, b) and inside(c, d))
        cells = sorted(rm.free)
        if len(cells) < 2 * k:
            continue
        starts, goals = rng.sample(cells, k), rng.sample(cells, k)
        adj = {c: [d for d in cells if abs(c % nx - d % nx) + abs(c // nx - d // nx) == 1] for c in cells}
        assert all(sorted(adj[c]) == sorted(rm.adj[c]) for c in cells)
        alone = [best_together(adj, [s], [g]) for s, g in zip(starts, goals)]
        if None in alone:
            continue
        best = best_together(adj, starts, goals)
        row = {'k': k, 'best': best, 'alone': sum(alone)}
        for alg in ('independent', 'prioritised', 'cbs'):
            if best is None and alg == 'cbs':
                r = mapf.plan(rm, starts, goals, alg, node_budget=300)
            else:
                r = mapf.plan(rm, starts, goals, alg, node_budget=20000)
            if r['paths'] is None:
                row[alg] = {'status': r['status']}
                continue
            P = r['paths']
            T = max(map(len, P)) + 1
            at = [[p[min(t, len(p) - 1)] for t in range(T)] for p in P]
            clash = sum(at[i][t] == at[j][t] or (t > 0 and at[i][t] == at[j][t - 1] and at[j][t] == at[i][t - 1]) for t in range(T) for i in range(k) for j in range(i))
            legal = all(p[0] == s and p[-1] == g and all(b == a or b in adj[a] for a, b in zip(p, p[1:])) for p, s, g in zip(P, starts, goals))
            soc = sum(max([t for t in range(T) if a[t] != g] + [-1]) + 1 for a, g in zip(at, goals))
            row[alg] = {'status': r['status'], 'soc': soc, 'said': r['soc'], 'clash': clash, 'clash_said': r['plan_conflicts'], 'legal': legal}
        R.append(row)
    out = R

elif part == 'b':
    from coco_lab import regionsearch as rs
    rng = random.Random(8010 + shard)
    R = []
    for _ in range(40):
        n = rng.choice((2, 3, 4, 5))
        ids = [f'r{i}' for i in range(n)]
        pts = {k: (rng.uniform(0, 20), rng.uniform(0, 20)) for k in ['home', *ids]}
        travel = {a: {b: round(math.dist(pts[a], pts[b]) * rng.uniform(1, 1.5), 3) for b in ids} for a in pts}
        for i in ids:
            travel[i][i] = 0.0
        d = tuple(rng.choice((1.0, .9, .6, round(rng.uniform(.2, 1), 2))) for _ in ids)
        w = [rng.uniform(.05, 1) for _ in ids]
        prior = rs.normalise(w)
        look = [round(rng.uniform(0, 8), 2) for _ in ids]
        reg = tuple(rs.Region(i, i, pts[i], (0, 1, 0, 1), (*pts[i], 0.0), pts[i], c) for i, c in zip(ids, look))
        p = rs.SearchProblem(reg, 'home', pts['home'], travel, d, prior, {})
        p.validate()

        def average(order):
            """Every case by itself: the rod in place r, and which of the looks sees it."""
            total = 0.0
            for r in range(n):
                here, drove, unseen = 'home', 0.0, prior[r]
                for i in order:
                    drove += travel[here][ids[i]] + look[i]
                    here = ids[i]
                    if i == r:
                        total += unseen * d[i] * drove
                        unseen *= 1 - d[i]
                total += unseen * drove
            return total
        every = {o: average(o) for o in itertools.permutations(range(n))}
        best = min(every.values())
        mine = rs.optimal_order(p, prior, 'home', range(n))
        plan = rs.policy_plan(p, 'expected_cost')
        # Bayes on the joint table instead of the rescaling rule: the rod at r and i looked at in vain
        belief = tuple(prior)
        worst = 0.0
        for i in mine:
            if belief[i] * d[i] >= 1:
                break
            belief = rs.update(belief, i, False, d[i])
            table = [prior[r] * math.prod(1 - d[j] for j in mine[:mine.index(i) + 1] if j == r) for r in range(n)]
            worst = max(worst, max(abs(b - t / sum(table)) for b, t in zip(belief, table)))
        R.append({'n': n, 'best': best, 'mine': every[tuple(mine)], 'formula': rs.plan_cost(p, prior, 'home', mine)['expected'],
                  'policy': every[tuple(ids.index(i) for i in plan['order'])], 'policy_said': plan['expected_cost'], 'bayes': worst,
                  'nearest': every[tuple(ids.index(i) for i in rs.policy_plan(p, 'nearest')['order'])]})
        if n <= 3 and sum('by_chance' in r for r in R) < 3:     # and by chance: many searches with the rod put down as the robot believes
            m = 3000
            got = [rs.run_search(p, 'expected_cost', rng.choices(range(n), prior)[0], seed=rng.randrange(1 << 30)).summary['cost'] for _ in range(m)]
            R[-1]['by_chance'] = [float(np.mean(got)), float(np.std(got) / math.sqrt(m))]
    out = R

elif part == 'c':
    from coco_lab import arm
    root = ET.parse(urdf).getroot()
    J = {}
    for j in root.iter('joint'):
        if j.find('parent') is None:
            continue
        o, a = j.find('origin'), j.find('axis')
        v = lambda e, k: np.array([float(x) for x in (e.get(k) if e is not None and e.get(k) else '0 0 0').split()])
        J[j.find('child').get('link')] = (j.find('parent').get('link'), v(o, 'xyz'), v(o, 'rpy'), v(a, 'xyz'), j.get('name'), j.find('limit'))

    def turn(axis, q):
        x, y, z = axis / np.linalg.norm(axis)
        K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
        return np.eye(3) + math.sin(q) * K + (1 - math.cos(q)) * K @ K

    def frame(link, q):
        if link not in J:
            return np.eye(3), np.zeros(3)
        parent, xyz, rpy, axis, name, _ = J[link]
        R, p = frame(parent, q)
        X, Y, Z = np.eye(3)
        Rj = turn(Z, rpy[2]) @ turn(Y, rpy[1]) @ turn(X, rpy[0])
        p = p + R @ xyz
        R = R @ Rj
        if name in q:
            R = R @ turn(axis, q[name])
        return R, p

    tips = {}
    for l in root.iter('link'):
        if l.get('name') in ('grip1', 'grip2'):
            tips[l.get('name')] = np.array([float(x) for x in l.findall('collision')[1].find('origin').get('xyz').split()])
    names = {k: J[k][4] for k in ('m_link2', 'm_link3', 'grip1', 'grip2')}
    lim = [(float(J[k][5].get('lower')), float(J[k][5].get('upper'))) for k in ('m_link2', 'm_link3')]
    rng = np.random.default_rng(801)
    off, elbow = [], []
    for _ in range(400):
        a, b = rng.uniform(*lim[0]), rng.uniform(*lim[1])
        q = {names['m_link2']: a, names['m_link3']: b, names['grip1']: arm.GRIP_CLOSED[0], names['grip2']: arm.GRIP_CLOSED[1]}
        P = [r @ tips[g] + t for g in ('grip1', 'grip2') for r, t in (frame(g, q),)]
        mid = (P[0] + P[1]) / 2
        x, z = arm.fk(a, b)
        off.append((mid[0] - x, mid[2] - z, mid[1]))
        e = frame('m_link3', q)[1]
        ex, ez = arm.elbow_point(a)
        elbow.append(math.hypot(e[0] - ex, e[2] - ez))
    off = np.array(off)
    dist = np.hypot(off[:, 0], off[:, 1])
    # every pair of angles in steps of half a degree: which ones bring the gripper to the point?
    A, B = [np.arange(lo, hi, math.radians(.5)) for lo, hi in lim]
    AA, BB = np.meshgrid(A, B, indexing='ij')
    al = arm.PHI1 - AA
    X = arm.S_X + arm.L1 * np.cos(al) + arm.L2 * np.cos(al + arm.GAMMA0 + BB)
    Z = arm.S_Z + arm.L1 * np.sin(al) + arm.L2 * np.sin(al + arm.GAMMA0 + BB)
    n = both = missed = wrong = 0
    err = 0.0
    for _ in range(400):
        x, z = arm.S_X + rng.uniform(-.25, .25), arm.S_Z + rng.uniform(-.25, .25)
        D = np.hypot(X - x, Z - z)
        near = D < .0012
        sols = arm.ik(x, z)
        for s in sols:
            fx, fz = arm.fk(*s)
            err = max(err, math.hypot(fx - x, fz - z))
        # each close pair of angles must belong to one of the answers, and there must be none where the grid finds nothing within 5 mm
        reach = math.hypot(x - arm.S_X, z - arm.S_Z)
        if min(abs(reach - (arm.L1 + arm.L2)), abs(reach - (arm.L1 - arm.L2))) < .004:
            continue        # stretched or folded: a millimetre there is many degrees
        for i, j in zip(*np.nonzero(near)):
            if min(A[i] - lim[0][0], lim[0][1] - A[i], B[j] - lim[1][0], lim[1][1] - B[j]) < .03:
                continue    # right at a joint's stop: the answer itself may lie just beyond it
            n += 1
            if not any(abs(math.atan2(math.sin(A[i] - s[0]), math.cos(A[i] - s[0]))) < .12 and abs(B[j] - s[1]) < .12 for s in sols):
                missed += 1
        wrong += bool(sols) and float(D.min()) > .005
        both += len(sols)
    s = arm.pose_named('grasp')
    q = {names['m_link2']: s[0], names['m_link3']: s[1], names['grip1']: arm.GRIP_CLOSED[0], names['grip2']: arm.GRIP_CLOSED[1]}
    P = [r @ tips[g] + t for g in ('grip1', 'grip2') for r, t in (frame(g, q),)]
    out = {'limits_urdf': lim, 'limits_model': [arm.SHOULDER_LIMITS, arm.ELBOW_LIMITS], 'elbow_max_mm': 1000 * max(elbow), 'tip_max_mm': 1000 * float(dist.max()), 'tip_min_mm': 1000 * float(dist.min()),
           'ik_points': 400, 'ik_answers': both, 'ik_error_m': err, 'grid_hits': n, 'grid_hits_without_answer': missed, 'answers_out_of_reach': wrong,
           'grasp_tip_urdf_mm': [float(v) for v in 1000 * (P[0] + P[1]) / 2], 'grasp_target_mm': [1000 * v for v in arm.TARGET_XZ]}

elif part == 'd':
    from coco_lab import grasp as G
    from coco_lab.arena import Arena, InputEvent
    from coco_lab.fetch_problem import LAYOUT, TARGET_NOMINAL
    V2 = json.load(open(REPO / 'worlds' / 'coco_arena_v2.json'))
    dx, dy = V2['world_to_map']
    rng = random.Random(80 + shard)
    R = []
    a = Arena(V2, seed=1, lidar_every=4800)
    for k in range(100):
        colour = rng.choice(sorted(LAYOUT))
        tx, ty = (TARGET_NOMINAL[LAYOUT[colour]][0] + dx, TARGET_NOMINAL[LAYOUT[colour]][1] + dy)
        dist, side = rng.uniform(.12, .62), math.radians(rng.uniform(-33, 33))
        th = math.radians(rng.uniform(-20, 20))
        a.step([InputEvent(a.tick, 'reset')])
        a.pose = (tx - dist * math.cos(th + side), ty - dist * math.sin(th + side), th)
        a.step([InputEvent(a.tick, 'grasp')])
        began = a.grasp.phase
        at = None
        for _ in range(900):
            if a.grasp.phase == 'pick' and at is None:
                # the rod as COCO sees it, from a rotation of the plane written here
                q = complex(tx - a.pose[0], ty - a.pose[1]) * complex(math.cos(a.pose[2]), -math.sin(a.pose[2]))
                at = [1000 * q.real, 1000 * q.imag]
            if a.grasp.phase in ('carry', 'idle'):
                break
            a.step()
        R.append({'dist': dist, 'side': math.degrees(side), 'began': began, 'end': a.grasp.phase, 'at': at, 'why': a.grasp.reason})
    out = R

elif part == 'e':
    import os
    os.environ.setdefault('COCO_WORLDS', str(REPO / 'worlds'))
    from coco_lab import experiments as E, fleet
    S = E.suite('multi-depot-30', 1)
    w = E.world(S['world'])
    stored = [json.loads(l) for l in open(REPO / 'docs/v9/data/answers/fleet-deadlocks/runs.jsonl')]
    dx, dy = w.spec['world_to_map']
    R = []
    for r in [r for i, r in enumerate(stored) if i % of == shard]:
        sc = next(x for x in S['scenarios'] if x['id'] == r['scenario'])
        near = [1e9]
        last = {}

        def look(f, ticks):
            p = f.poses()
            near[0] = min([near[0]] + [math.dist(p[i][:2], p[j][:2]) for i in range(len(p)) for j in range(i)])
            last['p'] = p
        got = fleet.run(w, sc['robots'], r['algorithm'], sc['seed'], 6000, on_tick=look)
        end = [math.dist(p[:2], (g['goal'][0] - dx, g['goal'][1] - dy)) for p, g in zip(last['p'], sc['robots'])]
        R.append({'scenario': r['scenario'], 'algorithm': r['algorithm'], 'same': got['status'] == r['status'] and all(got['metrics'].get(k) == v for k, v in r['metrics'].items() if k in got['metrics']), 'compared': sorted(set(got['metrics']) & set(r['metrics'])), 'status': got['status'], 'gap': near[0] - .44, 'contacts': got['metrics']['contacts'], 'off_goal': max(end)})
    out = R
print(json.dumps(out))
