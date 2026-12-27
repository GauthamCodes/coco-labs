"""
"Test it on all 50 routes" against one run at a time (Part 2, line 9). lab_web/tools/v801/fifty_check.mjs presses the page's buttons and writes down every
run's check code; here the same file and COCO's A* and Dijkstra run in Python on this computer, one route at a time, in the opposite order.
usage: fifty.py SHARD OF CHECK.json      prints one JSON line per run: method, route, chain         fifty.py compare NATIVE… -- CHECK.json…
"""
import json
import os
from pathlib import Path
import sys

REPO = Path(__file__).resolve().parents[3]
os.environ['COCO_WORLDS'] = str(REPO / 'worlds')
if sys.argv[1] != 'compare':
    from coco_lab import exp_user, experiments as E
    shard, of, page = int(sys.argv[1]), int(sys.argv[2]), json.loads(Path(sys.argv[3]).read_text())
    sha = exp_user.register(page['code'])
    algos = [{'name': 'user', 'id': 'yours', 'label': 'mine', 'api': 1, 'code_sha256': sha}, {'name': 'dijkstra', 'id': 'dijkstra', 'label': 'Dijkstra'}, {'name': 'astar', 'id': 'astar', 'label': 'A*'}]
    spec = {'schema': 'coco.experiment.v1', 'family': 'planning', 'world': 'coco_arena_v1', 'algorithms': algos, 'scenarios': {'kind': 'suite', 'id': 'arena-nav-50'}, 'limits': {'max_ticks': 3000}}
    plan = E.plan(spec)
    names = {'user': 'mine', 'astar': 'A*', 'dijkstra': 'Dijkstra'}
    for run in reversed(plan['runs']):
        if run['scenario_index'] % of == shard:
            r = E.run_one(run)
            print(json.dumps({'key': f"{names[run['name']]} {plan['scenarios'][run['scenario_index']]['id']}", 'chain': r['chain'], 'status': r['status'], 'metrics': r['metrics']}), flush=True)
else:
    cut = sys.argv.index('--')
    native = {r['key']: r for f in sys.argv[2:cut] for r in map(json.loads, Path(f).read_text().splitlines())}
    pages = [json.loads(Path(f).read_text()) for f in sys.argv[cut + 1:]]
    first = pages[0]['rounds'][0]['rows']
    print(f"{len(first)} runs on the page (a file of a visitor's own, A* and Dijkstra on 50 routes), {len(native)} in Python on this computer, one at a time and in the opposite order")
    print(f"check codes that differ from Python here: {sum(first[k]['chain'] != native[k]['chain'] for k in first)}")
    for p in pages:
        for i, r in enumerate(p['rounds']):
            what = ['the first time', 'the second time', 'with the methods in the other order'][i]
            print(f"{p['browser']}, {what} ({', '.join(r['order'])}): {sum(r['rows'][k] != first[k] for k in first)} of {len(r['rows'])} runs differ from {pages[0]['browser']}'s first round, in the check code or in what the table shows")
        for s in p['single']:
            keys = [k for k in first if k.split()[1] == list(dict.fromkeys(k.split()[1] for k in first))[s['route'] - 1]]
            print(f"{p['browser']}, route {s['route']} by itself: the same check codes {[c in {first[k]['chain'] for k in keys} for c in s['chain']]}")
