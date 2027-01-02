"""
COCO Lab's inflated costmap against Nav2's own (Part 2, line 2), square by square.

Nav2's map_server and nav2_costmap_2d (ROS 2 Jazzy, static and inflation layers) read the same floor; its raw costs are compared
with coco_lab.costmap.build_layers. No simulator runs. Second reference: the formula in Nav2's documentation on exact distances from SciPy.
usage (ROS 2 sourced, PYTHONPATH with coco_lab): costmap_nav2.py WORKDIR
"""
import math
import os
from pathlib import Path
import subprocess
import sys
import time

import numpy as np
from scipy import ndimage

REPO = Path(__file__).resolve().parents[3]
os.environ['COCO_WORLDS'] = str(REPO / 'worlds')
from coco_lab import experiments as E  # noqa: E402
from coco_lab.costmap import build_layers, InflationParams  # noqa: E402
from lifecycle_msgs.srv import ChangeState  # noqa: E402
from nav2_msgs.msg import Costmap  # noqa: E402
import rclpy  # noqa: E402
from rclpy.qos import DurabilityPolicy, QoSProfile, ReliabilityPolicy  # noqa: E402

D = Path(sys.argv[1])
D.mkdir(parents=True, exist_ok=True)
# world, inflation radius, cost scaling, robot radius, footprint padding (Nav2's default is 0.01, which COCO's own configuration keeps)
CASES = [('coco_arena_v1', .5, 10.0, .25, .01), ('coco_arena_v1', .55, 3.0, .22, .0), ('coco_depot_v1', .5, 10.0, .25, .01), ('coco_depot_v1', .72, 5.0, .25, .0)]


def write_map(world):
    m = E.world(world).lab_map
    occ = np.frombuffer(bytes(m.occupancy), np.uint8).reshape(m.height, m.width)
    (D / f'{world}.pgm').write_bytes(b'P5\n%d %d\n255\n' % (m.width, m.height) + np.where(occ == 0, 254, 0).astype(np.uint8).tobytes())
    (D / f'{world}.yaml').write_text(f'image: {world}.pgm\nmode: trinary\nresolution: {m.resolution}\norigin: [{m.origin[0]}, {m.origin[1]}, 0.0]\nnegate: 0\noccupied_thresh: 0.65\nfree_thresh: 0.25\n')
    return m, occ != 0


def nav2(world, inflation, scaling, radius, padding):
    """Return Nav2's raw costs (rows from the origin up)."""
    params = D / 'costmap.yaml'
    params.write_text(f'''/**:
  ros__parameters:
    use_sim_time: false
    global_frame: map
    robot_base_frame: base_link
    update_frequency: 5.0
    publish_frequency: 5.0
    always_send_full_costmap: true
    robot_radius: {radius}
    footprint_padding: {padding}
    track_unknown_space: true
    lethal_cost_threshold: 100
    plugins: ["static_layer", "inflation_layer"]
    static_layer: {{plugin: "nav2_costmap_2d::StaticLayer", map_subscribe_transient_local: true, map_topic: /map}}
    inflation_layer: {{plugin: "nav2_costmap_2d::InflationLayer", cost_scaling_factor: {scaling}, inflation_radius: {inflation}}}
''')
    run = lambda *a: subprocess.Popen(a, stdout=open(D / 'nav2.log', 'a'), stderr=subprocess.STDOUT)
    procs = [run('/opt/ros/jazzy/lib/nav2_map_server/map_server', '--ros-args', '-p', f'yaml_filename:={D}/{world}.yaml'),
             run('/opt/ros/jazzy/lib/tf2_ros/static_transform_publisher', '--frame-id', 'map', '--child-frame-id', 'base_link'),
             run('/opt/ros/jazzy/lib/nav2_costmap_2d/nav2_costmap_2d', '--ros-args', '--params-file', str(params))]
    node = rclpy.create_node('costmap_check')
    got = []
    try:
        def change(name, transition):
            c = node.create_client(ChangeState, f'{name}/change_state')
            assert c.wait_for_service(20.0), name
            r = ChangeState.Request()
            r.transition.id = transition
            f = c.call_async(r)
            rclpy.spin_until_future_complete(node, f, timeout_sec=20.0)
            assert f.result() and f.result().success, (name, transition)
        time.sleep(1.0)
        names = [n for n, ns in node.get_node_names_and_namespaces()]
        change('/map_server', 1), change('/map_server', 3)
        costmap = next(f'{ns.rstrip("/")}/{n}' for n, ns in node.get_node_names_and_namespaces() if n == 'costmap')
        change(costmap, 1), change(costmap, 3)
        topic = next(t for t, k in node.get_topic_names_and_types() if t.endswith('costmap_raw'))
        node.create_subscription(Costmap, topic, got.append, QoSProfile(depth=1, reliability=ReliabilityPolicy.RELIABLE, durability=DurabilityPolicy.TRANSIENT_LOCAL))
        t0 = time.time()
        while time.time() - t0 < 25 and not (len(got) > 3 and max(got[-1].data) == 254):
            rclpy.spin_once(node, timeout_sec=0.2)
        assert got, names
        m = got[-1]
        return np.array(m.data, np.uint8).reshape(m.metadata.size_y, m.metadata.size_x)
    finally:
        node.destroy_node()
        for p in procs:
            p.terminate()
        for p in procs:
            p.wait(10)


