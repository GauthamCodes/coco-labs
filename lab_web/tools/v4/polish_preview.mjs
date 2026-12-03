// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
// V3 follow-up on the V4 candidate. Device dimensions match the V3 re-audit.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { nothingPhone1 } from '../phone/nothing-phone-1.mjs';

const [site, out] = process.argv.slice(2);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ['--enable-gpu', '--use-angle=gl', '--ignore-gpu-blocklist'] });
const report = { site, checks: {}, errors: [], pass: false };
try {
  const laptop = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const wide = await browser.newPage(nothingPhone1(true));
  const tall = await browser.newPage(nothingPhone1(false));
  for (const p of [laptop, wide, tall]) p.on('pageerror', error => report.errors.push(error.message));

  await wide.goto(site);
  const choices = wide.getByRole('navigation', { name: 'Choose your goal' }).getByRole('link');
  await choices.last().waitFor();
  assert.equal(await choices.count(), 4);
  for (const link of await choices.all()) {
    const box = await link.boundingBox();
    assert.ok(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= 915 && box.y + box.height <= 412);
  }
  assert.equal(await wide.getByTestId('welcome').count(), 0);
  await wide.getByRole('link', { name: 'Skip to everything' }).click();
  await wide.getByRole('navigation', { name: 'All tools' }).getByRole('link', { name: 'Recordings' }).click();
  await wide.getByTestId('casefiles').waitFor();
  assert.equal(await wide.title(), 'Recordings · COCO Lab');
  report.checks.directory = { firstScreenLinks: 4, recordingsView: true };

  for (const tab of ['studio', 'editor', 'benchmarks', 'leaderboard', 'gap', 'fleet', 'datasets']) {
    await laptop.goto(`${site}?view=workbench&tab=${tab}`);
    await laptop.waitForFunction(() => document.title !== 'Workbench · COCO Lab' && / · COCO Lab$/.test(document.title));
    (report.checks.titles ??= {})[tab] = await laptop.title();
  }

  await tall.goto(`${site}?view=learn&lesson=write-the-heuristic&step=try`);
  const gutter = tall.getByTestId('editor').locator('.cm-gutters');
  await gutter.waitFor({ timeout: 60000 });
  const background = await gutter.evaluate(el => getComputedStyle(el).backgroundColor);
  assert.ok(!['transparent', 'rgba(0, 0, 0, 0)'].includes(background));
  report.checks.editorGutter = background;

  await tall.goto(`${site}?view=learn&lesson=astar-vs-dijkstra&step=try`);
  await tall.locator('input[type=range]').first().fill('3');
  await tall.getByTestId('check').click();
  await tall.locator('[data-testid=verdict][data-passed=true]').waitFor({ timeout: 120000 });
  const table = tall.getByRole('region', { name: 'Check results' });
  assert.equal(await table.getAttribute('aria-describedby'), 'check-table-hint');
  assert.doesNotMatch(await table.innerText(), /\b(path_length_m|astar|h0)\b/);
  report.checks.lessonCheck = { verdict: await tall.getByTestId('verdict').innerText(), scrollHint: true };
  await tall.screenshot({ path: join(out, 'lesson-portrait.jpg') });

  await tall.goto(`${site}?view=workbench`);
  await tall.getByLabel('Benchmark suite', { exact: true }).click();
  const suites = tall.getByRole('combobox', { name: 'Suite', exact: true });
  await suites.waitFor();
  const suiteOptions = await suites.locator('option').allTextContents();
  assert.ok(suiteOptions.some(text => text.includes('legacy v0')));
  assert.ok(suiteOptions.some(text => text.includes('COCO-Bench v1')));
  report.checks.benchmarkVersions = suiteOptions;

  await laptop.addInitScript(() => localStorage.setItem('coco.prefs.v1.tutorial', 'true'));
  await laptop.goto(`${site}?view=play&game=free&world=depot&tier=low`);
  const launch = laptop.locator('[data-testid=g1-play]:not([disabled])');
  await launch.waitFor({ timeout: 120000 });
  await launch.click();
  await laptop.getByTestId('g2-view-sim').click();
  await laptop.getByTestId('g2-sim-caption').waitFor();
  await laptop.waitForTimeout(1000);
  await laptop.screenshot({ path: join(out, 'sim-desktop.jpg') });
  await laptop.getByTestId('r5-sim-connect').click();
  assert.equal(await laptop.getByTestId('r5-live-code').getAttribute('type'), 'password');
  report.checks.sim = { screenshot: 'sim-desktop.jpg', codeMasked: true };
  assert.deepEqual(report.errors, []);
  report.pass = true;
} finally {
  await writeFile(join(out, 'polish.json'), `${JSON.stringify(report, null, 2)}\n`);
  await browser.close();
}
