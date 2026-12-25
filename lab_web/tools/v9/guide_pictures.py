#!/usr/bin/env python3
# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""V9: the pictures of the Run real ROS 2 page (lab_web/public/guide/codespace/).

create.webp and terminal.webp are cut out of the two screenshots of our first real Codespace (docs/v7/data/guide/).
The top of GitHub's page is left out because it names the account of the person who took the picture as the one that
pays, and a visitor's page names their own. The mouse pointer is painted over. The link and the control code were
blurred when the pictures were taken. Of the terminal, the page shows the three lines a visitor needs, large enough to
read; what stands behind the code and below it is painted over.

aisle.webp and drive.webp are two screenshots by tools/v9/live_shots.mjs, made smaller:

    python lab_web/tools/v9/guide_pictures.py [DIRECTORY_WITH_AISLE_AND_DRIVE_PNG]
"""
import pathlib
import sys

from PIL import Image

REPO = pathlib.Path(__file__).resolve().parents[3]
FROM = REPO / 'docs/v7/data/guide'
OUT = REPO / 'lab_web/public/guide/codespace'


def save(im, name, quality):
    f = OUT / f'{name}.webp'
    im.convert('RGB').save(f, quality=quality, method=6)
    print(f'{f.relative_to(REPO)}  {im.width} x {im.height}  {f.stat().st_size / 1000:.0f} kB')


def crops():
    form = Image.open(FROM / '1-create.jpg').convert('RGB')
    pointer = (328, 303, 352, 332)
    form.paste(form.getpixel((320, 318)), pointer)
    save(form.crop((9, 180, 660, 478)), 'create', 88)
    said = Image.open(FROM / '2-ready.jpg').convert('RGB')
    for behind in ((489, 652, 1056, 682), (299, 672, 1056, 682)):
        said.paste(said.getpixel((820, 646)), behind)
    save(said.crop((307, 590, 812, 680)), 'terminal', 90)


def live(at):
    aisle = Image.open(at / 'aisle_1.png')   # the first of the four: the longest view down the aisle
    save(aisle.resize((1912, 1195), Image.LANCZOS), 'aisle', 74)
    save(aisle.resize((956, 598), Image.LANCZOS), 'aisle_small', 78)
    save(Image.open(at / 'drive.png').resize((1232, 770), Image.LANCZOS), 'drive', 76)


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    crops()
    if len(sys.argv) > 1:
        live(pathlib.Path(sys.argv[1]))
