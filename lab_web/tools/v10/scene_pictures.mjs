// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: the pictures that run to the edge of the screen, wide and tall, as the site's own renderer draws them, at twice the size. Two are there before the live
 * world: Home's first scene and the place where the free drive of the Depot begins, each from its camera (src/game/stage.ts, SHOTS), with what COCO's model
 * measured there (public/scene/first.json). Two more are Home's: a moment of a recorded drive of COCO's real software (public/scene/recorded.json,
 * tools/v10/recorded_moment.py), and COCO alone on a grid of 10 cm with the frames its file gives its parts. Needs the development server (npx vite --port 5199 --host 127.0.0.1).
 *
 *   node tools/v10/scene_pictures.mjs [name …] [--gpu nvidia|intel]   -> public/scene/{home,drive,ros,file}-{wide,tall}.{avif,webp}      (name: home, drive, ros, file)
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
/** A camera `az` degrees round COCO (0: east of it), `far` from it and `high` (m), turned `aside` so that COCO stands to the right (or, below 0, to the left) of the middle, and `down` (m, over one metre). */
const round = ([x, y], az, far, high, aside, down) => { const a = (az * Math.PI) / 180, v = ((az + 180 + aside) * Math.PI) / 180, from = [x + far * Math.cos(a), y + far * Math.sin(a), high]; return { from, to: [from[0] + Math.cos(v), from[1] + Math.sin(v), high + down] }; };
const recorded = JSON.parse(readFileSync(join(scene, 'recorded.json'), 'utf-8')), [rx, ry, rth] = recorded.pose, back = (rth * 180) / Math.PI + 180;
const ROS = { sceneFile: 'recorded.json', plan: recorded.plan, bright: 1.55 }, ALONE = { sceneFile: 'first.json', alone: true, sensors: false, bright: 1.7, grid: 0.1, coco: [27.5, 17.3, 0.5], frames: { base_link: 0.17, wheel1: 0.075, wheel2: 0.075, wheel3: 0.075, wheel4: 0.075, m_link2: 0.06, m_link3: 0.06 }, arm: [-0.6, -0.5] };
Object.assign(SHOTS, {
  ros: { wide: { ...ROS, ...round([rx, ry], back - 30, 1.33, 0.6, 18.5, -0.1), fov: 54 }, tall: { ...ROS, ...round([rx, ry], back - 26, 1.6, 0.8, -1, -0.72), fov: 68 } },
  file: { wide: { ...ALONE, ...round([27.5, 17.3], -32, 0.86, 0.36, -14, -0.3), fov: 42 }, tall: { ...ALONE, ...round([27.5, 17.3], -30, 1.0, 0.44, 0, -0.5), fov: 56 } },
});
const SIZE = { wide: [1920, 1200], tall: [1500, 2000] }, shots = {};
const only = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && all[i - 1] !== '--gpu');
for (const [of, pair] of Object.entries(SHOTS)) for (const [shape, { sceneFile = 'first.json', arm, ...s }] of Object.entries(pair)) if (!only.length || only.includes(of)) shots[`${of}-${shape}`] = { ...s, scene: join(scene, sceneFile), arm: arm && { joint1: arm[0], joint2: arm[1] }, size: SIZE[shape].map((v) => v / 2), scale: 4 };
writeFileSync(join(tmp, 'shots.json'), JSON.stringify(shots));
try {
  execFileSync('node', [join(here, 'still.mjs'), join(tmp, 'shots.json'), tmp, ...process.argv.slice(2).filter((a) => !only.includes(a))], { stdio: 'inherit' });
  await Promise.all(Object.keys(shots).map(async (name) => { const size = SIZE[name.split('-')[1]]; console.log(name, size.join(' x '), (await encode(join(tmp, `${name}.png`), join(scene, name), size)).join(' and '), 'KB (AVIF, WebP)'); }));
} finally { rmSync(tmp, { recursive: true }); }
