// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: the pictures that run to the edge of the screen, wide and tall, as the site's own renderer draws them, at twice the size: Home's first scene and every
 * place where a drive begins, each from the camera of the live world that takes its place (src/game/places.ts), with what COCO's model measured there
 * (tools/v10/places.py); a moment of a recorded drive of COCO's real software (public/scene/recorded.json, tools/v10/recorded_moment.py); and COCO alone on a
 * grid of 10 cm with the frames its file gives its parts. Needs the development server (npx vite --port 5199 --host 127.0.0.1).
 *
 *   node tools/v10/scene_pictures.mjs [name …] [--gpu nvidia|intel]   -> public/scene/NAME-{wide,tall}.{avif,webp}      (home, at-aisle, at-proving …, rods, recorded, file)
 *                                                                      public/scene/{depot,proving}.{avif,webp}
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PLACES, shotsOf } from '../../src/game/places.ts';
import { encode } from './encode.mjs';

const here = dirname(fileURLToPath(import.meta.url)), scene = join(here, '../../public/scene'), tmp = mkdtempSync(join(process.env.CLAUDE_JOB_DIR ?? tmpdir(), 'scene-'));
// Home, and every place where a drive begins, from the cameras the live world takes over (src/game/places.ts)
const SPEC = { proving: 'coco_arena_v1.json', rod: 'coco_depot_colours_v1.json' }, SHOTS = {};
for (const of of ['home', ...Object.keys(PLACES).map((p) => `at-${p}`)]) { const { wide, tall } = shotsOf(of), more = { spec: SPEC[of.slice(3)], sceneFile: of === 'home' ? 'at-aisle.json' : `${of}.json` }; SHOTS[of] = { wide: { ...more, ...wide }, tall: { ...more, ...tall } }; }
/** A camera `az` degrees round COCO (0: east of it), `far` from it and `high` (m), turned `aside` so that COCO stands to the right (or, below 0, to the left) of the middle, and `down` (m, over one metre). */
const round = ([x, y], az, far, high, aside, down) => { const a = (az * Math.PI) / 180, v = ((az + 180 + aside) * Math.PI) / 180, from = [x + far * Math.cos(a), y + far * Math.sin(a), high]; return { from, to: [from[0] + Math.cos(v), from[1] + Math.sin(v), high + down] }; };
const recorded = JSON.parse(readFileSync(join(scene, 'recorded.json'), 'utf-8')), [rx, ry, rth] = recorded.pose, back = (rth * 180) / Math.PI + 180;
const RODS = { spec: SPEC.rod, moment: 'rods', bright: 2.3, sensors: false }, ROS = { sceneFile: 'recorded.json', plan: recorded.plan, bright: 1.55 }, ALONE = { sceneFile: 'at-aisle.json', alone: true, sensors: false, bright: 1.7, grid: 0.1, coco: [27.5, 17.3, 0.5], frames: { base_link: 0.17, wheel1: 0.075, wheel2: 0.075, wheel3: 0.075, wheel4: 0.075, m_link2: 0.06, m_link3: 0.06 }, arm: [-0.6, -0.5] };
Object.assign(SHOTS, {
  recorded: { wide: { ...ROS, ...round([rx, ry], back - 30, 1.33, 0.6, 18.5, -0.1), fov: 54 }, tall: { ...ROS, ...round([rx, ry], back - 26, 1.6, 0.8, -1, -0.72), fov: 68 } },
  rods: { wide: { ...RODS, from: [20.3, 5.8, 0.5], to: [21.42, 8.1, -0.12], fov: 48 }, tall: { ...RODS, from: [17.75, 6.8, 0.9], to: [21.42, 7.98, -0.7], fov: 60 } },
  file: { wide: { ...ALONE, ...round([27.5, 17.3], -32, 0.86, 0.36, -14, -0.3), fov: 42 }, tall: { ...ALONE, ...round([27.5, 17.3], -30, 1.0, 0.44, 0, -0.5), fov: 56 } },
});
const SIZE = { wide: [1920, 1200], tall: [1500, 2000], one: [1800, 1240] }, shots = {};
const only = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && all[i - 1] !== '--gpu');
/** One picture for every screen, cut to the shape the page gives it: the two worlds of the Drive page, from moments of COCO's model (moments.py). `size`: twice the largest it is shown in. */
const ONE = {
  depot: { from: [26.4, 6.72, 0.78], to: [23.9, 10.6, 0.74], fov: 53, bright: 1.5 },
  proving: { spec: SPEC.proving, from: [0.2, 2.28, 0.86], to: [3.9, 1.8, 0.18], fov: 56, bright: 1.15, size: [1300, 1240] },
};
const wanted = Object.keys(ONE).filter((of) => !only.length || only.includes(of)), root = join(here, '../../..');
const moments = [...wanted, ...new Set(Object.entries(SHOTS).filter(([of, { wide }]) => wide.moment && (!only.length || only.includes(of))).map(([, { wide }]) => wide.moment))];
if (moments.length) execFileSync(process.env.COCO_PYTHON ?? 'python3', ['-P', join(here, 'moments.py'), tmp, ...moments], { stdio: 'inherit', env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1', PYTHONPATH: ['coco_schemas', 'coco_schemas/coco_schemas/gen', 'coco_lab', 'coco_config'].map((d) => join(root, d)).join(':') } });
for (const of of wanted) { const m = join(tmp, `${of}.json`), { size = SIZE.one, ...s } = ONE[of]; SIZE[of] = size; shots[of] = { ...s, scene: m, plan: JSON.parse(readFileSync(m, 'utf-8')).plan, size: size.map((v) => v / 2), scale: 4 }; }
for (const [of, pair] of Object.entries(SHOTS)) for (const [shape, { sceneFile = 'at-aisle.json', moment, arm, ...s }] of Object.entries(pair)) if (!only.length || only.includes(of)) shots[`${of}-${shape}`] = { ...s, scene: moment ? join(tmp, `${moment}.json`) : join(scene, sceneFile), arm: arm && { joint1: arm[0], joint2: arm[1] }, size: SIZE[shape].map((v) => v / 2), scale: 4 };
writeFileSync(join(tmp, 'shots.json'), JSON.stringify(shots));
try {
  execFileSync('node', [join(here, 'still.mjs'), join(tmp, 'shots.json'), tmp, ...process.argv.slice(2).filter((a) => !only.includes(a))], { stdio: 'inherit' });
  await Promise.all(Object.keys(shots).map(async (name) => { const size = SIZE[name] ?? SIZE[name.split('-').at(-1)]; console.log(name, size.join(' x '), (await encode(join(tmp, `${name}.png`), join(scene, name), size)).join(' and '), 'KB (AVIF, WebP)'); }));
} finally { rmSync(tmp, { recursive: true }); }
