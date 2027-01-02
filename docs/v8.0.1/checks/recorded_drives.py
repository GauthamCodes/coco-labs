"""
v8.0.1: what the pages say about recorded drives of ROS 2, worked out again from the raw recordings (`~/coco_lab_runs`, only read, not in the repository).

Nothing here comes from coco_lab. Places are Gazebo's own (`/model/coco/odometry`), the boxes are read from the world file, the person from what the program that
moves them sent. COCO is the rectangle round its wheels as the URDF gives it: 0.297 m long, 0.314 m wide.

1. "The closest it came to anything was ..." for each of the 45 drives of Lab 5 that moved, while Nav2 drove and in the whole recording.
2. "It ended 0.078 metres from where COCO really was. The wheels alone ended 17.237 metres away": the long drive of Lab 2, from where the drive began.

    source /opt/ros/jazzy/setup.bash; python3 docs/v8.0.1/checks/recorded_drives.py > docs/v8.0.1/data/recorded_drives.txt
"""
import json
import math
import re
from pathlib import Path
import xml.etree.ElementTree as ET

from rclpy.serialization import deserialize_message
from rosbag2_py import ConverterOptions, SequentialReader, StorageOptions
from rosidl_runtime_py.utilities import get_message

REPO, RUNS = Path(__file__).resolve().parents[3], Path.home() / 'coco_lab_runs'
HX, HY, PERSON = 0.297 / 2, 0.314 / 2, 0.15
MAP = (2.0, 0.0)     # the map's origin lies here in the world's frame, with a minus: COCO starts at -2, 0


def read(uri, topics):
    r = SequentialReader()
    r.open(StorageOptions(uri=str(uri), storage_id='mcap'), ConverterOptions('cdr', 'cdr'))
    types = {t.name: t.type for t in r.get_all_topics_and_types()}
    out = {t: [] for t in topics}
    while r.has_next():
        n, d, _ = r.read_next()
        if n in out:
            out[n].append(deserialize_message(d, get_message(types[n])))
    return out


def pose(m):
    """Seconds, x, y and heading of an Odometry message."""
    p, q, s = m.pose.pose.position, m.pose.pose.orientation, m.header.stamp
    return s.sec + s.nanosec * 1e-9, p.x, p.y, math.atan2(2 * (q.w * q.z + q.x * q.y), 1 - 2 * (q.y * q.y + q.z * q.z))


def beside(x, y, cx, cy, th, hx, hy):
    """How far a point is from a rectangle; 0 inside."""
    c, s, dx, dy = math.cos(th), math.sin(th), x - cx, y - cy
    return math.hypot(max(abs(c * dx + s * dy) - hx, 0), max(abs(-s * dx + c * dy) - hy, 0))


def corners(cx, cy, th, hx, hy):
    c, s = math.cos(th), math.sin(th)
    return [(cx + c * a * hx - s * b * hy, cy + s * a * hx + c * b * hy) for a in (1, -1) for b in (1, -1)]


def rect(x, y, th, box):
    """How far COCO is from a box: of two rectangles that do not overlap, a corner of one is nearest."""
    bx, by, sx, sy = box
    d = [beside(px, py, bx, by, 0, sx / 2, sy / 2) for px, py in corners(x, y, th, HX, HY)]
    return min(d + [beside(px, py, x, y, th, HX, HY) for px, py in corners(bx, by, 0, sx / 2, sy / 2)])


def boxes():
    out = []
    for m in ET.parse(REPO / 'gazebo_models/worlds/coco_navigation.world').getroot().iter('model'):
        for link in m.findall('link'):
            for c in link.findall('collision'):
                size = c.findtext('geometry/box/size')
                if not size:
                    continue
                at = [[float(v) for v in (e.findtext('pose') or '0 0 0 0 0 0').split()] for e in (m, link, c)]
                assert all(a[3:] == [0, 0, 0] for a in at), m.get('name')
                x, y, z = (sum(a[i] for a in at) for i in range(3))
                sx, sy, sz = map(float, size.split())
                if z + sz / 2 > 0.02 and z - sz / 2 < 0.3 and max(sx, sy) < 60:      # what stands where COCO is, not the floor
                    out.append((x, y, sx, sy))
    return out


