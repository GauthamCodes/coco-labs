// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [site, socket, dockerVersion, out] = process.argv.slice(2);
assert.ok(site && socket && dockerVersion && out, 'Usage: site socket dockerVersion out');
await mkdir(out, { recursive: true });
const browser = await chromium.launch();
const report = { site, socket, errors: [], pass: false };
try {
  const page = await browser.newPage({ viewport: { width: 915, height: 412 }, hasTouch: true, isMobile: true });
  page.on('pageerror', e => report.errors.push(e.message));
  await page.goto(`${site}?view=live&setup=docker`);
  await page.getByLabel('Docker version from your terminal').fill(dockerVersion);
  const checklist = page.getByTestId('live-checklist');
  await checklist.getByText('Version entered.').waitFor();
  await page.getByTestId('live-url').fill(socket);
  await page.getByRole('button', { name: 'Connect', exact: true }).click();
  await checklist.getByText('The COCO health check passed.').waitFor({ timeout: 30000 });
  await checklist.getByText('The browser received the COCO gateway’s welcome message.').waitFor({ timeout: 30000 });
  assert.deepEqual(report.errors, []);
  report.checklist = await checklist.innerText();
  report.pass = true;
  await page.screenshot({ path: join(out, 'wizard.jpg'), fullPage: true });
} finally {
  await writeFile(join(out, 'wizard.json'), JSON.stringify(report, null, 2) + '\n');
  await browser.close();
}
