// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: the lesson's pictures (src/lesson/, src/design/SearchRace.tsx).
 *
 * - astar-vs-dijkstra.webp: COCO at the start of the recorded trip, on the 5 cm squares of that recording's costmap. The Drive
 *   screen's own renderer draws COCO and the floor; the squares, the numbers in them and which of them are blue are the
 *   recorded Dijkstra search's own, read from its bundle: every square that costs at most REACH, in the state the search
 *   was in when it had checked them all. Only the camera is placed by hand.
 * - race_astar.webp, race_dijkstra.webp, and the same with _phone: how the two searches end, drawn by the race's own
 *   painter at the size it has on a wide screen and on a phone. The race shows them when its recording does not load.
 *
 *   npx vite --port 5199 --host 127.0.0.1          (once, in lab_web/)
 *   node tools/v9/render_lesson.mjs [http://127.0.0.1:5199/coco-labs/]   -> public/learn/
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { chromium } from 'playwright';

const web = join(dirname(fileURLToPath(import.meta.url)), '../..'), out = join(web, 'public/learn');
const site = process.argv[2] ?? 'http://127.0.0.1:5199/coco-labs/';
/** The picture in CSS pixels, how many pixels it has for each, and the camera: metres in the map's frame, degrees. */
const SHOT = { size: [372, 480], scale: 3, from: [-0.22, -0.72, 0.72], look: 72, up: -40, fov: 50 };
const REACH = 9, PUSH = 0, EXPAND = 1, RELAX = 2;   // coco_lab.trace's kinds

/** The squares with a number when the search has checked every square that costs at most REACH: [row, column, cost, checked]. */
function squares() {
  const dir = join(web, 'public/generated/bundles/lab1c_dijkstra'), bundle = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf-8'));
  const raw = gunzipSync(readFileSync(join(dir, 'arrays.bin.gz'))), types = { u8: Uint8Array, i32: Int32Array, f64: Float64Array };
  const array = (name) => { const a = bundle.arrays.find((x) => x.name === name); return new types[a.dtype](raw.buffer.slice(raw.byteOffset + a.offset, raw.byteOffset + a.offset + a.byte_length)); };
  const [kind, row, col, g] = ['kind', 'row', 'col', 'g'].map((n) => array(`trace.${n}`)), known = new Map();
  for (let i = 0; i < kind.length; i++) {
    if (kind[i] === EXPAND && g[i] > REACH + 1e-9) break;
    if ([PUSH, EXPAND, RELAX].includes(kind[i])) known.set(`${row[i]},${col[i]}`, [row[i], col[i], g[i], kind[i] === EXPAND]);
  }
  return [...known.values()];
}

const browser = await chromium.launch({ args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist', '--enable-gpu'] });
try {
  mkdirSync(out, { recursive: true });
  const page = await browser.newPage({ viewport: { width: 1200, height: 1000 }, deviceScaleFactor: 2 * SHOT.scale });
  await page.goto(site + '?view=about');
  const urls = { 'astar-vs-dijkstra': await page.evaluate(async ({ base, shot, squares }) => {
    const load = (path) => import(/* @vite-ignore */ base + path);
    const [{ GameRenderer }, { describe }, { loadRace }, THREE] = await Promise.all(['src/game/render/GameRenderer.ts', 'src/game/world/describe.ts', 'src/design/search_race.ts', 'node_modules/three/build/three.module.js'].map(load));
    const race = await loadRace(), [w, h] = shot.size, canvas = document.createElement('canvas');
    canvas.style.cssText = `position:fixed;left:0;top:0;width:${w}px;height:${h}px`;
    document.body.append(canvas);
    const spec = await (await fetch(`${base}generated/arena/coco_arena_v1.json`)).json(), r = new GameRenderer(canvas, 'high', 'day'), deg = Math.PI / 180;
    await r.loadWorld(describe(spec), null, spec.robot.radius);
    await r.loadRobot(`${base}assets3d/coco.glb`);
    r.pose = [0, 0, 0];   // where the recorded run began
    // the squares, painted on the floor about the start: a thin line round each, which fades out farther away
    await document.fonts.load('600 34px "Barlow Condensed"');
    const [row, col] = race.start, n = 34, px = 64, sheet = document.createElement('canvas'), g = sheet.getContext('2d'), known = new Map(squares.map((s) => [`${s[0]},${s[1]}`, s]));
    sheet.width = sheet.height = (2 * n + 1) * px;
    g.font = '600 34px "Barlow Condensed"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3;
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
      const x = (j + n) * px, y = (i + n) * px, [, , cost, checked] = known.get(`${row + i},${col + j}`) ?? [];
      if (race.kinds[(row + i) * race.width + col + j] >= 2) continue;
      if (checked) { g.fillStyle = 'rgb(48 96 200 / .72)'; g.fillRect(x, y, px, px); }
      g.strokeStyle = checked ? 'rgb(255 255 255 / .35)' : `rgb(20 25 29 / ${0.42 * Math.min(1, Math.max(0, (1 - Math.hypot(i, j) / n) / 0.65))})`;
      g.strokeRect(x, y, px, px);
      if (cost) { g.fillStyle = checked ? '#FFFFFF' : 'rgb(20 25 29 / .85)'; g.fillText(Number.isInteger(cost) ? String(cost) : cost.toFixed(1), x + px / 2, y + px / 2 + 2); }
    }
    const paint = new THREE.CanvasTexture(sheet), side = (2 * n + 1) * race.resolution;
    paint.colorSpace = THREE.SRGBColorSpace; paint.anisotropy = 16;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(side, side), new THREE.MeshBasicMaterial({ map: paint, transparent: true, depthWrite: false, toneMapped: false }));
    // the recorded map's lower left corner is at (-6.5, -9.5) in the map's frame; its first row is the north one
    floor.position.set(-6.5 + (col + 0.5) * race.resolution, -9.5 + (race.height - row - 0.5) * race.resolution, 0.003);
    floor.renderOrder = 0.4;
    r.scene.add(floor);
    const camera = r.cam.camera, [x, y, z] = shot.from, yaw = shot.look * deg, up = shot.up * deg;
    r.cam.update = () => {
      camera.fov = shot.fov; camera.updateProjectionMatrix(); camera.position.set(x, y, z);
      camera.lookAt(x + Math.cos(up) * Math.cos(yaw), y + Math.cos(up) * Math.sin(yaw), z + Math.sin(up));
    };
    await r.precompile();
    r.frame(1 / 60); r.frame(1 / 60);
    // drawn larger and scaled down, so edges are smooth
    const small = document.createElement('canvas'), s = small.getContext('2d');
    small.width = w * shot.scale; small.height = h * shot.scale; s.imageSmoothingQuality = 'high';
    s.drawImage(canvas, 0, 0, small.width, small.height);
    r.dispose(); canvas.remove();
    return small.toDataURL('image/webp', 0.8);
  }, { base: new URL(site).pathname, shot: SHOT, squares: squares() }) };
  // the race's end, at the size it has on a wide screen and on a phone, in sharper pixels
  for (const [name, w, h, deviceScaleFactor] of [['', 632, 475.3, 2], ['_phone', 200, 239.5, 3]]) {
    const race = await browser.newPage({ viewport: { width: 1000, height: 700 }, deviceScaleFactor });
    await race.goto(site + '?view=about');
    Object.assign(urls, await race.evaluate(async ({ base, name, w, h }) => {
      const { loadRace, SearchPainter } = await import(/* @vite-ignore */ base + 'src/design/search_race.ts');
      await document.fonts.load('500 14px Barlow');
      const race = await loadRace(), ends = {};
      for (const id of ['astar', 'dijkstra']) {
        const c = document.createElement('canvas');
        c.style.cssText = `position:fixed;left:0;top:0;width:${w}px;height:${h}px`;
        document.body.append(c);
        new SearchPainter(c, race, race[id]).show(race[id].checked);
        ends[`race_${id}${name}`] = c.toDataURL('image/webp', 0.82);
        c.remove();
      }
      return ends;
    }, { base: new URL(site).pathname, name, w, h }));
  }
  for (const [name, url] of Object.entries(urls)) {
    const bytes = Buffer.from(url.split(',')[1], 'base64');
    writeFileSync(join(out, `${name}.webp`), bytes);
    console.log(name, bytes.length);
  }
} finally { await browser.close(); }
