"""
"What it did in ROS 2" on "Test your own method" (generated/r2/stack.json), without the routes that begin or end on the Depot's raised floor.

The rows come from R2's raw sessions by the script that made them then (tools/r2/ros2_summary.py). First it is run as it is, and has to give the committed
file again; then once more with only the routes that Nav2's flat map has (ros2_ends.py). usage: ros2_panel.py ~/coco_lab_runs/r2 OUT.json
"""
import importlib.util
import json
from pathlib import Path
import shutil
import sys
import tempfile

HERE = Path(__file__).resolve()
REPO, R27 = HERE.parents[3], HERE.parents[3] / 'docs/v2/r2/data/r27'
runs, target = Path(sys.argv[1]), Path(sys.argv[2])
spec = importlib.util.spec_from_file_location('ros2_summary', REPO / 'tools/r2/ros2_summary.py')
S = importlib.util.module_from_spec(spec)
spec.loader.exec_module(S)
UP_THERE = {'s036', 's041', 's046', 's051', 's061', 's086'}     # data/ros2_ends.txt


def panel(keep):
    with tempfile.TemporaryDirectory() as t:
        t = Path(t)
        shutil.copytree(R27 / 'goals', t / 'goals')
        plan = json.loads((R27 / 'depot20_plan.json').read_text())
        plan['scenarios'] = [s for s in plan['scenarios'] if keep(s['id'])]
        (t / 'depot20_plan.json').write_text(json.dumps(plan))
        real = S.rows
        S.rows = lambda p: [r for r in real(p) if keep(r.get('id'))]
        sys.argv = ['ros2_summary.py', '--runs', str(runs), '--out', str(t)]
        try:
            S.main()
        finally:
            S.rows = real
        return json.loads((t / 'stack.json').read_text())


if '--only-new' not in sys.argv[3:]:
    assert panel(lambda i: True) == json.loads((R27 / 'stack.json').read_text()), 'the old rows did not come out again'
    print('\nthe committed rows came out again')
new = panel(lambda i: i not in UP_THERE)
text = json.dumps(new, indent=1, sort_keys=True).replace('on 20 depot-nav-100 scenarios', 'on 14 depot-nav-100 scenarios').replace('5 Depot goals', '3 Depot goals')
target.write_text(text.replace('(simulation; no physical robot). docs/', '(simulation; no physical robot). Six more scenarios begin or end on the Depot\'s raised floor, which Nav2\'s flat map '
                               'does not have; they are not counted. docs/v8.0.1/data/ros2_ends.txt, docs/') + '\n')
for e in new['entries'].values():
    print(e['label'])
    for r in e['rows']:
        print('   ', r['metric'], '|', r['model'], '|', r['stack'], '|', r['gap'])
