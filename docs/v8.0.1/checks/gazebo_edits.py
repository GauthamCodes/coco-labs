"""
"Bigger wheels" and "Longer arm" in the real Gazebo (Part 2, line 13): does an edited COCO load, stand still and not shake?

Each file that lab_web/tools/v801/edited_coco.mjs wrote is spawned alone on a flat floor, without a window, with COCO's own controllers, one simulator after
another. Its base and its arm are watched for 15 seconds of the simulation, after 4 seconds to settle; then it drives ahead for 3 seconds and must stop again.
usage: gazebo_edits.py DIR [NAME…]      (ROS 2 Jazzy and ~/coco_labs_ws/install; checks first that no other simulator runs)
"""
import json
import math
import os
from pathlib import Path
import re
import signal
import subprocess
import sys
import tempfile
import time

HERE = Path(sys.argv[1]).resolve()
names = sys.argv[2:] or ['original', 'wheels_85mm', 'wheels_50mm', 'arm_once', 'arm_twice', 'wheels_and_arm']
WS = Path.home() / 'coco_labs_ws/install'
busy = subprocess.run(['pgrep', '-af', 'gz sim|isaac|gzserver'], capture_output=True, text=True).stdout
if [l for l in busy.splitlines() if 'pgrep' not in l and 'gazebo_edits' not in l]:
    sys.exit('another simulator is running: ' + busy[:300])
WORLD = """<?xml version="1.0"?><sdf version="1.9"><world name="floor"><physics name="p" type="ignored"><max_step_size>0.001</max_step_size><real_time_factor>1.0</real_time_factor></physics>
<plugin filename="gz-sim-physics-system" name="gz::sim::systems::Physics"/><plugin filename="gz-sim-user-commands-system" name="gz::sim::systems::UserCommands"/>
<plugin filename="gz-sim-scene-broadcaster-system" name="gz::sim::systems::SceneBroadcaster"/><plugin filename="gz-sim-contact-system" name="gz::sim::systems::Contact"/>
<model name="ground"><static>true</static><link name="l"><collision name="c"><geometry><plane><normal>0 0 1</normal><size>50 50</size></plane></geometry></collision></link></model></world></sdf>"""
tmp = Path(tempfile.mkdtemp(dir=os.environ.get('CLAUDE_JOB_DIR', '/tmp') + ('/tmp' if 'CLAUDE_JOB_DIR' in os.environ else '')))
(tmp / 'floor.sdf').write_text(WORLD)
ENV = {k: v for k, v in os.environ.items() if k not in ('PYTHONPATH', 'LD_LIBRARY_PATH', 'AMENT_PREFIX_PATH', 'CMAKE_PREFIX_PATH', 'COLCON_PREFIX_PATH', 'ROS_PACKAGE_PATH')}
ENV.update(ROS_DOMAIN_ID='79', ROS_AUTOMATIC_DISCOVERY_RANGE='LOCALHOST', GZ_IP='127.0.0.1', GZ_PARTITION='coco_edits', GZ_SIM_RESOURCE_PATH=str(WS / 'gazebo_models/share'), GZ_SIM_SYSTEM_PLUGIN_PATH='/opt/ros/jazzy/lib', PATH='/usr/local/bin:/usr/bin:/bin')
SRC = f'source /opt/ros/jazzy/setup.bash; source {WS}/local_setup.bash; '


def start(cmd, log):
    return subprocess.Popen(['bash', '-c', SRC + 'exec ' + cmd], env=ENV, stdout=open(tmp / log, 'w'), stderr=subprocess.STDOUT, preexec_fn=os.setsid)


def call(cmd, seconds=20):
    try:
        return subprocess.run(['bash', '-c', SRC + cmd], env=ENV, capture_output=True, text=True, timeout=seconds).stdout
    except subprocess.TimeoutExpired as e:
        return (e.stdout or b'').decode() if isinstance(e.stdout, bytes) else (e.stdout or '')


def poses(seconds):
    """The poses of COCO and of its links over so many seconds, from Gazebo itself."""
    text = call(f'timeout {seconds} gz topic -e --json-output -t /world/floor/pose/info', seconds + 10)
    rows = []
    for line in text.splitlines():
        try:
            m = json.loads(line)
        except ValueError:
            continue
        t = m['header']['stamp']
        at = {p['name']: ([p.get('position', {}).get(k, 0.0) for k in 'xyz'], [p.get('orientation', {}).get(k, 0.0) for k in ('w', 'x', 'y', 'z')]) for p in m['pose']}
        rows.append((float(t.get('sec', 0)) + t.get('nsec', 0) / 1e9, at))
    return rows


