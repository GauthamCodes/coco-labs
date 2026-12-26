// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: a picture for the pages, from a large PNG: scaled down to `size`, as AVIF and, for browsers without it, as WebP. AVIF keeps the colour of every
 * pixel (4:4:4); WebP keeps one colour for four, which makes thin coloured lines dull, and needs twice the bytes.
 * Needs Pillow (COCO_PYTHON) and ffmpeg with libaom-av1.
 *
 *   node tools/v10/encode.mjs IN.png OUT(without its ending) W H [crf]     or import { encode }
 */
import { execFile } from 'node:child_process';
import { rmSync, statSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile), PY = 'import sys\nfrom PIL import Image\ni=Image.open(sys.argv[1]).convert("RGB")\nw,h=int(sys.argv[3]),int(sys.argv[4])\ns=max(w/i.width,h/i.height)\nc=((i.width-w/s)/2,(i.height-h/s)/2)\ni=i.resize((w,h),Image.LANCZOS,box=(c[0],c[1],i.width-c[0],i.height-c[1]))\ni.save(sys.argv[2]+".full.png")\ni.save(sys.argv[2]+".webp",quality=72,method=6)';
export async function encode(png, out, [w, h], crf = 32) {
  await run(process.env.COCO_PYTHON ?? 'python3', ['-I', '-c', PY, png, out, String(w), String(h)]);
  await run('ffmpeg', ['-v', 'error', '-y', '-i', `${out}.full.png`, '-frames:v', '1', '-vf', 'scale=out_color_matrix=bt709:out_range=full', '-c:v', 'libaom-av1', '-still-picture', '1', '-crf', String(crf), '-b:v', '0', '-cpu-used', '4', '-row-mt', '1', '-tiles', '2x2', '-pix_fmt', 'yuv444p', '-color_range', 'pc', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'iec61966-2-1', `${out}.avif`]);
  rmSync(`${out}.full.png`);
  return ['avif', 'webp'].map((e) => Math.round(statSync(`${out}.${e}`).size / 1000));
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) { const [png, out, w, h, crf] = process.argv.slice(2); console.log(out, (await encode(png, out, [+w, +h], crf ? +crf : undefined)).join(' and '), 'KB (AVIF, WebP)'); }
