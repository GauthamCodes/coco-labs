#!/usr/bin/env python3
# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""V9: puts one of Gautham's two pictures of VS Code's questions into step 2 of Run real ROS 2.

    python lab_web/tools/v9/vscode_pictures.py trust PICTURE [--crop X,Y,W,H] [--cover X,Y,W,H ...]
    python lab_web/tools/v9/vscode_pictures.py open  PICTURE [--crop X,Y,W,H]  --cover X,Y,W,H ...

`trust` is "Do you trust the authors of the files in this folder?", `open` is "Do you want Code to open the external
website?". All numbers are pixels of the picture as it was sent. What --cover names is painted over in the picture itself,
before anything else, so it is in no file that leaves here. The address in `open` ends in the code that lets one drive:
without a --cover for it the tool stops (--no-code-in-it says that it was looked for and is not there).

The original stays where it is and never goes into the repository. Then LOOK at the written file at full size: no
access code, no e-mail address and no token may be readable. test/v9_ros2.test.tsx holds page, file and list together.
"""
import argparse
import hashlib
import json
import pathlib
import sys

REPO = pathlib.Path(__file__).resolve().parents[3]
OUT, SIZES = 'lab_web/public/guide/codespace', 'lab_web/src/shell/vscode_pictures.json'
MEDIA, WIDEST, INK = 'docs/v10/MEDIA.json', 651, (0x05, 0x08, 0x0C)
ASKS = {'trust': 'Do you trust the authors of the files in this folder?', 'open': 'Do you want Code to open the external website?'}


def box(text):
    x, y, w, h = (int(v) for v in text.split(','))
    if min(x, y) < 0 or min(w, h) < 1:
        raise ValueError(text)
    return x, y, x + w, y + h


def prepare(picture, crop, covers):
    """The picture without its covered places, cut and at most twice as wide as the page shows it; nothing but pixels."""
    from PIL import Image
    im = Image.open(picture).convert('RGB')
    for c in covers:
        if c[2] > im.width or c[3] > im.height:
            raise SystemExit(f'--cover {c} is not inside the picture ({im.width} x {im.height})')
        im.paste(INK, c)
    if crop:
        im = im.crop(crop)
    if im.width > 2 * WIDEST:
        im = im.resize((2 * WIDEST, round(im.height * 2 * WIDEST / im.width)), Image.LANCZOS)
    clean = Image.new('RGB', im.size)   # a new picture: no EXIF, no colour profile, no comments
    clean.paste(im)
    return clean


def put(name, picture, crop, covers, date, repo=REPO):
    im = prepare(picture, crop, covers)
    f = repo / OUT / f'{name}.webp'
    im.save(f, quality=86, method=6)
    sizes = json.loads((repo / SIZES).read_text())
    sizes[name] = {'width': im.width, 'height': im.height}
    (repo / SIZES).write_text(json.dumps({k: sizes[k] for k in ASKS if k in sizes}) + '\n')
    media = json.loads((repo / MEDIA).read_text())
    path = f'{OUT}/{name}.webp'
    hidden = 'What must not be read is painted over in it.' if covers else 'Nothing in it had to be painted over.'
    entry = {'path': path, 'shows': f'VS Code in a codespace of this repository asks: {ASKS[name]} Taken by Gautham Anil, {date}. {hidden} Step 2 of Run real ROS 2.',
             'made_with': 'lab_web/tools/v9/vscode_pictures.py', 'sources': ['lab_web/tools/v9/vscode_pictures.py'], 'evidence': 'SCREEN', 'licence': 'Apache-2.0',
             'sha256': hashlib.sha256(f.read_bytes()).hexdigest()}
    at = [i for i, x in enumerate(media['files']) if x['path'] == path]
    if at:
        media['files'][at[0]] = entry
    else:
        after = max(i for i, x in enumerate(media['files']) if x['path'].startswith(OUT))
        media['files'].insert(after + 1, entry)
    (repo / MEDIA).write_text(json.dumps(media, indent=1, ensure_ascii=False) + '\n')
    return f, im.size


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('name', choices=list(ASKS))
    p.add_argument('picture', type=pathlib.Path)
    p.add_argument('--crop', type=box)
    p.add_argument('--cover', type=box, action='append', default=[])
    p.add_argument('--no-code-in-it', action='store_true')
    p.add_argument('--date', required=True, help='the day it was taken, YYYY-MM-DD')
    a = p.parse_args(argv)
    if a.name == 'open' and not a.cover and not a.no_code_in_it:
        p.error('the address in this picture ends in the access code: cover it (--cover X,Y,W,H), or say --no-code-in-it')
    f, (w, h) = put(a.name, a.picture, a.crop, a.cover, a.date)
    print(f'{f.relative_to(REPO)}  {w} x {h}  {f.stat().st_size / 1000:.0f} kB\nNow look at it at full size: no access code, no e-mail address, no token may be readable.')


if __name__ == '__main__':
    sys.exit(main())
