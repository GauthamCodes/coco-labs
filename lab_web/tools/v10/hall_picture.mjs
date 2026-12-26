// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: the Depot from above with its walls and racks cut open at 1.6 m, by the light of its own lamps, as the site's renderer draws it. Over it the pages paint the
 * squares a search has checked (src/design/search_hall.ts), so with it come two things: where its floor can be seen (hall-floor.webp: white is floor, black what
 * stands on it or hides it), and which place of the floor every point of the picture shows (hall.json). Needs the development server
 * (npx vite --port 5199 --host 127.0.0.1), Pillow (COCO_PYTHON) and ffmpeg.
 *
 *   node tools/v10/hall_picture.mjs [--look OUT.png]     -> public/scene/hall.{avif,webp}, hall-floor.webp, hall.json      (--look: only a small picture, to judge it)
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { encode } from './encode.mjs';

const VIEW = { from: [36, -23, 32], to: [23.7, 11.2, 0], fov: 56, cut: 1.6, size: [1560, 1356], bright: 1.35, dark: 4 };
const args = process.argv.slice(2), look = args.includes('--look') ? args[args.indexOf('--look') + 1] : null, scene = join(dirname(fileURLToPath(import.meta.url)), '../../public/scene');
const site = 'http://127.0.0.1:5199/coco-labs/', first = JSON.parse(readFileSync(join(scene, 'at-aisle.json'), 'utf-8')), start = JSON.parse(readFileSync(join(scene, 'search.json'), 'utf-8')).start_m;
const browser = await chromium.launch({ args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist', '--enable-gpu'], env: { ...process.env, __NV_PRIME_RENDER_OFFLOAD: '1', __EGL_VENDOR_LIBRARY_FILENAMES: '/usr/share/glvnd/egl_vendor.d/10_nvidia.json' } });
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 500)); }); page.on('pageerror', (e) => console.log('page error', String(e).slice(0, 500)));
  await page.goto(site + '?view=about');
  const got = await page.evaluate(async ({ base, V, first, start, small }) => {
    const load = (p) => import(/* @vite-ignore */ base + p), [{ GameRenderer }, { describe }, { LIGHT }, THREE] = await Promise.all(['src/game/render/GameRenderer.ts', 'src/game/world/describe.ts', 'src/game/world/light.ts', 'node_modules/three/build/three.module.js'].map(load));
    const [w, h] = V.size, canvas = document.createElement('canvas'), spec = await (await fetch(`${base}generated/arena/coco_depot_v1.json`)).json(), look = describe(spec);
    canvas.style.cssText = `position:fixed;left:0;top:0;width:${w}px;height:${h}px;z-index:99`; document.body.append(canvas);
    Object.defineProperty(window, 'devicePixelRatio', { value: small ? 1 : 2, configurable: true });
    // cut open: what stands higher ends at the cut, what hangs above it is not there
    look.parts = look.parts.filter((p) => p.min[2] < V.cut && !['ceiling', 'fixture', 'exit'].includes(p.mat) && p.cls !== 'light').map((p) => (p.max[2] > V.cut ? { ...p, max: [p.max[0], p.max[1], V.cut] } : p));
    const r = new GameRenderer(canvas, 'high', 'day');
    await Promise.all([r.loadWorld(look, null, spec.robot.radius), r.loadRobot(`${base}assets3d/coco.glb`)]);
    r.fogDensity = 0; r.pose = [...start, Math.PI]; r.setSensors(false); r.setActors(first.actors);
    const camera = r.cam.camera; camera.near = 1; camera.far = 300;
    r.cam.update = () => { camera.fov = V.fov; camera.aspect = w / h; camera.updateProjectionMatrix(); camera.position.set(...V.from); camera.up.set(0, 0, 1); camera.lookAt(...V.to); };
    // the ground it stands on: a grid of 2 m
    const grid = new THREE.GridHelper(160, 80, 0x24507c, 0x16304c); grid.rotation.x = Math.PI / 2; grid.position.set(24, 16, -0.05); r.scene.add(grid);
    r.scene.traverse((o) => { if (o.name === 'lamps:glow') o.visible = false; });
    LIGHT.uDark.value = LIGHT.uDark.value.clone().multiplyScalar(V.dark);
    await r.precompile(); r.resize(); r.renderer.toneMappingExposure = V.bright;
    for (let k = 0; k < 8; k++) r.frame(1 / 60);
    const picture = canvas.toDataURL('image/png');
    // which place of the floor each point shows: through the four corners of the floor
    camera.updateMatrixWorld();
    const see = ([x, y]) => { const p = new THREE.Vector3(x, y, 0).project(camera); return [(p.x + 1) / 2, (1 - p.y) / 2]; }, corners = [[0, 0], [48, 0], [48, 32], [0, 32]], seen = corners.map(see);
    // where the floor can be seen: it alone is white
    const black = new THREE.MeshBasicMaterial({ color: 0 }), white = new THREE.MeshBasicMaterial({ color: 0xffffff }); black.toneMapped = white.toneMapped = false;
    r.scene.traverse((o) => { if (!o.material) return; if (!o.isMesh || (o.material.transparent && o.name !== 'paint')) { o.visible = false; return; } o.material = o.name === 'floor' || o.name === 'paint' ? white : black; });
    r.scene.background = new THREE.Color(0); r.scene.fog = null; r.renderer.toneMapping = THREE.NoToneMapping; r.renderer.outputColorSpace = THREE.LinearSRGBColorSpace; r.renderer.render(r.scene, camera);
    return { picture, floor: canvas.toDataURL('image/png'), corners, seen };
  }, { base: new URL(site).pathname, V: VIEW, first, start, small: !!look });
  const png = (url) => Buffer.from(url.split(',')[1], 'base64');
  if (look) { writeFileSync(look, png(got.picture)); writeFileSync(look.replace('.png', '-floor.png'), png(got.floor)); console.log(JSON.stringify(got.seen)); process.exit(0); }
  // the way from the picture (u to the right, v down, both 0 to 1) to the floor (m): the projective map through those corners
  const solve = (A, b) => { const n = b.length, M = A.map((row, i) => [...row, b[i]]); for (let c = 0; c < n; c++) { const p = M.reduce((m, row, i) => (i >= c && Math.abs(row[c]) > Math.abs(M[m][c]) ? i : m), c); [M[c], M[p]] = [M[p], M[c]]; for (let i = 0; i < n; i++) if (i !== c) { const f = M[i][c] / M[c][c]; for (let k = c; k <= n; k++) M[i][k] -= f * M[c][k]; } } return M.map((row, i) => row[n] / row[i]); };
  const through = (from, to) => { const A = [], b = []; from.forEach(([u, v], i) => { const [x, y] = to[i]; A.push([u, v, 1, 0, 0, 0, -x * u, -x * v], [0, 0, 0, u, v, 1, -y * u, -y * v]); b.push(x, y); }); return [...solve(A, b), 1].map((q) => +q.toPrecision(9)); };
  writeFileSync(join(scene, 'hall.json'), JSON.stringify({ world: 'coco_depot_v1', cut_m: VIEW.cut, size: VIEW.size, to_floor: through(got.seen, got.corners), from_floor: through(got.corners, got.seen) }) + '\n');
  const tmp = mkdtempSync(join(process.env.CLAUDE_JOB_DIR ?? tmpdir(), 'hall-'));
  writeFileSync(join(tmp, 'p.png'), png(got.picture)); writeFileSync(join(tmp, 'f.png'), png(got.floor));
  console.log('hall', (await encode(join(tmp, 'p.png'), join(scene, 'hall'), VIEW.size, 34)).join(' and '), 'KB (AVIF, WebP)');
  execFileSync(process.env.COCO_PYTHON ?? 'python3', ['-I', '-c', 'import sys\nfrom PIL import Image\nImage.open(sys.argv[1]).convert("L").resize((780,678),Image.BOX).save(sys.argv[2],lossless=True,quality=100,method=6)', join(tmp, 'f.png'), join(scene, 'hall-floor.webp')]);
  console.log('where the floor is', Math.round(statSync(join(scene, 'hall-floor.webp')).size / 1000), 'KB'); rmSync(tmp, { recursive: true });
} finally { await browser.close(); }
