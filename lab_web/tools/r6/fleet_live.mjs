// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/*
 * R6.B3: the live Fleet page after a deploy: it opens, multi-depot-30's 30 rounds load, robot_1 is driven with the
 * arrow key and moves, the header says it is the browser model, and there is no page error.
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
  await page.locator('[data-testid=fleet-run]:not([disabled])').waitFor({ timeout: 240000 });
  rec.rounds = await page.locator('.fl-form select').first().locator('option').count();
  await page.getByTestId('fleet-free-start').click();
  await page.getByTestId('fleet-free-status').waitFor({ timeout: 240000 });
  const where = () => page.getByTestId('fleet-free-status').evaluate((e) => [Number(e.dataset.x), Number(e.dataset.y)]);
  const a = await where();
  await page.keyboard.down('ArrowUp'); await page.waitForTimeout(3000); await page.keyboard.up('ArrowUp'); await page.waitForTimeout(1000);
  const c = await where();
  rec.moved_m = Math.hypot(c[0] - a[0], c[1] - a[1]);
  rec.label = await page.locator('header .cl-label').innerText();
} catch (e) { rec.error = String(e?.message ?? e).slice(0, 300); }
rec.page_errors = errors;
rec.pass = !rec.error && rec.rounds === 30 && rec.moved_m > 0.3 && errors.length === 0 && /MODEL|Browser model/.test(rec.label ?? '');
console.log(JSON.stringify(rec));
await b.close();
process.exit(rec.pass ? 0 : 1);
