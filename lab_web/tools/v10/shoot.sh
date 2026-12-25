#!/bin/bash
# V10, for looking: the path in the three shapes at once, on one sheet.   tools/v10/shoot.sh SITE OUTDIR
here=$(cd "$(dirname "$0")" && pwd); mkdir -p "$2"
for s in wide tall side; do timeout 70 node "$here/path.mjs" "$1" "$2" --shape $s > "$2/$s.log" 2>&1 & done; wait
cat "$2"/{wide,tall,side}.log
"${COCO_PYTHON:-python3}" -I - "$2" <<'P'
import sys
from PIL import Image
d = sys.argv[1] + '/'
def o(n, w): i = Image.open(d + n + '.png').convert('RGB'); return i.resize((w, round(i.height * w / i.width)), Image.LANCZOS)
a = [o('wide-2-live', 950), o('wide-5-driving', 950)]; t = [o('tall-' + x, 380) for x in ('1-picture', '2-live', '3-flight-1', '4-behind', '5-driving')]; s = [o('side-2-live', 950), o('side-5-driving', 950)]
W = Image.new('RGB', (1940, a[0].height + t[0].height + s[0].height + 20), (255, 255, 255)); y = 0
for row, step in ((a, 960), (t, 388), (s, 960)):
    for k, i in enumerate(row): W.paste(i, (k * step, y))
    y += row[0].height + 10
W.save(d + 'all.png'); print(W.size)
P
