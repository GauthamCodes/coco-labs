# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""
V9: films the pick for film_gazebo.sh, which starts what this needs.

  film_gazebo.py WORK_DIR OUT_DIR

A camera goes into the running world: a model with a camera sensor and nothing else. It takes a picture every 1/15 s of
the simulator's own clock. COCO's script then does the whole pick, and has to succeed. The film begins with the arm on its
way down to the can and ends when it has held the can up for two seconds; between the two nothing is cut, coloured or
repeated. It plays 30 pictures a second: twice as fast as the simulator's clock.

Two things are arranged for the film. They change how long COCO waits, never how it moves. Gazebo runs at half pace: the
laptop keeps up, and while the script waits for Gazebo to say how high the can is, less of the simulator's time goes by.
And the script, which would put the can back at once, is held up (SIGSTOP) from shortly before the arm is at the top.
"""

import math
import os
import signal
import subprocess
import sys
import time

from ament_index_python.packages import get_package_prefix
from gz.msgs10.boolean_pb2 import Boolean
from gz.msgs10.entity_factory_pb2 import EntityFactory
from gz.msgs10.image_pb2 import Image
from gz.msgs10.physics_pb2 import Physics
from gz.msgs10.vector3d_pb2 import Vector3d
from gz.transport13 import Node

COCO = (-2.0, 0.0)  # where it starts (coco_config.robot.SPAWN_XY); it looks along x
# The camera stands behind COCO's right side, as in public/home/coco.webp, and looks down on it through a long lens, so
# that only floor is behind it. Degrees from its nose; degrees down; metres away; metres up; degrees high.
SIDE, DOWN, AWAY, AIM, LENS = 123, 25, 2.15, 0.124, 12.8
WIDTH, HEIGHT = 2048, 1600  # the film is half of this, which makes every edge smooth
RATE, FPS = 15, 30
PACE = 0.5  # of real time
STEP, GRAVITY = 0.002, -9.8  # s, m/s2: the world's own, sent along with the pace. Without gravity in it, nothing falls.
# simulated seconds: from the start of the reach to the first picture; from the start of the lift to when the script is
# held up, and to when it may go on, which is the last picture
FIRST, HOLD, LAST = 1.0, 3.5, 6.0

H264 = ['-c:v', 'libx264', '-preset', 'veryslow', '-crf', '16', '-refs', '4', '-g', '120', '-color_primaries', 'bt709',
        '-color_trc', 'bt709', '-colorspace', 'bt709', '-movflags', '+faststart', '-an']  # as in record_clips.mjs


def camera():
    side, down, lens = map(math.radians, (SIDE, DOWN, LENS))
    x = COCO[0] + AWAY * math.cos(down) * math.cos(side)
    y = COCO[1] - AWAY * math.cos(down) * math.sin(side)
    z = AIM + AWAY * math.sin(down)
    return f'''<sdf version="1.9"><model name="film"><static>true</static><pose>{x} {y} {z} 0 {down} {math.pi - side}</pose>
      <link name="link"><sensor name="film" type="camera"><topic>film</topic><update_rate>{RATE}</update_rate><camera>
        <horizontal_fov>{2 * math.atan(math.tan(lens / 2) * WIDTH / HEIGHT)}</horizontal_fov>
        <image><width>{WIDTH}</width><height>{HEIGHT}</height><format>R8G8B8</format><anti_aliasing>8</anti_aliasing></image>
        <clip><near>0.02</near><far>40</far></clip>
      </camera></sensor></link></model></sdf>'''


def main():
    work, out = sys.argv[1:3]
    uncut = os.path.join(work, 'uncut.mkv')
    ffmpeg = ['ffmpeg', '-y', '-v', 'error']
    film = subprocess.Popen([*ffmpeg, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{WIDTH}x{HEIGHT}', '-r', f'{FPS}', '-i', '-',
                             '-vf', f'scale={WIDTH // 2}:{HEIGHT // 2}:flags=area', '-c:v', 'libx264rgb', '-qp', '0',
                             '-preset', 'ultrafast', uncut], stdin=subprocess.PIPE)
    times = []  # when each picture was taken, on the simulator's clock

    def picture(msg):
        film.stdin.write(msg.data)
        times.append(msg.header.stamp.sec + msg.header.stamp.nsec / 1e9)

    def until(t):
        while times[-1] < t:
            time.sleep(0.01)

    def ask(service, what):
        asked, done = node.request(f'/world/coco_world/{service}', what, type(what), Boolean, 5000)
        if not (asked and done.data):
            sys.exit(f'Gazebo refused: {service}')

    node = Node()
    node.subscribe(Image, '/film', picture)
    ask('create', EntityFactory(sdf=camera()))
    ask('set_physics', Physics(real_time_factor=PACE, max_step_size=STEP, gravity=Vector3d(z=GRAVITY)))
    while not times:
        time.sleep(0.1)

    script = os.path.join(get_package_prefix('coco_moveit_config'), 'lib', 'coco_moveit_config', 'pick_place.py')
    pick = subprocess.Popen([sys.executable, script], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    reach = end = None
    lifted = False
    for line in pick.stdout:
        print(line, end='', flush=True)
        lifted |= 'the grasp is real' in line
        if "Arm -> 'hover'" in line and reach is None:
            reach = times[-1]
        if "Arm -> 'lift'" in line:
            lift = times[-1]
            until(lift + HOLD)
            pick.send_signal(signal.SIGSTOP)
            end = lift + LAST
            until(end)
            pick.send_signal(signal.SIGCONT)
    if pick.wait() or not lifted or end is None:
        sys.exit('The pick failed: no film.')
    node.unsubscribe('/film')
    time.sleep(0.5)
    film.stdin.close()
    film.wait()

    first = next(i for i, t in enumerate(times) if t >= reach + FIRST)
    last = next(i for i, t in enumerate(times) if t >= end)
    if any(abs(b - a - 1 / RATE) > 0.1 / RATE for a, b in zip(times[first:last], times[first + 1:last])):
        sys.exit('A picture is missing or came twice: no film.')
    cut = f'trim=start_frame={first}:end_frame={last},setpts=PTS-STARTPTS'
    mp4, webp = os.path.join(out, 'gazebo.mp4'), os.path.join(out, 'gazebo.webp')
    subprocess.run([*ffmpeg, '-i', uncut, '-vf', f'{cut},scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', *H264, mp4], check=True)
    subprocess.run([*ffmpeg, '-i', uncut, '-vf', cut, '-frames:v', '1', '-c:v', 'libwebp', '-quality', '90', webp], check=True)
    print(f'{last - first} pictures: {(last - first) / FPS:.2f} s of film, {(last - first) / RATE:.2f} s of the simulation, '
          f'{os.path.getsize(mp4)} and {os.path.getsize(webp)} bytes')


if __name__ == '__main__':
    main()
