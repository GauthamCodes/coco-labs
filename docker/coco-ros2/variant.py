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
  clock50    (the entrypoint, not here) the Python nodes read /clock at 50 Hz through topic_tools throttle

The recorded STACK evidence was made with the original files and is not affected. Writes LOG_JSON: what changed.
"""
import json
import os
import re
import sys

KNOWN = {'step4', 'step8', 'lidar5', 'navpub', 'novoxel', 'bridgelite', 'clock50'}   # novoxel: the Depot's Nav2 file has no voxel layer (V8.2 run 49729958008)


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
    if 'bridgelite' in variants:
        bridge = os.path.join(share, 'config', 'bridge.yaml')
        edit(bridge, once(r'- ros_topic_name: "/camera/[^"]*"(?:\n(?!- ).*)*\n?', ''), 'camera topics off the bridge', log)
    with open(out, 'w') as f:
        json.dump({'variants': variants, 'changes': log}, f, indent=1)
    print(json.dumps({'variants': variants, 'changes': [c['what'] for c in log]}))


if __name__ == '__main__':
    main()
