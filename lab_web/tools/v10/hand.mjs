// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: the driving screen on a phone held sideways, looked at and measured: how large COCO is, whether it is whole with floor below it, whether anything lies
 * over it or over the way ahead of it, and whether the pages behind Pause fit without scrolling.
 *
 *   node tools/v10/hand.mjs SITE OUTDIR [--sizes 915,412/710,269] [--gpu nvidia|intel] [--short]      (--short: without waiting for a challenge to end)
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const args = process.argv.slice(2), opt = (n, d) => { const k = args.indexOf(n); return k < 0 ? d : args.splice(k, 2)[1]; }, flag = (n) => { const k = args.indexOf(n); if (k >= 0) args.splice(k, 1); return k >= 0; };
const sizes = opt('--sizes', '915,412/710,269').split('/').map((s) => s.split(',').map(Number)), gpu = opt('--gpu', 'nvidia'), short = flag('--short'), [site, out] = args;
const env = gpu === 'nvidia' ? { ...process.env, __NV_PRIME_RENDER_OFFLOAD: '1', __EGL_VENDOR_LIBRARY_FILENAMES: '/usr/share/glvnd/egl_vendor.d/10_nvidia.json' } : { ...process.env, __EGL_VENDOR_LIBRARY_FILENAMES: '/usr/share/glvnd/egl_vendor.d/50_mesa.json' };
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist', '--enable-gpu'], env });
let bad = 0;
/** COCO as it is drawn, and what lies over it or over the way ahead of it: from its head up to where the floor ends. */
const measure = (page) => page.evaluate(() => {
  const r = window.__cocoGame.renderer, cam = r.cam.camera, V = cam.position.constructor, v = new V(), X = [], Y = [], w = innerWidth, h = innerHeight; r.robot.updateMatrixWorld(true); cam.updateMatrixWorld();
  r.robot.traverse((o) => { if (!o.isMesh || !/^visual/.test(o.name)) return; const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i += 5) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld).project(cam); X.push((v.x + 1) / 2 * w); Y.push((1 - v.y) / 2 * h); } });
  const box = [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)], look = cam.getWorldDirection(new V()).setZ(0).normalize(), far = v.copy(cam.position).addScaledVector(look, 60).setZ(0).project(cam), sky = Math.max(0, (1 - far.y) / 2 * h), way = [box[0], Math.min(sky + 8, box[1]), box[2], box[1]], over = [];
  for (const [n, q] of [['the instruments', '.dr-gauge > *'], ['the stick', '.dr-joy, .dr-joy-hint'], ['STOP', '.dr-stop'], ['the button', '.dr-act'], ['View and Map', '.dr-thumb'], ['the label and Pause', '.dr-corner'], ['a line', '.dr-note, .dr-says p']]) for (const e of document.querySelectorAll(q)) { const b = e.getBoundingClientRect(); if (!b.width) continue; for (const [what, z] of [['COCO', box], ['the way ahead', way]]) if (b.left < z[2] - 1 && b.right > z[0] + 1 && b.top < z[3] - 1 && b.bottom > z[1] + 1) over.push(`${n} over ${what}`); }
  return { wide: Math.round(box[2] - box[0]), below: Math.round(h - box[3]), top: Math.round(box[1]), over: [...new Set(over)] };
});
const scrolls = (page) => page.evaluate(() => { const s = document.querySelector('.dr-sheet'); return s ? s.scrollHeight - s.clientHeight : 0; });
await Promise.all(sizes.map(async ([width, height]) => {
  const size = `${width}x${height}`, page = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, ignoreHTTPSErrors: true })).newPage(), shot = (n) => page.screenshot({ path: join(out, `${size}-${n}.png`) });
  const say = (ok, ...t) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', size, ...t); };
  page.on('pageerror', (e) => say(false, 'page error', String(e).slice(0, 300)));
  await page.addInitScript(() => { Element.prototype.requestFullscreen = () => Promise.resolve(); });
  await page.goto(`${site}?view=play&game=free&world=depot`); const drives = () => page.waitForFunction(() => document.querySelector('main[data-ready=true]') && window.__cocoGame?.renderer.cam.mode === 'chase' && !window.__cocoGame.renderer.cam.flying, null, { timeout: 60000 }); await drives(); await page.waitForTimeout(300);
  let m = await measure(page); say(m.wide >= 0.21 * width && m.below >= 0.055 * height && !m.over.length, `COCO ${m.wide} px wide, ${m.below} px of floor below it`, m.over.join(', ')); await shot('1-driving');
  await page.getByTestId('hud-primary').tap(); await page.waitForTimeout(350); await shot('2-goal-map');
  const plan = page.locator('.dr-plan canvas'), b = await plan.boundingBox(), at = await page.evaluate((b) => { const w = window.__cocoGame.session.world, k = Math.min(b.width / w.width, b.height / w.height); return [(b.width - w.width * k) / 2 + (36.5 - w.origin[0]) / w.resolution * k, (b.height - w.height * k) / 2 + (w.height - (12.4 - w.origin[1]) / w.resolution) * k]; }, b); await plan.tap({ position: { x: at[0], y: at[1] } }); await page.waitForTimeout(500);
  await page.getByTestId('hud-primary').tap(); await page.waitForTimeout(2600); m = await measure(page); say(!m.over.length, 'on its way to a goal, nothing over COCO', m.over.join(', ')); await shot('3-on-its-way');
  await page.getByTestId('g1-pause').tap(); await page.waitForTimeout(250); await shot('4-pause'); let s = await scrolls(page); say(s <= 0, 'Pause fits', s > 0 ? `${s} px too much` : '');
  for (const [n, id] of [['5-challenges', 'v6-challenges-button'], ['6-settings', 'dr-settings'], ['7-help', 'dr-help']]) { await page.getByTestId(id).tap(); await page.waitForTimeout(200); await shot(n); s = await scrolls(page); console.log(s > 0 && n === '5-challenges' ? 'FAIL' : 'ok  ', size, n.slice(2), s > 0 ? `${s} px to scroll` : 'fits'); if (s > 0 && n === '5-challenges') bad++; await page.locator('.dr-sheet header button').first().tap(); await page.waitForTimeout(150); }
  for (const [n, q] of [['8-rod', 'game=fetch_colour&colour=red'], ['9-forklifts', 'game=rush_hour'], ['10-race', 'game=free&world=proving&activity=race'], ['11-proving', 'game=free&world=proving']]) {
    await page.goto(`${site}?view=play&${q}`); await drives(); await page.waitForTimeout(1500); m = await measure(page); say(m.below >= 0.05 * height && !m.over.filter((x) => !/^a line over the way/.test(x)).length, n.replace(/^\d+-/, ''), `COCO ${m.wide} px, ${m.below} below`, m.over.join(', ')); await shot(n);
    if (n === '8-rod' && !short) { await page.getByTestId('hud-primary').tap(); await page.locator('.dr-note[data-wide]').first().waitFor({ timeout: 45000 }).then(() => page.waitForTimeout(400)).catch(() => console.log('     ', size, 'the rod is still on its way')); m = await measure(page); await shot('8-rod-result'); console.log('     ', size, 'result', m.over.join(', ')); }
  }
}));
await browser.close(); console.log(bad ? `${bad} wrong` : 'all fits'); process.exitCode = bad ? 1 : 0;
