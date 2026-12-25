// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * The two pages for ROS 2 that runs now, against COCO's real container (the "Live wizard" job of lab.yml):
 *   1. "Your own robot" (?view=live&robot=external) listens at the container's Foxglove bridge: laser, odometry, frames and
 *      map arrive, and the page sends nothing at all;
 *   2. "Inside COCO's ROS 2" (?view=live) contacts nothing before Connect, then is LIVE: COCO's map and place arrive and
 *      a visitor only watches; with the container's code they drive: a press on the map sends COCO there (and the plan
 *      shows on the first page), and STOP, which stays on the screen wherever the page is scrolled to, latches.
 *
 *   COCO_CONTROL_CODE=… node tools/v9/live_pages_probe.mjs SITE GATEWAY_WS BRIDGE_WS OUT_DIR
 *
 * The code is read from the environment only; it is never printed, saved or shown in a picture.
 */
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [site, gateway, bridge, out] = process.argv.slice(2), code = process.env.COCO_CONTROL_CODE;
assert.ok(site && gateway && bridge && out && code, 'Usage: COCO_CONTROL_CODE=… site gateway bridge out');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const report = { site, gateway, bridge, steps: [], errors: [], pass: false };
const step = (says, more = {}) => { report.steps.push({ says, ...more }); console.log('ok  ', says, Object.keys(more).length ? JSON.stringify(more) : ''); };
const open = async (query, options) => { const page = await (await browser.newContext({ serviceWorkers: 'block', ...options })).newPage(); page.on('pageerror', (e) => report.errors.push(e.message)); await page.goto(site + query); return page; };
const label = (page) => page.getByTestId('evidence-badge').evaluateAll(([e]) => e?.dataset.evidence ?? null);
try {
  // 1. a visitor's own ROS 2, as it would be: the page only listens
  const sent = [], own = await open('?view=live&robot=external', { viewport: { width: 1440, height: 900 } });
  own.on('websocket', (ws) => ws.on('framesent', ({ payload }) => sent.push(typeof payload === 'string' ? JSON.parse(payload).op : 'binary')));
  assert.equal(await label(own), null);
  await own.getByTestId('ext-url').fill(bridge);
  await own.getByTestId('ext-connect').click();
  await own.locator('[data-testid=own-robot][data-connected]').waitFor({ timeout: 30000 });
  assert.equal(await label(own), 'EXTERNAL');
  const topic = (name) => own.locator(`[data-testid=ext-topics] [data-topic="${name}"][data-state=Receiving]`);
  for (const name of ['/scan', '/odom', '/tf', '/tf_static', '/map']) await topic(name).waitFor({ timeout: 90000 });
  await own.getByTestId('ext-map').waitFor();
  step('Your own robot: laser, odometry, frames and map arrive', { frames: (await own.getByTestId('ext-frames').textContent()).slice(0, 200) });

  // 2. COCO's own page, on a phone on its side
  const page = await open('?view=live&setup=docker', { viewport: { width: 915, height: 412 }, hasTouch: true, isMobile: true });
  await page.getByTestId('live-checklist').waitFor();
  assert.equal(await page.getByTestId('live-conn').getAttribute('data-state'), 'not connected');
  assert.equal(await label(page), null);
  await page.getByTestId('live-url').fill(gateway);
  await page.getByTestId('live-connect').tap();
  await page.locator('[data-testid=live][data-connected]').waitFor({ timeout: 60000 });
  assert.equal(await label(page), 'LIVE');
  await page.waitForFunction(() => { const t = window.__cocoLiveTele; return t?.robot?.pose && t.robot.localised && window.__cocoLiveToScreen?.(t.robot.pose.x, t.robot.pose.y); }, null, { timeout: 120000 });
  step('Inside COCO’s ROS 2: nothing contacted before Connect, then LIVE with its map and its place', { health: await page.evaluate(() => window.__cocoLiveTele.platform.health) });

  // without the container's code there is nothing to press, and no STOP that would not work
  await page.getByTestId('live-code').waitFor();
  for (const id of ['live-stop', 'live-panel-teleop', 'live-joystick', 'live-start']) assert.equal(await page.getByTestId(id).count(), 0, `a visitor who only watches sees ${id}`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: join(out, 'watching.png') });   // the screen, not the whole page: for that Playwright turns the phone into a desktop, and STOP moves with it
  await page.getByTestId('live-code').fill(code);
  await page.getByTestId('live-claim').tap();
  await page.getByTestId('live-release').waitFor({ timeout: 15000 });
  step('Without the code a visitor watches; with it they drive');

  // send it 1.5 m ahead by a press on the map; Nav2 plans, and turns the wheels
  await page.getByTestId('live-panel-nav2').tap();
  await page.getByTestId('live-map').scrollIntoViewIfNeeded();
  const [x, y] = await page.evaluate(() => { const { x, y, yaw } = window.__cocoLiveTele.robot.pose; return window.__cocoLiveToScreen(x + 1.5 * Math.cos(yaw), y + 1.5 * Math.sin(yaw)); });
  const from = await page.evaluate(() => window.__cocoLiveTele.robot.pose);
  await page.touchscreen.tap(x, y);
  await page.waitForFunction(() => window.__cocoLiveTele.nav.active_source === 'nav' && window.__cocoLiveTele.nav.path.length > 1, null, { timeout: 60000 });
  await topic('/plan').waitFor({ timeout: 30000 });
  await page.waitForFunction(({ x, y }) => { const p = window.__cocoLiveTele.robot.pose; return Math.hypot(p.x - x, p.y - y) > .2; }, from, { timeout: 60000 });
  step('A press on the map sends COCO there: Nav2 plans and drives, and the plan arrives on both pages');
  await own.waitForTimeout(500);
  await own.screenshot({ path: join(out, 'own-robot.png'), fullPage: true });

  // STOP, from the bottom of the page
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const box = await page.getByTestId('live-stop').boundingBox();
  assert.ok(box && box.y >= 0 && box.y + box.height <= 412, `STOP is at ${JSON.stringify(box)}`);
  await page.getByTestId('live-stop').tap();
  await page.getByTestId('live-latched').waitFor({ timeout: 10000 });
  await page.waitForFunction(() => Math.abs(window.__cocoLiveTele.robot.velocity?.linear ?? 1) < .02, null, { timeout: 15000 });
  step('STOP is on the screen at the end of the page, latches, and COCO stands');
  await page.getByTestId('live-map').evaluate((map) => map.scrollIntoView());
  await page.screenshot({ path: join(out, 'inside.png') });

  assert.ok(sent.every((op) => /^(un)?subscribe(ConnectionGraph)?$/.test(op)), `the page for a visitor's robot sent ${[...new Set(sent)]}`);
  step('Your own robot sent nothing but what it wants to hear', { sent: [...new Set(sent)] });
  assert.deepEqual(report.errors, []);
  report.pass = true;
} catch (error) { report.error = String(error); console.error('FAIL', report.error); process.exitCode = 1; } finally {
  writeFileSync(join(out, 'live_pages.json'), JSON.stringify(report, null, 2) + '\n');
  await browser.close();
}
