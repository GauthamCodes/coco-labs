"""R3.1: the committed COCO-Bench v1 datasheets are what tools/r3/make_datasheets.py writes."""
from pathlib import Path
import subprocess
import sys

REPO = Path(__file__).resolve().parents[2]


def test_datasheets_are_current():
    r = subprocess.run([sys.executable, '-P', str(REPO / 'tools/r3/make_datasheets.py'), '--check'],
                       capture_output=True, text=True)
    assert r.returncode == 0, r.stdout + r.stderr


def test_the_costmap_numbers_are_the_baselines_own():
    # v8.0.1 sweep (B10): the datasheets once called the robot radius (0.25 m) the inflation radius (0.5 m)
    import json
    import re
    seen = set()
    for f in sorted((REPO / 'docs/v2/r3/bench').glob('*/planning/public/spec.json')):
        text = json.dumps(json.loads(f.read_text()))
        for k in ('robot_radius', 'inflation_radius', 'cost_scaling_factor'):
            seen |= {(k, float(v)) for v in re.findall(rf'"{k}": ([0-9.]+)', text)}
    assert seen == {('robot_radius', 0.25), ('inflation_radius', 0.5), ('cost_scaling_factor', 10.0)}
    for md in sorted((REPO / 'docs/bench/v1').glob('*.md')):
        t = md.read_text()
        assert 'inflation radius 0.25' not in t, md
        if '**One robot, one robot model**' in t:
            assert ('robot radius 0.25 m, inflation radius 0.5 m, cost scaling factor 10') in t, md
