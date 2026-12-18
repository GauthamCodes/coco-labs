// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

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
  await page.getByTestId('intent-play').click();
  await page.locator('[data-testid=g1-play]:not([disabled])').waitFor({ timeout: 120000 });
  await page.getByTestId('g1-rotate-portrait').click();

  const tutorial = page.getByTestId('g1-tutorial');
  await tutorial.getByRole('heading', { name: 'Drag to drive' }).waitFor();
  await tutorial.getByRole('heading', { name: 'Tap GRAB when the can glows' }).waitFor({ timeout: 8000 });
  await tutorial.getByRole('button', { name: 'SKIP' }).click();
  report.checks.push('The first tutorial card advanced while the model kept ticking.');

  const stop = page.getByTestId('hud-stop');
  await stop.tap();
  const release = page.getByTestId('hud-release');
  await release.waitFor();
  const log = page.getByTestId('g2-rosout');
  await log.getByRole('button').click();
  await log.getByText('STOP latched: zero to the wheels', { exact: false }).waitFor();
  const stoppedAt = await page.evaluate(() => window.__cocoGame.tick.tick);
  await page.waitForFunction(at => {
    const tick = window.__cocoGame?.tick;
    return tick?.tick >= at + 10 && tick.source === 'idle';
  }, stoppedAt, { timeout: 10000 });
  assert.equal(await log.getByText('STOP released', { exact: false }).count(), 0);
  assert.equal(await page.getByTestId('mode-chip').innerText(), 'STOPPED');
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

  const strip = await page.getByTestId('g2-telemetry').boundingBox();
  for (const id of ['hud-primary', 'hud-autonomy']) {
    const control = await page.getByTestId(id).boundingBox();
    assert.ok(control.y + control.height <= strip.y, id + ' overlaps telemetry');
  }
  report.checks.push('The portrait controls clear the telemetry strip.');

  await page.goto(new URL('?view=learn', site).href);
  await page.getByText('0 of 20 lessons passed.', { exact: true }).waitFor();
  report.checks.push('The course completion count is visible in portrait.');
  assert.deepEqual(report.errors, []);
} finally {
  await writeFile(output, JSON.stringify(report, null, 2) + '\n');
  await browser.close();
}
