// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: writes docs/v10/MEDIA.json: every picture that ships, and every file of light and of a scene that a picture or the live world is made from, with what it
 * shows, what made it, from what, its evidence class, its licence and its sha256. Pictures of other people's windows (public/guide) are described by hand in the
 * file itself; this keeps their words and renews their sums. test/v9_day_look.test.ts holds the list to the files.
 *
 *   node tools/v10/media.mjs
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { CHAPTERS } from '../../src/lesson/chapters.ts';
import { OPENING } from '../../src/lesson/opening.ts';

const root = new URL('../../../', import.meta.url), list = new URL('docs/v10/MEDIA.json', root), before = JSON.parse(readFileSync(list, 'utf-8')).files;
export const DIRS = ['scene', 'light', 'learn', 'research', 'guide/codespace', 'social'];
const WEB = 'lab_web/', DEPOT = 'worlds/coco_depot_v1.json', ARENA = 'worlds/coco_arena_v1.json', COCO = `${WEB}public/assets3d/coco.glb`, DRAWN = `${WEB}src/game/render/GameRenderer.ts`, SHOTS = `${WEB}tools/v10/scene_pictures.mjs`, MOMENTS = `${WEB}tools/v10/moments.py`;
const PLACE = { aisle: 'in the first aisle of the Depot, before a passing forklift', hall: 'in the open part of the Depot', proving: 'on the Proving Ground, before the ramps', rod: 'in the Depot with the four coloured rods', forklifts: 'in an aisle of the Depot, where "Dodge the forklifts" begins', deliver: 'in the Depot, where a delivery begins' };
const answers = JSON.parse(readFileSync(new URL('lab_web/src/workbench/answer_pictures.json', root), 'utf-8'));
const shape = (s) => (s === 'tall' ? 'for a screen held upright' : 'for a wide screen'), day = 'as the site itself draws it, with the scan COCO\'s model takes there';

