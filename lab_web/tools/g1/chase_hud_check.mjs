// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * G1.12: the chase camera never puts COCO under the HUD (Gautham, 2026-10-22).
 *
 * V9: Drive's own HUD (tools/v9/hud.mjs): the map, the label with ROS 2 and Pause, the stick, the main button with View and Map, and STOP.
 *
 * The real game page (Drive in the Depot, chase camera), phone landscape (the
 * Nothing Phone (1) profile, emulated) and desktop (1280 x 720). COCO is moved to 20
 * scripted map poses by the model's own kidnap input; after the camera's springs settle,
 * COCO's outline on the screen must not overlap the rectangle of any HUD element, and must
 * lie on the canvas. V9: the outline is taken from every vertex of its model. The corners of
 * the box round it (GameRenderer.robotScreenRect, still used to see the camera settle) are
 * where COCO is not: from V9's camera, 0.9 m behind, they fall up to 60 px below its wheels.
 *
 *   node tools/g1/chase_hud_check.mjs SITE OUT.json [--shots DIR] [--only phone-landscape,desktop]
 *
 * G1.13: a third profile, the REAL Nothing Phone (1)'s landscape viewport in a Chrome tab as
 * measured over USB (710 x 269 CSS px, DPR 2.9875; docs/v2/g1/data/g113/README.md section 5), and
 * in every profile no two HUD elements may overlap each other (STOP covered the MODEL badge
 * and the minimap the joystick's label at 269 px before the fix).
 *
 * Exit 0 only if every pose passes in every profile. Software rendering (SwiftShader) is
 * fine: this is geometry, not pixels.
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { nothingPhone1 } from '../phone/nothing-phone-1.mjs';
import { launchOptions } from './gpu.mjs';
import { hudGeometry } from '../v9/hud.mjs';
import { begin } from '../v10/begin.mjs';

const [site, out, ...rest] = process.argv.slice(2);
const shots = rest.includes('--shots') ? rest[rest.indexOf('--shots') + 1] : null;
if (shots) mkdirSync(shots, { recursive: true });
const only = rest.includes('--only') ? rest[rest.indexOf('--only') + 1].split(',') : null;

/**
 * Twenty map poses (x, y, heading): open floor, aisles, beside walls and racks, corners (G1.4's
 * paths' starts and more) -- all on free plan-grid cells outside the forklift lanes (y 10-13.5 m),
 * where a forklift could stand at the pose and the result would depend on timing.
 */
const POSES = [
  [30, 0.6, Math.PI], [20, 0.6, 0], [16.2, 2.0, Math.PI * 0.75], [26, 1.2, Math.PI / 2], [28, 0.55, 0],
  [16.5, 17.3, 0], [31, 21.9, Math.PI], [18, 16.4, 0], [15.2, 3, Math.PI], [15.5, 26.5, Math.PI],
  [37.6, 3.6, 0], [37, 23.65, 0], [47.4, 16, Math.PI / 2], [45.5, 1.5, 0], [30, 7, 0],
  [24, 8, Math.PI / 2], [40, 7, Math.PI], [35, 18, Math.PI / 4], [22, 7, -Math.PI / 2], [44, 20, -Math.PI * 0.75],
];

const browser = await chromium.launch(launchOptions());   // G1_GPU (gpu.mjs); software by default, as in CI
const report = { scope: 'G1.12: COCO\'s projected box vs every HUD rectangle, chase camera, 20 poses; G2.2: SIM view\'s HUD (no overlaps, STOP visible, the run goes on)', site, profiles: {}, passed: true };
const REAL_TAB = { viewport: { width: 710, height: 269 }, deviceScaleFactor: 2.9875, isMobile: true, hasTouch: true, userAgent: nothingPhone1(true).userAgent };
// G2.8: the real phone in full screen (Play's own size there: 803 x 361 CSS px, docs/v2/g2/data/g28)
const REAL_FULL = { ...REAL_TAB, viewport: { width: 803, height: 361 } };
for (const [name, ctxOpts] of [['phone-landscape', nothingPhone1(true)], ['desktop', { viewport: { width: 1280, height: 720 } }], ['real-phone-tab-710x269', REAL_TAB], ['real-phone-full-803x361', REAL_FULL]]) {
  if (only && !only.includes(name)) continue;
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => { try { localStorage.setItem('coco.prefs.v1.tutorial', 'true'); } catch { /* none */ } });
  await page.goto(`${site}?view=play&game=free&world=depot&tier=low`);
  await begin(page);
  await page.waitForFunction(() => (window.__cocoGame?.tick?.tick ?? 0) > 3, null, { timeout: 120000 });
  const rows = [];
  for (const [k, [x, y, th]] of POSES.entries()) {
    await page.evaluate(([x, y, th]) => window.__cocoGame.session.send([{ kind: 'kidnap', x, y, theta: th, has_theta: true }]), [x, y, th]);
    await page.waitForFunction(([x, y]) => { const t = window.__cocoGame.tick; const p = t?.truth ?? t?.pose; return p && Math.hypot(p[0] - x, p[1] - y) < 0.05; }, [x, y], { timeout: 30000 }).catch(() => {});
    // the springs settle after the teleport (chase k = 6/s, yaw 4.5/s): wait until COCO's box stops
    // moving (< 1.5 px over two samples 300 ms apart), up to 40 s -- a slow software renderer
    // takes longer frames, and the spring is stepped per frame. V9: a sample counts only when the renderer has
    // drawn 0.15 s of its own time since the last one (Play leaves pictures out while two are unfinished)
    const t0 = Date.now();
    let prev = null, still = 0, drawn = -1;
    while (Date.now() - t0 < 40000) {
      await page.waitForTimeout(300);
      const [b, clock] = await page.evaluate(() => { const g = window.__cocoGame.renderer; return [g.robotScreenRect(), g.clock]; });
      if (clock - drawn < 0.15) continue;
      drawn = clock;
      const moved = !b || !prev ? Infinity : Math.max(Math.abs(b.left - prev.left), Math.abs(b.top - prev.top), Math.abs(b.right - prev.right), Math.abs(b.bottom - prev.bottom));
      still = moved < 1.5 ? still + 1 : 0;
      prev = b;
      if (still >= 2 && Date.now() - t0 > 1500) break;
    }
    const settleMs = Date.now() - t0;
    const r = await page.evaluate(() => {
      const g = window.__cocoGame, { cam: { camera }, body } = g.renderer;
      const canvas = document.querySelector('[data-testid="arena-canvas"]').getBoundingClientRect();
      const box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
      body?.updateWorldMatrix(true, true); camera.updateMatrixWorld();
      const toScreen = camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse), v = camera.position.clone();
      body?.traverse((o) => {
        if (!o.isMesh) return;
        const m = toScreen.clone().multiply(o.matrixWorld), at = o.geometry.getAttribute('position');
        for (let i = 0; i < at.count; i++) {
          v.fromBufferAttribute(at, i).applyMatrix4(m);
          const x = (v.x + 1) / 2 * canvas.width, y = (1 - v.y) / 2 * canvas.height;
          box.left = Math.min(box.left, x); box.right = Math.max(box.right, x); box.top = Math.min(box.top, y); box.bottom = Math.max(box.bottom, y);
        }
      });
      const t = g.tick; const p = t?.truth ?? t?.pose;
      return { box: box.left < box.right && { left: box.left + canvas.left, top: box.top + canvas.top, right: box.right + canvas.left, bottom: box.bottom + canvas.top }, canvas: { left: canvas.left, top: canvas.top, right: canvas.right, bottom: canvas.bottom }, pose: p, cam: g.renderer.cam.mode };
    });
    const { parts: hud, clashes, cut } = await hudGeometry(page);
    const overlaps = r.box ? hud.filter((h) => Math.min(r.box.right, h.right) - Math.max(r.box.left, h.left) > 0 && Math.min(r.box.bottom, h.bottom) - Math.max(r.box.top, h.top) > 0)
      .map((h) => h.name) : ['no box'];
    const onCanvas = !!r.box && r.box.left >= r.canvas.left && r.box.right <= r.canvas.right && r.box.top >= r.canvas.top && r.box.bottom <= r.canvas.bottom;
    const placed = !!r.pose && Math.hypot(r.pose[0] - x, r.pose[1] - y) < 0.05;
    const centreY = r.box ? ((r.box.top + r.box.bottom) / 2 - r.canvas.top) / (r.canvas.bottom - r.canvas.top) : null;
    const ok = overlaps.length === 0 && clashes.length === 0 && cut.length === 0 && onCanvas && placed && r.cam === 'chase';
    if (!ok) report.passed = false;
    rows.push({ k, hud_clashes: clashes, hud_cut_off: cut, want: [x, y, th], settle_ms: settleMs, placed, cam: r.cam, box: r.box && Object.fromEntries(Object.entries(r.box).map(([a, b]) => [a, Math.round(b)])), centre_y_fraction: centreY && Math.round(centreY * 1000) / 1000, on_canvas: onCanvas, overlaps, ok, ...(clashes.length ? { boxes: Object.fromEntries(hud.map((h) => [h.name, [h.left, h.top, h.right, h.bottom].map(Math.round)])) } : {}) });
    if (shots) await page.screenshot({ path: join(shots, `${name}-${String(k + 1).padStart(2, '0')}.png`) });
  }
  // G2.2: what COCO senses (the SIM view, behind Pause): nothing overlaps its caption either, STOP stays visible,
  // and the run keeps going (the model's ticks advance across the switch)
  const before = await page.evaluate(() => window.__cocoGame.tick.tick);
  await page.click('[data-testid="g1-pause"]');
  await page.click('[data-testid="g2-view-sim"]');
  await page.waitForTimeout(2500);
  const g = await hudGeometry(page);
  const sim = { clashes: g.clashes, cut_off: g.cut, shown: g.parts.map((x) => x.name), stop_visible: g.parts.some((x) => x.name === 'STOP'),
    caption: await page.locator('[data-testid="g2-sim-caption"]').isVisible(),
    ...await page.evaluate(() => ({ view: document.querySelector('[data-testid="arena"]')?.getAttribute('data-view'), tick: window.__cocoGame.tick.tick })) };
  sim.kept_ticking = sim.tick > before;
  sim.ok = sim.clashes.length === 0 && sim.cut_off.length === 0 && sim.caption && sim.stop_visible && sim.view === 'sim' && sim.kept_ticking;
  if (!sim.ok) report.passed = false;
  if (shots) await page.screenshot({ path: join(shots, `${name}-sim.png`) });
  report.profiles[name] = { viewport: ctxOpts.viewport, poses: rows.length, failed: rows.filter((x) => !x.ok).length, errors, rows, sim };
  await ctx.close();
}
await browser.close();
writeFileSync(out, JSON.stringify(report, null, 1) + '\n');
for (const [name, v] of Object.entries(report.profiles)) for (const r of v.rows.filter((x) => !x.ok)) console.log(`${name} pose ${r.k + 1} failed: ${JSON.stringify(r)}`);
for (const [name, v] of Object.entries(report.profiles)) if (!v.sim.ok) console.log(`${name} SIM failed: ${JSON.stringify(v.sim)}`);
console.log(JSON.stringify({ passed: report.passed, ...Object.fromEntries(Object.entries(report.profiles).map(([k, v]) => [k, { poses: v.poses, failed: v.failed, errors: v.errors.length, sim: v.sim.ok }])) }));
process.exit(report.passed ? 0 : 1);
