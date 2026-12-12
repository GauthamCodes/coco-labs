# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""V6.1: the HOSTED profile of the coco-ros2 image, applied at build time (Dockerfile.hosted).

    python3 hosted_profile.py COCO_ROOT OVERLAY_SHARE      # e.g. /opt/coco /opt/coco_ws/install/gazebo_models/share/gazebo_models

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


def main(coco_root, overlay_share):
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
    print(json.dumps({'profile': 'hosted', 'worlds_step_4ms': len(edited), 'camera_removed': True}))


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    main(sys.argv[1], sys.argv[2])
