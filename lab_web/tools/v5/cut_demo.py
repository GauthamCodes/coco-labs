# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""Cut the V5 site capture (tools/v5/record_demo.mjs) into a captioned demo and three README GIFs.

    python3 lab_web/tools/v5/cut_demo.py RAW_DIR OUT_DIR

RAW_DIR holds demo_raw.webm and capture.json. The chapters' begin/end times are seconds from the
page's creation, which is when Playwright's recording starts. OUT_DIR receives coco_lab_v5_demo.mp4,
v5-play.gif, v5-concepts.gif, v5-research.gif and cut.json (build, renderer, segments, sizes).
"""
import json
import subprocess
import sys
from pathlib import Path

CAPTIONS = {
    'home': 'Choose where to start',
    'play': 'Drive COCO, then see the SIM view (MODEL)',
    'motion': 'Change a wheel speed and watch the path bend (MODEL)',
    'learn': 'Predict, then check the answer',
    'question': 'Choose a research question',
    'answer': 'Read the computed answer (MODEL)',
}
GIFS = {'v5-play': ['play'], 'v5-concepts': ['motion'], 'v5-research': ['question', 'answer']}


def ffmpeg(*args):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', *map(str, args)], check=True)


def main():
    raw, out = (Path(p).resolve() for p in sys.argv[1:3])
    out.mkdir(parents=True, exist_ok=True)
    capture = json.loads((raw / 'capture.json').read_text())
    if capture['errors']:
        raise ValueError(capture['errors'])
    if 'NVIDIA' not in capture['audit']['renderer']:
        raise ValueError('capture did not render on the laptop GPU: ' + capture['audit']['renderer'])
    parts, records = {}, []
    for name, caption in CAPTIONS.items():
        span = capture['chapters'].get(name)
        if not span:
            raise ValueError('missing chapter ' + name)
        start, end = span['begin'], span['end']
        path = out / f'{name}.mp4'
        # drawtext needs ':' and '\'' escaped; the captions use neither
        vf = ("fps=30,drawtext=text='" + caption + "':x=(w-text_w)/2:y=h-48:fontsize=25:"
              'fontcolor=white:box=1:boxcolor=black@0.72:boxborderw=9')
        ffmpeg('-ss', f'{start:.3f}', '-i', raw / 'demo_raw.webm', '-t', f'{end - start:.3f}',
               '-vf', vf, '-an', '-c:v', 'libx264', '-crf', '25', '-pix_fmt', 'yuv420p', path)
        parts[name] = path
        records.append({'chapter': name, 'caption': caption, 'start': round(start, 3), 'end': round(end, 3)})
    playlist = out / 'parts.txt'
    playlist.write_text(''.join(f"file '{p.name}'\n" for p in parts.values()))
    demo = out / 'coco_lab_v5_demo.mp4'
    ffmpeg('-f', 'concat', '-safe', 0, '-i', playlist, '-c', 'copy', '-movflags', '+faststart', demo)
    gif_filter = ('fps=10,scale=640:-1:flags=lanczos,split[a][b];'
                  '[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=bayer')
    gifs = {}
    for label, clips in GIFS.items():
        playlist.write_text(''.join(f"file '{parts[c].name}'\n" for c in clips))
        target = out / f'{label}.gif'
        ffmpeg('-f', 'concat', '-safe', 0, '-i', playlist, '-vf', gif_filter, target)
        gifs[label] = target.stat().st_size
    for path in parts.values():
        path.unlink()
    playlist.unlink()
    duration = float(subprocess.check_output(
        ['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', demo], text=True))
    result = {'site': capture['site'], 'build': capture['build'], 'renderer': capture['audit']['renderer'],
              'duration_s': round(duration, 2), 'bytes': demo.stat().st_size, 'segments': records, 'gif_bytes': gifs}
    (out / 'cut.json').write_text(json.dumps(result, indent=2) + '\n')
    print(json.dumps(result))


if __name__ == '__main__':
    main()
