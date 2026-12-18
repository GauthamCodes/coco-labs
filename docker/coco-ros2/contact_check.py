# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""V8 close, item 4: the arm, the gripper and a magnet grasp in Gazebo at the container's physics step.

Run INSIDE the running container (CI: `docker exec -i coco bash -c '. /opt/ros/jazzy/setup.bash;
. /opt/coco_ws/install/setup.bash; python3 - OUT' < contact_check.py`), once with the shipped 8 ms step and once
with COCO_VARIANT=step4. Publishes on the same trajectory topics the gateway's set_arm / set_gripper use, and
measures what Gazebo does:

  1. arm: move to a pose, then hold 8 s: final error and jitter (std) per joint, from /joint_states
  2. gripper: open, then close, each held 5 s: the same
  3. grasp: spawn the graspable `pick_target` cylinder (coco_robo2.xacro's magnet list) just under the palm, weld it
     with /magnet/pick_target/attach, lift and swing the arm: the object must stay rigid relative to the palm
     (world poses: the palm from TF composed with Gazebo's ground-truth /model/coco/odometry; the object from
     /world/<w>/pose/info)
  4. release (/magnet/pick_target/detach): the object must fall and settle on the floor (no bouncing, no sinking)

Writes OUT (JSON). Exit 0 if every check passes. Evidence class: LIVE (COCO's stack in Gazebo, in a container).
"""
import json
import math
import os
import statistics
import subprocess
import sys
import threading
import time

import rclpy
from nav_msgs.msg import Odometry
from rclpy.duration import Duration
from rclpy.node import Node
from sensor_msgs.msg import JointState
from tf2_ros import Buffer, TransformListener
from trajectory_msgs.msg import JointTrajectory, JointTrajectoryPoint

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/coco/contact_check.json'
ARM = ['m_link1_Revolute-6', 'm_link2_Revolute-7']
GRIP = ['m_link3_Revolute-8', 'm_link3_Revolute-9']
WORLD = json.load(open('/tmp/coco/ready.json'))['id']
CYL = ('<?xml version="1.0"?><sdf version="1.9"><model name="NAME"><link name="link">'
       '<inertial><mass>0.02</mass><inertia><ixx>4e-6</ixx><iyy>4e-6</iyy><izz>2e-6</izz>'
       '<ixy>0</ixy><ixz>0</ixz><iyz>0</iyz></inertia></inertial>'
       '<collision name="c"><geometry><cylinder><radius>0.014</radius><length>0.05</length></cylinder></geometry></collision>'
       '<visual name="v"><geometry><cylinder><radius>0.014</radius><length>0.05</length></cylinder></geometry></visual>'
       '</link></model></sdf>')


def qmul(a, b):
    aw, ax, ay, az = a
    bw, bx, by, bz = b
    return (aw * bw - ax * bx - ay * by - az * bz, aw * bx + ax * bw + ay * bz - az * by,
            aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw)


def qrot(q, v):
    w, x, y, z = qmul(qmul(q, (0.0, *v)), (q[0], -q[1], -q[2], -q[3]))
    return (x, y, z)


class Probe(Node):
    def __init__(self):
        super().__init__('coco_contact_check')
        self.js = {}
        self.truth = None
        self.create_subscription(JointState, '/joint_states', self.on_js, 50)
        self.create_subscription(Odometry, '/model/coco/odometry', self.on_truth, 10)
        self.arm = self.create_publisher(JointTrajectory, '/arm_controller/joint_trajectory', 10)
        self.grip = self.create_publisher(JointTrajectory, '/gripper_controller/joint_trajectory', 10)
        self.tf = Buffer()
        self.tfl = TransformListener(self.tf, self)

    def on_js(self, m):
        for n, p in zip(m.name, m.position):
            self.js[n] = p

    def on_truth(self, m):
        p, o = m.pose.pose.position, m.pose.pose.orientation
        self.truth = ((p.x, p.y, p.z), (o.w, o.x, o.y, o.z))

    def send(self, pub, names, pos, secs=1):
        pt = JointTrajectoryPoint()
        pt.positions = [float(v) for v in pos]
        pt.time_from_start.sec = secs
        msg = JointTrajectory()
        msg.joint_names = names
        msg.points = [pt]
        pub.publish(msg)

    def palm_world(self):
        """The palm (m_link3) in Gazebo's world frame, or None."""
        try:
            t = self.tf.lookup_transform('base_footprint', 'm_link3', rclpy.time.Time(), Duration(seconds=0.5))
        except Exception:  # noqa: BLE001
            return None
        if self.truth is None:
            return None
        tr, rq = t.transform.translation, t.transform.rotation
        bp, bq = self.truth
        off = qrot(bq, (tr.x, tr.y, tr.z))
        return (bp[0] + off[0], bp[1] + off[1], bp[2] + off[2]), qmul(bq, (rq.w, rq.x, rq.y, rq.z))


class GzWorld:
    def __init__(self, world):
        from gz.msgs10.boolean_pb2 import Boolean
        from gz.msgs10.empty_pb2 import Empty
        from gz.msgs10.entity_factory_pb2 import EntityFactory
        from gz.msgs10.pose_v_pb2 import Pose_V
        from gz.transport13 import Node as GzNode
        self.Boolean, self.Empty, self.EntityFactory = Boolean, Empty, EntityFactory
        self.node = GzNode()
        self.world = world
        self.lock = threading.Lock()
        self.obj = None
        self.watch = 'pick_target'
        self.node.subscribe(Pose_V, f'/world/{world}/pose/info', self.on_poses)

    def on_poses(self, msg):
        for p in msg.pose:
            if p.name == self.watch:
                with self.lock:
                    self.obj = (p.position.x, p.position.y, p.position.z)

    def object(self):
        with self.lock:
            return self.obj

    def create(self, x, y, z, name='pick_target'):
        req = self.EntityFactory()
        req.sdf, req.name, req.allow_renaming = CYL.replace('NAME', name), name, False
        req.pose.position.x, req.pose.position.y, req.pose.position.z = x, y, z
        ok, rep = self.node.request(f'/world/{self.world}/create', req, self.EntityFactory, self.Boolean, 8000)
        return bool(ok and rep.data)

    def remove(self, name):
        from gz.msgs10.entity_pb2 import Entity
        req = Entity()
        req.name, req.type = name, Entity.MODEL
        ok, rep = self.node.request(f'/world/{self.world}/remove', req, Entity, self.Boolean, 5000)
        return bool(ok and rep.data)

    def magnet(self, what):
        pub = self.node.advertise(f'/magnet/pick_target/{what}', self.Empty)
        time.sleep(0.3)
        for _ in range(3):
            pub.publish(self.Empty())
            time.sleep(0.1)


def sample(probe, names, seconds, period=0.05):
    rows = []
    t0 = time.time()
    while time.time() - t0 < seconds:
        if all(n in probe.js for n in names):
            rows.append([probe.js[n] for n in names])
        time.sleep(period)
    return rows


def hold_stats(rows, target):
    out = []
    for i, tgt in enumerate(target):
        col = [r[i] for r in rows]
        out.append({'target': tgt, 'mean': round(statistics.fmean(col), 4) if col else None,
                    'error': round(abs(statistics.fmean(col) - tgt), 4) if col else None,
                    'std': round(statistics.pstdev(col), 5) if len(col) > 1 else None, 'samples': len(col)})
    return out


def main():
    rclpy.init()
    probe = Probe()
    threading.Thread(target=rclpy.spin, args=(probe,), daemon=True).start()
    gz = GzWorld(WORLD)
    rec = {'schema': 'coco_ros2.contact_check', 'version': 1, 'world': WORLD, 'variant': os.environ.get('COCO_VARIANT') or None,
           'step': subprocess.run(['bash', '-c', "for p in $(pgrep -f '[g]z sim'); do tr '\\0' '\\n' < /proc/$p/cmdline | "
                                  "grep '\\.sdf$'; done | sort -u | while read -r w; do echo \"$w $(grep -o '<max_step_size>[0-9.]*' $w)\"; done"],
                                  capture_output=True, text=True).stdout.strip(),
           'checks': {}, 'errors': []}
    try:
        time.sleep(3)
        rec['joints_seen'] = sorted(probe.js)
        # 1. arm: a reach pose, then hold
        arm_t = [-1.2, 0.6]
        probe.send(probe.arm, ARM, arm_t, 2)
        time.sleep(4)
        rec['arm_hold'] = hold_stats(sample(probe, ARM, 8), arm_t)
        rec['checks']['arm_tracks'] = all(j['error'] is not None and j['error'] < 0.05 for j in rec['arm_hold'])
        rec['checks']['arm_steady'] = all(j['std'] is not None and j['std'] < 0.005 for j in rec['arm_hold'])
        # 2. gripper: open, then close
        for name, g in (('gripper_open', 1.0), ('gripper_closed', -0.3)):
            probe.send(probe.grip, GRIP, [g, -g], 1)
            time.sleep(2.5)
            rec[name] = hold_stats(sample(probe, GRIP, 5), [g, -g])
        rec['checks']['gripper_tracks'] = all(j['error'] is not None and j['error'] < 0.05
                                              for k in ('gripper_open', 'gripper_closed') for j in rec[k])
        rec['checks']['gripper_steady'] = all(j['std'] is not None and j['std'] < 0.005
                                              for k in ('gripper_open', 'gripper_closed') for j in rec[k])
        # 3. grasp: the object just under the palm, welded, then lift and swing
        probe.send(probe.grip, GRIP, [1.0, -1.0], 1)
        time.sleep(2)
        palm = None
        for _ in range(20):
            palm = probe.palm_world()
            if palm:
                break
            time.sleep(0.25)
        if not palm:
            raise RuntimeError('no palm pose (TF base_footprint->m_link3 or /model/coco/odometry missing)')
        (px, py, pz), _ = palm
        rec['palm_world'] = [round(px, 4), round(py, 4), round(pz, 4)]
        rec['spawned'] = gz.create(px, py, pz - 0.045)
        gz.magnet('attach')
        time.sleep(1.0)
        rel = []

        def rel_now():
            o, p = gz.object(), probe.palm_world()
            if o and p:
                rel.append([o[i] - p[0][i] for i in range(3)])
        for arm_pose, secs in (([-1.6, 0.6], 3), ([-1.6, 1.0], 3), ([-1.2, 0.2], 3), ([-1.6, 0.6], 3)):
            probe.send(probe.arm, ARM, arm_pose, 1)
            t0 = time.time()
            while time.time() - t0 < secs:
                rel_now()
                time.sleep(0.05)
        # the weld keeps the object's pose relative to the palm, but not its orientation-free offset in the world
        # frame while the palm rotates: compare distance, which a rigid weld keeps whatever the rotation
        dist = [math.sqrt(sum(c * c for c in r)) for r in rel]
        rec['held'] = {'samples': len(dist), 'dist_mean_m': round(statistics.fmean(dist), 4) if dist else None,
                       'dist_std_m': round(statistics.pstdev(dist), 5) if len(dist) > 1 else None,
                       'dist_range_m': round(max(dist) - min(dist), 5) if dist else None}
        rec['checks']['grasp_spawned'] = rec['spawned']
        rec['checks']['grasp_held_rigid'] = bool(dist) and rec['held']['dist_range_m'] < 0.005 and rec['held']['dist_mean_m'] < 0.15
        # 4. release: it falls and settles
        gz.magnet('detach')
        time.sleep(2.0)
        zs = []
        t0 = time.time()
        while time.time() - t0 < 3:
            o = gz.object()
            if o:
                zs.append(o[2])
            time.sleep(0.05)
        rec['released'] = {'z_mean_m': round(statistics.fmean(zs), 4) if zs else None,
                           'z_range_m': round(max(zs) - min(zs), 5) if zs else None, 'samples': len(zs)}
        rec['checks']['release_settles'] = bool(zs) and rec['released']['z_range_m'] < 0.002 and -0.01 < rec['released']['z_mean_m'] < 0.2
        # 5. squeeze, no magnet: a free cylinder between the open fingers, then close them. This is the contact the
        # physics step can break (fingers driven by position into a body): held, pushed aside, or thrown?
        probe.send(probe.arm, ARM, [-1.2, 0.6], 1)
        probe.send(probe.grip, GRIP, [1.0, -1.0], 1)
        time.sleep(3)
        palm = probe.palm_world()
        (px, py, pz), _ = palm
        rec['pick_target_removed'] = gz.remove('pick_target')   # the released object must not sit in the way
        time.sleep(1.0)
        gz.watch = 'squeeze_target'
        rec['squeeze_spawned'] = gz.create(px, py, pz - 0.045, 'squeeze_target')

        def track(seconds):
            pts = []
            t0 = time.time()
            while time.time() - t0 < seconds:
                o = gz.object()
                if o:
                    pts.append((time.time() - t0, *o))
                time.sleep(0.05)
            return pts
        before = track(0.6)
        probe.send(probe.grip, GRIP, [-0.3, 0.3], 1)
        during = track(4.0)
        rec['gripper_on_object'] = [round(probe.js.get(n, float('nan')), 4) for n in GRIP]
        pts = before + during
        if len(pts) >= 2:
            x0 = before[0] if before else pts[0]
            moved = [math.dist(p[1:], x0[1:]) for p in pts]
            speeds = [math.dist(b[1:], a[1:]) / max(b[0] - a[0], 1e-3) for a, b in zip(during, during[1:])]
            tail = during[-10:]
            rec['squeeze'] = {'samples': len(pts), 'start': [round(v, 4) for v in x0[1:]],
                              'end': [round(v, 4) for v in pts[-1][1:]],
                              'max_displacement_m': round(max(moved), 4), 'max_speed_mps': round(max(speeds), 3) if speeds else None,
                              'end_jitter_m': round(max(math.dist(p[1:], tail[-1][1:]) for p in tail), 5) if tail else None}
            # thrown = launched (fast or far); unstable = still jittering at the end
            rec['checks']['squeeze_not_thrown'] = rec['squeeze']['max_displacement_m'] < 0.25 and (rec['squeeze']['max_speed_mps'] or 0) < 2.0
            rec['checks']['squeeze_settles'] = rec['squeeze']['end_jitter_m'] is not None and rec['squeeze']['end_jitter_m'] < 0.003
        else:
            rec['checks']['squeeze_not_thrown'] = False
            rec['errors'].append('squeeze: no poses for squeeze_target')
        probe.send(probe.arm, ARM, [0.0, 0.0], 2)
    except Exception as e:  # noqa: BLE001
        rec['errors'].append(repr(e))
    rec['pass'] = bool(rec['checks']) and all(rec['checks'].values()) and not rec['errors']
    with open(OUT, 'w') as f:
        json.dump(rec, f, indent=1)
    print(json.dumps({'pass': rec['pass'], 'checks': rec['checks'], 'held': rec.get('held'),
                      'released': rec.get('released'), 'errors': rec['errors']}))
    rclpy.shutdown()
    return 0 if rec['pass'] else 1


if __name__ == '__main__':
    sys.exit(main())
