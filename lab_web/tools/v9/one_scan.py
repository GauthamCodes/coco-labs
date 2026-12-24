# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""
V9: one scan and the messages that came after it, for chapter 14 of Learn.

From one recorded drive in Gazebo (Lab 5, a hairpin turn into a room, Regulated Pure Pursuit): a scan that AMCL used,
AMCL's answer to it, the local costmap that was sent out next, and then the command for the wheels on each of the five
topics it goes through, each the first message on its topic after the one before. Times are the recording's own, on the
simulation's clock. Needs ROS 2 Jazzy's Python and the recording; it only reads:

    source /opt/ros/jazzy/setup.bash
    python3 tools/v9/one_scan.py ~/coco_lab_runs/lab5/matrix/static_room_RPP_2/bag 107.5      (in lab_web/)
"""
import base64
import gzip
import hashlib
import json
import math
import os
import sys

from rclpy.serialization import deserialize_message
from rosbag2_py import ConverterOptions, SequentialReader, StorageOptions
from rosidl_runtime_py.utilities import get_message

CHAIN = ('/cmd_vel_nav', '/cmd_vel_smoothed', '/cmd_vel', '/cmd_vel_gated', '/diff_drive_controller/cmd_vel')
KEEP = ('/scan', '/amcl_pose', '/local_costmap/costmap', '/lookahead_point', '/lab/plan', '/tf', '/model/coco/odometry', *CHAIN)
#: where COCO starts in Gazebo's world: the map's own 0, 0 (world_to_map in coco_arena_v1.json)
WORLD_TO_MAP = (2.0, 0.0)


def stamp(header):
    return header.stamp.sec + header.stamp.nanosec * 1e-9


def yaw(q):
    return math.atan2(2 * (q.w * q.z + q.x * q.y), 1 - 2 * (q.y * q.y + q.z * q.z))


def main(bag, at):
    reader = SequentialReader()
    reader.open(StorageOptions(uri=bag, storage_id='mcap'), ConverterOptions('cdr', 'cdr'))
    types = {t.name: t.type for t in reader.get_all_topics_and_types()}
    got = {k: [] for k in KEEP}
    while reader.has_next():
        topic, data, t = reader.read_next()
        if topic in got:
            got[topic].append((t, deserialize_message(data, get_message(types[topic]))))
    first = lambda topic, t0: next((t, m) for t, m in got[topic] if t >= t0)
    last = lambda topic, t0: [(t, m) for t, m in got[topic] if t <= t0][-1]

    t0, scan = min(got['/scan'], key=lambda x: abs(stamp(x[1].header) - at))
    ta, amcl = next((t, m) for t, m in got['/amcl_pose'] if abs(stamp(m.header) - stamp(scan.header)) < 1e-3)
    tc, grid = first('/local_costmap/costmap', ta)
    ms = lambda t: round((t - t0) / 1e6)
    commands, t = [], tc
    for topic in CHAIN:
        t, m = first(topic, t)
        commands.append({'topic': topic, 'ms': ms(t), 'v': round(m.twist.linear.x, 3), 'w': round(m.twist.angular.z, 3)})
    _, ahead = first('/lookahead_point', tc)
    _, plan = last('/lab/plan', t)
    began = next(t for t, m in got[CHAIN[-1]] if m.twist.linear.x or m.twist.angular.z)
    # where COCO drove up to this scan: as its wheels count it, and on the map, where AMCL keeps shifting that count
    pose = lambda f: (f.transform.translation.x, f.transform.translation.y, yaw(f.transform.rotation))
    odom, trail = None, {'wheels': [], 'map': []}
    for tt, m in got['/tf']:
        for f in m.transforms:
            if f.header.frame_id == 'map' and f.child_frame_id == 'odom' and tt <= tc:
                odom = pose(f)
            if f.header.frame_id == 'odom' and f.child_frame_id == 'base_footprint' and odom and began - 2e9 <= tt <= t0:
                x, y, _ = pose(f)
                on_map = (odom[0] + math.cos(odom[2]) * x - math.sin(odom[2]) * y, odom[1] + math.sin(odom[2]) * x + math.cos(odom[2]) * y)
                for name, at_ in (('wheels', (x, y)), ('map', on_map)):
                    if not trail[name] or math.dist(at_, trail[name][-1]) >= 0.15:
                        trail[name].append([round(v, 2) for v in at_])
    assert plan.header.frame_id == 'map' and grid.header.frame_id == 'odom' and ahead.header.frame_id == 'base_footprint'
    path = [[p.pose.position.x, p.pose.position.y] for p in plan.poses]
    keep = [path[0]]
    for a in path[1:]:
        if math.dist(a, keep[-1]) >= 0.15:
            keep.append(a)
    _, real = min(got['/model/coco/odometry'], key=lambda x: abs(stamp(x[1].header) - stamp(scan.header)))
    really = real.pose.pose
    p, info = amcl.pose.pose, grid.info
    file = os.path.join(bag, 'bag_0.mcap')
    out = {
        'recording': '/'.join(os.path.abspath(bag).split('/')[-4:]), 'sha256': hashlib.sha256(open(file, 'rb').read()).hexdigest(), 'at': round(stamp(scan.header), 3), 'driven': round((t0 - began) / 1e9, 1),
        'scan': {'frame': scan.header.frame_id, 'from': round(scan.angle_min, 4), 'step': round(scan.angle_increment, 6), 'most': scan.range_max, 'mount': [-0.09, 0.10], 'cm': [round(r * 100) if math.isfinite(r) and r < scan.range_max else None for r in scan.ranges]},
        'amcl': {'ms': ms(ta), 'x': round(p.position.x, 3), 'y': round(p.position.y, 3), 'yaw': round(yaw(p.orientation), 4)},
        'truth': [round(really.position.x + WORLD_TO_MAP[0], 3), round(really.position.y + WORLD_TO_MAP[1], 3), round(yaw(really.orientation), 4)],
        'odom': [round(odom[0], 3), round(odom[1], 3), round(odom[2], 4)], 'trail': trail,
        'costmap': {'ms': ms(tc), 'frame': grid.header.frame_id, 'width': info.width, 'height': info.height, 'resolution': round(info.resolution, 3), 'origin': [round(info.origin.position.x, 3), round(info.origin.position.y, 3)], 'data': base64.b64encode(gzip.compress(bytes(v & 255 for v in grid.data), 9, mtime=0)).decode()},
        'ahead': {'frame': ahead.header.frame_id, 'x': round(ahead.point.x, 3), 'y': round(ahead.point.y, 3)},
        'plan': [[round(x, 2), round(y, 2)] for x, y in keep], 'commands': commands,
    }
    here = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/lesson/data/one_scan.json')
    with open(here, 'w') as f:
        f.write(json.dumps(out, separators=(',', ':')) + '\n')
    print({k: v for k, v in out.items() if k not in ('scan', 'costmap', 'plan', 'trail')}, len(out['plan']), 'points of the plan', os.path.getsize(here), 'bytes')


main(os.path.expanduser(sys.argv[1]), float(sys.argv[2]))