rclpy.init()
for world, inflation, scaling, radius, padding in CASES:
    m, wall = write_map(world)
    layer = lambda r, reach=inflation: np.frombuffer(build_layers(m.width, m.height, m.resolution, [bool(v) for v in wall.ravel()], params=InflationParams(reach, scaling, r)).combined, np.uint8).reshape(m.height, m.width)
    # Nav2 makes a polygon of 16 corners from a robot's radius, moves each corner out by the padding in x and in y (by the sign alone, so a corner at 6e-17
    # moves too), takes the distance to its sides, and rounds the inflation radius up to whole squares (Costmap2D::cellDistance)
    corners = [(radius * math.cos(k * math.pi / 8), radius * math.sin(k * math.pi / 8)) for k in range(16)]
    corners = [(x + (math.copysign(padding, x) if x else 0.0), y + (math.copysign(padding, y) if y else 0.0)) for x, y in corners]
    def to_side(a, b):   # from the middle to the side between two corners (a corner may be nearer than the line)
        t = max(0.0, min(1.0, -(a[0] * (b[0] - a[0]) + a[1] * (b[1] - a[1])) / math.dist(a, b) ** 2))
        return math.hypot(a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]))
    inscribed = min(to_side(a, b) for a, b in zip(corners, corners[1:] + corners[:1]))
    ours, same = layer(radius), layer(inscribed, math.ceil(inflation / m.resolution - 1e-9) * m.resolution + 1e-9)
    theirs = nav2(world, inflation, scaling, radius, padding)[::-1]   # Nav2's rows start at the origin, the map's at the top
    d = ndimage.distance_transform_edt(~wall) * m.resolution
    paper = np.where(wall, 254, np.where(d > inflation + 1e-9, 0, np.where(d <= radius + 1e-9, 253, np.floor(252 * np.exp(-scaling * (d - radius)) + 1e-9))))
    diff = ours.astype(int) - theirs.astype(int)
    print(f'{world} inflation {inflation} scaling {scaling} radius {radius} padding {padding}: {ours.size} squares, {int(((ours > 0) & (ours < 253)).sum())} on the slope')
    print(f'   ours, radius {radius}: against the formula {int((ours != paper).sum())} differ; against Nav2 {int((diff != 0).sum())} differ, ours minus Nav2 from {int(diff.min())} to {int(diff.max())}; '
          f'blocked in one of the two only: {int(((ours >= 253) != (theirs >= 253)).sum())}')
    print(f'   ours with the radius Nav2 works with ({inscribed:.6f} m, a polygon of 16 corners) and its reach in whole squares: {int((same != theirs).sum())} of {ours.size} differ')
    if (diff != 0).any():
        y, x = np.nonzero(diff)
        print('   distance, ours, Nav2:', [(round(float(d[a, b]), 4), int(ours[a, b]), int(theirs[a, b])) for a, b in list({round(float(d[a, b]), 4): (a, b) for a, b in zip(y, x)}.values())[:6]])
rclpy.shutdown()
