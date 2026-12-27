"""
Three things that Build says about Gazebo, tried there (Gazebo Harmonic, its usual physics engine, headless, one simulator after another):
a. does a joint with <mimic> follow the other one?   b. what becomes of a robot whose shape files are not there?   c. can a motor move a joint with effort 0?
usage: gazebo_facts.py [OUT.txt [abc]]      needs /opt/ros/jazzy and no other simulator
"""
import math
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import time

ENV = {'PATH': '/usr/local/bin:/usr/bin:/bin', 'HOME': os.environ['HOME'], 'GZ_PARTITION': 'coco_facts', 'GZ_SIM_SYSTEM_PLUGIN_PATH': '/opt/ros/jazzy/lib'}
sh = lambda c, **k: subprocess.run(['bash', '-c', 'source /opt/ros/jazzy/setup.bash; ' + c], capture_output=True, text=True, env=ENV, **k)
I = '<inertia ixx="{0}" iyy="{0}" izz="{0}" ixy="0" ixz="0" iyz="0"/>'
BASE = '<link name="base"><inertial><origin xyz="0 0 0.05"/><mass value="20"/>' + I.format(.3) + '</inertial><collision><origin xyz="0 0 0.05"/><geometry><box size="0.6 0.6 0.1"/></geometry></collision></link>'
ARM = lambda n, x, com, joint, extra='', effort=50: (
    f'<link name="{n}"><inertial><origin xyz="{com} 0 0"/><mass value="0.5"/>{I.format(.002)}</inertial></link>'
    f'<joint name="{joint}" type="revolute"><origin xyz="{x} 0 0.8"/><parent link="base"/><child link="{n}"/><axis xyz="0 1 0"/><limit lower="-3" upper="3" effort="{effort}" velocity="20"/>{extra}</joint>')
robot = lambda *parts: '<robot name="r">' + ''.join(parts) + '</robot>'
WORLD = '''<sdf version="1.9"><world name="w"><physics name="p" type="ignored"><max_step_size>0.002</max_step_size><real_time_factor>1</real_time_factor></physics>
<plugin filename="gz-sim-physics-system" name="gz::sim::systems::Physics"/><plugin filename="gz-sim-scene-broadcaster-system" name="gz::sim::systems::SceneBroadcaster"/><plugin filename="gz-sim-user-commands-system" name="gz::sim::systems::UserCommands"/>
<model name="floor"><static>true</static><link name="l"><collision name="c"><geometry><plane><normal>0 0 1</normal><size>20 20</size></plane></geometry></collision></link></model>
{model}</world></sdf>'''


def poses(text):
    """Every part's height and orientation (x, y, z, w) from one pose/info message; what is zero is not written there."""
    out = {}
    for block in text.split('\npose {')[1:]:
        name = re.search(r'name: "([^"]*)"', block)[1]
        at, turned = block.partition('orientation {')[::2]
        num = lambda t, k: float((re.search(rf'\n\s+{k}: (\S+)', t) or [0, 0])[1])
        out[name] = num(at.partition('position {')[2], 'z'), [num(turned, k) for k in 'xyzw']
    return out


def run(urdf, plugin='', seconds=2.0, create=False):
    """Put the robot on the floor, let it go, and read where its parts are, twice. ``create``: with the command that the page gives, into a running world."""
    with tempfile.TemporaryDirectory() as t:
        t = Path(t)
        (t / 'r.urdf').write_text(urdf)
        sdf = sh(f'gz sdf -p {t}/r.urdf').stdout
        (t / 'w.sdf').write_text(WORLD.format(model='' if create else sdf[sdf.index('<model'):sdf.rindex('</model>')] + plugin + '</model>'))
        log, seen = open(t / 'log', 'w'), []
        p = subprocess.Popen(['bash', '-c', f'source /opt/ros/jazzy/setup.bash; exec gz sim -s -r -v 2 {t}/w.sdf'], stdout=log, stderr=log, env=ENV, start_new_session=True)
        said = ''
        try:
            for _ in range(12):
                got = poses(sh('timeout 2 gz topic -e -t /world/w/pose/info -n 1').stdout)
                if got and create:
                    c = sh(f'timeout 10 ros2 run ros_gz_sim create -world w -name r -z 1 -file {t}/r.urdf')
                    said, create = (c.stdout + c.stderr).strip().splitlines()[-1][:200], False
                    continue
                if got and (not said or 'r' in got or _ > 4):
                    seen.append(got)
                    if len(seen) == 2:
                        break
                    time.sleep(seconds)
        finally:
            os.killpg(p.pid, 15)
            try:
                p.wait(5)
            except subprocess.TimeoutExpired:
                os.killpg(p.pid, 9)
        return seen, ([said] if said else []) + [re.sub('\x1b\\[[0-9;]*m', '', line).strip()[:230] for line in (t / 'log').read_text().splitlines() if '[Err]' in line or '[Wrn]' in line]


def turned(p, part):
    return 2 * math.degrees(math.atan2(p[part][1][1], p[part][1][3]))


out, only = [], sys.argv[2] if len(sys.argv) > 2 else 'abc'
seen, log = ([], []) if 'a' not in only else run(robot(BASE, ARM('lead', 0, .2, 'j1'), ARM('follower', .3, 0, 'j2', '<mimic joint="j1" multiplier="1"/>')))
if seen:
    out.append(f'a. a pendulum on j1 falls; j2, whose part is balanced, has <mimic joint="j1">. Turned at two moments, degrees: ' + '; '.join(f'j1 {turned(p, "lead"):.0f}, j2 {turned(p, "follower"):.0f}' for p in seen))
    out.append(f'   Gazebo: {next((x for x in log if "mimic" in x), "nothing about it")}')
away = '<geometry><mesh filename="package://not_here/meshes/a.stl"/></geometry>'
for says, shape in (('its picture and its collision shape are files that are not there', f'<visual>{away}</visual><collision>{away}</collision>'),
                    ('only its picture is; it collides as a box', f'<visual>{away}</visual><collision><geometry><box size="0.2 0.2 0.2"/></geometry></collision>')) if 'b' in only else ():
    seen, log = run(robot(f'<link name="body"><inertial><mass value="1"/>{I.format(.01)}</inertial>{shape}</link>'), create=True)
    out.append(f'b. {says}; put in with "ros2 run ros_gz_sim create -file", from 1 m up. Its height at two moments, m: {", ".join(f"{p["r"][0]:.2f}" if "r" in p else "not there" for p in seen)}. It said: {" | ".join(log[:3])}')
drive = '<plugin filename="gz-sim-joint-controller-system" name="gz::sim::systems::JointController"><joint_name>j1</joint_name><initial_velocity>1.0</initial_velocity></plugin>'
for effort in (50, 0) if 'c' in only else ():
    seen, _ = run(robot(BASE, ARM('lead', 0, 0, 'j1', effort=effort)), drive, 1.0)
    out.append(f'c. a balanced part on a joint with effort {effort}, told to turn at 1 rad/s. Turned at two moments, degrees: {", ".join(f"{turned(p, "lead"):.0f}" for p in seen)}')
print('\n'.join(out))
if len(sys.argv) > 1:
    Path(sys.argv[1]).write_text('What Build says about Gazebo, tried there. 2026-12-27, docs/v8.0.1/checks/gazebo_facts.py\n\n' + '\n'.join(out) + '\n')
