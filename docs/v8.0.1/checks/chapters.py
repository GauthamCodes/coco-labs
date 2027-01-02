"""
The scenes of the fourteen chapters once more, with code of its own (Part 2, line 14). What the page shows comes from lab_web/src/lesson/model.py and the
files in lab_web/src/lesson/data; here each number is worked out again from a formula, a search over everything, or SciPy.   usage: chapters.py [PART…]
"""
import base64
import gzip
import heapq
import itertools
import json
import math
from pathlib import Path
import random
import sys

import numpy as np

REPO = Path(__file__).resolve().parents[3]
LESSON = REPO / 'lab_web/src/lesson'
sys.path.insert(0, str(LESSON))
sys.dont_write_bytecode = True
import model  # noqa: E402

SPECS = {w: json.loads((REPO / f'worlds/{w}.json').read_text()) for w in ('coco_depot_v1', 'coco_arena_v1')}
ask = lambda kind, **o: json.loads(model.run(kind, json.dumps(o), json.dumps(SPECS['coco_arena_v1' if kind == 'laser' else 'coco_depot_v1'])))
data = lambda name: json.loads((LESSON / f'data/{name}.json').read_text())
rng = random.Random(801)


def unpack(p):
    """The page's own packing (data.ts): each column as differences of 16 bits, low bytes first, then high bytes."""
    raw = np.frombuffer(gzip.decompress(base64.b64decode(p['data'])), np.uint8).astype(np.int64)
    n = p['rows'] * p['columns']
    v = (raw[:n] + 256 * raw[n:2 * n]).reshape(p['columns'], p['rows']).cumsum(axis=1) & 0xffff
    out = np.where(v >= 0x8000, v - 0x10000, v) * p['unit']
    return np.where(v == 32767, np.nan, out).T


def cheapest(free, cost, a, b, steps8=True):
    """Dijkstra on squares; a diagonal needs both squares beside it; a step costs its length times what the square that is entered costs."""
    dist, q = {a: 0.0}, [(0.0, a)]
    while q:
        d, c = heapq.heappop(q)
        if c == b:
            return d
        if d > dist[c]:
            continue
        for i, j in itertools.product((-1, 0, 1), repeat=2):
            n = (c[0] + i, c[1] + j)
            if (i, j) == (0, 0) or n not in free or (i and j and not (steps8 and (c[0] + i, c[1]) in free and (c[0], c[1] + j) in free)):
                continue
            t = d + math.hypot(i, j) * cost(n)
            if t < dist.get(n, 1e18) - 1e-12:
                dist[n] = t
                heapq.heappush(q, (t, n))
    return None


def ch1():
    worst = 0.0
    for _ in range(200):
        L, R = rng.uniform(-10, 35) / 100, rng.uniform(-10, 35) / 100
        if rng.random() < .1:
            R = L
        got = ask('wheels', left=L / .0585, right=R / .0585, noise=0)
        v, w, t = (L + R) / 2, (R - L) / .274, 6.0      # the wheels' joints stand 2 x 137 mm apart in COCO's URDF
        x, y = (v * t, 0.0) if abs(w) < 1e-12 else (v / w * math.sin(w * t), v / w * (1 - math.cos(w * t)))
        worst = max(worst, abs(got['truth'][-1][0] + y), abs(got['truth'][-1][1] - x), abs(got['left'] - 6 * L), abs(got['right'] - 6 * R), abs(got['turn'] - w))
    return f'1. two wheels: 200 pairs of speeds, end of the drive, metres rolled and turn against the arc: largest difference {worst:.1e}'


