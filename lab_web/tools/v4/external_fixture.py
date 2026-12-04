# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""Synthetic messages for the V4 external ROS 2 browser run on an isolated domain."""
import math
from pathlib import Path as FilePath
import sys
import time

from geometry_msgs.msg import PoseStamped, TransformStamped, Twist
from nav_msgs.msg import OccupancyGrid, Odometry, Path
import rclpy
from rclpy.node import Node
from sensor_msgs.msg import LaserScan
from tf2_msgs.msg import TFMessage


def transform(parent, child, stamp):
    t = TransformStamped()
    t.header.frame_id, t.child_frame_id = parent, child
    t.header.stamp = stamp
    t.transform.rotation.w = 1.0
    return t


ROUTE = ((1.5, 1.5), (4.0, 3.0), (6.5, 4.5))


def main():
    follow_signal = FilePath(sys.argv[1]) if len(sys.argv) == 2 else None
    rclpy.init(args=[])
    node = Node('coco_external_fixture')
    map_pub = node.create_publisher(OccupancyGrid, '/map', 10)
    odom_pub = node.create_publisher(Odometry, '/odom', 10)
    plan_pub = node.create_publisher(Path, '/plan', 10)
    scan_pub = node.create_publisher(LaserScan, '/scan', 10)
    tf_pub = node.create_publisher(TFMessage, '/tf', 10)
    static_pub = node.create_publisher(TFMessage, '/tf_static', 10)
    motion = {'x': ROUTE[0][0], 'y': ROUTE[0][1], 'start': None}

    def command(msg):
        print(f'Twist {msg.linear.x:.3f} {msg.angular.z:.3f}', flush=True)
        motion['x'] += msg.linear.x * 0.1

    sub = node.create_subscription(Twist, '/coco_fixture_cmd', command, 10)

    def publish():
        if follow_signal is not None and follow_signal.is_file():
            wall_now = time.monotonic()
            if motion['start'] is None:
                motion['start'] = wall_now
            # The fixture follows two straight, equal-length parts of its published route.
            phase = min(2.0, (wall_now - motion['start']) / 3.0)
            segment = min(1, int(phase))
            weight = phase - segment
            motion['x'], motion['y'] = [
                a + weight * (b - a) for a, b in zip(ROUTE[segment], ROUTE[segment + 1])
            ]
        now = node.get_clock().now().to_msg()
        m = OccupancyGrid()
        m.header.stamp, m.header.frame_id = now, 'test_map'
        m.info.resolution, m.info.width, m.info.height = 0.1, 80, 60
        m.info.origin.orientation.w = 1.0
        m.data = [100 if x in (0, 79) or y in (0, 59) or (x == 45 and 2 < y < 22)
                  else 0 for y in range(60) for x in range(80)]
        map_pub.publish(m)
        odom = Odometry()
        odom.header.stamp, odom.header.frame_id = now, 'test_odom'
        odom.child_frame_id = 'test_base'
        odom.pose.pose.position.x, odom.pose.pose.position.y = motion['x'], motion['y']
        odom.pose.pose.orientation.w = 1.0
        odom_pub.publish(odom)
        base = transform('test_odom', 'test_base', now)
        base.transform.translation.x, base.transform.translation.y = motion['x'], motion['y']
        tf_pub.publish(TFMessage(transforms=[transform('test_map', 'test_odom', now), base]))
        static_pub.publish(TFMessage(transforms=[transform('test_base', 'test_laser', now)]))
        path = Path()
        path.header.stamp, path.header.frame_id = now, 'test_map'
        for x, y in ROUTE:
            pose = PoseStamped()
            pose.header = path.header
            pose.pose.position.x, pose.pose.position.y = x, y
            pose.pose.orientation.w = 1.0
            path.poses.append(pose)
        plan_pub.publish(path)
        scan = LaserScan()
        scan.header.stamp, scan.header.frame_id = now, 'test_laser'
        scan.angle_min, scan.angle_max, scan.angle_increment = -1.0, 1.0, 0.05
        scan.range_min, scan.range_max = 0.1, 8.0
        scan.ranges = [2.0 + math.cos(i * 0.05) for i in range(41)]
        scan_pub.publish(scan)

    timer = node.create_timer(0.2, publish)
    try:
        rclpy.spin(node)
    except KeyboardInterrupt:
        pass
    finally:
        node.destroy_timer(timer)
        node.destroy_subscription(sub)
        node.destroy_node()
        rclpy.try_shutdown()


if __name__ == '__main__':
    main()
