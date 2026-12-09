// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
// node tools/v5/feedback_check.mjs SITE OUTPUT
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { nothingPhone1 } from '../phone/nothing-phone-1.mjs';

const [site, out] = process.argv.slice(2);
const browser = await chromium.launch();
const context = await browser.newContext({ ...nothingPhone1(true), acceptDownloads: true });
const page = await context.newPage();
const report = { site, pass: false };
try {
  const motion = new URL('concepts/motion/', site).href;
  await page.goto(motion);
  await page.getByText('Was this clear?', { exact: true }).click();
  await page.getByRole('button', { name: 'Yes', exact: true }).click();
  await page.getByLabel('Note (optional)').fill('I saw the path bend towards the slower wheel.');
  await page.getByRole('button', { name: 'Save feedback' }).click();
  await page.getByText('Feedback saved on this device.').waitFor();

  await page.reload();
  await page.getByText('Was this clear?', { exact: true }).click();
  assert.equal(await page.getByRole('button', { name: 'Yes', exact: true }).getAttribute('aria-pressed'), 'true');
  assert.match(await page.getByLabel('Note (optional)').inputValue(), /slower wheel/);

  await page.goto(new URL('concepts/ros2/', site).href);
  await page.getByText('Was this clear?', { exact: true }).click();
  await page.getByRole('button', { name: 'No', exact: true }).click();
  await page.getByLabel('Note (optional)').fill('I needed to check which frame was fixed.');
  await page.getByRole('button', { name: 'Save feedback' }).click();
  await page.getByText('Feedback saved on this device.').waitFor();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download feedback' }).click(),
  ]);
  assert.equal(download.suggestedFilename(), 'coco-lab-playground-feedback.json');
  assert.deepEqual(JSON.parse(readFileSync(await download.path(), 'utf-8')), {
    version: 1,
    playgrounds: {
      motion: { clear: true, note: 'I saw the path bend towards the slower wheel.' },
      ros2: { clear: false, note: 'I needed to check which frame was fixed.' },
    },
  });
  const fresh = await browser.newContext();
  try {
    const other = await fresh.newPage();
    await other.goto(motion);
    await other.getByText('Was this clear?', { exact: true }).click();
    assert.equal(await other.getByLabel('Note (optional)').inputValue(), '');
  } finally {
    await fresh.close();
  }
  report.pass = true;
} finally {
  writeFileSync(out, JSON.stringify(report, null, 2) + '\n');
  await browser.close();
}
