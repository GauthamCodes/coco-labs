// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: the pictures that are there before the live world: Home's first scene and the place where the free drive of the Depot begins, wide and tall. The
 * site's own renderer draws them, at twice the size, from the camera of each (src/game/stage.ts, SHOTS), with what COCO's model measured there
 * (public/scene/first.json). Needs the development server (npx vite --port 5199 --host 127.0.0.1).
 *
 *   node tools/v10/scene_pictures.mjs [--gpu nvidia|intel]   -> public/scene/{home,drive}-{wide,tall}.{avif,webp}
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { encode } from './encode.mjs';

const here = dirname(fileURLToPath(import.meta.url)), scene = join(here, '../../public/scene'), tmp = mkdtempSync(join(process.env.CLAUDE_JOB_DIR ?? tmpdir(), 'scene-'));
// the cameras, read from the source: Node cannot run that module (it imports three.js for a browser)
const text = readFileSync(join(here, '../../src/game/stage.ts'), 'utf-8'), from = text.indexOf('{', text.indexOf('export const SHOTS')+ 'export const SHOTS: Record<\'home\' | \'drive\', { wide: Shot; tall: Shot }>'.length), UP = JSON.parse(/const UP = (\[[^\]]+\])/.exec(text)[1]), SHOTS = new Function('UP', `return ${text.slice(from, text.indexOf('};', from) + 1)}`)(UP);
const SIZE = { wide: [1920, 1200], tall: [1500, 2000] }, shots = {};
for (const [of, pair] of Object.entries(SHOTS)) for (const [shape, s] of Object.entries(pair)) shots[`${of}-${shape}`] = { scene: join(scene, 'first.json'), from: s.from, to: s.to, fov: s.fov, arm: s.arm && { joint1: s.arm[0], joint2: s.arm[1] }, size: SIZE[shape].map((v) => v / 2), scale: 4 };
writeFileSync(join(tmp, 'shots.json'), JSON.stringify(shots));
try {
  execFileSync('node', [join(here, 'still.mjs'), join(tmp, 'shots.json'), tmp, ...process.argv.slice(2)], { stdio: 'inherit' });
  await Promise.all(Object.keys(shots).map(async (name) => { const size = SIZE[name.split('-')[1]]; console.log(name, size.join(' x '), (await encode(join(tmp, `${name}.png`), join(scene, name), size)).join(' and '), 'KB (AVIF, WebP)'); }));
} finally { rmSync(tmp, { recursive: true }); }
