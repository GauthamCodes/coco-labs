// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
// node tools/v4/phone_research.mjs SITE OUT_JSON
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { nothingPhone1 } from '../phone/nothing-phone-1.mjs';

const [site, output] = process.argv.slice(2);
const browser = await chromium.launch();
try {
  const phone = nothingPhone1(true);
  const ctx = await browser.newContext({ ...phone, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(site);
  await page.getByTestId('intent-research').click();
  const quick = page.getByRole('button', { name: 'Quick · 20 runs' });
  assert.equal(await quick.getAttribute('aria-pressed'), 'true');
  await page.getByRole('button', { name: 'Recorded benchmark · 200 runs' }).click();
  assert.equal(await quick.getAttribute('aria-pressed'), 'false');
  await quick.click();
  await page.getByRole('button', { name: 'Run this experiment' }).click();
  const partial = await page.getByTestId('answer-so-far').innerText({ timeout: 90000 });
  assert.match(partial, /[1-9]\d* of 20 runs received/);
  const answer = page.getByTestId('research-answer');
  await answer.waitFor({ timeout: 90000 });
  assert.match(await answer.innerText(), /MODEL · 20 runs/);
  assert.equal(await page.getByTestId('answer-so-far').count(), 0);
  const digest = await page.getByTestId('wb-digest').innerText();
  const finding = await page.getByTestId('research-finding').innerText();
  const zip = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export results (zip)' }).click();
  assert.equal(await (await zip).failure(), null);
  const href = await answer.getByRole('link', { name: 'Reproduce this experiment' }).getAttribute('href');
  const fresh = await browser.newContext(phone);
  const replay = await fresh.newPage();
  replay.on('pageerror', error => errors.push(error.message));
  await replay.goto(href);
  await replay.getByTestId('wb-link-check').filter({ hasText: /Reproduced exactly/ }).waitFor({ timeout: 90000 });
  assert.equal(await replay.getByTestId('wb-digest').innerText(), digest);
  assert.match(await replay.getByTestId('research-answer').innerText(), /MODEL · 20 runs/);
  assert.equal(await replay.getByTestId('research-finding').innerText(), finding);
  assert.deepEqual(errors, []);
  await writeFile(output, JSON.stringify({ site, partial, digest, fullBenchmarkAvailable: true,
    reproducedExactly: true, sameAnswer: true, export: 'ZIP', errors }, null, 2) + '\n');
} finally {
  await browser.close();
}
