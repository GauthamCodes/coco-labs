// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
// node tools/v4/phone_research.mjs SITE OUT_JSON
//
// Research on a phone, from Home: open a question, read a route off its chart, repeat every run in this browser and get
// the stored digest, keep the runs; then change the experiment, copy its link and have a second phone reproduce it.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { nothingPhone1 } from '../phone/nothing-phone-1.mjs';

const [site, output] = process.argv.slice(2), QUESTION = 'narrow-search';
const stored = JSON.parse(await readFile(new URL(`../../../docs/v9/data/answers/${QUESTION}/summary.json`, import.meta.url), 'utf8'));
const browser = await chromium.launch();
try {
  const phone = nothingPhone1(true);
  const ctx = await browser.newContext({ ...phone, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(site);
  // V9 (2026-12-25): Research is in the header, and the narrow aisles are a part of the page about the whole Depot
  if (await page.getByTestId('menu').isVisible()) await page.getByTestId('menu').click();
  await page.locator('[data-testid=site-header] a:visible', { hasText: 'Research' }).click();
  await page.getByTestId('question-depot-search').click();
  await page.getByTestId('rs-also').getByRole('link', { name: 'See all 30 routes' }).click();
  await page.getByRole('heading', { level: 1, name: 'Does A* check fewer squares in narrow aisles?' }).waitFor();

  const answer = page.getByTestId('research-answer');
  const finding = await answer.getByTestId('research-finding').innerText();
  // a finger on the chart chooses a route
  const chart = page.getByTestId('pair-chart');
  await chart.scrollIntoViewIfNeeded();
  const before = await chart.getAttribute('aria-valuetext'), box = await chart.boundingBox();
  await page.touchscreen.tap(box.x + box.width * .9, box.y + box.height / 2);
  const after = await chart.getAttribute('aria-valuetext');
  assert.notEqual(after, before);

  await page.getByTestId('rs-again-start').click();
  const says = page.getByTestId('rs-again-says');
  const partial = await says.filter({ hasText: /[1-9]\d* of 60 done/ }).innerText({ timeout: 90000 });
  assert.match(partial, /all exactly the same|1 of 60 done, exactly the same/);
  await says.filter({ hasText: `All ${stored.n_runs} came out exactly the same.` }).waitFor({ timeout: 240000 });
  const digest = await page.getByTestId('wb-digest').innerText();
  assert.equal(digest, `${stored.digest.slice(0, 16)}…`);
  const zip = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download your runs' }).click();
  assert.equal(await (await zip).failure(), null);

  // the same question as an experiment to change: a quick one, and its link on another phone
  await answer.getByRole('link', { name: 'change something and run your own version' }).click();
  await page.getByLabel('Start from').selectOption('quick');
  await page.locator('.wb-runbar button[type=submit]').click();
  const quick = await page.getByTestId('wb-digest').innerText({ timeout: 120000 });
  assert.match(await page.locator('.wb-results h2').innerText(), /20 of 20 runs/);
  await page.getByRole('button', { name: 'Copy link' }).click();
  const href = await page.getByTestId('wb-link').inputValue();
  const fresh = await browser.newContext(phone);
  const replay = await fresh.newPage();
  replay.on('pageerror', error => errors.push(error.message));
  await replay.goto(href);
  await replay.getByTestId('wb-link-check').filter({ hasText: /Reproduced exactly/ }).waitFor({ timeout: 120000 });
  assert.equal(await replay.getByTestId('wb-digest').innerText(), quick);
  assert.deepEqual(errors, []);
  await writeFile(output, JSON.stringify({ site, question: QUESTION, finding, chart: { before, after }, partial, digest, sameAsStored: true,
    quickDigest: quick, reproducedExactly: true, export: 'ZIP', errors }, null, 2) + '\n');
} finally {
  await browser.close();
}
