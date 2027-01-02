"""
The ROS 2 packages that "Test your own method" gives, in COCO's own stack (Part 2, line 11). The packages were fetched from the page
(lab_web/tools/v801/ros_packages.mjs), built with colcon beside COCO's workspace and started with their own launch files; tools/r2/ros2_session.sh
drove them, one fresh Gazebo each. Here every row of a session is put beside what the same file does in the browser model for the same start and goal.
usage: ros2_packages.py DIR_OF_SESSIONS DIR_OF_ALGORITHM_FILES
"""
import json
import math
import os
from pathlib import Path
import statistics as st
import sys

REPO = Path(__file__).resolve().parents[3]
os.environ['COCO_WORLDS'] = str(REPO / 'worlds')
from coco_lab import experiments as E, exp_user  # noqa: E402

runs, files = Path(sys.argv[1]), Path(sys.argv[2])
rows = lambda name: [json.loads(line) for line in (runs / name / 'results.jsonl').read_text().splitlines()]


def model(family, file, scenarios, world='coco_depot_v1', **extra):
    """What the page calculates for these starts and goals, one row each."""
    sha = exp_user.register((files / file).read_text())
    spec = {'schema': E.SCHEMA, 'family': family, 'world': world, 'algorithms': [{'name': 'user', 'id': 'mine', 'code_sha256': sha}],
            'scenarios': {'kind': 'inline', 'scenarios': scenarios}, **extra}
    return [E.run_one(d, twice=False) for d in E.plan(spec)['runs']]


UP_THERE = {'s036', 's041', 's046', 's051', 's061', 's086'}     # a start or goal on the Depot's raised floor, which Nav2's flat map does not have (data/ros2_ends.txt)
item = lambda k, s: {'id': k, 'start': s['start'], 'goal': s['goal'][:2], 'seed': 0}

if (runs / 'plan/results.jsonl').exists():
    sc = {s['id']: s for s in json.loads((runs / 'plan/scenarios.json').read_text())['scenarios']}
    R = rows('plan')
    mine, nav2 = [{r['id']: r for r in R if r['server'] == k} for k in ('user_compute_path_to_pose', 'compute_path_to_pose')]
    here = dict(zip(sc, model('planning', 'mine_cfg.py', [item(k, s) for k, s in sc.items()])))
    flat, up = [k for k in sc if k not in UP_THERE], [k for k in sc if k in UP_THERE]
    n = lambda who, ks: sum(who[k]['status'] in ('SUCCEEDED', 'found') for k in ks)
    print(f'planner: {len(flat)} routes in the Depot that Nav2\'s flat map has. Found a path: the page {n(here, flat)}, the package {n(mine, flat)}, Nav2\'s own planner {n(nav2, flat)}')
    both = [k for k in flat if mine[k]['status'] == 'SUCCEEDED' and here[k]['status'] == 'found']
    d = [mine[k]['length_m'] / here[k]['metrics']['path_length_m'] - 1 for k in both]
    if d:
        print(f'   the package\'s path is {100 * st.median(d):+.1f}% as long as the page\'s in the median, from {100 * min(d):+.1f}% to {100 * max(d):+.1f}% (Nav2\'s map has 5 cm squares, the page\'s 10 cm)')
    print(f'   {len(up)} more begin or end on the raised floor. The page {n(here, up)}, the package {n(mine, up)}, Nav2\'s own planner {n(nav2, up)}; the package\'s error codes: {sorted({mine[k].get("error_code") for k in up})} (205 start occupied, 206 goal occupied)')
    for k in sc:
        print('  ', k, 'page', round(here[k]['metrics'].get('path_length_m') or 0, 2), 'package', mine[k]['status'], mine[k].get('length_m'), 'Nav2', nav2[k]['status'], nav2[k].get('length_m'), f"{mine[k]['wall_s']:.1f} s")
for name, family, file, world in (('controller', 'control', 'controller_pure_pursuit.py', 'coco_depot_v1'), ('localiser', 'localisation', 'localiser_particle_filter.py', 'coco_depot_colours_v1')):
    if (runs / name / 'results.jsonl').exists():
        R = rows(name)
        # a round's second goal starts where the first one ended
        starts = [r.get('start') or r['start_truth'] for r in R]
        here = model(family, file, [{'id': r['id'], 'start': s, 'goal': r['goal'][:2], 'seed': 0} for r, s in zip(R, starts)], world)
        for r, h in zip(R, here):
            m = h['metrics']
            page = f"{h['status']}, {m['time_s']:.1f} s" + (f", {m['path_length_m']:.2f} m" if m.get('path_length_m') else '') + (f"; off by {m['final_err_xy_m']:.2f} m at the end" if m.get('final_err_xy_m') is not None else '')
            print(f"{name}: {r['id']}{' (an end on the raised floor)' if r['id'] in UP_THERE else ''}: in ROS 2 {r['status']}, {r['sim_s']:.1f} s, {r['driven_m']:.2f} m, {r['truth_to_goal_m']:.2f} m from the goal; "
                  f"its idea of its place off by {r['amcl_error_m']:.2f} m. On the page: {page}")