/** The first rule that knows a file describes it. */
const RULES = [
  [/^scene\/home-(wide|tall)\./, (m) => [`Home's first scene, ${shape(m[1])}: COCO in the first aisle of the Depot, a forklift passing ahead, ${day}. The live world takes its place.`, SHOTS, [DEPOT, `${WEB}public/scene/at-aisle.json`, DRAWN, COCO], 'MODEL']],
  [/^scene\/at-(\w+)\.json$/, (m) => [`The model's first moment ${PLACE[m[1]]}: where COCO, the forklifts and the people are, and COCO's first scan.`, `${WEB}tools/v10/places.py`, [m[1] === 'proving' ? ARENA : DEPOT, `${WEB}src/game/places.ts`], 'MODEL']],
  [/^scene\/at-(\w+)-(wide|tall)\./, (m) => [`COCO ${PLACE[m[1]]}, ${shape(m[2])}, ${day}. A drive begins with it, and the live world takes its place.`, SHOTS, [`${WEB}public/scene/at-${m[1]}.json`, `${WEB}src/game/places.ts`, DRAWN, COCO], 'MODEL']],
  [/^scene\/(book|rods)-(wide|tall)\./, (m) => [`${m[1] === 'book' ? 'The top of Learn: COCO in the Depot with 400 guesses of its particle filter around it, in the colour of how well each fits' : 'The four coloured rods in their places in the Depot'}, ${shape(m[2])}, from a moment of COCO's model.`, SHOTS, [DEPOT, MOMENTS, DRAWN, COCO], 'MODEL']],
  [/^scene\/(depot|proving)\./, (m) => [`${m[1] === 'depot' ? 'The Depot' : 'The Proving Ground'} on the page where one chooses a world, from a moment of COCO's model.`, SHOTS, [m[1] === 'depot' ? DEPOT : ARENA, MOMENTS, DRAWN, COCO], 'MODEL']],
  [/^scene\/file-(wide|tall)\./, (m) => [`COCO alone on a grid of 10 cm, with the frames that its file gives its parts, ${shape(m[1])}.`, SHOTS, [COCO, DRAWN], 'MODEL']],
  [/^scene\/nowhere-(wide|tall)\./, (m) => [`COCO in an aisle of the Depot before a pallet of cartons, which was put there for the picture, ${shape(m[1])}. For an address that leads nowhere.`, SHOTS, [DEPOT, MOMENTS, DRAWN, COCO], 'MODEL']],
  [/^scene\/hall(-floor)?\./, (m) => [m[1] ? 'Where the floor can be seen in the picture of the cut-open hall: white is floor.' : 'The whole Depot from above with its walls cut open, and how a place on its floor becomes a place in the picture. The two searches are drawn over its floor.', `${WEB}tools/v10/hall_picture.mjs`, [DEPOT, DRAWN], 'MODEL']],
  [/^scene\/search\./, () => ['Two searches across the Depot, by COCO\'s planner: which square A* and Dijkstra checked when, how far each is from the start, and the paths.', `${WEB}tools/v10/search_floor.py`, [DEPOT, 'coco_lab/coco_lab/search.py', 'coco_lab/coco_lab/arena.py'], 'MODEL']],
  [/^scene\/recorded\.json$/, () => ['One moment of a drive that was recorded with COCO\'s ROS 2 software in the Gazebo simulator: where COCO was, its scan and its path.', `${WEB}tools/v10/recorded_moment.py`, [DEPOT], 'STACK']],
  [/^scene\/recorded-(wide|tall)\./, (m) => [`That moment of a recorded drive, drawn by the site, ${shape(m[1])}: COCO's place, scan and path are the recording's.`, SHOTS, [`${WEB}public/scene/recorded.json`, DRAWN, COCO], 'STACK']],
  [/^scene\/ros2-(wide|tall)\./, (m) => [`Another moment of a drive recorded with COCO's ROS 2 software in Gazebo, drawn by the site, ${shape(m[1])}: COCO's place, scan and path are the recording's. The page of real ROS 2.`, SHOTS, [`${WEB}tools/v10/recorded_ros2.json`, DRAWN, COCO], 'STACK']],
  [/^light\/(depot|proving)\./, (m) => [`The light of the ${m[1] === 'depot' ? 'Depot' : 'Proving Ground'}'s lamps, worked out once: on the floor, and in the air for everything that moves.`, `${WEB}tools/v10/bake_light.mjs`, [m[1] === 'depot' ? DEPOT : ARENA, `${WEB}src/game/world/describe.ts`], 'MODEL']],
  [/^light\/coco\./, () => ['How open to the light each point of COCO\'s 3D model is, worked out once.', `${WEB}tools/v10/bake_coco.mjs`, [COCO], 'MODEL']],
  [/^learn\/race_(astar|dijkstra)(_phone)?\./, (m) => [`How the recorded ${m[1] === 'astar' ? 'A*' : 'Dijkstra'} search ends${m[2] ? ', at the size it has on a phone' : ''}: its squares in the colour of what it cost to get there, and its path, on the map COCO's ROS 2 software had made in Gazebo. Chapter 5 shows it when the recording does not load.`, `${WEB}tools/v10/race_stills.mjs`, [`${WEB}tools/v9/build_search_race.mjs`, `${WEB}src/design/search_race.ts`], 'STACK']],
  [/^learn\/([a-z-]+?)(-s|-tall)?\.(?:avif|webp)$/, (m) => { const n = CHAPTERS.findIndex((c) => c.id === m[1]); return [`Chapter ${n + 1}${m[2] === '-s' ? ', small' : m[2] ? ', for a screen held upright' : ''}: ${OPENING[m[1]].alt}`, SHOTS, m[1] === 'topics-and-frames' ? [`${WEB}public/scene/recorded.json`, DRAWN, COCO] : [DEPOT, MOMENTS, `${WEB}tools/v10/data3d.js`, DRAWN, COCO], m[1] === 'topics-and-frames' ? 'STACK' : 'MODEL']; }],
  [/^research\/([a-z-]+)-(a|b)\.webp$/, (m) => { const a = answers[m[1]], i = m[2] === 'a' ? 0 : 1; return [`What the ${i ? 'second' : 'first'} method did on route ${a.scenario + 1} of the question ${m[1]}: COCO's floor from above, drawn from the run whose hash chain begins with ${a.chains[i]}.`, `${WEB}tools/v9/draw_answers.py`, [`docs/v9/data/answers/${m[1]}/spec.json`, `docs/v9/data/answers/${m[1]}/runs.jsonl`, 'coco_lab/coco_lab/experiments.py'], 'MODEL']; }],
  [/^social\/(.+)\.jpg$/, (m) => [`What a shared link to the page "${m[1]}" shows: the page's name on its own picture.`, `${WEB}tools/v10/cards.mjs`, [`${WEB}public_pages.json`, `${WEB}src/design/design.css`], ['recordings', 'the-real-software', 'learn-topics-and-frames', 'compare'].includes(m[1]) ? 'STACK' : 'MODEL']],
];

const files = DIRS.flatMap((dir) => readdirSync(new URL(`lab_web/public/${dir}/`, root)).sort().map((name) => {
  const path = `lab_web/public/${dir}/${name}`, sha256 = createHash('sha256').update(readFileSync(new URL(path, root))).digest('hex');
  for (const [rule, says] of RULES) { const m = `${dir}/${name}`.match(rule); if (m) { const [shows, made_with, sources, evidence] = says(m); return { path, shows, made_with, sources, evidence, licence: 'Apache-2.0', sha256 }; } }
  const old = before.find((f) => f.path === path);
  if (!old) throw new Error(`${path}: say in this file what it shows and what made it`);
  return { ...old, sha256 };
}));
const about = 'Every picture that lab_web/public ships, and every file of light and of a scene that they and the live world are made from. A file made again needs its new sha256 here: node lab_web/tools/v10/media.mjs writes them, and lab_web/test/v9_day_look.test.ts compares them. MODEL: COCO\'s kinematic model, or its 3D model file. STACK: a recording of COCO\'s ROS 2 software in the Gazebo simulator, or that software live. SCREEN: a window of GitHub or VS Code, shown to explain how to use it; the interface belongs to its owner. No physical COCO exists.';
writeFileSync(list, JSON.stringify({ about, files }, null, 1) + '\n');
console.log(files.length, 'files');