def lab5():
    stored, world = json.loads((REPO / 'docs/data/lab5/results.json').read_text())['scenarios'], boxes()
    print(f'1. The closest that COCO came to anything: 45 drives of Lab 5, {len(world)} boxes and one person\n')
    print(f'{"drive":22}{"stored, m":>10}{"here, m":>10}{"differ by":>11}   {"to what":8}{"in the whole recording":>24}')
    worst, later = 0, []
    for name, s in stored.items():
        for row in s['rows']:
            if (row['metrics']['samples']['gt'] or 0) < 2 or name == 'mislocalised':
                continue
            b = read(RUNS / 'lab5/matrix' / row['run'] / 'bag', ['/model/coco/odometry', '/lab/actors', '/lab/status'])
            said = [json.loads(m.data) for m in b['/lab/status']]
            t0 = next(m['t_sim'] for m in said if m['phase'] == 'following')
            t1 = next(m['t_sim'] for m in said if m['phase'] not in ('planned', 'following'))
            track = [(j['t'], *j['poses']['actor_0'][:2]) for j in (json.loads(m.data) for m in b['/lab/actors']) if j['poses'].get('actor_0')]
            near, whole, k = {'box': math.inf, 'person': math.inf}, math.inf, 0
            for t, x, y, th in map(pose, b['/model/coco/odometry']):
                while k + 1 < len(track) and track[k + 1][0] <= t:
                    k += 1
                person = math.inf
                if track and track[k][0] <= t and k + 1 < len(track):
                    (ta, xa, ya), (tb, xb, yb) = track[k], track[k + 1]
                    f = (t - ta) / (tb - ta)
                    person = max(0, beside(xa + f * (xb - xa) - MAP[0], ya + f * (yb - ya) - MAP[1], x, y, th, HX, HY) - PERSON)
                whole = min(whole, person)
                if t0 <= t <= t1:
                    near['person'] = min(near['person'], person)
                    near['box'] = min(near['box'], min(rect(x, y, th, q) for q in world if math.hypot(q[0] - x, q[1] - y) - math.hypot(q[2], q[3]) / 2 < 3.3))
            to, here = min(near.items(), key=lambda q: q[1])
            was = row['metrics']['clearance']['min_m']
            worst = max(worst, abs(here - was))
            if whole < here - 0.005:
                later.append(row['run'])
            print(f'{row["run"]:22}{was:10.3f}{here:10.3f}{here - was:11.4f}   {to:8}{min(whole, here):24.3f}{"   <- the person, after Nav2 gave up" if whole < here - 0.005 else ""}')
    print(f'\nLargest difference: {1000 * worst:.1f} mm. In {len(later)} drives the person came closer after Nav2 had given up, and walked through COCO: {", ".join(later)}.')


def lab2():
    drift = json.loads((REPO / 'docs/data/lab2/ekf_drift.json').read_text())
    row = next(d for d in drift['drives'] if d['session'] == 'fidelity_1' and d['drive'] == 'tour')
    a = read(RUNS / 'lab2/fidelity_1/bag', ['/model/coco/odometry', '/diff_drive_controller/odom'])
    f = read(RUNS / 'lab2/rlpd_fidelity_1/rl_bag', ['/odometry/filtered'])
    tracks = {'really': a['/model/coco/odometry'], 'wheels': a['/diff_drive_controller/odom'], 'robot_localization': f['/odometry/filtered']}
    at = {}
    for k, v in tracks.items():
        p = [pose(m) for m in v]
        begin, end = (min(p, key=lambda q: abs(q[0] - t)) for t in (row['t0'], row['t1']))
        # the end as seen from the beginning
        c, s, dx, dy = math.cos(begin[3]), math.sin(begin[3]), end[1] - begin[1], end[2] - begin[2]
        at[k] = (c * dx + s * dy, -s * dx + c * dy)
        way = sum(math.hypot(q[1] - r[1], q[2] - r[2]) for r, q in zip(p, p[1:]) if row['t0'] <= r[0] <= row['t1'])
        print(f'{k:20} from {begin[0]:.2f} to {end[0]:.2f} s, {way:6.1f} m driven, ends at x {at[k][0]:7.3f}, y {at[k][1]:7.3f} m from where the drive began')
    for k, said in (('wheels', row['wheel_odom']['final_pos_err_m']), ('robot_localization', row['ekf']['final_pos_err_m'])):
        print(f'{k:20} ends {math.dist(at[k], at["really"]):.3f} m from where COCO really was; stored: {said:.3f}')


if __name__ == '__main__':
    lab5()
    print('\n2. The long drive of Lab 2, counted from where it began\n')
    lab2()