def rays(p, heading, boxes, W, H, angles, reach, mount=(-.09, .10)):
    """Distances from the laser's place to the room's walls and the boxes, by cutting lines with sides."""
    ox = p[0] + math.cos(heading) * mount[0] - math.sin(heading) * mount[1]
    oy = p[1] + math.sin(heading) * mount[0] + math.cos(heading) * mount[1]
    a = heading + np.asarray(angles)
    dx, dy = np.cos(a), np.sin(a)
    best = np.full(len(a), np.inf)
    with np.errstate(divide='ignore', invalid='ignore'):
        for x0, y0, x1, y1 in [(0, 0, W, H), *[(x, y, x + w, y + h) for x, y, w, h in boxes]]:
            for X in (x0, x1):
                t = (X - ox) / dx
                y = oy + t * dy
                best = np.where((t > 1e-9) & (y >= y0 - 1e-12) & (y <= y1 + 1e-12) & (t < best), t, best)
            for Y in (y0, y1):
                t = (Y - oy) / dy
                x = ox + t * dx
                best = np.where((t > 1e-9) & (x >= x0 - 1e-12) & (x <= x1 + 1e-12) & (t < best), t, best)
    return (ox, oy), a, np.where(best <= reach, best, np.inf)


def ch2():
    F, floor = model.FURNITURE, 40 - sum(w * h for _, _, w, h in model.FURNITURE)
    lo, step, n = -math.radians(120), math.radians(240) / 479, 120
    angles = None
    diff, off = [], 0.0

    def fits(x, y):
        return min(x, 8 - x, y, 5 - y, *(math.hypot(max(a - x, 0, x - a - w), max(b - y, 0, y - b - h)) for a, b, w, h in F)) >= .22

    def seen(p, th, ang):
        o, a, r = rays(p, th, F, 8, 5, ang, 12.0)
        r = np.minimum(r, 12.0)
        return .5 * float((r[1:] * r[:-1] * np.sin(np.diff(a))).sum()) / floor
    k = 0
    while k < 60:
        x, y, h = rng.uniform(.3, 7.7), rng.uniform(.3, 4.7), rng.randrange(-180, 181, 5)
        got = ask('laser', x=x, y=y, heading=h, range=12, noise=0, dropout=0)
        assert got['blocked'] == (not fits(x, y))
        if got['blocked']:
            continue
        k += 1
        ang = np.array(got['angles']) - math.radians(h)
        angles = ang
        o, a, r = rays((x, y), math.radians(h), F, 8, 5, ang, 12.0)
        diff += [abs(u - (v if v is not None else np.inf)) for u, v in zip(r, got['true'])]
        off = max(off, abs(o[0] - got['from'][0]), abs(o[1] - got['from'][1]))
        assert all(u == v or v is not None and v <= .1505 and u is None for u, v in zip(got['got'], got['true']))     # nearer than 15 cm this laser sees nothing
    d = np.array(diff)
    # every place on a 10 cm grid, every 5 degrees: where does one scan show three quarters of the floor?
    best, good, all_ = 0.0, 0, 0
    for x in np.arange(.3, 7.75, .1):
        for y in np.arange(.3, 4.75, .1):
            if fits(x, y):
                for h in range(-180, 180, 5):
                    s = seen((x, y), math.radians(h), angles)
                    best, good, all_ = max(best, s), good + (s >= .75), all_ + 1
    return (f'2. laser: 60 places, {len(d)} beams against the walls and shelves cut as lines: median {np.median(d) * 1000:.1f} mm, 99 of 100 within {np.quantile(d, .99) * 100:.1f} cm, {int((d > .1).sum())} further off '
            f'(a beam that brushes a corner); every place and turn ({all_}): the most one scan shows is {100 * best:.1f}% (the page: no place more than 80%); three quarters or more in {100 * good / all_:.2f}% of them (the page: very few)')


