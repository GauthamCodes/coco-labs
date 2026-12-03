// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [site, out, question = 'narrow-search'] = process.argv.slice(2);
await mkdir(out, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage();
try {
  await page.addInitScript(() => { window.print = () => {}; });
  await page.goto(`${site}?view=workbench&intent=research&question=${question}`);
  await page.getByRole('button', { name: 'Run this experiment' }).click();
  const report = page.getByTestId('research-answer');
  await report.waitFor({ timeout: 600000 });
  const before = await report.getByTestId('research-finding').innerText();
  const figures = await report.locator('figure').count();
  const failureLinks = await report.getByRole('link', { name: /Replay run/ }).count();
  assert.equal(figures, 2);
  if (question === 'fleet-deadlocks') assert.ok(failureLinks > 0);
  assert.ok(await report.getByRole('link', { name: 'Reproduce this experiment' }).getAttribute('href'));
  await report.getByRole('button', { name: 'Print or save as PDF' }).click();
  await page.emulateMedia({ media: 'print' });
  assert.equal(await page.locator('.wb-head').isVisible(), false);
  const digest = await report.locator('.wb-print-digest').innerText();
  assert.match(digest, /[a-f0-9]{64}/);
  assert.equal(await report.getByTestId('research-finding').innerText(), before);
  await page.pdf({ path: join(out, 'answer.pdf'), format: 'A4', printBackground: true, margin: { top: '12mm', bottom: '12mm', left: '12mm', right: '12mm' } });
  await page.evaluate(() => dispatchEvent(new Event('afterprint')));
  assert.equal(await page.locator('body[data-print-answer]').count(), 0);
  await writeFile(join(out, 'print-preview.json'), `${JSON.stringify({ finding: before, figures, failureLinks, digest, pass: true }, null, 2)}\n`);
} finally {
  await browser.close();
}
