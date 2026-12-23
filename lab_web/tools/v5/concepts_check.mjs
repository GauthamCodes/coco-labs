// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
// node tools/v5/concepts_check.mjs SITE OUTPUT [--measure-live]
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { nothingPhone1 } from '../phone/nothing-phone-1.mjs';

const [site, output, timing] = process.argv.slice(2);
const measure = timing === '--measure-live';
function ac() {
  if (measure) assert.equal(readFileSync('/sys/class/power_supply/ACAD/online', 'utf8').trim(), '1', 'AC required to record measurements');
}
if (measure) assert.equal(new URL(site).origin, 'https://gauthamcodes.github.io');
ac();
const browser = await chromium.launch({ args: ['--enable-gpu', '--use-angle=gl', '--ignore-gpu-blocklist'] });
const report = { site, browser: browser.version(), measuredOnAC: measure, results: [] };
const topics = ['motion', 'sensing', 'planning', 'localisation'];
try {
  for (const [device, options] of Object.entries({ desktop: { viewport: { width: 1280, height: 900 } }, landscape: nothingPhone1(true) })) {
    for (const topic of topics) {
      ac();
      const context = await browser.newContext({ ...options, serviceWorkers: 'block' });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      const ready = page.locator('[data-model-ready="true"]');
      const caption = page.getByTestId('concept-caption');
      const record = { device, topic };
      report.results.push(record);
      try {
        const start = performance.now();
        await page.goto(site, { waitUntil: 'domcontentloaded' });
        record.build = await page.locator('meta[name=coco-build]').getAttribute('content');
        // V9: Home leads to Learn, and the playgrounds are one page further on. A phone has the header's links behind Menu
        await page.getByTestId('site-header').waitFor();
        if (await page.getByTestId('menu').isVisible()) await page.getByTestId('menu').click();
        await page.getByRole('navigation').getByRole('link', { name: 'Learn', exact: true }).and(page.locator(':visible')).click();
        await page.getByRole('link', { name: 'Explore concepts', exact: true }).click();
        await page.getByRole('link', { name: ({
          motion: /How do two wheels/, sensing: /What can a robot see/, planning: /How does a robot find/,
          localisation: /How does a robot know/,
        })[topic] }).click();
        await page.getByRole('heading', { level: 1 }).waitFor();
        await ready.waitFor({ timeout: 60000 });
        const before = await caption.innerText();
        if (topic === 'motion') {
          assert.match(before, /goes straight/);
          await page.getByRole('slider', { name: /Right wheel speed/ }).press('Home');
          await page.waitForFunction(() => document.querySelector('[data-testid=concept-caption]')?.textContent.includes('turns right'));
        } else if (topic === 'sensing') {
          await page.getByRole('slider', { name: /Turn the laser/ }).press('Home');
          await page.waitForFunction(old => document.querySelector('[data-testid=concept-caption]')?.textContent !== old, before);
        } else if (topic === 'planning') {
          await page.getByLabel('Search method').selectOption('dijkstra');
          await page.waitForFunction(() => document.querySelector('[data-testid=concept-caption]')?.textContent.includes('Dijkstra checked'));
        } else {
          assert.match(before, /Before the first scan/);
          await page.getByRole('button', { name: 'Take the next scan' }).click();
          await page.waitForFunction(() => document.querySelector('[data-testid=concept-caption]')?.textContent.includes('Scan 1.'));
        }
        await ready.waitFor();
        ac();
        if (measure) record.firstComparisonSeconds = +(0.001 * (performance.now() - start)).toFixed(3);
        record.firstComparison = await caption.innerText();
        assert.notEqual(record.firstComparison, before);
        // not innerWidth: on a phone it grows with a page that is too wide
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0, 'wider than the screen');
        if (topic === 'planning') {
          await page.locator('summary', { hasText: 'Advanced' }).click();
          await page.getByLabel('Map tool').selectOption('goal');
          await page.getByRole('button', { name: 'Row 2, column 2, start' }).focus();
          await page.keyboard.press('ArrowRight');
          await page.keyboard.press('Space');
          await page.getByRole('button', { name: 'Row 2, column 3, goal' }).waitFor();
          for (const algorithm of ['bfs', 'astar', 'theta', 'rrt']) {
            await page.getByLabel('Search method').selectOption(algorithm);
            await ready.waitFor();
            assert.match(await caption.innerText(), /Route cost:/);
          }
          await page.getByLabel('Map tool').selectOption('draw');
          const openCell = page.getByRole('button', { name: 'Row 4, column 3, open' });
          if (device === 'landscape') await openCell.tap();
          else await openCell.click();
          await page.getByRole('button', { name: 'Row 4, column 3, wall' }).waitFor();
        }
        if (topic === 'localisation') {
          await page.locator('summary', { hasText: 'Advanced' }).click();
          await page.getByRole('checkbox', { name: /Move the robot/ }).check();
          await ready.waitFor();
          for (let i = 0; i < 6; i++) await page.getByRole('button', { name: 'Take the next scan' }).click();
          assert.match(await caption.innerText(), /The robot was moved.*Scan 6/);
        }
        if (topic === 'sensing') {
          await page.locator('summary', { hasText: 'Advanced' }).click();
          await page.getByRole('slider', { name: /Chance of dropping/ }).press('End');
          await ready.waitFor();
          assert.notEqual(await caption.innerText(), record.firstComparison);
        }
        await page.getByRole('button', { name: 'Share this setup' }).click();
        const shared = await page.getByLabel('Copy this link').inputValue();
        assert.equal(new URL(shared).searchParams.get('topic'), topic);
        assert.ok(new URL(shared).searchParams.get('setup'));
        if (topic === 'motion') {
          await page.goto(shared);
          await ready.waitFor();
          assert.match(await caption.innerText(), /turns right/);
        }
        await page.getByRole('button', { name: 'Reset', exact: true }).click();
        await ready.waitFor();
        assert.equal(await caption.innerText(), before);
        assert.equal(await page.getByRole('link', { name: /Open the lesson/ }).count(), 1);
        assert.equal(await page.getByRole('link', { name: /Run a related experiment/ }).count(), 1);
        assert.deepEqual(errors, []);
        record.pass = true;
      } catch (error) {
        record.pass = false;
        record.failure = String(error);
        record.errors = errors;
        console.error(device, topic, error);
      } finally {
        await context.close();
        writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
      }
      console.log(device, topic, record.pass);
    }
  }
} finally {
  await browser.close();
}
if (report.results.some(r => !r.pass)) process.exitCode = 1;
