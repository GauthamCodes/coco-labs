# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""V8.2: candidate changes to make COCO's stack lighter on 2 cores, applied at container start so each can be
measured alone (codespace-check: the profile while driving, and the container round gate) before any is kept.

    python3 variant.py VARIANTS WORLD_SDF NAV2_PARAMS GZ_MODELS_SHARE LOG_JSON

VARIANTS is a comma-separated list (empty = nothing changes). Each knob is an exact edit that must apply, or
this exits non-zero and the container stops (a variant that silently did nothing would be measured as if it had):

  step4      physics step 8 ms -> 4 ms (the Codespace devcontainer ships 8 ms since V8.2; for comparisons)
  step8      physics step 4 ms -> 8 ms (the world's <max_step_size>; real_time_factor stays 1.0)
  lidar5     the LiDAR's update rate 10 Hz -> 5 Hz (samples and range unchanged)
  navpub     Nav2 costmaps PUBLISHED less often (global 5 -> 1 Hz, local 2 -> 1 Hz); their UPDATE rates, which
             decide planning, are unchanged: only what goes to RViz/the bridge changes
  novoxel    drop the voxel layer from both costmaps (it reads the same 2D /scan as the obstacle layer)
  bridgelite drop the camera topics from ros_gz_bridge (the Codespace image has no camera sensor)
  rates      (V8 close, 1) LiDAR 10 -> 5 Hz; costmap UPDATE local 5 -> 2 Hz, global 5 -> 1 Hz; PUBLISH both -> 1 Hz
  costrates  (V8 close, 2026-12-22) rates without the LiDAR change: the costmap rates only. At 5 Hz every scan is
             0.2 s apart, the collision monitor's scan source_timeout, so scans arrived 0.224-0.304 s old and the
             monitor stopped the robot ~120 times a run (Nav2's leg-3 aborts); the 0.2 s guard is kept, the LiDAR
             goes back to 10 Hz. lidar5 on top reproduces the old rates exactly (for before/after measurements;
             on an image that bakes lidar8, use lidar10,lidar5)
  lidar8     (V9 trial, 2026-12-22) LiDAR 10 -> 8 Hz with the collision monitor's scan source_timeout 0.2 -> 0.25 s:
             scans 0.125 s apart, so two fit inside the limit, as at 10 Hz and 0.2 s. Its general 5.0 s stays
  lidar10    undoes lidar8 on an image that bakes it (the other arm of its measurement): 10 Hz and 0.2 s
  navlite    (V8 close, 2) Nav2 servers COCO Lab never uses not started: smoother, route, waypoint follower, docking
             (nav2_bringup's navigation_launch.py: the lifecycle list and their composable nodes)
  bridgelite2 (V8 close, 3) ros_gz_bridge without the camera topics (no camera sensor) and the four fetch targets'
             magnet topics (those models are not in the Depot); pick_target's stay
  pylite     (V8 close, 4) the two Python relays become topic_tools relay (C++), same topic names: odom_relay
             (the entrypoint) and cmd_vel_relay (nav.launch.py; the arbiter re-stamps every command, so the
             Python relay's re-stamp is redundant behind it)
  clock50    (the entrypoint, not here) the Python nodes read /clock at 50 Hz through topic_tools throttle

The recorded STACK evidence was made with the original files and is not affected. Writes LOG_JSON: what changed.
"""
import json
import os
import re
import sys

KNOWN = {'rates', 'costrates', 'lidar8', 'lidar10', 'navlite', 'bridgelite2', 'pylite', 'step4', 'step8', 'lidar5', 'navpub', 'novoxel', 'bridgelite', 'clock50'}   # novoxel: the Depot's Nav2 file has no voxel layer (V8.2 run 49729958008)


def edit(path, fn, what, log):
    real = os.path.realpath(path)
    with open(real) as f:
        s = f.read()
    t = fn(s)
    if t == s:
        sys.exit(f'variant: {what} changed nothing in {path}')
    if os.path.islink(path):
        os.remove(path)
    with open(path, 'w') as f:
        f.write(t)
    log.append({'what': what, 'file': path})


def once(pattern, repl, flags=0):
    def fn(s):
        t, n = re.subn(pattern, repl, s, flags=flags)
        if n == 0:
            sys.exit(f'variant: pattern not found: {pattern}')
        return t
    return fn


def exactly_once(pattern, repl, flags=0):
    """Like once(), but refuses a file where the pattern matches more than one place."""
    def fn(s):
        t, n = re.subn(pattern, repl, s, flags=flags)
        if n != 1:
            sys.exit(f'variant: expected one match, found {n}: {pattern}')
        return t
    return fn


def lidar_rate(share, params, hz, limit, log):
    """The LiDAR's rate and the collision monitor's scan limit together: (from, to) for each. A slower LiDAR under
    an unchanged limit is what made the monitor stop the robot (see costrates), so neither is changed alone."""
    xacro = os.path.join(share, 'urdf', 'coco_robo2.xacro')
    edit(xacro, exactly_once(r'(<sensor name="lidar" type="gpu_lidar">(?:(?!</sensor>).)*?<update_rate>)'
                             + hz[0] + r'(</update_rate>)', r'\g<1>' + hz[1] + r'\2', re.S),
         f'LiDAR {hz[0]} Hz -> {hz[1]} Hz', log)
    edit(params, exactly_once(r'(\bsource_timeout:\s*)' + re.escape(limit[0]) + r'(?=\s)', r'\g<1>' + limit[1]),
         f'collision monitor scan source_timeout {limit[0]} s -> {limit[1]} s', log)


def costmap_set(which, key, value):
    """One key inside local_costmap or global_costmap's ros__parameters."""
    return once(r'(' + which + r':\s*\n\s*ros__parameters:(?:(?!\n\S).)*?' + key + r':\s*)[0-9.]+', r'\g<1>' + value, re.S)


def drop_call(text, start_word, name):
    """Remove every `Node(`/`ComposableNode(` call (start_word) whose arguments say name='<name>'."""
    out, n, i = text, 0, 0
    while True:
        k = out.find(f"name='{name}'", i)
        if k < 0:
            break
        a = out.rfind(start_word + '(', 0, k)
        if a < 0:
            i = k + 1
            continue
        depth, j = 0, a + len(start_word)
        while j < len(out):
            depth += out[j] == '('
            depth -= out[j] == ')'
            j += 1
            if depth == 0:
                break
        while j < len(out) and out[j] in ', ':
            j += 1
        if j < len(out) and out[j] == '\n':
            j += 1
        line0 = out.rfind('\n', 0, a) + 1
        out = out[:line0] + out[j:]
        n += 1
        i = line0
    return out, n


def main():
    variants = [v for v in sys.argv[1].split(',') if v.strip()]
    world, params, share, out = sys.argv[2:6]
    bad = set(variants) - KNOWN
    if bad:
        sys.exit(f'variant: unknown {sorted(bad)}; known {sorted(KNOWN)}')
    log = []
    if 'step4' in variants:
        edit(world, once(r'<max_step_size>0\.008</max_step_size>', '<max_step_size>0.004</max_step_size>'),
             'physics step 8 ms -> 4 ms', log)
    if 'step8' in variants:
        edit(world, once(r'<max_step_size>0\.004</max_step_size>', '<max_step_size>0.008</max_step_size>'),
             'physics step 4 ms -> 8 ms', log)
    if 'lidar8' in variants and 'lidar10' in variants:
        sys.exit('variant: lidar10 undoes lidar8; use one of them')
    if 'lidar8' in variants:
        lidar_rate(share, params, ('10', '8'), ('0.2', '0.25'), log)
    if 'lidar10' in variants:
        lidar_rate(share, params, ('8', '10'), ('0.25', '0.2'), log)
    if 'lidar5' in variants:
        xacro = os.path.join(share, 'urdf', 'coco_robo2.xacro')
        edit(xacro, once(r'(<sensor name="lidar" type="gpu_lidar">.*?<update_rate>)10(</update_rate>)', r'\g<1>5\2', re.S),
             'LiDAR 10 Hz -> 5 Hz', log)
    if 'navpub' in variants or 'novoxel' in variants:
        def nav(s):
            t = s
            if 'navpub' in variants:
                t = once(r'(global_costmap:\s*\n\s*ros__parameters:(?:(?!\n\S).)*?publish_frequency:\s*)[0-9.]+',
                         r'\g<1>1.0', re.S)(t)
                t = once(r'(local_costmap:\s*\n\s*ros__parameters:(?:(?!\n\S).)*?publish_frequency:\s*)[0-9.]+',
                         r'\g<1>1.0', re.S)(t)
            if 'novoxel' in variants:
                t, n = re.subn(r'(plugins:\s*\[[^\]]*?),\s*"voxel_layer"', r'\1', t)
                if n != 2:
                    sys.exit(f'variant: novoxel expected 2 costmaps with a voxel layer, found {n}')
            return t
        edit(params, nav, ' + '.join(v for v in ('navpub', 'novoxel') if v in variants), log)
    if 'rates' in variants and 'costrates' in variants:
        sys.exit('variant: rates already contains costrates')
    if 'rates' in variants:
        xacro = os.path.join(share, 'urdf', 'coco_robo2.xacro')
        edit(xacro, once(r'(<sensor name="lidar" type="gpu_lidar">.*?<update_rate>)10(</update_rate>)', r'\g<1>5\2', re.S),
             'LiDAR 10 Hz -> 5 Hz', log)
    if 'rates' in variants or 'costrates' in variants:
        def rates(t):
            t = costmap_set('local_costmap', 'update_frequency', '2.0')(t)
            t = costmap_set('global_costmap', 'update_frequency', '1.0')(t)
            t = costmap_set('local_costmap', 'publish_frequency', '1.0')(t)
            return costmap_set('global_costmap', 'publish_frequency', '1.0')(t)
        edit(params, rates, 'costmaps: update local 2 Hz, global 1 Hz; publish 1 Hz', log)
    if 'navlite' in variants:
        launch = os.environ.get('COCO_NAV2_LAUNCH', '/opt/ros/jazzy/share/nav2_bringup/launch/navigation_launch.py')

        def lite(t):
            gone = []
            for name in ('smoother_server', 'route_server', 'waypoint_follower', 'docking_server'):
                t2, n_list = re.subn(r"\n\s*'" + name + r"',", '', t)
                t2, n_comp = drop_call(t2, 'ComposableNode', name)
                t2, n_node = drop_call(t2, 'Node', name)
                if n_list:
                    gone.append(f'{name} (list {n_list}, composable {n_comp}, node {n_node})')
                t = t2
            if len(gone) < 3:
                sys.exit(f'variant: navlite removed only {gone}')
            print('navlite:', '; '.join(gone))
            return t
        edit(launch, lite, 'Nav2: smoother, route, waypoint follower, docking not started', log)
    if 'bridgelite2' in variants:
        bridge = os.path.join(share, 'config', 'bridge.yaml')

        def lite2(t):
            t2, n = re.subn(r'- ros_topic_name: "/(?:camera/[^"]*|magnet/target_[a-z]+/[a-z]+)"(?:\n(?!- ).*)*\n?', '', t)
            if n != 16:
                sys.exit(f'variant: bridgelite2 expected 16 entries (4 camera + 12 magnet), removed {n}')
            return t2
        edit(bridge, lite2, '16 unused topics off the bridge (camera, the fetch targets\' magnets)', log)
    if 'pylite' in variants:
        nav = os.path.join(share, 'launch', 'nav.launch.py')
        edit(nav, once(r"package='custom_teleop',\s*executable='cmd_vel_relay',\s*name='cmd_vel_relay',\s*output='screen',\s*"
                       r"parameters=\[\{'use_sim_time': use_sim_time,\s*'output_topic': relay_output\}\],",
                       "package='topic_tools', executable='relay', name='cmd_vel_relay', output='screen',\n"
                       "            arguments=['/cmd_vel', relay_output], parameters=[{'use_sim_time': use_sim_time}],"),
             'cmd_vel_relay: topic_tools relay (C++)', log)
    if 'bridgelite' in variants:
        bridge = os.path.join(share, 'config', 'bridge.yaml')
        edit(bridge, once(r'- ros_topic_name: "/camera/[^"]*"(?:\n(?!- ).*)*\n?', ''), 'camera topics off the bridge', log)
    with open(out, 'w') as f:
        json.dump({'variants': variants, 'changes': log}, f, indent=1)
    print(json.dumps({'variants': variants, 'changes': [c['what'] for c in log]}))


if __name__ == '__main__':
    main()
