"""
Parts without mass and impossible inertias: when does Gazebo take a robot, and what does it leave out? (Part 2, line 12)

UR5, Kinova and PR2 have such parts and load all the same, because Gazebo makes one body of the parts that are fixed to each other. Here are small robots, one
for each case, and what `gz sdf -p` (Harmonic) makes of them. lab_web/test/v801_urdf.test.ts holds Build to the result.   usage: urdf_lumps.py OUT.json
"""
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile


def inertial(mass='1', ixx='0.1', iyy='0.1', izz='0.1', origin=''):
    return f'<inertial>{origin}<mass value="{mass}"/><inertia ixx="{ixx}" iyy="{iyy}" izz="{izz}" ixy="0" ixz="0" iyz="0"/></inertial>'


GOOD, NOTHING, NONE = inertial(), inertial('0', '0', '0', '0'), ''
ODD, WORSE = inertial('0.05', '0.001', '0.001', '0.01'), inertial('1', '0.1', '0.1', '5')
link = lambda n, i, more='': f'<link name="{n}">{i}<collision><geometry><box size="0.1 0.1 0.1"/></geometry></collision></link>{more}'
fix = lambda a, b, o='0 0 0.1': f'<joint name="{a}{b}" type="fixed"><origin xyz="{o}"/><parent link="{a}"/><child link="{b}"/></joint>'
turn = lambda a, b: f'<joint name="{a}{b}" type="revolute"><origin xyz="0 0 0.1"/><parent link="{a}"/><child link="{b}"/><axis xyz="0 0 1"/><limit lower="-1" upper="1" effort="1" velocity="1"/></joint>'
CASES = {
    'no mass, fixed to a good part': link('a', GOOD) + link('b', NOTHING) + fix('a', 'b'),
    'no inertial, fixed to a good part': link('a', GOOD) + link('b', NONE) + fix('a', 'b'),
    'a base without mass, a good part fixed to it': link('a', NOTHING) + link('b', GOOD) + fix('a', 'b'),
    'a base without inertial, a good part fixed to it': link('a', NONE) + link('b', GOOD) + fix('a', 'b'),
    'a base without inertial, a good part moving on it': link('a', NONE) + link('b', GOOD) + turn('a', 'b'),
    'a base without mass, and a fixed part without': link('a', NOTHING) + link('b', NONE) + fix('a', 'b') + link('c', GOOD) + turn('b', 'c'),
    'a base called world, a good part moving on it': link('world', NONE) + link('b', GOOD) + turn('world', 'b'),
    'no mass, moving, at the end': link('a', GOOD) + link('b', GOOD) + link('c', NOTHING) + turn('a', 'b') + turn('b', 'c'),
    'no inertial, moving, at the end': link('a', GOOD) + link('b', GOOD) + link('c', NONE) + turn('a', 'b') + turn('b', 'c'),
    'no mass, moving, a good part moving on it': link('a', GOOD) + link('b', NOTHING) + link('c', GOOD) + turn('a', 'b') + turn('b', 'c'),
    'no mass, moving, a good part fixed to it': link('a', GOOD) + link('b', NOTHING) + link('c', GOOD) + turn('a', 'b') + fix('b', 'c'),
    'an impossible inertia, fixed to a good part': link('a', GOOD) + link('b', ODD) + fix('a', 'b'),
    'an impossible inertia, fixed, and the sum is impossible too': link('a', GOOD) + link('b', WORSE) + fix('a', 'b'),
    'an impossible inertia, fixed three metres above, which makes the sum possible': link('a', GOOD) + link('b', WORSE) + fix('a', 'b', '0 0 3'),
    'an impossible inertia, alone': link('a', GOOD) + link('b', ODD) + turn('a', 'b'),
    'a mass without inertia, alone': link('a', GOOD) + link('b', inertial('1', '0', '0', '0')) + turn('a', 'b'),
    'a negative mass, fixed to a good part': link('a', GOOD) + link('b', inertial('-0.5')) + fix('a', 'b'),
    'a negative mass, alone': link('a', GOOD) + link('b', inertial('-0.5')) + turn('a', 'b'),
}
out = []
with tempfile.TemporaryDirectory() as d:
    for name, body in CASES.items():
        text = f'<?xml version="1.0"?>\n<robot name="r">\n{body}\n</robot>\n'.replace('</link>', '</link>\n').replace('</joint>', '</joint>\n')
        (Path(d) / 'r.urdf').write_text(text)
        r = subprocess.run(['bash', '-c', f'source /opt/ros/jazzy/setup.bash; gz sdf -p {d}/r.urdf'], capture_output=True, text=True)
        said = sorted({m[:160] for m in re.findall(r'Msg: ([^\n]*?)(?=Error Code|\n|$)', re.sub(r'\x1b\[[0-9;]*m', '', r.stderr))})
        out.append({'case': name, 'urdf': text, 'taken': r.returncode == 0, 'links': re.findall(r"<link name='([^']+)'", r.stdout), 'said': said})
        print(f"{name:70s} {'taken  ' if r.returncode == 0 else 'REFUSED'} {out[-1]['links']} {said[:1]}")
Path(sys.argv[1]).write_text(json.dumps(out, indent=1) + '\n')
