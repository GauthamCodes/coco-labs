// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/** STOP in Drive, on a phone held upright, from Home as a visitor gets there. Evidence class: MODEL (browser model; no ROS 2). */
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
  await page.getByTestId('home-drive').tap();
  await page.getByTestId('v6-world-depot').tap();
  const stop = page.getByTestId('hud-stop');
  await stop.waitFor({ timeout: 120000 });
  report.checks.push('A tap on the Depot starts the drive by itself: no second button.');

  const ticks = () => page.evaluate(() => window.__cocoGame?.tick?.tick ?? 0);
  const first = await ticks();
  await page.getByText('Drag to drive', { exact: true }).waitFor();
  // (drawn in software a picture holds the page for 0.2 s, and the model steps in between: these limits are for a model that stands still)
  await page.waitForFunction(at => window.__cocoGame.tick.tick >= at + 20, first, { timeout: 60000 });
  assert.equal(await page.getByTestId('mode-chip').getAttribute('data-mode'), 'idle');
  report.checks.push('The model keeps ticking, and COCO stands still, while the first hint shows.');

  await stop.tap();
  const release = page.getByTestId('hud-release');
  await release.waitFor();
  await page.getByTestId('g1-pause').tap();
  await page.getByTestId('g2-panels-button').tap();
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
  for (const [name, at] of [['STOP', stop], ['the action button', page.getByTestId('hud-primary')], ['the stick', page.locator('.dr-joy')]]) {
    const control = await at.boundingBox();
    assert.ok(control.y >= panel.y + panel.height || control.x >= panel.x + panel.width, name + ' is under the ROS 2 data');
  }
  report.checks.push('The portrait controls stay clear of the ROS 2 data.');

  await page.goto(new URL('?view=learn', site).href);
  await page.getByText('0 of 20 lessons passed.', { exact: true }).waitFor();
  report.checks.push('The course completion count is visible in portrait.');
  assert.deepEqual(report.errors, []);
} finally {
  await writeFile(output, JSON.stringify(report, null, 2) + '\n');
  await browser.close();
}
