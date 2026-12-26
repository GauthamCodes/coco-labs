#!/usr/bin/env python3
# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""
V9 Research: what two methods did on one route of every question, drawn from the runs themselves.

Repeats the run of each method that the page shows first (the middle one of those where the two differ) with
coco_lab.experiments, checks that its hash chain is the stored run's (docs/v9/data/answers/<question>/runs.jsonl), and
draws the floor, the search, the path and the drive into lab_web/public/research/<question>-a.webp and -b.webp.
MODEL evidence: COCO's kinematic model, no ROS 2. src/workbench/answer_pictures.json says which route it was.
V10: a square that was checked has the colour of what it cost to get there (src/design/turbo.ts), on one scale for both
methods; its red end is `most` in that file.

    python lab_web/tools/v9/draw_answers.py [--only QUESTION ...] [--workers 4]
"""
import argparse
import json
import math
import os
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

REPO = Path(__file__).resolve().parents[3]
DATA = REPO / 'docs' / 'v9' / 'data' / 'answers'
OUT = REPO / 'lab_web' / 'public' / 'research'
PAGE = REPO / 'lab_web' / 'src' / 'workbench' / 'answer_pictures.json'
FONT = REPO / 'lab_web' / 'node_modules' / '@fontsource' / 'barlow' / 'files' / 'barlow-latin-600-normal.woff'
sys.path.insert(0, str(REPO / 'coco_lab'))
os.environ.setdefault('COCO_WORLDS', str(REPO / 'worlds'))

from coco_lab import experiments as ex  # noqa: E402

# the colours of every plan on the site, and of the robots of a fleet (src/design/brush.ts: DARK, FLEET)
FREE, WALL, BEYOND, PATH, LIGHT, HIT = '#121921', '#7C94AA', '#0B1016', '#FF7A1A', '#F1F5F8', '#FF5A4D'
BELIEF, TRAFFIC = '#5AA5FF', '#F2C230'
ROBOTS = ('#5AA5FF', '#F2C230', '#7BD389', '#F29BBF')
# Turbo (Anton Mikhailov, Google, Apache-2.0; as polynomials by Ruofei Du), from .12 to .92 of it, laid at .84 over the floor: src/design/turbo.ts, search_race.ts
TURBO = ((0.13572138, 4.6153926, -42.66032258, 132.13108234, -152.94239396, 59.28637943), (0.09140261, 2.19418839, 4.84296658, -14.18503333, 4.27729857, 2.82956604),
         (0.1066733, 12.64194608, -60.58204836, 110.36276771, -89.90310912, 27.34824973))
W, H, SS = 936, 624, 3     # twice the size on the page; drawn three times as large, then made smaller

rgb = lambda h: tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))  # noqa: E731


def heat(v):
    """The colour of a value from 0 (blue) to 1 (red), over the floor."""
    t = .12 + .8 * min(1, max(0, v))
    over = lambda k, f: round(.84 * 255 * min(1, max(0, sum(c * t ** i for i, c in enumerate(k)))) + .16 * f)  # noqa: E731
    return tuple(over(k, f) for k, f in zip(TURBO, rgb(FREE)))


def chosen(pairs, difference):
    """The page's own first choice: AnswerPage.tsx, `at`."""
    same = lambda a, b: abs(a - b) <= 1e-9 * max(1, abs(a), abs(b))  # noqa: E731
    none = lambda v: -1 if v is None else v  # noqa: E731
    order = sorted(pairs, key=(lambda p: p[1] - p[2]) if difference else (lambda p: (none(p[2]), none(p[1]), p[0])))
    apart = [p for p in order if p[1] is not None and p[2] is not None and not same(p[1], p[2])] or order
    return apart[len(apart) // 2][0]


class Seen:
    """What a run tells while it runs."""

    def __init__(self):
        self.rows, self.truth, self.belief, self.hits, self.actors, self.way, self.fleet = [], [], [], [], [], [], None
        self.touching = False

    def tick(self, a, t):
        if hasattr(a, 'arenas'):
            self.fleet = a
            return
        self.truth.append(tuple(t.pose[:2]))
        self.belief.append(tuple(a.belief()[:2]))
        if t.contact and not self.touching:
            self.hits.append((*t.pose[:2], a.discs()))
        self.touching = bool(t.contact)
        self.actors = a.discs()
        self.way = self.way or [self.truth[0], *(tuple(p[:2]) for p in a.waypoints)]


class Floor:
    """One picture of a part of a world's floor, 3 to 2."""

    def __init__(self, world, points, least=0.0):
        self.m = m = world.lab_map
        w, h = m.width * m.resolution, m.height * m.resolution
        ox, oy = m.origin
        xs, ys = [p[0] for p in points] or [ox, ox + w], [p[1] for p in points] or [oy, oy + h]
        width = min(max(least, max(xs) - min(xs) + 4, 1.5 * (max(ys) - min(ys) + 4)), max(w, 1.5 * h))
        height = width / 1.5
        mid = ((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2)
        inside = lambda c, half, lo, hi: (lo + hi) / 2 if 2 * half >= hi - lo else min(max(c, lo + half), hi - half)  # noqa: E731
        self.x0, self.y1 = inside(mid[0], width / 2, ox, ox + w) - width / 2, inside(mid[1], height / 2, oy, oy + h) + height / 2
        self.k = W * SS / width
        self.im = Image.new('RGB', (W * SS, H * SS), BEYOND)
        self.cells = Image.new('RGB', (m.width, m.height))
        self.cells.putdata([rgb({0: FREE, 1: WALL}.get(v, BEYOND)) for v in m.occupancy])

    def at(self, x, y):
        return (x - self.x0) * self.k, (self.y1 - y) * self.k

    def search(self, rows, most):
        px = self.cells.load()
        for r in rows:
            if r[0] == 1:   # expanded: row, column, and what it had cost to get there
                px[r[2], r[1]] = heat(r[4] / most)

    def lay(self):
        """Put the floor under everything drawn after it."""
        m, res = self.m, self.m.resolution
        x, y = self.at(m.origin[0], m.origin[1] + m.height * res)
        big = self.cells.resize((round(m.width * res * self.k), round(m.height * res * self.k)), Image.NEAREST)
        self.im.paste(big, (round(x), round(y)))
        self.d = ImageDraw.Draw(self.im)

    def line(self, pts, colour, px, dash=None):
        """`px`: its width on the page, where the picture is half as wide as the file."""
        pts, w = [self.at(*p) for p in pts], px * 2 * SS
        if len(pts) < 2:
            return
        if dash:
            on, off = (v * 2 * SS for v in dash)
            pieces, piece, left, draw = [], [pts[0]], on, True
            for a, b in zip(pts, pts[1:]):
                length = math.dist(a, b)
                while length > left:
                    c = (a[0] + (b[0] - a[0]) * left / length, a[1] + (b[1] - a[1]) * left / length)
                    if draw:
                        pieces.append(piece + [c])
                    a, length, draw, left, piece = c, length - left, not draw, off if draw else on, [c]
                left -= length
                piece.append(b)
            if draw:
                pieces.append(piece)
        else:
            pieces = [pts]
        for piece in pieces:
            self.d.line(piece, fill=colour, width=round(w), joint='curve')
            for x, y in (piece[0], piece[-1]) if not dash else ():
                self.d.ellipse((x - w / 2, y - w / 2, x + w / 2, y + w / 2), fill=colour)

    def disc(self, x, y, r, colour, edge=BEYOND):
        x, y = self.at(x, y)
        r *= 2 * SS
        self.d.ellipse((x - r, y - r, x + r, y + r), fill=colour, outline=edge, width=round(3 * SS))

    def ring(self, x, y, r, colour, px=2):
        x, y = self.at(x, y)
        r *= 2 * SS
        self.d.ellipse((x - r, y - r, x + r, y + r), outline=colour, width=round(px * 2 * SS))

    def cross(self, x, y, r, colour):
        x, y = self.at(x, y)
        r *= 2 * SS
        for w, c in ((5, BEYOND), (3, colour)):
            for sx in (1, -1):
                self.d.line((x - r * sx, y - r, x + r * sx, y + r), fill=c, width=round(w * 2 * SS))

    def number(self, x, y, text, dx):
        x, y = self.at(x, y)
        self.d.text((x + dx * 2 * SS, y - 15 * 2 * SS), text, font=ImageFont.truetype(str(FONT), 15 * 2 * SS), fill=LIGHT, anchor='mm', stroke_width=3 * SS, stroke_fill=FREE)

    def save(self, path):
        OUT.mkdir(parents=True, exist_ok=True)
        self.im.resize((W, H), Image.LANCZOS).save(path, quality=82, method=6)


def draw(q, world, desc, result, seen, box, most):
    """One method's run. A dot is where COCO starts or is; a ring is where it has to go."""
    f = Floor(world, box, least=0 if desc['family'] == 'planning' else 15)
    if desc['family'] == 'planning':
        f.search(seen.rows, most)
    f.lay()
    m = world.lab_map
    if desc['family'] == 'multirobot':
        fleet = seen.fleet
        for i, mv in fleet.moves.items():
            f.line([fleet.rm.centre(c) for c, _ in mv], ROBOTS[i], 1.5)
        for i, mv in fleet.moves.items():
            f.ring(*fleet.rm.centre(mv[-1][0]), 9, ROBOTS[i])
        for i, a in enumerate(fleet.arenas):
            f.disc(*a.pose[:2], 6, ROBOTS[i])
            f.number(*a.pose[:2], str(i + 1), 0)
        return f
    centre = lambda r, c: (m.origin[0] + (c + .5) * m.resolution, m.origin[1] + (m.height - 1 - r + .5) * m.resolution)  # noqa: E731
    way = [centre(r[1], r[2]) for r in seen.rows if r[0] == 3] if desc['family'] == 'planning' else seen.way
    if desc['family'] == 'planning':   # it lies on squares that have colours of their own
        f.line(way, BEYOND, 7)
        f.line(way, LIGHT, 3)
    elif q['id'] != 'position-error':
        f.line(way, PATH, 3)
    if seen.truth:
        f.line(seen.truth, LIGHT, 2)
        if q['id'] == 'position-error':
            f.line(seen.belief, BELIEF, 2, dash=(5, 4))
    start, goal = (way[0], way[-1]) if way else (seen.truth[0], None)
    if goal:
        f.ring(*goal, 7, LIGHT, 2.5)
    f.disc(*(seen.truth[0] if seen.truth else start), 5, LIGHT)
    if seen.truth and not result['success']:   # where it stood when it was over
        f.disc(*seen.truth[-1], 5, LIGHT)
    for x, y, others in seen.hits:
        for ax, ay, ar in others:
            if math.hypot(ax - x, ay - y) < 1.5:
                f.disc(ax, ay, ar * f.k / 2 / SS, TRAFFIC)
    for x, y, _ in seen.hits:
        f.cross(x, y, 6, HIT)
    return f


def points(family, world, two):
    """What both pictures of a question have to show."""
    if family == 'multirobot':
        return [s.fleet.rm.centre(c) for s in two for mv in s.fleet.moves.values() for c, _ in mv]
    if family == 'planning':
        m = world.lab_map
        return [(m.origin[0] + (r[2] + .5) * m.resolution, m.origin[1] + (m.height - r[1] - .5) * m.resolution) for s in two for r in s.rows if r[0] in (1, 3)]
    return [p for s in two for p in s.truth]


def one(q):
    """Repeat both runs of one question, hold them against the stored ones, and draw them."""
    spec = json.loads((DATA / q['id'] / 'spec.json').read_text())
    stored = {r['index']: r for r in map(json.loads, (DATA / q['id'] / 'runs.jsonl').read_text().splitlines())}
    route = chosen(json.loads((REPO / 'lab_web/src/workbench/answers.json').read_text())[q['id']]['pairs'], q['id'] == 'any-angle')
    pair, results = [], []
    for desc in (r for r in ex.plan(spec)['runs'] if r['scenario_index'] == route):
        seen = Seen()
        result = ex.run_one(desc, sink=seen.rows.append if desc['family'] == 'planning' else None, on_tick=seen.tick)
        if result['chain'] != stored[desc['index']]['chain']:
            raise SystemExit(f"{q['id']}: run {desc['index']} is not the stored one")
        pair.append(seen)
        results.append((desc, result))
    world = ex.world(results[0][0]['world'])
    box = points(results[0][0]['family'], world, pair)
    most = max((r[4] for s in pair for r in s.rows if r[0] == 1), default=0)
    for side, seen, (desc, result) in zip('ab', pair, results):
        draw(q, world, desc, result, seen, box, most).save(OUT / f"{q['id']}-{side}.webp")
    return q['id'], {'scenario': route, 'chains': [r['chain'][:16] for _, r in results], 'ended': [r['status'] for _, r in results], **({'most': round(most)} if most else {})}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--only', nargs='*')
    ap.add_argument('--workers', type=int, default=4)
    a = ap.parse_args()
    out = subprocess.run(['node', 'tools/v9/question_specs.mjs'], cwd=REPO / 'lab_web', check=True, capture_output=True, text=True).stdout
    questions = json.loads(out)
    shown = json.loads(PAGE.read_text()) if PAGE.exists() else {}
    with ProcessPoolExecutor(a.workers) as pool:
        for name, info in pool.map(one, [q for q in questions if not a.only or q['id'] in a.only]):
            shown[name] = info
            print(name, 'route', info['scenario'] + 1, info['ended'], [(OUT / f'{name}-{s}.webp').stat().st_size // 1000 for s in 'ab'], 'kB', flush=True)
    PAGE.write_text('{\n' + ',\n'.join(f'  {json.dumps(q["id"])}: {json.dumps(shown[q["id"]])}' for q in questions if q['id'] in shown) + '\n}\n')


if __name__ == '__main__':
    main()
