// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/** STOP in Drive, on a phone held upright whose browser does not turn the screen (V10: then the page asks; 2026-12-29: Drive is sideways only, so the phone is turned), from Home as a visitor gets there. Evidence class: MODEL (browser model; no ROS 2). */
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { nothingPhone1 } from '../phone/nothing-phone-1.mjs';

const [site, output] = process.argv.slice(2);
const browser = await chromium.launch();
const report = { site, checks: [], errors: [] };
try {
  const page = await browser.newPage({ ...nothingPhone1(false), serviceWorkers: 'block' });
  page.on('pageerror', error => report.errors.push(error.message));
  await page.goto(site);
  report.build = await page.locator('meta[name=coco-build]').getAttribute('content');
  await page.getByTestId('home-drive').tap();   // straight into the Depot
  const stop = page.getByTestId('hud-stop');
  await page.getByTestId('turn-phone').or(stop).first().waitFor({ timeout: 120000 });
  if (await page.getByTestId('turn-phone').isVisible()) {
    await page.getByRole('heading', { name: 'Turn your phone sideways' }).waitFor();
    assert.equal(await page.evaluate(() => window.__cocoGame?.tick?.tick ?? 0), 0, 'nothing drives while the page asks');
    assert.equal(await page.getByTestId('drive-upright').count(), 0, 'there is no way to drive upright (2026-12-29: sideways only)');
    assert.equal(await page.locator('.dr-hud').evaluate((e) => getComputedStyle(e).visibility), 'hidden', 'no controls while the page asks');
    // (the tap gave the page the whole screen, and a headless browser resizes only a window that has not: a phone turns either way)
    await page.evaluate(() => (document.fullscreenElement ? document.exitFullscreen() : null));
    await page.setViewportSize({ width: 915, height: 412 });   // the phone is turned sideways
    await page.waitForTimeout(400);
    // (leaving the whole screen is a phone's way back: once COCO can move, it waits behind Pause)
    const keep = page.locator('.dr-sheet button', { hasText: 'Keep driving' });
    if (await keep.isVisible()) await keep.tap();
  }
  await stop.waitFor({ timeout: 120000 });
  report.checks.push('One tap on Home leads into the Depot. Where the screen does not turn, the page asks for it, offers no way to drive upright, and the drive begins once the phone is on its side.');

  const ticks = () => page.evaluate(() => window.__cocoGame?.tick?.tick ?? 0);
  const first = await ticks();
  await page.getByText('Drag to drive', { exact: true }).waitFor();
  // (drawn in software a picture holds the page for 0.2 s, and the model steps in between: these limits are for a model that stands still)
  await page.waitForFunction(at => window.__cocoGame?.tick?.tick >= at + 20, first, { timeout: 60000 });
  assert.equal(await page.getByTestId('mode-chip').getAttribute('data-mode'), 'idle');
  report.checks.push('The model keeps ticking, and COCO stands still, while the first hint shows.');

  await stop.tap();
  const release = page.getByTestId('hud-release');
  await release.waitFor();
  await page.getByTestId('dr-ros').tap();   // (the ROS 2 data has left Pause in V10; 2026-12-29: its button stands beside Pause)
  assert.equal(await page.getByTestId('dr-ros').getAttribute('aria-pressed'), 'true');
  await page.getByTestId('g2-tab-log').tap();
  const log = page.getByTestId('g2-rosout');
  await log.getByText('STOP latched: zero to the wheels', { exact: false }).waitFor();
  const stoppedAt = await ticks();
  await page.waitForFunction(at => {
    const tick = window.__cocoGame?.tick;
    return tick?.tick >= at + 10 && tick.source === 'idle';
  }, stoppedAt, { timeout: 60000 });
  assert.equal(await log.getByText('STOP released', { exact: false }).count(), 0);
  assert.equal(await page.getByTestId('mode-chip').getAttribute('data-mode'), 'stopped');
  report.checks.push('An idle command leaves the model STOP latched in the controls and log.');

  const box = await release.boundingBox();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }] });
  // V8 close: a hold releases when the finger lets go (game/hold.ts), so hold 1 s, let go, then STOP is back
  await page.waitForTimeout(1000);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await stop.waitFor({ timeout: 5000 });
  await log.getByText('STOP released', { exact: false }).waitFor();
  report.checks.push('Holding STOP releases the model and records the release.');

  const panel = await page.getByTestId('g2-panels').boundingBox();
  // sideways the data stands at the left, over the stick: what stops, acts and closes it stays clear of it
  for (const [name, at] of [['STOP', stop], ['the action button', page.getByTestId('hud-primary')], ['View', page.getByTestId('dr-view')], ['Map', page.getByTestId('dr-map')], ['the ROS 2 button', page.getByTestId('dr-ros')]]) {
    const control = await at.boundingBox();
    assert.ok(control.y >= panel.y + panel.height || control.x >= panel.x + panel.width, name + ' is under the ROS 2 data');
  }
  report.checks.push('On a phone on its side, STOP, the main button, View, Map and the ROS 2 button stay clear of the ROS 2 data, which the ROS 2 button opened.');

  await page.evaluate(() => (document.fullscreenElement ? document.exitFullscreen() : null));   // (a tap on the world takes the whole screen again)
  await page.setViewportSize({ width: 412, height: 915 });   // and held upright again, to read
  await page.goto(new URL('?view=learn', site).href);
  await page.getByRole('link', { name: 'Start with chapter 1' }).waitFor();
  report.checks.push('Learn opens upright, and says where to start.');
  assert.deepEqual(report.errors, []);
} finally {
  await writeFile(output, JSON.stringify(report, null, 2) + '\n');
  await browser.close();
}
