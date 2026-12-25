// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: what is left of a drive after the browser lost the graphics chip for a moment (its driver restarted, the laptop slept).
 * Once, on the NVIDIA chip, every texture of the Depot was black. This crashes Chromium's graphics process on purpose while
 * COCO stands in the Depot, waits until the picture is back, and reads every texture that the page painted itself, from the
 * chip and from memory, and the walls of the small map. Before the fix (game/world/textures.ts) all 23 pictures were
 * blank after the crash, all 13 textures in use were black and the map had lost its walls, each time it was tried.
 *
 *   G1_GPU=nvidia|intel node tools/v9/lost_chip_check.mjs SITE [OUT.json] [--shots DIR]
 *
 * It needs a real chip: in software the browser keeps these pictures in memory anyway, and nothing can be lost.
 */
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { assertGpu, launchOptions, renderer } from '../g1/gpu.mjs';

const args = process.argv.slice(2), at = args.indexOf('--shots'), shots = at < 0 ? null : args.splice(at, 2)[1], [site, out] = args;
const browser = await chromium.launch(launchOptions()), root = await browser.newBrowserCDPSession();
const p = await (await browser.newContext({ viewport: { width: 1100, height: 620 }, serviceWorkers: 'block' })).newPage(), errors = [];
p.on('pageerror', (e) => errors.push(String(e)));

/** In the page: how bright each painted texture is, on the chip and in its own canvas, and how much wall the small map shows. */
const read = () => p.evaluate(() => {
  const { renderer: r, scene } = window.__cocoGame.renderer, gl = r.getContext(), painted = new Set();
  scene.traverse((o) => { for (const m of [o.material].flat()) if (m) for (const k of ['map', 'roughnessMap', 'alphaMap']) if (m[k]?.image instanceof HTMLCanvasElement) painted.add(m[k]); });
  const mean = (d) => d.reduce((a, v, i) => a + (i % 4 < 3 ? v : 0), 0) / (d.length * .75), small = Object.assign(document.createElement('canvas'), { width: 8, height: 8 }).getContext('2d', { willReadFrequently: true });
  const frame = gl.createFramebuffer(), chip = [], memory = [];
  for (const t of painted) {
    const { width: w, height: h } = t.image, texture = r.properties.get(t).__webglTexture;
    small.clearRect(0, 0, 8, 8); small.drawImage(t.image, 0, 0, 8, 8); memory.push(Math.round(mean(small.getImageData(0, 0, 8, 8).data)));
    if (!texture || w < 256) continue;   // only what is on the chip, and not the soft shadow, which is black
    const px = new Uint8Array(16 * 16 * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    gl.readPixels(w / 2 - 8 | 0, h / 2 - 8 | 0, 16, 16, gl.RGBA, gl.UNSIGNED_BYTE, px); chip.push(Math.round(mean(px)));
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(frame); r.resetState();
  const map = document.querySelector('[data-testid=minimap] canvas'), copy = Object.assign(document.createElement('canvas'), { width: map.width, height: map.height }).getContext('2d', { willReadFrequently: true });
  copy.drawImage(map, 0, 0); const d = copy.getImageData(0, 0, map.width, map.height).data; let wall = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] > 70 && d[i] < 180 && Math.abs(d[i] - d[i + 2]) < 45) wall++;
  return { chip, memory, wall };
});
const shot = (name) => (shots ? p.screenshot({ path: `${shots}/${name}.png` }) : null);

await p.goto(`${site}?view=play&game=free&world=depot&seed=1`);
await p.locator('[data-testid=g1-play]:not([disabled])').click({ timeout: 90000 }); await p.waitForTimeout(1500);
const chip = await renderer(p); assertGpu(chip);
const before = await read(); await shot('before');
await p.evaluate(() => { window.__lost = 0; document.querySelector('canvas').addEventListener('webglcontextrestored', () => { window.__lost++; }); });
await root.send('Browser.crashGpuProcess').catch(() => { /* it does not answer: it is gone */ });
await p.waitForFunction(() => window.__lost > 0, null, { timeout: 30000 }); await p.waitForTimeout(2500);
const after = await read(); await shot('after'); await browser.close();
const report = { site, chip, before, after, errors, checks: {
  the_chip_was_lost: true, no_black_texture: after.chip.length > 8 && after.chip.every((v) => v > 2),   // one that is out of sight comes back when it is seen again
  pictures_kept: JSON.stringify(after.memory) === JSON.stringify(before.memory), map_keeps_its_walls: before.wall > 200 && after.wall > before.wall * .9, no_page_errors: errors.length === 0 } };
report.pass = Object.values(report.checks).every(Boolean);
if (out) writeFileSync(out, JSON.stringify(report, null, 1) + '\n');
console.log(JSON.stringify(report)); process.exitCode = report.pass ? 0 : 1;
