// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * QA 2026-12-12: Play driving COCO's REAL ROS 2 stack (coco-ros2: Gazebo, Nav2, the arbiter, the coco.v1 gateway),
 * as a player reaches it: Play menu -> "ROS 2 + Gazebo" card -> start -> the Connect sheet opens itself -> control code
 * -> drive (WASD on desktop, the touch joystick on the phone) -> Gazebo's own ground truth must move, and stay put
 * after release. Desktop also checks STOP wins (W after STOP moves 0 m) and AUTO (a floor tap, then G: Nav2 drives).
 *
 *   ROS_DOMAIN_ID=<the stack's> G1_GPU=nvidia node tools/v5/live_play_e2e.mjs SITE CONTROL_CODE OUT_DIR desk|phone
 *
 * Needs a running stack (docker run ... ghcr.io/gauthamcodes/coco-ros2 --level depot, or the same entrypoint run
 * natively) and `ros2` on PATH to read /model/coco/odometry. Evidence class: LIVE (a Gazebo simulation, never hardware).
 */
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { launchOptions, renderer } from '../g1/gpu.mjs';
const [site, code, outDir, sizeName] = process.argv.slice(2);
const gz = () => { const o = execFileSync('bash', ['-c', 'source /opt/ros/jazzy/setup.bash; timeout 10 ros2 topic echo /model/coco/odometry --once --field pose.pose.position'], { env: process.env, encoding: 'utf-8' }); return o.match(/-?[\d.e-]+/g).slice(0, 2).map(Number); };
const phone = sizeName === 'phone';
const browser = await chromium.launch(launchOptions());
const ctx = await browser.newContext(phone ? { viewport: { width: 915, height: 412 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage(); const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); }); page.on('pageerror', e => errors.push(String(e)));
await page.goto(site + '?view=play&menu=all', { waitUntil: 'networkidle' });
await page.getByTestId('mode-live-depot').click();
await page.waitForURL(/live=1/);
await page.locator('[data-testid=g1-play]:enabled').click({ timeout: 180000 });
await page.waitForFunction(() => window.__cocoGame?.tick?.truth, null, { timeout: 180000 });
const sheetOpen = await page.getByTestId('r5-live-sheet').isVisible({ timeout: 5000 }).catch(() => false);
await page.screenshot({ path: `${outDir}/live-sheet-${sizeName}.png` });
await page.getByTestId('r5-live-code').fill(code);
const t0 = Date.now();
await page.getByTestId('r5-live-connect').click();
await page.waitForFunction(() => document.querySelector('[data-testid=r5-live-button]')?.getAttribute('aria-pressed') === 'true', null, { timeout: 30000 });
const liveAfter = (Date.now() - t0) / 1000;
await page.waitForTimeout(800);
const latchedAtStart = await page.evaluate(() => /STOPPED/.test(document.body.innerText));
let toast = '';
if (phone) {   // first try the stick while latched: it must not move, and the page must say how to release
  const cdp0 = await ctx.newCDPSession(page); const z0 = await page.getByTestId('joystick-zone').boundingBox();
  await cdp0.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: z0.x + 80, y: z0.y + z0.height * 0.65, id: 3 }] });
  await cdp0.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
if (latchedAtStart) {
  const stopBtn = page.getByTestId('hud-release').first();
  const b = await stopBtn.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.waitForTimeout(1600); await page.mouse.up();
  await page.waitForFunction(() => !/STOPPED/.test(document.body.innerText), null, { timeout: 10000 }).catch(() => {});
}
const before = gz();
if (phone) {
  const cdp = await ctx.newCDPSession(page); const z = await page.getByTestId('joystick-zone').boundingBox();
  const x = z.x + z.width * 0.4, y = z.y + z.height * 0.65;
  const touch = (type, yy) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: yy, id: 1 }] });
  await touch('touchStart', y); for (let i = 1; i <= 8; i++) { await touch('touchMove', y - i * 12); await page.waitForTimeout(40); }
  for (let i = 0; i < 30; i++) { await touch('touchMove', y - 96 - (i % 2)); await page.waitForTimeout(100); }   // a held thumb jitters by a pixel
  await touch('touchEnd');
} else { await page.keyboard.down('KeyW'); await page.waitForTimeout(3000); await page.keyboard.up('KeyW'); }
await page.waitForTimeout(400); const released = gz(); await page.waitForTimeout(2000); const later = gz();
await page.screenshot({ path: `${outDir}/live-driven-${sizeName}.png` });
let stopTest = null;
if (!phone) {   // STOP, then hold W: STOP must win (before the fix, W's set_mode teleop released the latch)
  await page.keyboard.press('Space'); await page.waitForTimeout(1500);
  const s0 = gz(); await page.keyboard.down('KeyW'); await page.waitForTimeout(2500); await page.keyboard.up('KeyW'); await page.waitForTimeout(500); const s1 = gz();
  stopTest = { moved_with_W_after_STOP_m: +Math.hypot(s1[0] - s0[0], s1[1] - s0[1]).toFixed(3), toast: await page.locator('.g1-toast, [role=status]').allTextContents().then(a => a.filter(Boolean).join(' | ').slice(0, 200)) };
  await page.screenshot({ path: `${outDir}/live-stop-wins-${sizeName}.png` });
  // release STOP, tap the floor behind-left of COCO for a goal, GO: Nav2 drives it in Gazebo
  const b = await page.getByTestId('hud-release').first().boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.waitForTimeout(1600); await page.mouse.up();
  await page.waitForTimeout(800);
  const vp = page.viewportSize(); await page.mouse.click(vp.width * 0.36, vp.height * 0.45); await page.waitForTimeout(600);
  const g0 = gz(); await page.keyboard.press('KeyG');
  const track = [];
  for (let i = 0; i < 20; i++) { await page.waitForTimeout(1000); const p = gz(); track.push(+Math.hypot(p[0] - g0[0], p[1] - g0[1]).toFixed(2)); }
  stopTest.auto = { moved_m_each_s: track, toast: await page.locator('.g1-toast').allTextContents().then(a => a.join(' | ')) };
  await page.screenshot({ path: `${outDir}/live-auto-${sizeName}.png` });
}
const chip = await page.getByTestId('r5-evidence-chip').textContent();
console.log(JSON.stringify({ stopTest, latchedAtStart, size: sizeName, renderer: await renderer(page), sheetOpenedByLink: sheetOpen, liveAfter_s: liveAfter, chip, gazebo_before: before, gazebo_on_release: released,
  driven_m: +Math.hypot(released[0] - before[0], released[1] - before[1]).toFixed(3), drift_after_release_m: +Math.hypot(later[0] - released[0], later[1] - released[1]).toFixed(3), errors }));
await browser.close();
