# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""Cut the site capture and make the three README GIFs from the demo segments."""
import json
import subprocess
import sys
from pathlib import Path


def ffmpeg(*args):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', *map(str, args)], check=True)


def concat(paths, target):
    ffmpeg('-f', 'concat', '-safe', 0, '-i', paths, '-c', 'copy', '-movflags',
           '+faststart', target)


def main():
    raw, out = (Path(p).resolve() for p in sys.argv[1:3])
    out.mkdir(parents=True, exist_ok=True)
    shots = json.loads((raw / 'shots.json').read_text())
    if shots['errors']:
        raise ValueError(shots['errors'])
    marks = shots['marks']
    names = {
        'title': 'Choose what you want to do',
        'play': 'Drive COCO in the Depot (MODEL)',
        'sim': 'See the map, laser and cost overlay (MODEL)',
        'question': 'Choose a research question',
        'experiment': 'Run the benchmark in the browser (MODEL)',
        'answer': 'Read what the experiment found',
        'figures': 'See how the results vary across runs',
        'studio': 'Run the A* starter in Algorithm Studio',
        'external': 'See ROS 2 topics from a live test publisher (LIVE)',
        'fleet': 'Follow four robots in the fleet (MODEL)',
    }
    parts = {}
    records = []
    for name, caption in names.items():
        if name not in marks:
            continue
        start, end = marks[name], marks[name + '_end']
        speed = max(1, (end - start) / 6) if name == 'experiment' else 1
        if speed > 1:
            caption += f' ({speed:.1f}× speed)'
        path = out / f'{name}.mp4'
        vf = (f"setpts=(PTS-STARTPTS)/{speed},fps=30,"
              f"drawtext=text='{caption}':x=(w-text_w)/2:y=h-48:fontsize=25:"
              'fontcolor=white:box=1:boxcolor=black@0.72:boxborderw=9')
        ffmpeg('-ss', f'{start:.3f}', '-i', raw / 'demo_raw.webm', '-t', f'{(end-start)/speed:.3f}',
               '-vf', vf, '-an', '-c:v', 'libx264', '-crf', '25', '-pix_fmt', 'yuv420p', path)
        parts[name] = path
        records.append({'shot': name, 'caption': caption, 'start': start, 'end': end, 'speed': speed})
    playlist = out / 'parts.txt'
    playlist.write_text(''.join(f"file '{p.name}'\n" for p in parts.values()))
    demo = out / 'coco_lab_demo.mp4'
    concat(playlist, demo)
    gif_filter = ('fps=10,scale=640:-1:flags=lanczos,split[a][b];'
                  '[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=bayer')
    gifs = {}
    for label, clips in {
        'play': ['play', 'sim'],
        'workbench': ['question', 'answer'],
        'fleet': ['fleet'],
    }.items():
        playlist.write_text(''.join(f"file '{parts[s].name}'\n" for s in clips))
        target = out / f'{label}.gif'
        ffmpeg('-f', 'concat', '-safe', 0, '-i', playlist, '-vf', gif_filter, target)
        gifs[label] = target.stat().st_size
    duration = float(subprocess.check_output(
        ['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', demo],
        text=True))
    result = {'site': shots['site'], 'build': shots['build'],
              'duration_s': round(duration, 2), 'bytes': demo.stat().st_size,
              'segments': records, 'gif_bytes': gifs}
    (out / 'cut.json').write_text(json.dumps(result, indent=2) + '\n')
    print(json.dumps(result))


if __name__ == '__main__':
    main()