def ch3():
    frames = ask('scans', stops=None)['frames']
    solid = {(c, r) for c, r in model.UNKNOWN_ROOM} | {(c, r) for c in range(16) for r in (0, 9)} | {(c, r) for r in range(10) for c in (0, 15)}
    metres, bad, wrong = 0.0, 0, 0
    for a, b in zip(frames, frames[1:]):
        openq = {tuple(c) for c in a['open']}

        def way(goal):
            dist, q = {tuple(a['stop']): 0}, [tuple(a['stop'])]
            for c in q:
                if c == goal:
                    return dist[c]
                for i, j in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    n = (c[0] + i, c[1] + j)
                    if n in openq and n not in dist:
                        dist[n] = dist[c] + 1
                        q.append(n)
            return None
        L = [w for w in (way(tuple(e)) for e in a['edges']) if w is not None]
        bad += len(b['way']) - 1 != min(L)
        metres += .5 * (len(b['way']) - 1)
        wrong += any(c in solid for c in openq)
    last = frames[-1]['map']
    free_wrong = sum(k == '0' and (i % 80 // 5, 9 - i // 80 // 5) in solid for i, k in enumerate(last))
    wall_wrong = sum(k == '1' and (i % 80 // 5, 9 - i // 80 // 5) not in solid for i, k in enumerate(last))
    out = [f'3. a room to map: COCO\'s rule makes {len(frames) - 1} stops and {metres:.1f} m; not the nearest edge at {bad} of them; walls taken for free floor {wrong + free_wrong} squares, free floor taken for a wall {wall_wrong} of 8,000 (10 cm each)']
    m = data('mapping')
    truth = unpack(m['truth']['place'])
    d = float(np.hypot(*np.diff(truth, axis=0).T).sum())
    t = unpack(m['time']).ravel()
    w = {k: float(np.hypot(*(unpack(m[k]['place']) - truth).T).max()) for k in ('wheels', 'matched')}
    out.append(f'   the recorded drive: {d:.1f} m in {t[-1] / 60:.1f} minutes; off at worst: wheels {w["wheels"]:.2f} m, matched scans {w["matched"]:.2f} m (the page: 120 m, 7 minutes, 21.6 and 0.8)')
    chance = [100 / (1 + math.exp(-v)) for v in (4, .85, -.4)]
    out.append(f'   a square\'s number: at 4 it is {chance[0]:.1f}% (the page: 98%); a wall seen 1,000 times would need {1000 * .85 / .4:.0f} beams through it to come back to 0, held at 4 it needs {4 / .4:.0f}')
    return '\n'.join(out)


def ch5():
    n = same = steps = 0
    theta_longer = theta_cut = rrt_bad = rrt_none = 0
    ranks = 0
    for _ in range(120):
        walls = [(c, r) for c in range(16) for r in range(10) if rng.random() < rng.choice((.1, .2, .3))]
        goal = (rng.randrange(16), rng.randrange(10))
        if goal == (1, 1):
            continue
        got = ask('paths', goal=goal, walls=walls)
        free = {(c, r) for c in range(16) for r in range(10)} - (set(walls) - {(1, 1), goal})
        best = cheapest(free, lambda c: 1.0, (1, 1), goal)
        n += 1
        for a in ('dijkstra', 'astar'):
            same += (got[a]['metres'] is None) == (best is None) and (best is None or abs(got[a]['metres'] - .5 * best) < 1e-9)
        if best is None:
            steps += got['bfs']['metres'] is None
            continue
        # the fewest steps, by going outward ring by ring
        ring, seen, k = {(1, 1)}, {(1, 1)}, 0
        while goal not in ring:
            ring = {(c + i, r + j) for c, r in ring for i, j in itertools.product((-1, 0, 1), repeat=2) if (c + i, r + j) in free and (c + i, r + j) not in seen and (not (i and j) or ((c + i, r) in free and (c, r + j) in free))}
            seen |= ring
            k += 1
        steps += len(got['bfs']['path']) - 1 == k
        blocked = {(c, r) for c in range(16) for r in range(10)} - free

        def clear(a, b):
            return all((int(math.floor(a[0] + (b[0] - a[0]) * t)), int(math.floor(a[1] + (b[1] - a[1]) * t))) not in blocked for t in np.linspace(0, 1, 400))
        th = got['theta']
        theta_longer += th['metres'] is None or th['metres'] > .5 * best + 1e-9
        theta_cut += th['metres'] is not None and not all(clear(a, b) for a, b in zip(th['path'], th['path'][1:]))
        if got['rrt']['metres'] is None:
            rrt_none += 1
        else:
            rrt_bad += not all(clear(a, b) for a, b in zip(got['rrt']['path'], got['rrt']['path'][1:]))
        ranks += got['astar']['seen'].__len__() <= got['dijkstra']['seen'].__len__()
    return (f'5. a room of one\'s own: {n} random rooms; Dijkstra and A* the cheapest path (or none) in {same} of {2 * n}; breadth-first the fewest steps in {steps} of {n}; Theta* longer than A* in {theta_longer}, through a wall in {theta_cut}; '
            f'RRT through a wall in {rrt_bad}, no path although there is one in {rrt_none}; A* looked at no more squares than Dijkstra in {ranks} of the rooms with a path')


def ch6():
    out = []
    for name, rows in model.MUD.items():
        free = {(c, r) for r in range(10) for c in range(16)}
        ch = lambda c: rows[9 - c[1]][c[0]]
        S = next((c, r) for c, r in free if ch((c, r)) == 'S')
        G = next((c, r) for c, r in free if ch((c, r)) == 'G')
        got = ask('mud', field=name, path=[S])
        step = got['step']
        price = lambda c: step[ch(c)] if ch(c).isdigit() else 1.0
        best = cheapest(free, price, S, G)
        walk = [S]
        while walk[-1] != G:
            c = walk[-1]
            walk.append((c[0] + np.sign(G[0] - c[0]).item(), c[1] + np.sign(G[1] - c[1]).item()))
        mine = sum(math.dist(a, b) * price(b) for a, b in zip(walk, walk[1:]))
        said = ask('mud', field=name, path=walk)['cost']
        out.append(f'{name}: cheapest {got["cheapest"]:.3f}, here {best:.3f}; straight on {said:.3f}, here {mine:.3f}; a step into the mud {({k: round(v, 2) for k, v in step.items()})}')
    w = data('walls')
    raw = np.frombuffer(gzip.decompress(base64.b64decode(w['near'])), np.uint8).reshape(w['height'], w['width'])
    from scipy.ndimage import distance_transform_edt
    d = np.minimum(np.round(distance_transform_edt(raw != 0) * w['resolution'] * 100), 125)
    off = np.abs(d.astype(int) - raw.astype(int))
    out.append(f'the Depot\'s distances to the next shelf (cm): {off.size} squares against SciPy\'s distance transform, largest difference {off.max()}')
    far = distance_transform_edt(raw != 0) * w['resolution']
    dirs = [(-1, 0), (-1, 1), (0, 1), (1, 1), (1, 0), (1, -1), (0, -1), (-1, -1)]
    bad = n = 0
    for k, steep in enumerate(w['steep']):
        for j, weight in enumerate(w['weight']):
            for metres, closest, mean, squares, first, steps in w['runs'][k][j]:
                r, c = divmod(first, w['width'])
                L, near = 0.0, [far[r, c]]
                for s in steps:
                    i, h = dirs[int(s)]
                    r, c, L = r + i, c + h, L + .1 * math.hypot(i, h)
                    near.append(far[r, c])
                n += 1
                bad += abs(L - metres) > .0006 or abs(min(near) - .25 - closest) > .0006 or abs(np.mean(near) - .25 - mean) > .0006
    out.append(f'the {n} paths of the sliders: length or closest distance told wrong in {bad}')
    return '6. ' + '\n   '.join(out)


def ch7():
    from scipy.integrate import solve_ivp
    worst_over = worst_t = 0.0
    n = differ = 0
    for _ in range(150):
        kp, ki, kd = round(rng.uniform(.2, 8), 1), round(rng.choice((0, 0, rng.uniform(0, 2))), 1), round(rng.uniform(0, 5), 1)
        got = ask('push', kp=kp, ki=ki, kd=kd)
        s = solve_ivp(lambda t, u: [u[1], kp * (1 - u[0]) + ki * u[2] - kd * u[1] - .8 * u[1], 1 - u[0]], (0, 6), [0, 0, 0], rtol=1e-10, atol=1e-12, dense_output=True)
        t = np.arange(0, 301) * .02
        x = s.sol(t)[0]
        over = max(0.0, x.max() - 1)
        far = np.nonzero(np.abs(x - 1) > .02)[0]
        settled = None if far[-1] == 300 else t[far[-1] + 1]
        n += 1
        worst_over = max(worst_over, abs(over - got['over']))
        if (settled is None) != (got['settled'] is None):
            differ += 1
        elif settled is not None:
            worst_t = max(worst_t, abs(settled - got['settled']))
    out = [f'7. the weight on the line: {n} settings against SciPy\'s solution: "too far" differs by at most {100 * worst_over:.1f} cm, "comes to rest" by at most {worst_t:.2f} s, and in {differ} settings one comes to rest within six seconds and the other does not']
    for crate in (False, True):
        got = ask('moves', crate=crate)
        solid = [(c * .5, r * .5) for c, r in [*model.UNKNOWN_ROOM, *([(4, 6)] if crate else [])]] + [(c * .5, r * .5) for c in range(16) for r in (0, 9)] + [(c * .5, r * .5) for r in range(10) for c in (0, 15)]
        room = lambda p: min(math.hypot(max(x - p[0], 0, p[0] - x - .5), max(y - p[1], 0, p[1] - y - .5)) for x, y in solid) - .22
        f, t = [min(map(room, m)) for m in got['free']], [min(map(room, m)) for m in got['touching']]
        out.append(f'   moves with {"a crate" if crate else "nothing"} on the path: {len(f)} free, with {min(f) * 100:.1f} cm or more beside COCO\'s body; {len(t)} that would touch, the one with the most room has {max(t) * 100 if t else 0:.1f} cm; the chosen one is among the free: {got["chosen"] in got["free"]}, and the cheapest: {got["costs"][got["free"].index(got["chosen"])] == min(got["costs"])}')
    return '\n'.join(out)


def ch8():
    solid = {(c + i, r + j) for c, r, w, h in model.SHELVES for i in range(w) for j in range(h)}
    n = same = none = 0
    more = []
    for _ in range(150):
        c, r = rng.randrange(31), rng.randrange(19)
        crate = [(c, r), (c + 1, r), (c, r + 1), (c + 1, r + 1)]
        if any(x in solid or x in (model.FROM, model.TO) for x in crate):
            continue
        got = ask('repair', crate=crate)
        free = {(a, b) for a in range(32) for b in range(20)} - solid - set(crate)
        best = cheapest(free, lambda _: 1.0, model.FROM, model.TO)
        n += 1
        same += all((got[k]['cost'] is None) == (best is None) and (best is None or abs(got[k]['cost'] - best) < 1e-9) for k in ('again', 'repair'))
        none += len(got['repair']['seen']) == 0
        more.append(len(got['repair']['seen']) / len(got['again']['seen']))
    return f'8. a crate on the path: {n} places; both searches find the cheapest path in {same}; nothing to repair in {none}; the repair is more work in {sum(m > 1 for m in more)} (the task asks for such a place)'


def ch10():
    b = data('bays')
    names = ['home', 'bay_1', 'bay_2', 'bay_3', 'bay_4']
    pair = lambda a, c: tuple(sorted((a, c), key=names.index))
    idx = {e: i for i, e in enumerate(itertools.combinations(names, 2))}

    def row(prior, d, o):
        """How often each leg is driven on average, and how often COCO looks: a leg is driven unless the rod was found before."""
        r, gone, at, looks = np.zeros(len(idx)), 0.0, 'home', 0.0
        for i in map(int, o):
            to = f'bay_{i + 1}'
            r[idx[pair(at, to)]] += 1 - gone
            looks += 1 - gone
            gone += prior[i] * d
            at = to
        return r, looks
    A, y = [], []
    for l in b['levels']:
        for o, cost in l['costs'].items():
            r, looks = row(l['prior'], l['sees'], o)
            A.append(r)
            y.append(cost - looks * b['look'])
    legs, *_ = np.linalg.lstsq(np.array(A), np.array(y), rcond=None)
    worst = float(np.abs(np.array(A) @ legs - y).max())
    drawn = {tuple(k.split()): sum(math.dist(p, q) for p, q in zip(w, w[1:])) for k, w in b['ways'].items()}
    off = max(abs(legs[idx[pair(*k)]] - v) for k, v in drawn.items())
    right = all(abs(l['costs'][l['optimal']] - min(l['costs'].values())) < 1e-9 for l in b['levels'])
    l = b['levels'][0]
    sure = {o: float(np.dot(*(lambda r, n: (r, legs))(*row(l['prior'], 1.0, o)))) + row(l['prior'], 1.0, o)[1] * b['look'] for o in l['costs']}
    first = min(sure, key=sure.get)
    bayes = 0.0
    for k, p in b['believes'].items():
        w = [.25 * .1 ** int(n) for n in k]
        bayes = max(bayes, max(abs(a / sum(w) - v) for a, v in zip(w, p)))
    return (f'10. four bays: the 96 averages of the page (24 orders, 4 situations), added up here leg by leg, agree to {worst:.4f} m with one set of ten legs, which are as long as the ways drawn to {off:.3f} m; the order called best is the cheapest in all four: {right}\n'
            f'    with a camera that never misses, the best order would be {[int(c) + 1 for c in first]} ({sure[first]:.3f} m), nearest first costs {sure[l["nearest"]]:.3f} m (the page: nearest first would then be the best); by chance {np.mean(list(l["costs"].values())):.1f} m on average, more than {sum(v < np.mean(list(l["costs"].values())) for v in l["costs"].values())} of the 24 orders\n'
            f'    the {len(b["believes"])} beliefs after looks in vain, by Bayes\' rule: largest difference {bayes:.5f}')


def ch11():
    # COCO's arm, with the lengths checked against its URDF in fleet.py: which places can it reach at all, from trying every pair of angles?
    A, B = np.meshgrid(np.arange(-3.84, 1.0001, .004), np.arange(-1.6, 1.6001, .004), indexing='ij')
    al = .007576 - A
    X, Z = -.075 + .15 * np.cos(al) + .086739 * np.cos(al - .021274 + B), .1485 + .15 * np.sin(al) + .086739 * np.sin(al - .021274 + B)
    reach = lambda x, z: float(np.hypot(X - x, Z - z).min()) < .0009
    n = bad = 0
    can = {}
    for item in ('canister', 'plastic_bottle', 'paint_tin', 'low_tin'):
        for height in range(0, 31):
            g = ask('pick', item=item, offset=0, height=height / 100)
            z = height / 100 + g['tall'] - .030      # the magnet takes hold 30 mm below the top
            ok = all(reach(x, zz) for x in (.151, .1565) for zz in (z, z + .07))
            edge = min(abs(math.hypot(x + .075, zz - .1485) - .236739) for x in (.151, .1565) for zz in (z, z + .07)) < .001     # a millimetre from the arm's full length: too close for a grid of angles
            n += 1
            bad += ('out_of_reach' in g['reasons']) == ok and not edge
            if not g['reasons']:
                can.setdefault(item, []).append(height)
                for offset in range(-20, 21):
                    f = ask('pick', item=item, offset=offset, height=height / 100)
                    n += 1
                    bad += ('outside_window' in f['reasons']) != (not 151 <= 153.75 + offset <= 156.5) or bool(f['reasons']) == bool(f['frames'])
    return f'11. grasping: {n} settings; the arm\'s reach (from every pair of angles) or the strip on the floor told wrong in {bad}; COCO can pick up, at these heights in cm: {can}'


def recorded():
    """The recordings that chapters 4, 7, 9, 12, 13 and 14 play: touches, distances and moments from the poses themselves."""
    out = []
    R = .22

    def to_box(p, box):          # an upright box [x, y, w, h]
        return math.hypot(max(box[0] - p[0], 0, p[0] - box[0] - box[2]), max(box[1] - p[1], 0, p[1] - box[1] - box[3]))

    def to_truck(p, t, size):    # a forklift: a rectangle turned by its heading
        q = complex(p[0] - t[0], p[1] - t[1]) * complex(math.cos(t[2]), -math.sin(t[2]))
        return math.hypot(max(abs(q.real) - size[0] / 2, 0), max(abs(q.imag) - size[1] / 2, 0))
    m = data('meet')
    for r in m['runs']:
        rows = unpack(r['rows'])
        mine = [any(to_truck(a[:2], a[3 + 3 * f:6 + 3 * f], r['size']) < R for f in range(r['forklifts'])) for a in rows]
        said = [int(c) & 1 for c in r['state']]
        out.append(f"   9, {r['scene']}, {r['rule']}: touching {sum(mine) / 10:.1f} s, the page's data {sum(said) / 10:.1f} s; the two differ in {sum(a != b for a, b in zip(mine, said))} of {len(said)} moments (poses are stored to 5 mm)")
    t = m['touch']
    rows = unpack(t['rows'])
    first = next(k + 1 for k, a in enumerate(rows) if any((to_truck(a[:2], a[3 + 3 * i:6 + 3 * i], w['size']) if w['is'] == 'forklift' else math.dist(a[:2], a[3 + 3 * i:5 + 3 * i]) - w['size'][0] / 2) < R for i, w in enumerate(t['who'])))
    out.append(f"   9, the exercise: first touched at tick {first}, the page's data {t['first']}")
    w = data('where')
    truth, tt = unpack(w['truth']['place']), unpack(w['time']).ravel()
    for k in ('own', 'random', 'kalman'):
        off = np.hypot(*(unpack(w['runs'][k]['place']) - truth).T)
        after = np.arange(len(off)) >= w['carried']
        back = [i for i in range(w['carried'], len(off)) if off[i:].max() < .5]
        out.append(f"   4, {k}: carried off at {tt[w['carried']]:.1f} s by {np.hypot(*(truth[w['carried']] - truth[w['carried'] - 1])):.2f} m; at the end {off[-1]:.2f} m off; " + (f"back for good {tt[back[0]] - w['at']:.1f} s after it" if back else 'never back') + f"; before that at most {off[~after].max():.2f} m off")
    f = data('follow')
    walls = data('arena')
    boxes = walls['boxes'] if isinstance(walls, dict) and 'boxes' in walls else walls
    boxes = [b for b in boxes if isinstance(b, list) and len(b) == 4]
    for a in f['aims']:
        P = unpack(a['place'])
        if boxes:
            room = min(to_box(p, b) for p in P for b in boxes) - R
            out.append(f"   7, aiming {a['ahead']} m ahead: {'arrives' if a['arrived'] else 'never arrives'}, {(len(P) - 1) * .2:.0f} s, room to the walls {100 * room:.0f} cm, the page's data {100 * a['closest']:.0f} cm")
    d = {k: [r for r in f['drives'] if r['by'] == k] for k in ('RPP', 'MPPI', 'DWB')}
    end = f['path'][-1]
    out.append('   7, round the wall: ' + '; '.join(f"{k}: {sum(math.dist(unpack(r['place'])[-1], end) < .3 for r in v)} of {len(v)} end within 30 cm of the goal, the page's data {sum(r['arrived'] for r in v)}" for k, v in d.items()))
    a = data('aisle')
    for r in a['runs']:
        P = unpack(r['rows'])
        n = r['robots']
        gap = min(math.dist(q[3 * i:3 * i + 2], q[3 * j:3 * j + 2]) for q in P for i in range(n) for j in range(i)) - 2 * R
        there = sum(math.dist(P[-1][3 * i:3 * i + 2], r['goals'][i]) < .35 for i in range(n))
        out.append(f"   12, {n} robots, {r['plan']}: {r['status']} after {(len(P) - 1) * a['step'][str(n)]:.0f} s, {there} of {n} at their rings, never closer than {100 * gap:.0f} cm")
    k = data('stuck')
    P = unpack(k['rows'])
    gone = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(P[:, :2], axis=0).T))])
    far = next(i + 1 for i in range(len(P)) if np.hypot(*(P[i:, :2] - P[i, :2]).T).max() <= .25)
    out.append(f"   13: from tick {far} on COCO never gets farther than 25 cm, the page's data {k['stuck']}; it gives up after {len(P) / 10:.1f} s")
    return 'recordings:\n' + '\n'.join(out)


PARTS = {'1': ch1, '2': ch2, '3': ch3, '5': ch5, '6': ch6, '7': ch7, '8': ch8, '10': ch10, '11': ch11, 'recorded': recorded}
for p in sys.argv[1:] or PARTS:
    print(PARTS[p](), flush=True)
