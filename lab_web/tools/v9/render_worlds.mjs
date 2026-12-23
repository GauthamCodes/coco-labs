// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: the pictures of the two worlds, on the page where a visitor chooses one (src/drive/Worlds.tsx). The Drive screen's
 * own renderer draws them ('day' look, high tier) from the World Spec files; only the camera is placed by hand. COCO, the
 * forklift and the person stand where the model could have them: on free floor, and on their own paths.
 *
 *   npx vite --port 5199 --host 127.0.0.1          (once, in lab_web/)
 *   node tools/v9/render_worlds.mjs [http://127.0.0.1:5199/coco-labs/]   -> public/drive/depot.webp, proving.webp
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

/**
 * Metres in the map's frame, angles in degrees. COCO: how far left of the view's middle and how far away it stands, and how far it is turned from facing the camera.
 * The page crops them, on a phone held sideways to 2.5 : 1, and keeps more of the bottom than of the top: what matters lies between 0.29 and 0.89 of the height.
 */
const SHOTS = {
  depot: { spec: 'coco_depot_v1.json', from: [25.6, 5.4, 0.262], look: 115.3, up: 1.45, fov: 43, coco: { left: -16, away: 1.2, turned: -46 },
    actors: { forklift_east_west: [19.2, 11, 180], forklift_north_south: [33.75, 21, 90], walker_aisle_gap: [24.2, 14.3, 90], walker_dock: [40, 14.75, 90] } },
  proving: { spec: 'coco_arena_v1.json', from: [10.48, 1.8, 0.36], look: 176, up: -5, fov: 50, coco: { left: 13.5, away: 1.06, turned: 138 }, actors: {} },
};
const SIZE = [1600, 1000];

const out = join(dirname(fileURLToPath(import.meta.url)), '../../public/drive');
const site = process.argv[2] ?? 'http://127.0.0.1:5199/coco-labs/';
const browser = await chromium.launch({ args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist', '--enable-gpu'] });
try {
  // drawn at twice the size and scaled down, so edges are smooth
  const page = await browser.newPage({ viewport: { width: SIZE[0], height: SIZE[1] }, deviceScaleFactor: 2 });
  await page.goto(site + '?view=about');
  mkdirSync(out, { recursive: true });
  for (const [name, shot] of Object.entries(SHOTS)) {
    const url = await page.evaluate(async ({ base, shot, size: [w, h] }) => {
      const { GameRenderer } = await import(/* @vite-ignore */ base + 'src/game/render/GameRenderer.ts');
      const { describe } = await import(/* @vite-ignore */ base + 'src/game/world/describe.ts');
      const canvas = document.createElement('canvas');
      canvas.style.cssText = `position:fixed;left:0;top:0;width:${w}px;height:${h}px`;
      document.body.append(canvas);
      const spec = await (await fetch(`${base}generated/arena/${shot.spec}`)).json(), r = new GameRenderer(canvas, 'high', 'day'), deg = Math.PI / 180;
      await r.loadWorld(describe(spec), null, spec.robot.radius);
      await r.loadRobot(`${base}assets3d/robot_high.glb`);
      const [x, y, z] = shot.from, { left, away, turned } = shot.coco, side = (shot.look + left) * deg, yaw = shot.look * deg, up = shot.up * deg;
      r.pose = [x + away * Math.cos(side), y + away * Math.sin(side), side + Math.PI + turned * deg];
      r.setActors(Object.entries(shot.actors).map(([id, [ax, ay, a]]) => [id, ax, ay, a * deg]));
      const camera = r.cam.camera;
      r.cam.update = () => {
        camera.fov = shot.fov; camera.updateProjectionMatrix();
        camera.position.set(x, y, z);
        camera.lookAt(x + Math.cos(up) * Math.cos(yaw), y + Math.cos(up) * Math.sin(yaw), z + Math.sin(up));
      };
      await r.precompile();
      const small = document.createElement('canvas'), g = small.getContext('2d');
      small.width = w; small.height = h; g.imageSmoothingQuality = 'high';
      r.frame(1 / 60); r.frame(1 / 60);
      g.drawImage(canvas, 0, 0, w, h);
      r.dispose(); canvas.remove();
      return small.toDataURL('image/webp', 0.86);
    }, { base: new URL(site).pathname, shot, size: SIZE });
    const bytes = Buffer.from(url.split(',')[1], 'base64');
    writeFileSync(join(out, `${name}.webp`), bytes);
    console.log(name, bytes.length);
  }
} finally { await browser.close(); }
