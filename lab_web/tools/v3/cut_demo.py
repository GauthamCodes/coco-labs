# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""V3 (Part D): cut tools/v3/demo_video.mjs's raw recording into the demo video and the README GIFs.

    python3 tools/v3/cut_demo.py RAW_DIR OUT_DIR

RAW_DIR holds demo_raw.webm and shots.json (with the recorder's marks: when each shot's content was on screen,
after its loading). Loading waits are cut; the experiment's run is sped up and captioned so ("4x"). Nothing is
added that was not on the page. Writes coco_lab_demo.mp4 (H.264, 1280x720, 30 fps), play.gif, workbench.gif,
fleet.gif and cut.json (every segment's source times and speed).
"""
import json
import subprocess
import sys
from pathlib import Path

raw_dir, out_dir = Path(sys.argv[1]), Path(sys.argv[2])
out_dir.mkdir(parents=True, exist_ok=True)
raw = raw_dir / 'demo_raw.webm'
m = json.loads((raw_dir / 'shots.json').read_text())['marks']

WB_FAST_S = 6.0   # the experiment's run, shown in this many seconds
segments = [   # (caption, start, end, speed)
    ('COCO Lab: a ROS 2 robot in your browser', m['title'], m['title'] + 5.0, 1.0),
    ('Play: drive COCO (MODEL)', m['play'] + 0.8, m['sim'], 1.0),
    ('SIM: what COCO computes, drawn the way RViz would', m['sim'], m['sim'] + 6.0, 1.0),
    ('Workbench: an experiment', m['wb_form'], m['wb_run'] + 0.5, 1.0),
]
run = m['wb_done'] - (m['wb_run'] + 0.5)
speed = max(1.0, run / WB_FAST_S)
segments += [
    (f'Workbench: the runs ({speed:.0f}x)', m['wb_run'] + 0.5, m['wb_done'], speed),
    ('Workbench: results with intervals, shareable as a link', m['wb_done'], m['wb_done'] + 4.0, 1.0),
    ('Algorithm Studio: write a planner in Python, watch it think', m['studio'], m['studio_end'], 1.0),
    ('Connect to ROS 2: Nav2 in Gazebo in Docker, LIVE (a simulation)', m['live'], m['live_end'], 1.0),
    ('Fleet: 4 COCOs, each with its TF, footprint and plan (MODEL)', m['fleet'], m['end'], 1.0),
]


def esc(t):
    return t.replace('\\', '\\\\').replace(':', '\\:').replace("'", "’")


parts = []
for k, (cap, a, b, sp) in enumerate(segments):
    part = out_dir / f'part{k}.mp4'
    vf = (f"setpts=(PTS-STARTPTS)/{sp},fps=30,"
          f"drawtext=text='{esc(cap)}':x=(w-text_w)/2:y=h-46:fontsize=24:fontcolor=white:box=1:boxcolor=black@0.6:boxborderw=10")
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{a:.2f}', '-to', f'{b:.2f}', '-i', str(raw), '-vf', vf, '-an',
                    '-c:v', 'libx264', '-preset', 'medium', '-crf', '26', '-pix_fmt', 'yuv420p', str(part)], check=True)
    parts.append(part)
lst = out_dir / 'parts.txt'
lst.write_text(''.join(f"file '{p.name}'\n" for p in parts))
video = out_dir / 'coco_lab_demo.mp4'
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', str(lst), '-c', 'copy',
                '-movflags', '+faststart', str(video)], check=True)


def gif(name, a, b, speed=1.0):
    vf = f'setpts=(PTS-STARTPTS)/{speed},fps=10,scale=640:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=96[p];[s1][p]paletteuse=dither=bayer'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{a:.2f}', '-to', f'{b:.2f}', '-i', str(raw), '-vf', vf,
                    str(out_dir / name)], check=True)


gif('play.gif', m['play'] + 0.8, m['sim'] + 6.0)
gif('workbench.gif', m['wb_run'], m['wb_done'] + 3.0, speed)
gif('fleet.gif', m['fleet'], m['end'])

dur = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(video)],
                           capture_output=True, text=True, check=True).stdout)
for p in parts:
    p.unlink()
lst.unlink()
record = {'video': video.name, 'duration_s': round(dur, 1), 'bytes': video.stat().st_size,
          'segments': [{'caption': c, 'source_from_s': round(a, 2), 'source_to_s': round(b, 2), 'speed': round(s, 2)} for c, a, b, s in segments],
          'gifs': {g: (out_dir / g).stat().st_size for g in ('play.gif', 'workbench.gif', 'fleet.gif')}}
(out_dir / 'cut.json').write_text(json.dumps(record, indent=1) + '\n')
print(json.dumps({k: record[k] for k in ('duration_s', 'bytes', 'gifs')}))
