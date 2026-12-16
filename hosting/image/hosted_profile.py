# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""V6.1: the HOSTED profile of the coco-ros2 image, applied at build time (Dockerfile.hosted).

    python3 hosted_profile.py COCO_ROOT OVERLAY_SHARE [STEP_S]   # e.g. /opt/coco /opt/coco_ws/install/gazebo_models/share/gazebo_models

STEP_S (V8.2) is the physics step in seconds, default 0.004 (V6). The Codespace passes 0.008: on a 2-core runner
it lifted RTF while driving from 0.79-0.82 to 0.99 with the round gate 20/20 runs, 80/80 legs and the same end
error (docs/v8/V8_STATUS.md).

On a server without a GPU, Gazebo renders sensors in software (Mesa llvmpipe). Measured on one
session (docs/v6/HOSTING.md §Measurement): the RGB-D camera's rendering holds every simulation step
(RTF 0.65-0.71 driving), and with it removed the 2 ms physics step saturates one core (RTF 0.87-0.88
driving). With the camera removed AND a 4 ms step, RTF is 1.00. So the hosted profile makes exactly two
changes, and says so in the level index so the stack's own log does not claim "files identical":

  1. the robot's `rgbd_camera` <sensor> is removed (the camera link and joints stay; the LiDAR, IMU,
     wheels, arm and gripper are unchanged). Play's LIVE view does not use the camera.
  2. every level world's <max_step_size> 0.002 becomes 0.004 (real_time_factor stays 1.0).

The recorded STACK evidence was made with the original image (2 ms, camera on) and is not affected.
Standard library only. Idempotent; fails loudly if an edit does not apply exactly once per file.
"""
import glob
import json
import os
import re
import sys

STEP_FROM, STEP_TO = '<max_step_size>0.002</max_step_size>', '<max_step_size>0.004</max_step_size>'
STEPS = {'0.004', '0.008'}
CAMERA = re.compile(r'\n\s*<sensor name="camera" type="rgbd_camera">.*?</sensor>', re.S)
MARK = 'V6 hosted profile'
NOTE = (f'{MARK}: rgbd camera removed; physics step 4 ms (was 2 ms). Not the files the recorded STACK runs '
        'used: see docs/v6/HOSTING.md.')


def rewrite(path, fn):
    real = os.path.realpath(path)
    with open(real) as f:
        s = f.read()
    t = fn(s)
    if os.path.islink(path):        # a symlink-install overlay: write a real file, never the source
        os.remove(path)
    with open(path, 'w') as f:
        f.write(t)


def edit_world(s):
    if STEP_TO in s and STEP_FROM not in s:
        return s
    if s.count(STEP_FROM) != 1:
        raise SystemExit(f'expected one {STEP_FROM}')
    return s.replace(STEP_FROM, STEP_TO)


def edit_robot(s):
    if MARK in s:
        return s
    t, n = CAMERA.subn(f'\n    <!-- {MARK}: rgbd_camera sensor removed -->', s)
    if n != 1:
        raise SystemExit('expected one rgbd_camera sensor')
    return t


def main(coco_root, overlay_share, step='0.004'):
    global STEP_TO, NOTE
    if step not in STEPS:
        raise SystemExit(f'step must be one of {sorted(STEPS)}')
    STEP_TO = f'<max_step_size>{step}</max_step_size>'
    NOTE = NOTE.replace('physics step 4 ms', f'physics step {round(float(step) * 1000)} ms')
    worlds = sorted(set(glob.glob(os.path.join(coco_root, 'levels', 'world', '*', '**', '*.sdf'), recursive=True)
                        + glob.glob(os.path.join(overlay_share, 'worlds', '*.world'))))
    edited = []
    for w in worlds:
        with open(os.path.realpath(w)) as f:
            if STEP_FROM not in f.read() and STEP_TO not in open(os.path.realpath(w)).read():
                continue
        rewrite(w, edit_world)
        edited.append(os.path.relpath(w, '/'))
    rewrite(os.path.join(overlay_share, 'urdf', 'coco_robo2.xacro'), edit_robot)
    idx = os.path.join(coco_root, 'levels', 'index.json')
    with open(idx) as f:
        d = json.load(f)
    for e in d['levels'].values():
        e['verification']['result'] = NOTE if MARK not in str(e['verification']['result']) else e['verification']['result']
    d['profile'] = 'hosted'
    with open(idx, 'w') as f:
        json.dump(d, f, indent=1, sort_keys=True)
    print(json.dumps({'profile': 'hosted', 'step_s': step, 'worlds_edited': len(edited), 'camera_removed': True}))


if __name__ == '__main__':
    if len(sys.argv) not in (3, 4):
        raise SystemExit(__doc__)
    main(*sys.argv[1:])
