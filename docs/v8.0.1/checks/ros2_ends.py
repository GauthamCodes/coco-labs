"""
The browser model against ROS 2 (docs/v2/r3/data/r35): did both have the same start and the same goal?

ROS's map of the Depot is flat. What stands above the laser's height is an obstacle in it and what lies inside is unknown, so the raised floor with its
ramp is not on it, while the browser model drives up there. A route that begins or ends on the raised floor can't be asked of ROS 2, and says nothing about
how close the two are. For every compared route this looks at both ends on the map that ROS had, and counts the stored results again on the routes that
both could do. Nothing is run again and nothing stored is changed.

usage: ros2_ends.py [OUT.json]      OUT.json has the form of docs/v2/r3/data/r35/gap.json; the site's pages count from it
"""
import json
import math
import os
from pathlib import Path
import statistics
import sys

import numpy as np
from scipy import ndimage

REPO = Path(__file__).resolve().parents[3]
os.environ['COCO_WORLDS'] = str(REPO / 'worlds')
from coco_lab import experiments as E, level_files, worldgen  # noqa: E402

RES, RADIUS = 0.05, (0.2 + 0.01) * math.cos(math.pi / 16)      # the level's nav2_params.yaml: robot_radius 0.2, Nav2's own padding of 1 cm
R35 = REPO / 'docs/v2/r3/data/r35'
maps = {}


def nav2(world):
    """The map that ROS had, and how far every square of it is from something."""
    if world not in maps:
        pgm, _, _ = level_files.map_with_objects(worldgen.normalize(E.world_spec(world)), RES)
        w, h, px = worldgen.read_pgm(pgm)
        g = np.frombuffer(bytes(px), np.uint8).reshape(h, w)
        maps[world] = g, ndimage.distance_transform_edt(~(g < 100)) * RES
        for kept in (Path.home() / 'coco_lab_runs').glob(f'*/gen_d5/{world}/nav2/{world}.pgm'):
            print(f'({world}: made here again, the same as the file that Gazebo\'s runs used, byte for byte: {kept.read_bytes() == pgm})')
    return maps[world]


def end(world, p):
    g, room = nav2(world)
    r, c = g.shape[0] - 1 - int((p[1] + 0.5) / RES), int((p[0] + 0.5) / RES)
    return 'raised floor' if 100 <= g[r, c] < 250 else 'too close to something' if room[r, c] < RADIUS else 'free'


where = {}
for f in sorted((REPO / 'docs/v2/r3/data/r34/scenarios').glob('*.json')):
    j = json.loads(f.read_text())
    for s in j['scenarios']:
        where[(j['suite'], s['id'].split('_')[0])] = [end(j['world'], s[k]) for k in ('start', 'goal')]
assert not any('too close to something' in v for v in where.values())


def arrived(family, s):
    if family == 'localisation':                               # tools/r3/gap.py, LOC_OK_M: COCO really within 0.75 m of the goal
        return s['status'] == 'SUCCEEDED' and s.get('truth_to_goal_m') is not None and s['truth_to_goal_m'] <= 0.75
    return s['status'] == 'SUCCEEDED'


def count(family, rows):
    """What tools/r3/gap.py counts for one pair: who found or arrived, and how much longer ROS 2 took where both did."""
    conf, ratios = {'both': 0, 'model_only': 0, 'neither': 0, 'stack_only': 0}, []
    for r in rows:
        oks, m = [arrived(family, s) for s in r['stack']], r['model']
        ok = sum(oks) * 2 > len(oks)
        conf['both' if m['success'] and ok else 'model_only' if m['success'] else 'stack_only' if ok else 'neither'] += 1
        mine, theirs = (m.get('path_length_m'), 'length_m') if family == 'planning' else (m.get('time_s'), 'sim_s')
        good = [s[theirs] for o, s in zip(oks, r['stack']) if o and s.get(theirs) is not None]
        if m['success'] and ok and mine and good:
            ratios.append(statistics.median(good) / mine)
    n = len(rows)
    share = lambda *k: round(sum(conf[x] for x in k) / n, 4) if n else None
    return {'n': n, 'confusion': conf, 'agreement': share('both', 'neither'), 'model_optimistic': share('model_only'), 'model_pessimistic': share('stack_only'),
            'ratio_median': round(statistics.median(ratios), 4) if ratios else None, 'ratio_n': len(ratios)}


gap = json.loads((R35 / 'gap.json').read_text())
out = {'about': 'docs/v8.0.1/checks/ros2_ends.py: gap.json counted again on the routes whose start and goal both lie on the map that ROS 2 had. '
                'left_out names the others: they begin or end on the Depot\'s raised floor, which that flat map does not have.',
       'downloads': gap['downloads'], 'left_out': {}}
