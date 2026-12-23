// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: the still pictures of COCO that Home paints before (or instead of) 3D. Drawn by the same code from the same
 * model file (src/design/coco_stage.ts, public/assets3d/coco.glb), so a still and the live view line up.
 *
 *   npx vite --port 5199 --host 127.0.0.1          (once, in lab_web/)
 *   node tools/v9/render_stills.mjs [http://127.0.0.1:5199/coco-labs/]   -> public/home/coco.webp, apart.webp
 */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const out = join(dirname(fileURLToPath(import.meta.url)), '../../public/home');
const site = process.argv[2] ?? 'http://127.0.0.1:5199/coco-labs/';
const browser = await chromium.launch({ args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist', '--enable-gpu'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 1300 }, deviceScaleFactor: 1 });
await page.goto(site + '?view=about');
const shots = await page.evaluate(async (base) => {
  const { CocoStage, POSES } = await import(/* @vite-ignore */ base + 'src/design/coco_stage.ts');
  const { HERO } = await import(/* @vite-ignore */ base + 'src/home/Coco.tsx');
  const { APART } = await import(/* @vite-ignore */ base + 'src/home/TakeApart.tsx');
  const shot = async (w, h, options, explode) => {
    const c = document.createElement('canvas');
    c.style.cssText = `position:fixed;left:0;top:0;width:${w}px;height:${h}px`;
    document.body.append(c);
    const s = new CocoStage(c, { ...options, need: 0.1 });
    await s.load(base + 'assets3d/coco.glb');
    if (explode) s.jumpExplode(explode); else s.draw();
    const url = c.toDataURL('image/webp', 0.86);
    s.dispose(); c.remove();
    return url;
  };
  const { yaw, pitch, dist, lookY } = HERO;
  return {
    coco: await shot(1500, 1000, { yaw, pitch, dist, lookY, pose: POSES.lift }),   // no dimension lines: they come with their numbers, in the live view
    apart: await shot(1440, 1000, { ...APART, pose: POSES.home }, 1),
  };
}, new URL(site).pathname);
for (const [name, url] of Object.entries(shots)) {
  const bytes = Buffer.from(url.split(',')[1], 'base64');
  writeFileSync(join(out, name + '.webp'), bytes);
  console.log(name, bytes.length);
}
await browser.close();
