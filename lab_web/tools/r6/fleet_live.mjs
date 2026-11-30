// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/*
 * R6.B3: the live Fleet view (MODEL) after a deploy: it opens, multi-depot-30's 30 scenarios load, Free Drive
 * starts and robot_1 moves under the arrow key, with the MODEL badge and no page error.
 *
 *   node tools/r6/fleet_live.mjs SITE
 */
import { chromium } from 'playwright';

const site = process.argv[2];
const b = await chromium.launch({ headless: true });
const page = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const rec = {};
try {
  await page.goto(`${site}?view=fleet`);
  await page.waitForFunction(() => document.querySelectorAll('select option').length > 20 && !document.querySelector('[data-testid=fleet-run]')?.disabled, null, { timeout: 240000 });
  rec.scenarios = await page.locator('select').first().locator('option').count();
  await page.getByRole('button', { name: 'Free Drive' }).click();
  await page.getByTestId('fleet-free-start').click();
  await page.getByTestId('fleet-free-status').waitFor({ timeout: 240000 });
  const before = await page.getByTestId('fleet-free-status').textContent();
  await page.keyboard.down('ArrowUp'); await page.waitForTimeout(3000); await page.keyboard.up('ArrowUp'); await page.waitForTimeout(1000);
  const after = await page.getByTestId('fleet-free-status').textContent();
  const pos = (s) => /robot_1 at \(([-\d.]+), ([-\d.]+)\)/.exec(s).slice(1).map(Number);
  const [a, c] = [pos(before), pos(after)];
  rec.moved_m = Math.hypot(c[0] - a[0], c[1] - a[1]);
  rec.badge = await page.locator('.badge.model').textContent();
} catch (e) { rec.error = String(e?.message ?? e).slice(0, 300); }
rec.page_errors = errors;
rec.pass = !rec.error && rec.scenarios === 30 && rec.moved_m > 0.3 && errors.length === 0 && /MODEL/.test(rec.badge ?? '');
console.log(JSON.stringify(rec));
await b.close();
process.exit(rec.pass ? 0 : 1);