total = {}
for family in ('planning', 'control', 'localisation'):
    out[family] = {}
    rows = [json.loads(line) for line in (R35 / f'paired/{family}.jsonl').read_text().splitlines()]
    for suite, pairs in gap[family].items():
        out[family][suite] = {}
        for key, stored in pairs.items():
            name = {'planning': f'{stored["model"]} | {key}', 'control': f'{stored["model"]} | {key}', 'localisation': ' | '.join(reversed(key.split(':')))}[family]
            mine = [r for r in rows if r['suite'] == suite and r['pair'] == name]
            for k, v in count(family, mine).items():           # the stored count, from the same rows by the same rule: it has to come out again
                assert stored[k] == v, (suite, key, k, stored[k], v)
            raised = lambda r: 'raised floor' in where[(suite.split(' ')[0], r['scenario'].split('_')[0])]
            same = [r for r in mine if not raised(r)]
            out[family][suite][key] = dict({k: stored[k] for k in ('label', 'metric', 'model')}, **count(family, same))
            out['left_out'].setdefault(family, {})[suite] = sorted({r['scenario'] for r in mine if raised(r)})
            t = total.setdefault((family, key), [[], [], []])
            t[0] += mine
            t[1] += same
            t[2] += [r for r in mine if raised(r)]
print('Every count of gap.json came out again from the stored rows. Then the same rows, sorted by where the route begins and ends:\n')
print(f'{"":14s}{"":44s}{"all routes: agree":>18s}{"both ends on ROS’s map":>26s}{"the browser":>14s}{"ROS 2":>10s}{"  an end on the raised floor: ROS 2 / the browser"}')
for (family, key), (every, same, raised) in total.items():
    a, s, r = (count(family, x) for x in (every, same, raised))
    agree = lambda c: f"{c['confusion']['both'] + c['confusion']['neither']} of {c['n']}"
    here = lambda c: c['confusion']['both'] + c['confusion']['model_only']
    ros = lambda c: c['confusion']['both'] + c['confusion']['stack_only']
    print(f"{family:14s}{key:44s}{agree(a):>18s}{agree(s):>26s}{here(s):>14d}{ros(s):>10d}      {ros(r)} / {here(r)} of {r['n']}")
moved = sorted(k for k, v in where.items() if 'raised floor' in v)
print(f'\n{len(moved)} of the {len(where)} routes begin or end on the raised floor:')
for k in moved:
    print(f"  {k[0]:18s}{k[1]}: {'starts' if where[k][0] == 'raised floor' else 'ends'} there")

# R2's sessions (docs/v2/r2/data/r27), from which Learn tells how A* and Lazy Theta* did as ROS 2 planners
R27 = REPO / 'docs/v2/r2/data/r27'
plans, drives = (json.loads((R27 / f).read_text())['scenarios'] for f in ('depot20_plan.json', 'depot5_drive.json'))
flat = lambda s: 'raised floor' not in (end('coco_depot_v1', s['start']), end('coco_depot_v1', s['goal']))
six = [s['id'] for s in plans if not flat(s)]
refused = json.loads((REPO / 'docs/v2/r3/data/a1/snap_summary.json').read_text())['servers']['compute_path_to_pose']['failed_scenarios']
assert six == refused                                          # Nav2's own planner refused exactly these, in every session
summary = json.loads((R27 / 'summary.json').read_text())
n = 3 * (len(plans) - len(six))
found = {'the A* starter': summary['planning']['astar_starter']['succeeded'] - 3 * len(six), 'Nav2\'s own planner': summary['planning']['stock']['succeeded']}
print(f'\nR2, three sessions of {len(plans)} routes: {len(six)} begin or end on the raised floor ({", ".join(six)}), the same that Nav2\'s own planner refused. '
      f'On the other {len(plans) - len(six)}: ' + ', '.join(f'{k} {v} of {n}' for k, v in found.items()))
ok = [i for i, s in enumerate(drives) if flat(s)]
print(f'R2, {len(drives)} drives: {", ".join(s["id"] for i, s in enumerate(drives) if i not in ok)} begin or end up there. Of the other {len(ok)} ended at the goal: ' + ', '.join(
    f'{name} {sum(summary["drive"][k]["statuses"][i] == "SUCCEEDED" for i in ok)}' for name, k in (
        ('the A* starter', 'coco_user_astar_starter'), ('Lazy Theta*', 'coco_user_theta_star'), ('Lazy Theta* again', 'balanced_coco_user_theta_star'), ('Nav2\'s own planner', 'stock'))))
if len(sys.argv) > 1:
    Path(sys.argv[1]).write_text(json.dumps(out, indent=1, sort_keys=True) + '\n')
