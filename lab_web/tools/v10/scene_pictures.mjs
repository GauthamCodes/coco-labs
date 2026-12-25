// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: the pictures that are there before the live world: Home's first scene and the place where the free drive of the Depot begins, wide and tall. The
 * site's own renderer draws them, at twice the size, from the camera of each (src/game/stage.ts, SHOTS), with what COCO's model measured there
 * (public/scene/first.json). Needs the development server (npx vite --port 5199 --host 127.0.0.1).
 *
 *   node tools/v10/scene_pictures.mjs [--gpu nvidia|intel]   -> public/scene/{home,drive}-{wide,tall}.webp
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)), scene = join(here, '../../public/scene'), tmp = mkdtempSync(join(process.env.CLAUDE_JOB_DIR ?? tmpdir(), 'scene-'));
// the cameras, read from the source: Node cannot run that module (it imports three.js for a browser)
const text = readFileSync(join(here, '../../src/game/stage.ts'), 'utf-8'), from = text.indexOf('{', text.indexOf('export const SHOTS')+ 'export const SHOTS: Record<\'home\' | \'drive\', { wide: Shot; tall: Shot }>'.length), SHOTS = new Function(`return ${text.slice(from, text.indexOf('};', from) + 1)}`)();
const SIZE = { wide: [1920, 1200], tall: [960, 2000] }, shots = {};
for (const [of, pair] of Object.entries(SHOTS)) for (const [shape, s] of Object.entries(pair)) shots[`${of}-${shape}`] = { scene: join(scene, 'first.json'), from: s.from, to: s.to, fov: s.fov, size: SIZE[shape].map((v) => v / 2), scale: 4 };
writeFileSync(join(tmp, 'shots.json'), JSON.stringify(shots));
try {
  execFileSync('node', [join(here, 'still.mjs'), join(tmp, 'shots.json'), tmp, ...process.argv.slice(2)], { stdio: 'inherit' });
  for (const name of Object.keys(shots)) {
    const [w, h] = SIZE[name.split('-')[1]];
    execFileSync(process.env.COCO_PYTHON ?? 'python3', ['-I', '-c', 'import sys\nfrom PIL import Image\nImage.open(sys.argv[1]).convert("RGB").resize((int(sys.argv[3]),int(sys.argv[4])),Image.LANCZOS).save(sys.argv[2],quality=74,method=6)', join(tmp, `${name}.png`), join(scene, `${name}.webp`), String(w), String(h)]);
    console.log(name, `${w} x ${h}`, Math.round(statSync(join(scene, `${name}.webp`)).size / 1000), 'KB');
  }
} finally { rmSync(tmp, { recursive: true }); }
