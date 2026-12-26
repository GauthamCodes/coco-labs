# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""
V10: one moment of a recorded drive of COCO's real software, for the picture beside "Then run its real software" (public/scene/recorded.json).

The drive is one of the forty rounds of G2.9's gate (docs/v2): COCO's ROS 2 stack with Nav2 in Gazebo Harmonic, headless, with moving forklifts and people. From its
rosbag come COCO's true position in Gazebo (/model/coco/odometry), the laser scan and the path of the planner (/scan, /plan) that were current at that moment,
and from actors.jsonl beside it where the forklifts and people were. Nothing is changed. The recordings are not in the repository; they are only read.

    source /opt/ros/jazzy/setup.bash && python3 lab_web/tools/v10/recorded_moment.py RUN_FOLDER SECONDS [OUT.json]
"""
import hashlib
import json
import math
import sys
from pathlib import Path

import rosbag2_py
from nav_msgs.msg import Odometry, Path as RosPath
from rclpy.serialization import deserialize_message
from sensor_msgs.msg import LaserScan

run, at = Path(sys.argv[1]).expanduser(), float(sys.argv[2])
out = Path(sys.argv[3]) if len(sys.argv) > 3 else Path(__file__).resolve().parents[2] / 'public' / 'scene' / 'recorded.json'
bag = next((run / 'bag').glob('*.mcap'))
reader = rosbag2_py.SequentialReader()
reader.open(rosbag2_py.StorageOptions(uri=str(run / 'bag'), storage_id='mcap'), rosbag2_py.ConverterOptions('cdr', 'cdr'))
KINDS = {'/scan': LaserScan, '/plan': RosPath, '/model/coco/odometry': Odometry}
reader.set_filter(rosbag2_py.StorageFilter(topics=list(KINDS)))
seconds = lambda s: s.sec + s.nanosec * 1e-9
got = {}
while reader.has_next():
    name, data, _ = reader.read_next()
    m = deserialize_message(data, KINDS[name])
    t = seconds(m.header.stamp)
    if name == '/plan':
        if t <= at:
            got[name] = (t, m)      # the path it was following then
    elif name not in got or abs(t - at) < abs(got[name][0] - at):
        got[name] = (t, m)
ts, scan = got['/scan']
# COCO's place at the moment of that scan
reader.seek(0)
pose = None
while reader.has_next():
    name, data, _ = reader.read_next()
    if name != '/model/coco/odometry':
        continue
    m = deserialize_message(data, Odometry)
    t = seconds(m.header.stamp)
    if pose is None or abs(t - ts) < abs(pose[0] - ts):
        q, p = m.pose.pose.orientation, m.pose.pose.position
        pose = (t, p.x, p.y, math.atan2(2 * (q.w * q.z + q.x * q.y), 1 - 2 * (q.y * q.y + q.z * q.z)), m.twist.twist.linear.x)
rows = [json.loads(line) for line in (run / 'actors.jsonl').read_text().splitlines()]
rows = [r for r in rows if isinstance(r.get('actors'), dict)]
a, b = max((r for r in rows if r['sim_t'] <= ts), key=lambda r: r['sim_t']), min((r for r in rows if r['sim_t'] > ts), key=lambda r: r['sim_t'])
f = (ts - a['sim_t']) / (b['sim_t'] - a['sim_t'])
turn = lambda u, v: u + math.atan2(math.sin(v - u), math.cos(v - u)) * f
actors = [[k, *(round(a['actors'][k][i] + (b['actors'][k][i] - a['actors'][k][i]) * f, 3) for i in (0, 1)), round(turn(a['actors'][k][2], b['actors'][k][2]), 4)] for k in a['actors']]
tp, plan = got['/plan']
way = [(p.pose.position.x, p.pose.position.y) for p in plan.poses]
# from the point nearest to COCO on, every fourth pose and the last
near = min(range(len(way)), key=lambda i: math.dist(way[i], pose[1:3]))
way = way[near:-1:4] + [way[-1]]
sha = hashlib.sha256()
with bag.open('rb') as fh:
    for part in iter(lambda: fh.read(1 << 20), b''):
        sha.update(part)
meta = json.loads((run / 'meta.json').read_text())
doc = {'schema': 'coco_lab.recorded_moment', 'evidence': 'STACK', 'what': "one moment of a recorded drive of COCO's ROS 2 software (Nav2) in the Gazebo simulator", 'world': 'coco_depot_v1', 'run': run.name, 'bag_sha256': sha.hexdigest(),
       'wall': meta.get('wall') or json.loads((run / 'actors.jsonl').read_text().splitlines()[0]).get('wall'), 'sim_t': round(ts, 3), 'plan_age_s': round(ts - tp, 2), 'speed': round(pose[4], 3), 'pose': [round(v, 4) for v in pose[1:4]],
       'lidar': {'min': round(scan.angle_min, 6), 'max': round(scan.angle_max, 6), 'samples': len(scan.ranges), 'range_max': round(scan.range_max, 3), 'mount': [-0.09, 0.1, 0.2]},
       'ranges': [round(r, 3) if math.isfinite(r) and r < scan.range_max else None for r in scan.ranges], 'plan': [[round(v, 3) for v in p] for p in way], 'actors': actors}
out.write_text(json.dumps(doc, separators=(',', ':')) + '\n')
print({k: v for k, v in doc.items() if k not in ('ranges', 'plan', 'bag_sha256')}, len(doc['plan']), 'points of the path', sum(r is not None for r in doc['ranges']), 'hits')
