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
    algos = [{'name': 'user', 'id': 'yours', 'label': 'mine', 'api': 1, 'code_sha256': sha}, {'name': 'astar', 'id': 'astar', 'label': 'A*'}, {'name': 'dijkstra', 'id': 'dijkstra', 'label': 'Dijkstra'}]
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
            of = (lambda x: x) if i < 2 else (lambda x: (x['outcome'], x['shown']))      # the code also covers the experiment, and so the order
            print(f"{p['browser']}, {what} ({', '.join(r['order'])}): {sum(of(r['rows'][k]) != of(first[k]) for k in first)} of {len(r['rows'])} runs differ from {pages[0]['browser']}'s first round, {'in the check code or in what the table shows' if i < 2 else 'in the outcome or a number'}")
        routes = list(dict.fromkeys(k.split()[1] for k in first))
        for s in p['single']:       # its code also covers which methods were asked for, so the numbers are compared
            n = lambda text: float(text.replace(',', '').split()[0])
            wrong = [(m, what) for i, m in enumerate(('mine', 'A*')) for what, key, by in (('Length of the path', 'path_length_m', .0051), ('Cost of the path', 'path_cost', .0051), ('Squares checked', 'expansions', 0))
                     if abs(n(s['cells'][what][i]) - native[f"{m} {routes[s['route'] - 1]}"]['metrics'][key]) > by]
            print(f"{p['browser']}, route {s['route']} by itself: length, cost and squares of both methods {'as in all the others' if not wrong else f'DIFFER: {wrong}'}")
