// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/*
 * R6.B2: the API built-ins in a real browser. Learn's planners note links a six-planner Depot experiment; the
 * Workbench runs it in Pyodide workers (the experiments pack carries coco_lab/algorithms); every run must end
 * with a real status (no 'error'), the five new planners named by their labels. Records go to OUT_DIR.
 *
 *   node tools/r6/planners_e2e.mjs SITE OUT_DIR [chromium|firefox]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, firefox } from 'playwright';

const [site, out, which = 'chromium'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const b = await (which === 'firefox' ? firefox : chromium).launch({ headless: true });
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
await ctx.addInitScript(() => { try { localStorage.setItem('coco.prefs.v1.tutorial', 'true'); } catch { /* none */ } });
const page = await ctx.newPage();
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const rec = { browser: which, steps: {}, page_errors: errors };
try {
  await page.goto(`${site}?view=learn`);
  await page.getByTestId('learn-planners').waitFor({ timeout: 60000 });
  const href = await page.getByTestId('learn-planners-experiment').getAttribute('href');
  await page.goto(new URL(href, site).toString());
  await page.waitForSelector('.wb-runbar', { timeout: 120000 });
  const runBtn = page.locator('.wb-runbar button[type=submit]');
  if (await runBtn.isEnabled()) await runBtn.click();
  const t0 = Date.now();
  await page.waitForFunction(() => /30 of 30 runs/.test(document.querySelector('.wb-results h2')?.textContent ?? ''), null, { timeout: 1500000 });
  rec.steps.seconds = (Date.now() - t0) / 1000;
  const text = await page.locator('.wb-results').innerText();
  rec.steps.labels = ['Lazy Theta*', 'RRT', 'RRT*', 'PRM', 'Hybrid-A* (Dubins)'].filter((l) => text.includes(l));
  rec.steps.error_rows = (text.match(/\berror\b/g) ?? []).length;
  await page.screenshot({ path: join(out, `${which}_planners.png`) });
  rec.pass = rec.steps.labels.length === 5 && rec.steps.error_rows === 0 && errors.length === 0;
} catch (e) {
  rec.error = String(e?.message ?? e).slice(0, 400);
  rec.pass = false;
  await page.screenshot({ path: join(out, `${which}_error.png`) }).catch(() => {});
}
writeFileSync(join(out, `${which}.json`), JSON.stringify(rec, null, 1));
console.log(JSON.stringify(rec));
await b.close();
process.exit(rec.pass ? 0 : 1);
