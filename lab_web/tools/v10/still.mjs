// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: stills of the world as the site draws it, from any place, with the model's own scan at COCO's place: for judging the look beside the target
 * and for the pictures the pages show first. Needs the development server (npx vite --port 5199 --host 127.0.0.1).
 *
 *   node tools/v10/still.mjs SHOTS.json OUTDIR [name …] [--gpu nvidia|intel] [--site URL]
 *
 * SHOTS.json: { name: { spec, scene: "first_scene.py's file", from: [x, y, z], to: [x, y, z], fov, size: [w, h], scale, tier, sensors, plan, coco: [x, y, th] } }
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { chromium } from 'playwright';

const args = process.argv.slice(2), opt = (n, d) => { const k = args.indexOf(n); return k < 0 ? d : args.splice(k, 2)[1]; };
const gpu = opt('--gpu', 'nvidia'), site = opt('--site', 'http://127.0.0.1:5199/coco-labs/'), [list, out, ...names] = args;
const shots = JSON.parse(readFileSync(list, 'utf-8')), env = gpu === 'nvidia' ? { ...process.env, __NV_PRIME_RENDER_OFFLOAD: '1', __EGL_VENDOR_LIBRARY_FILENAMES: '/usr/share/glvnd/egl_vendor.d/10_nvidia.json' } : { ...process.env, __EGL_VENDOR_LIBRARY_FILENAMES: '/usr/share/glvnd/egl_vendor.d/50_mesa.json' };
const browser = await chromium.launch({ args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist', '--enable-gpu'], env });
mkdirSync(out, { recursive: true });
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(m.type(), m.text().slice(0, 600)); });
  page.on('pageerror', (e) => console.log('page error', String(e).slice(0, 600)));
  await page.goto(site + '?view=about');
  for (const [name, shot] of Object.entries(shots)) {
    if (names.length && !names.includes(name)) continue;
    const scene = shot.scene ? JSON.parse(readFileSync(shot.scene.startsWith('/') ? shot.scene : resolve(dirname(list), shot.scene), 'utf-8')) : null, t = Date.now();
    const draw = async () => page.evaluate(async ({ base, shot, scene }) => {
      const { GameRenderer } = await import(/* @vite-ignore */ base + 'src/game/render/GameRenderer.ts');
      const { describe } = await import(/* @vite-ignore */ base + 'src/game/world/describe.ts');
      const [w, h] = shot.size ?? [1440, 810], canvas = document.createElement('canvas'), scale = shot.scale ?? 1;
      canvas.style.cssText = `position:fixed;left:0;top:0;width:${w}px;height:${h}px;z-index:99`;
      document.body.append(canvas);
      Object.defineProperty(window, 'devicePixelRatio', { value: scale, configurable: true });
      const spec = await (await fetch(`${base}generated/arena/${shot.spec ?? 'coco_depot_v1.json'}`)).json(), r = new GameRenderer(canvas, shot.tier ?? 'high', 'day');
      const t0 = performance.now();
      await r.loadWorld(describe(spec), null, spec.robot.radius);
      const t1 = performance.now();
      await r.loadRobot(`${base}assets3d/coco.glb`);
      r.pose = shot.coco ?? scene?.pose ?? [23, 6, 0];
      const actors = scene?.actors ?? [];
      if (actors.length) r.setActors(shot.actors ?? actors);
      const camera = r.cam.camera;
      r.cam.update = () => { camera.fov = shot.fov; camera.near = 0.05; camera.updateProjectionMatrix(); camera.position.set(...shot.from); camera.up.set(0, 0, 1); camera.lookAt(...shot.to); };
      r.setSensors(shot.sensors ?? true);
      if (shot.arm) r.setArm(shot.arm);
      await r.precompile();
      r.frame(1 / 60);
      if (scene) r.setScan(Float32Array.from(scene.ranges, (v) => v ?? Infinity), scene.lidar, scene.lidar.mount, scene.lidar.range_max, { tf: null, tickPose: scene.pose, v: 0, w: 0, goal: null });
      if (shot.plan) { r.setPlan(shot.plan); r.setGoal(shot.plan[shot.plan.length - 1]); }
      for (let k = 0; k < 14; k++) r.frame(1 / 60);
      const url = canvas.toDataURL('image/png'), info = { world: Math.round(t1 - t0), draws: r.stats.draws, triangles: r.stats.triangles, px: [canvas.width, canvas.height] };
      r.dispose(); canvas.remove();
      return { url, info };
    }, { base: new URL(site).pathname, shot, scene }), { url, info } = await draw().catch(async (e) => { if (!/context was destroyed/.test(String(e))) throw e; await page.waitForTimeout(1500); return draw(); });   // (the server reloads the page after a change)
    writeFileSync(join(out, `${name}.png`), Buffer.from(url.split(',')[1], 'base64'));
    console.log(name, JSON.stringify(info), Date.now() - t, 'ms');
  }
} finally { await browser.close(); }
