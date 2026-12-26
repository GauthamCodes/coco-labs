"""Do our own API methods, starters, the leaderboard entry or the course's files write to what they are given?
Every call is watched: everything reachable from the inputs is compared before and after. usage: writes.py SHARD OF"""
import json, sys, time
from pathlib import Path
import os
R = Path('/home/gautham/coco_labs_ws/worktrees/v6'); os.environ['COCO_WORLDS'] = str(R / 'worlds')
sys.path.insert(0, str(R / 'coco_lab/test'))
from coco_lab import api, exp_user, experiments as E
from test_user_inputs import frozen
shard, of = int(sys.argv[1]), int(sys.argv[2])
real, calls, wrote = exp_user._call, [0], []
def watched(alg, report, ctx, *args):
    given = (args, ctx.robot, ctx.params, ctx.config, ctx.initial_pose, ctx.dt, ctx.budget)
    was = frozen(given)
    out = real(alg, report, ctx, *args)
    calls[0] += 1
    if frozen(given) != was or (ctx.robot, ctx.params, ctx.config, ctx.initial_pose) != given[1:5]:
        wrote.append(current[0])
    return out
exp_user._call = watched
current = ['']
T_ = R / 'coco_lab/coco_lab/templates'
work = []
def add(name, family, suite, algo, n, ticks=1500):
    p = E.plan({'schema': E.SCHEMA, 'family': family, 'world': E.suite(suite)['world'], 'algorithms': [algo],
                'scenarios': {'kind': 'suite', 'id': suite}, 'limits': {'max_ticks': ticks}})
    work.extend((name, d) for d in p['runs'][:n])
def user(path):
    return {'name': 'user', 'id': 'x', 'code_sha256': exp_user.register(Path(path).read_text())}
for n in E.API_BUILTINS['planning']:
    for s in ('arena-nav-50', 'depot-nav-100'):
        add(n, 'planning', s, {'name': n}, 50)
add('ekf_scanmatch', 'localisation', 'arena-nav-50', {'name': 'ekf_scanmatch'}, 6)
for f in sorted(T_.glob('*.py')):
    k = f.stem.split('_')[0]
    if k == 'planner':
        add(f.stem, 'planning', 'arena-nav-50', user(f), 50)
    elif k == 'controller':
        add(f.stem, 'control', 'arena-nav-50', user(f), 12)
    elif k == 'localiser':
        add(f.stem, 'localisation', 'arena-nav-50', user(f), 6)
add('leaderboard theta_star', 'planning', 'depot-nav-100', user(R / 'leaderboard/submissions/depot-nav-100/theta_star/algorithm.py'), 50)
from coco_lab.user_code import load
for f in sorted((R / 'coco_lab/coco_lab/course/files').glob('*.py')):
    try: kind = load(f.read_text()).kind
    except Exception: continue    # a function exercise: no plan/control/localise in it
    fam = {'planner': 'planning', 'controller': 'control', 'localiser': 'localisation'}[kind]
    add('course ' + f.stem, fam, {'planning': 'arena-nav-50', 'control': 'arena-nav-50', 'localisation': 'arena-nav-50'}[fam], user(f), 10 if fam == 'planning' else 3, 800)
mine = work[shard::of]; t0 = time.time(); st = {}
for name, d in mine:
    current[0] = name
    r = E.run_one(d, twice=False)
    st.setdefault(name, {}).setdefault(r['status'], 0); st[name][r['status']] += 1
print(json.dumps({'runs': len(mine), 'calls': calls[0], 'wrote': sorted(set(wrote)), 'status': st, 's': round(time.time() - t0)}))
