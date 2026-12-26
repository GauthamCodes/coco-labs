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
 *                                                                      public/learn/CHAPTER{,-s,-tall}.{avif,webp}                        (two-wheels, laser … or all: chapters)
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PLACES, shotsOf } from '../../src/game/places.ts';
import { encode } from './encode.mjs';
import { box, fit } from './fit.mjs';

const here = dirname(fileURLToPath(import.meta.url)), scene = join(here, '../../public/scene'), tmp = mkdtempSync(join(process.env.CLAUDE_JOB_DIR ?? tmpdir(), 'scene-'));
// Home, and every place where a drive begins, from the cameras the live world takes over (src/game/places.ts)
const SPEC = { proving: 'coco_arena_v1.json', rod: 'coco_depot_colours_v1.json' }, SHOTS = {};
for (const of of ['home', ...Object.keys(PLACES).map((p) => `at-${p}`)]) { const { wide, tall } = shotsOf(of), more = { spec: SPEC[of.slice(3)], sceneFile: of === 'home' ? 'at-aisle.json' : `${of}.json` }; SHOTS[of] = { wide: { ...more, ...wide }, tall: { ...more, ...tall } }; }
/** A camera `az` degrees round COCO (0: east of it), `far` from it and `high` (m), turned `aside` so that COCO stands to the right (or, below 0, to the left) of the middle, and `down` (m, over one metre). */
const round = ([x, y], az, far, high, aside, down) => { const a = (az * Math.PI) / 180, v = ((az + 180 + aside) * Math.PI) / 180, from = [x + far * Math.cos(a), y + far * Math.sin(a), high]; return { from, to: [from[0] + Math.cos(v), from[1] + Math.sin(v), high + down] }; };
const recorded = JSON.parse(readFileSync(join(scene, 'recorded.json'), 'utf-8')), [rx, ry, rth] = recorded.pose, back = (rth * 180) / Math.PI + 180;
const RODS = { spec: SPEC.rod, moment: 'rods', bright: 2.3, sensors: false }, ROS = { sceneFile: 'recorded.json', plan: recorded.plan, bright: 1.55 }, ALONE = { sceneFile: 'at-aisle.json', alone: true, sensors: false, bright: 1.7, grid: 0.1, coco: [27.5, 17.3, 0.5], frames: { base_link: 0.17, wheel1: 0.075, wheel2: 0.075, wheel3: 0.075, wheel4: 0.075, m_link2: 0.06, m_link3: 0.06 }, arm: [-0.6, -0.5] };
const LOST = { moment: 'blocked', bare: true, sensors: false, coco: [28.2, 17, Math.PI], actors: [], bright: 1.35 };
const second = JSON.parse(readFileSync(join(here, 'recorded_ros2.json'), 'utf-8')), LIVE = { sceneFile: '../../tools/v10/recorded_ros2.json', plan: second.plan, bright: 1.6 };
/** `far` behind that COCO, `beside` it to the right and `high` (m), turned `left` of its heading (rad), and `down` (m, over one metre). */
const behindIt = (far, beside, high, left, down) => { const [x, y, th] = second.pose, c = Math.cos(th), s = Math.sin(th), from = [x - far * c + beside * s, y - far * s - beside * c, high]; return { from, to: [from[0] + Math.cos(th + left), from[1] + Math.sin(th + left), high + down] }; };
Object.assign(SHOTS, {
  // (its goal lies where the words stand)
  recorded: { wide: { ...ROS, goal: false, ...round([rx, ry], back - 30, 1.33, 0.6, 18.5, -0.1), fov: 54 }, tall: { ...ROS, ...round([rx, ry], back - 26, 1.6, 0.8, -1, -0.72), fov: 68 } },
  // the page of real ROS 2: another moment of those recordings, from behind COCO, where its laser leaves the view free
  ros2: { wide: { ...LIVE, ...behindIt(1.4, 0.1, 0.74, 0.27, -0.155), fov: 54 }, tall: { ...LIVE, ...behindIt(2.05, -0.1, 1.02, -0.08, -0.062), fov: 66 } },
  // an address that leads nowhere: COCO before a pallet that somebody left in its aisle
  nowhere: { wide: { ...LOST, from: [29.5, 17.75, 0.55], to: [27.7, 16.55, 0.27], fov: 46 }, tall: { ...LOST, from: [30.2, 17.45, 1], to: [27.8, 16.95, 0.62], fov: 60 } },
  rods: { wide: { ...RODS, from: [20.3, 5.8, 0.5], to: [21.42, 8.1, -0.12], fov: 48 }, tall: { ...RODS, from: [17.75, 6.8, 0.9], to: [21.42, 7.98, -0.7], fov: 60 } },
  book: { wide: { moment: 'book', bright: 1.3, sensors: false, from: [26.75, 7.2, 1.5], to: [23.7, 9.3, 0.18], fov: 52 }, tall: { moment: 'book', bright: 1.3, sensors: false, from: [24.25, 6.65, 1.6], to: [25.45, 9.75, 0.72], fov: 64 } },
  file: { wide: { ...ALONE, ...round([27.5, 17.3], -32, 0.86, 0.36, -14, -0.3), fov: 42 }, tall: { ...ALONE, ...round([27.5, 17.3], -30, 1.0, 0.44, 0, -0.5), fov: 56 } },
});
const SIZE = { wide: [1920, 1200], tall: [1500, 2000], one: [1800, 1240] }, shots = {};
const only = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && all[i - 1] !== '--gpu');
/** One picture for every screen, cut to the shape the page gives it: the two worlds of the Drive page, from moments of COCO's model (moments.py). `size`: twice the largest it is shown in. */
const ONE = {
  depot: { from: [26.4, 6.72, 0.78], to: [23.9, 10.6, 0.74], fov: 53, bright: 1.5 },
  proving: { spec: SPEC.proving, from: [0.2, 2.28, 0.86], to: [3.9, 1.8, 0.18], fov: 56, bright: 1.15, size: [1300, 1240] },
};
/** The chapters of Learn, by their address (src/lesson/chapters.ts): each its own subject as data in the world. Cut to the shape of its card, so the subject is in the middle. */
const above = { cut: 1.6, ground: true, bright: 1.3 }, near = { bright: 1.3 };
const CHAPTERS = {
  'two-wheels': { moment: 'wheels', ...near, from: [28.2, 17.8, 0.36], to: [28.98, 17.52, 0.03], fov: 50 },
  laser: { moment: 'laser', ...near, sensors: true, from: [26.95, 16.75, 1.9], to: [29.9, 17.3, 0.05], fov: 54 },
  'chicken-and-egg': { moment: 'mapping', ...above, dark: 2, from: [41, -11, 20], to: [29.5, 11.8, 0], fov: 44 },
  'drift-and-kidnap': { moment: 'guesses', ...near, from: [28.75, 16.75, 1.35], to: [26.6, 17.33, 0], fov: 50 },
  'astar-vs-dijkstra': { moment: 'search', ...above, dark: 3, from: [42, -13, 21], to: [27.5, 12.4, 0], fov: 44 },
  'why-paths-keep-distance': { moment: 'cost', ...near, from: [30, 17.05, 1.6], to: [26.4, 17.3, 0], fov: 54 },
  'what-controllers-optimise': { moment: 'follow', ...near, from: [26.05, 8.32, 0.56], to: [25.27, 8.68, 0.045], fov: 42 },
  'replan-or-repair': { moment: 'blocked', ...near, from: [31, 17.15, 1.75], to: [26.9, 17.3, 0.05], fov: 48 },
  'stop-wins': { moment: 'moving', ...near, from: [28, 6.2, 2], to: [27.2014, 6.8018, 1.636], fov: 50 },
  'which-bay-first': { moment: 'bays', ...near, bright: 1.5, from: [25.5, 5.4, 1.9], to: [24.5, 13.4, 0.55], fov: 60 },
  grasping: { moment: 'picking', ...near, from: [24.89, 8.83, 0.135], to: [24.745, 9.045, 0.05], fov: 36 },
  fleet: { moment: 'aisle', ...near, from: [18.4, 16.5, 1.15], to: [20.7, 17.3, 0.05], fov: 46 },
  'read-a-recording': { moment: 'stuck', cut: 0.4, bright: 1.7, from: [7.5, 10.3, 2.2], to: [9.85, 12.6, 0], fov: 46 },
  'topics-and-frames': { sceneFile: 'recorded.json', bright: 1.7, sensors: true, arm: [-0.6, -0.5], frames: { base_link: 0.3, lidar_link: 0.15 }, ...round([rx, ry], (rth * 180) / Math.PI + 43, 1.15, 0.55, 0, -0.3), fov: 46 },
};
const robot = ([x, y]) => box([x - 0.22, y - 0.22, 0], [x + 0.22, y + 0.22, 0.4]), hall = () => fit(box([0, 0, 0], [48, 32, 0]), -8, 44, 46, { x: 1, y: [-0.9, 0.4] });
/** And upright, where a chapter opens on a phone: the whole subject, under the title. `d`: what its moment holds. */
const UPRIGHT = {
  'two-wheels': (d) => fit([...d.data.lines.flatMap((l) => l.at.map(([x, y]) => [x, y, 0])), ...robot(d.pose)], 187, 38, 50, { y: [-0.86, 0.26] }),
  laser: () => ({ from: [26.3, 16.95, 2], to: [29.3, 17.25, 0.35], fov: 74 }),
  'chicken-and-egg': hall,
  'drift-and-kidnap': () => ({ from: [29.4, 16.95, 1.5], to: [27.2, 17.3, 0.35], fov: 66 }),
  'astar-vs-dijkstra': hall,
  'why-paths-keep-distance': () => ({ from: [30.6, 17.2, 1.7], to: [27, 17.25, 0.45], fov: 74 }),
  'what-controllers-optimise': () => ({ from: [26.2, 8.25, 0.85], to: [25.25, 8.7, 0.2], fov: 58 }),
  'replan-or-repair': () => ({ from: [31.7, 17.15, 1.9], to: [27.4, 17.25, 0.5], fov: 64 }),
  // along the lane, from where the forklift is going to
  'stop-wins': (d) => fit([...box([20.2, 10.4, 0], [28.45, 11.6, 0]), ...robot(d.pose), ...box([24, 8.3, 0], [24.4, 8.7, 1.75])], -18, 22, 50, { y: [-0.86, 0.36] }),
  'which-bay-first': (d) => fit([...d.data.boxes.flatMap((b) => box(b.min, b.max)), ...robot(d.pose)], -34, 24, 52, { y: [-0.86, 0.3] }),
  grasping: () => ({ from: [24.945, 8.765, 0.19], to: [24.745, 9.045, 0.065], fov: 52 }),
  fleet: () => ({ from: [18, 16.75, 1.35], to: [20.6, 17.25, 0.25], fov: 62 }),
  'read-a-recording': () => ({ from: [7.2, 9.6, 3.1], to: [9.5, 12.5, 0.45], fov: 60 }),
  'topics-and-frames': () => ({ ...round([rx, ry], (rth * 180) / Math.PI + 43, 1.5, 0.75, 0, -0.33), fov: 60 }),
};
const learn = join(here, '../../public/learn'), chapters = Object.keys(CHAPTERS).filter((of) => !only.length || only.includes(of) || only.includes('chapters'));
const wanted = Object.keys(ONE).filter((of) => !only.length || only.includes(of)), root = join(here, '../../..');
const moments = [...wanted, ...chapters.map((of) => CHAPTERS[of].moment).filter(Boolean), ...new Set(Object.entries(SHOTS).filter(([of, { wide }]) => wide.moment && (!only.length || only.includes(of))).map(([, { wide }]) => wide.moment))];
if (moments.length) execFileSync(process.env.COCO_PYTHON ?? 'python3', ['-P', join(here, 'moments.py'), tmp, ...moments], { stdio: 'inherit', env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1', PYTHONPATH: ['coco_schemas', 'coco_schemas/coco_schemas/gen', 'coco_lab', 'coco_config'].map((d) => join(root, d)).join(':') } });
for (const of of wanted) { const m = join(tmp, `${of}.json`), { size = SIZE.one, ...s } = ONE[of]; SIZE[of] = size; shots[of] = { ...s, scene: m, plan: JSON.parse(readFileSync(m, 'utf-8')).plan, size: size.map((v) => v / 2), scale: 4 }; }
for (const [of, pair] of Object.entries(SHOTS)) for (const [shape, { sceneFile = 'at-aisle.json', moment, arm, ...s }] of Object.entries(pair)) if (!only.length || only.includes(of)) shots[`${of}-${shape}`] = { ...s, scene: moment ? join(tmp, `${moment}.json`) : join(scene, sceneFile), arm: arm && { joint1: arm[0], joint2: arm[1] }, size: SIZE[shape].map((v) => v / 2), scale: 4 };
for (const of of chapters) {
  const { moment, sceneFile, arm, sensors = false, ...s } = CHAPTERS[of], file = moment ? join(tmp, `${moment}.json`) : join(scene, sceneFile), shot = { ...s, sensors, arm: arm && { joint1: arm[0], joint2: arm[1] }, scene: file, size: [960, 600], scale: 4 };
  shots[`learn~${of}`] = shot;
  shots[`learn~${of}-tall`] = { ...shot, ...UPRIGHT[of](JSON.parse(readFileSync(file, 'utf-8'))), size: [450, 750] };
}
writeFileSync(join(tmp, 'shots.json'), JSON.stringify(shots));
try {
  execFileSync('node', [join(here, 'still.mjs'), join(tmp, 'shots.json'), tmp, ...process.argv.slice(2).filter((a) => !only.includes(a))], { stdio: 'inherit' });
  // (a few at a time: every encoder keeps several cores busy)
  const all = Object.keys(shots), one = async () => { for (let name; (name = all.shift()); ) {
    const png = join(tmp, `${name}.png`), chapter = name.startsWith('learn~') && name.slice(6), jobs = chapter && chapter.endsWith('-tall') ? [[join(learn, chapter), [900, 1500]]] : chapter ? [[join(learn, chapter), [1920, 1200]], [join(learn, `${chapter}-s`), [960, 600]]] : [[join(scene, name), SIZE[name] ?? SIZE[name.split('-').at(-1)]]];
    for (const [out, size] of jobs) console.log(out.split('/').slice(-2).join('/'), size.join(' x '), (await encode(png, out, size)).join(' and '), 'KB (AVIF, WebP)');
  } };
  await Promise.all([one(), one(), one()]);
} finally { rmSync(tmp, { recursive: true }); }
