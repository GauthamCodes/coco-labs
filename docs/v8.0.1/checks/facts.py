"""
What the answers in Research say besides their numbers (Part 2, line 8): the routes, the limits, the settings, and "almost always a different path".
Read off the stored specs, the benchmark files, the world and COCO's ROS 2 settings; the paths come from running both searches again.
"""
import json
import math
import os
from pathlib import Path
import re

REPO = Path(__file__).resolve().parents[3]
os.environ['COCO_WORLDS'] = str(REPO / 'worlds')
from coco_lab import experiments as E  # noqa: E402

A = REPO / 'docs/v9/data/answers'
spec = lambda q: json.loads((A / q / 'spec.json').read_text())
runs = lambda q: [json.loads(l) for l in (A / q / 'runs.jsonl').read_text().splitlines()]
line = lambda a, b: math.hypot(a[0] - b[0], a[1] - b[1])


def suite(q):
    s = spec(q)['scenarios']
    return E.suite(s['id'], s.get('version', 0))['scenarios'], s['id']


def zone_of(world, p):
    for z in world.spec['kit']:
        if z['kind'] == 'zone' and z.get('role') == 'region' and abs(p[0] - z['center'][0]) <= z['size'][0] / 2 and abs(p[1] - z['center'][1]) <= z['size'][1] / 2:
            return z['label']
    return None


import sys

ONLY = sys.argv[1:]
for q, say in (('depot-search', '100 routes, at least 5 m long, starts over all six zones'), ('narrow-search', '30 routes: 15 in the maze, 15 across the aisles'), ('any-angle', 'the same 30'), ('search-cost', '50 routes, at least 3 m long'),
               ('corner-time', '30 routes with at least five turns each'), ('position-error', '30 drives, at most two minutes'), ('forklift-contacts', '15 routes, each driven twice, two and a half minutes'), ('fleet-deadlocks', '30 rounds, two to four robots')):
    if ONLY and q not in ONLY:
        continue
    s, name = suite(q)
    sp = spec(q)
    w = E.world(sp['world'])
    out = [f"{len(s)} in {name}"]
    if q != 'fleet-deadlocks':
        out.append(f"straight line start to goal {min(line(x['start'], x['goal']) for x in s):.2f} m or more")
    if q == 'depot-search':
        z = [zone_of(w, x['start']) for x in s]
        out.append(f"starts per zone {({k: z.count(k) for k in sorted(set(map(str, z)))})}")
    if q in ('narrow-search', 'any-angle', 'corner-time', 'forklift-contacts'):
        f = s[0].get('features') or {}
        out.append('features ' + ', '.join(f"{k} {min(x['features'][k] for x in s)}..{max(x['features'][k] for x in s)}" if isinstance(f[k], (int, float)) else f"{k} {({v: [x['features'][k] for x in s].count(v) for v in {str(x['features'][k]) for x in s}})}" for k in f))
    if 'passes' in s[0]:
        out.append(f"through {({k: [x['passes'] for x in s].count(k) for k in {x['passes'] for x in s}})}, at least {min(x['in_zone_m'] for x in s):.1f} m there")
    if q == 'forklift-contacts':
        pairs = {}
        for x in s:
            pairs.setdefault(json.dumps([x['start'], x['goal']]), []).append(x['actor_rule'])
        out.append(f"{len(pairs)} different routes, each driven {({tuple(sorted(v)) for v in pairs.values()})}")
        c = {}
        for x in runs(q):
            k = (x['name'], s[x['scenario_index']]['actor_rule'])
            c[k] = c.get(k, 0) + x['metrics']['contacts']
        out.append(f'touches as stored {c}')
    if q == 'fleet-deadlocks':
        out.append(f"robots {sorted({len(x['robots']) for x in s})}")
        r = runs(q)
        pair = {}
        for x in r:
            pair.setdefault(x['scenario'], {})[x['name']] = x
        free = [v for v in pair.values() if v['independent']['metrics']['deadlocked_robots'] == 0]
        out.append(f"nobody stuck in {len(free)} rounds; the same time in {sum(v['independent']['metrics']['makespan_s'] == v['cbs']['metrics']['makespan_s'] for v in free)} of them, everybody's time added up the same in {sum(v['independent']['metrics']['sum_of_times_s'] == v['cbs']['metrics']['sum_of_times_s'] for v in free)}")
    if q == 'position-error':
        out.append('settings ' + json.dumps({a['name']: {k: v for k, v in a['params'].items() if re.search('particles|beams|n$', k)} for a in sp['algorithms']}))
        nav = (REPO / 'custom_teleop/config/nav2_params.yaml') if (REPO / 'custom_teleop/config/nav2_params.yaml').exists() else next(REPO.rglob('nav2_params.yaml'))
        out.append('COCO in ROS 2: ' + ', '.join(re.findall(r'(?:min_particles|max_particles|max_beams):\s*\d+', nav.read_text())))
    out.append(f"limits {json.dumps(sp.get('limits'))}")
    if q == 'search-cost':
        paths = {}
        p = E.plan(sp)
        for run in p['runs']:
            ev = []
            E.run_one(run, sink=ev.append, twice=False)
            paths.setdefault(run['scenario_index'], {})[run['name']] = [(r[1], r[2]) for r in ev if r[0] == 3]
        n = [k for k, v in paths.items() if len({tuple(x) for x in v.values()}) > 1]
        out.append(f'the two paths differ on {len(n)} of {len(paths)} routes')
    print(f'{q}: "{say}"\n    ' + '\n    '.join(out), flush=True)
