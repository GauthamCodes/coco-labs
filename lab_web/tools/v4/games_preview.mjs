// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [site, out, mode] = process.argv.slice(2);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
const context = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
await context.addInitScript(() => localStorage.setItem('coco.prefs.v1.tutorial', 'true'));
const page = await context.newPage();
const errors = [];
const report = { site, viewport: { width: 844, height: 390 }, errors };
page.on('pageerror', e => errors.push(String(e)));
try {
  await page.goto(`${site}?view=play&game=lost_found`);
  const knownMap = page.getByLabel(/Known map/);
  await knownMap.waitFor({ timeout: 90000 });
  assert.equal(await page.getByRole('button', { name: 'Check my guess' }).isDisabled(), true);
  await knownMap.tap({ position: { x: 30, y: 30 } });
  await page.getByRole('button', { name: 'Check my guess' }).click();
  await page.getByRole('heading', { name: 'What you just saw' }).waitFor();
  const loss = page.getByText(/Your guess was/);
  assert.match(await loss.innerText(), /\d+\.\d+ metres/);
  const experiment = await page.getByRole('link', { name: 'Try the experiment' }).getAttribute('href');
  assert.match(experiment, /question=position-error/);
  const lesson = await page.getByRole('link', { name: 'Open the lesson' }).getAttribute('href');
  assert.match(lesson, /lesson=drift-and-kidnap/);
  report.lost = { score: await loss.innerText(), lesson, experiment };
  await page.screenshot({ path: join(out, 'lost-found.jpg') });

  await page.goto(`${site}?view=play&game=fog_scout`);
  const fogMap = page.getByLabel('Map uncovered by the laser');
  await fogMap.waitFor({ timeout: 90000 });
  const fingerprint = () => fogMap.evaluate(canvas => canvas.toDataURL());
  const before = await fingerprint();
  await page.keyboard.down('w');
  await page.waitForTimeout(2000);
  await page.keyboard.up('w');
  assert.notEqual(await fingerprint(), before);
  report.fog = { mapChangedWhileDriving: true };
  await page.screenshot({ path: join(out, 'fog-scout.jpg') });

  if (mode === '--complete-fog') {
    // A reachable path for COCO-Bench Arena scenario s029. Only tap cells
    // visible on the player's map, and turn the robot when a cell is hidden.
    await page.goto(`${site}?view=play&game=fog_scout`);
    await fogMap.waitFor({ timeout: 90000 });
    const tapRoute = [[-1.375, 5.125], [-1.475, 6.925], [-1.675, 7.575], [-2.175, 7.725], [-3.125, 6.625]];
    const colour = ([x, y]) => fogMap.evaluate((c, [gx, gy]) => {
      const col = Math.floor((gx + 6.5) / 0.05);
      const row = Math.floor(c.height - (gy + 9.5) / 0.05);
      return c.getContext('2d').getImageData(col, row, 1, 1).data[0];
    }, [x, y]);
    for (const [x, y] of tapRoute) {
      if (await colour([x, y]) === 23) {
        await page.keyboard.down('KeyA');
        await page.waitForTimeout(6200);
        await page.keyboard.up('KeyA');
      }
      assert.notEqual(await colour([x, y]), 23, 'The destination must be visible before tapping the map');
      const box = await fogMap.boundingBox();
      await fogMap.tap({ position: { x: box.width * (x + 6.5) / 25, y: box.height * (9.5 - y) / 19 } });
      // The real session runs on the model clock. Allow time for the robot
      // to turn, follow the chosen leg, and stop before selecting the next.
      await page.waitForTimeout(10500);
    }
    const explored = page.getByText(/You found the marker and scanned/);
    await explored.waitFor();
    report.fog.debrief = await explored.innerText();
    report.fog.lesson = await page.getByRole('link', { name: 'Open the lesson' }).getAttribute('href');
    report.fog.experiment = await page.getByRole('link', { name: 'Try the experiment' }).getAttribute('href');
    await page.getByRole('link', { name: 'Try the experiment' }).click();
    await page.getByTestId('lens-inspect').waitFor({ timeout: 90000 });
    const mappingView = new URL(page.url());
    assert.equal(mappingView.searchParams.get('lens'), 'map');
    report.fog.mappingExperimentOpened = true;
  }

  await page.goto(`${site}?view=play&game=rush_hour&tier=low`);
  const play = page.locator('[data-testid="g1-play"]:not([disabled])');
  await play.waitFor({ timeout: 120000 });
  await play.click();
  await page.waitForFunction(() => window.__cocoGame?.tick?.game?.rush?.order?.length === 2);
  const starting = await page.evaluate(() => window.__cocoGame.tick);
  await page.keyboard.press('KeyF');
  await page.waitForFunction(() => window.__cocoGame?.tick?.mode === 'goal');
  report.rush = { order: starting.game.rush.order, actors: starting.game.actors?.map(actor => actor[0]), autoPlan: true };
  await page.screenshot({ path: join(out, 'rush-hour.jpg'), timeout: 60000 });
  assert.deepEqual(errors, []);
  report.pass = true;
} finally {
  await writeFile(join(out, 'preview.json'), `${JSON.stringify(report, null, 2)}\n`);
  await browser.close();
}