def spread(rows, name):
    """How far something wandered, and how much it moved from one picture to the next, in millimetres and degrees."""
    p = [r[1][name] for r in rows if name in r[1]]
    if len(p) < 10:
        return None
    far = max(math.dist(p[0][0], q[0]) for q in p)
    turn = max(2 * math.degrees(math.acos(min(1, abs(sum(a * b for a, b in zip(p[0][1], q[1])))))) for q in p)
    step = max(math.dist(a[0], b[0]) for a, b in zip(p, p[1:]))
    up = 1 - 2 * (p[-1][1][1] ** 2 + p[-1][1][2] ** 2)
    return {'wandered_mm': round(1000 * far, 3), 'turned_deg': round(turn, 3), 'largest_step_mm': round(1000 * step, 3), 'tilt_deg': round(math.degrees(math.acos(max(-1, min(1, up)))), 2), 'z': round(p[-1][0][2], 4)}


signal.signal(signal.SIGTERM, lambda *_: sys.exit(143))      # so that `finally` stops the simulator
results = []
for name in names:
    run, urdf = [], (HERE / f'{name}.urdf').read_text()
    r = {'name': name}
    try:
        run.append(start(f'gz sim -s -r -v2 {tmp}/floor.sdf', f'{name}.gz.log'))
        text = urdf.replace('$(find gazebo_models)', str(WS / 'gazebo_models/share/gazebo_models'))
        text = re.sub(r'<parameters>[^<]*coco_controllers\\.yaml</parameters>', f'<parameters>{WS}/gazebo_models/share/gazebo_models/urdf/coco_controllers.yaml</parameters>', text)
        (tmp / f'{name}.urdf').write_text(text)
        (tmp / f'{name}.yaml').write_text(json.dumps({'robot_state_publisher': {'ros__parameters': {'robot_description': text, 'use_sim_time': True}}}))
        run.append(start(f'ros2 run robot_state_publisher robot_state_publisher --ros-args --params-file {tmp}/{name}.yaml', f'{name}.rsp.log'))
        run.append(start("ros2 run ros_gz_bridge parameter_bridge '/clock@rosgraph_msgs/msg/Clock[gz.msgs.Clock'", f'{name}.bridge.log'))
        time.sleep(5)
        r['spawned'] = 'SUCCESS' in call(f'ros2 run ros_gz_sim create -world floor -name coco -file {tmp}/{name}.urdf -z 0.05 2>&1', 40) or 'coco' in call('gz model --list', 15)
        out = call('ros2 run controller_manager spawner joint_state_broadcaster diff_drive_controller arm_controller gripper_controller 2>&1', 60)
        r['controllers'] = len(re.findall(r'Configured and activated', out))
        time.sleep(4)
        rows = poses(15)
        r['pictures'] = len(rows)
        r['seconds'] = round(rows[-1][0] - rows[0][0], 1) if rows else 0
        r['still'] = {k: spread(rows, k) for k in ('coco', 'm_link2', 'm_link3', 'grip1', 'wheel1')}
        pub = "ros2 topic pub -r 20 -t 60 /diff_drive_controller/cmd_vel geometry_msgs/msg/TwistStamped '{twist: {linear: {x: 0.3}}}'"
        call(pub + ' > /dev/null 2>&1', 25)
        time.sleep(1.5)
        after = poses(3)
        if rows and after:
            a, b = rows[-1][1]['coco'][0], after[-1][1]['coco'][0]
            r['drove_m'] = round(math.dist(a[:2], b[:2]), 3)
            r['after'] = spread(after, 'coco')
        # the arm up and forward again, as COCO lifts something: does it get there and hold?
        lift = []
        for goal in ((-1.2, -0.5), (0.0, 0.0)):
            call("ros2 topic pub --once /arm_controller/joint_trajectory trajectory_msgs/msg/JointTrajectory '{joint_names: [m_link1_Revolute-6, m_link2_Revolute-7], points: [{positions: [%s, %s], time_from_start: {sec: 2}}]}' > /dev/null 2>&1" % goal, 20)
            time.sleep(3.5)
            js = call('timeout 6 ros2 topic echo --once /joint_states', 12)
            block = {k: re.findall(r'- (.+)', js.split(k + ':')[1].split('\n' + n)[0]) for k, n in (('name', 'position'), ('position', 'velocity'), ('velocity', 'effort'))} if 'velocity:' in js else {}
            at = {n: (float(q), float(v)) for n, q, v in zip(*block.values())} if block else {}
            lift.append({'told': goal, 'at': [round(at.get(j, (math.nan, 0))[0], 4) for j in ('m_link1_Revolute-6', 'm_link2_Revolute-7')], 'speed': [round(at.get(j, (0, math.nan))[1], 4) for j in ('m_link1_Revolute-6', 'm_link2_Revolute-7')]})
        r['lift'] = lift
        r['after_lift'] = spread(poses(2), 'coco')
    finally:
        for p in run:
            try:
                os.killpg(p.pid, signal.SIGINT)
            except ProcessLookupError:
                pass
        time.sleep(3)
        for p in run:
            try:
                os.killpg(p.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
    r['complaints'] = sorted({re.sub(r'\x1b\[[0-9;]*m', '', l).replace(str(tmp), '')[:200] for l in (tmp / f'{name}.gz.log').read_text().splitlines() if re.search(r'\[Err\]|\[error\]|Warning|\[Wrn\]', l)})[:6]
    results.append(r)
    print(json.dumps(r), flush=True)
