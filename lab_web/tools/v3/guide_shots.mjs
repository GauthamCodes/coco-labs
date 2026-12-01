// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/*
 * V3 (Part B): the user guide's screenshots (docs/guide/img), 1280 x 800, from a site build.
 *   node tools/v3/guide_shots.mjs SITE OUT_DIR
 * Prints one line per shot with its page errors; exits 1 if any shot failed.
 */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const [site, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ headless: true, args: ['--enable-gpu', '--use-angle=gl', '--ignore-gpu-blocklist'] });
let failed = 0;
async function shot(name, fn) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  // a returning visitor: the first-visit welcome is not part of these pages' pictures
  await ctx.addInitScript(() => { try { localStorage.setItem('coco.prefs.v1.welcome', 'true'); } catch { /* none */ } });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
  try { await fn(p); await p.screenshot({ path: `${out}/${name}.png` }); console.log(name, 'ok', 'errors', errs.length, errs.slice(0, 2)); }
  catch (e) { failed++; console.log(name, 'FAILED', String(e?.message ?? e).slice(0, 200)); }
  await ctx.close();
}
const play = async (p) => {
  await p.goto(`${site}?view=play&game=free&world=depot`);
  await p.waitForSelector('[data-testid="g1-play"]:not([disabled])', { timeout: 240000 });
  await p.getByTestId('g1-play').click();
  await p.getByRole('button', { name: 'SKIP' }).click({ timeout: 3000 }).catch(() => {});
  await p.waitForFunction(() => (window.__cocoGame?.tick?.tick ?? 0) > 5, null, { timeout: 120000 });
};
await shot('play-sim', async (p) => {
  await play(p);
  for (const [k, ms] of [['KeyW', 2200], ['KeyA', 600], ['KeyW', 1200]]) { await p.keyboard.down(k); await p.waitForTimeout(ms); await p.keyboard.up(k); }
  await p.getByTestId('g2-view-sim').click();
  await p.waitForTimeout(2500);
});
await shot('live-connect', async (p) => {
  await play(p);
  await p.getByTestId('r5-live-button').click();
  await p.getByTestId('r5-live-sheet').waitFor();
  await p.waitForTimeout(800);
});
await shot('learn-check', async (p) => {
  await p.goto(`${site}?view=learn`);
  await p.waitForLoadState('networkidle');
  await p.waitForTimeout(2500);
});
await shot('workbench-results', async (p) => {
  await p.goto(`${site}?view=workbench`);
  const run = p.locator('.wb-runbar button[type=submit]');
  await run.waitFor({ timeout: 120000 });
  await run.click();
  await p.waitForFunction(() => /of \d+ runs/.test(document.querySelector('.wb-results h2')?.textContent ?? '') && !/Running/.test(document.querySelector('.wb-runbar button')?.textContent ?? ''), null, { timeout: 300000 });
  await p.locator('.wb-results').scrollIntoViewIfNeeded();
  await p.waitForTimeout(1000);
});
await shot('studio', async (p) => {
  await p.goto(`${site}?view=workbench&tab=studio`);
  await p.waitForSelector('[data-testid="studio-run"]:not([disabled])', { timeout: 180000 });
  await p.getByTestId('studio-run').click();
  await p.waitForSelector('[data-testid="studio-run"]:not([disabled])', { timeout: 180000 });
  await p.waitForTimeout(2000);
});
await shot('world-editor', async (p) => {
  await p.goto(`${site}?view=workbench&tab=editor`);
  await p.waitForLoadState('networkidle');
  await p.waitForTimeout(2500);
});
await b.close();
process.exit(failed ? 1 : 0);
