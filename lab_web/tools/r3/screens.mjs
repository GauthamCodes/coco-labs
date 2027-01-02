// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * R3.9: screenshots of what R3 changed, for Gautham's look review (a soft gate), and the checks a
 * reviewer would make by eye: the Leaderboard's control/localisation boards and Contacts column, the
 * Model vs ROS 2 tab, About's Cite and "Reproduce this paper". Desktop 1440x1000 and the emulated
 * Nothing Phone (1) in both orientations (never the real phone).
 *
 *   node tools/r3/screens.mjs SITE OUT_DIR
 *
 * Writes OUT_DIR/*.png and OUT_DIR/screens.json; exit 1 when a check fails.
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { nothingPhone1 } from '../phone/nothing-phone-1.mjs';

const [site, out] = process.argv.slice(2);
if (!site || !out) { console.error('usage: screens.mjs SITE OUT_DIR'); process.exit(2); }
mkdirSync(out, { recursive: true });
const report = { site, steps: [] };
const step = (name, ok, detail = {}) => { report.steps.push({ name, ok: !!ok, ...detail }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`); };
const PAGES = [
  ['leaderboard', '?view=workbench&tab=leaderboard', '[data-testid="leaderboard"] h2'],
  ['model-vs-ros2', '?view=workbench&tab=gap', '[data-testid="model-vs-ros2"] h2, [data-testid="gap-pending"]'],
  ['about', '?view=about', '[data-testid="reproduce-paper"]'],
];
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
try {
  const desk = await browser.newContext({ viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block' });
  const page = await desk.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  for (const [name, q, sel] of PAGES) {
    await page.goto(site + q, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector(sel, { timeout: 120000 });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: join(out, `desktop-${name}.png`), fullPage: true });
    if (name === 'leaderboard') {
      // every set in the list of sets, one after the other
      const sets = await page.$$eval('[data-testid="leaderboard"] nav a', (as) => as.map((a) => a.getAttribute('href')));
      const boards = [];
      for (const href of sets) {
        await page.evaluate((h) => { location.hash = h; }, href);
        await page.waitForSelector(`[data-testid="${href.slice(1)}"]`, { timeout: 30000 });
        boards.push(await page.$eval('[data-testid="leaderboard"] table', (t, id) => ({ id, stopped: /stopped by/i.test(t.querySelector('thead').textContent) }), href.slice(1)));
      }
      const tiers = await page.$$('[data-testid="lb-tiers"]');
      const submit = await page.$('[data-testid="lb-submit"]');
      const driving = boards.filter((b) => /control/.test(b.id));
      step('leaderboard: boards for driving and for knowing where it is', driving.length > 0 && boards.some((b) => /localisation/.test(b.id)), { boards });
      step('leaderboard: every driving board says how often something stopped it', driving.length > 0 && driving.every((b) => b.stopped));
      step('leaderboard: how hard the routes were, and how to add a method', tiers.length > 0 && !!submit, { tiers: tiers.length });
    }
    if (name === 'model-vs-ros2') {
      const pending = await page.$('[data-testid="gap-pending"]');
      const tables = await page.$$('[data-testid="gap-contents"] .tl-pairs li');
      step('model vs ROS 2: the pairs are shown (not the pending note)', !pending && tables.length > 0, { pairs: tables.length });
    }
    if (name === 'about') {
      const href = await page.getAttribute('[data-testid="reproduce-paper"]', 'href');
      step('about: the Reproduce link is a same-site experiment link', /^\/coco-labs\/\?/.test(href ?? ''), { href });
    }
  }
  step('desktop: no page errors', errors.length === 0, { errors });
  for (const landscape of [true, false]) {
    const tag = landscape ? 'phone-landscape' : 'phone-portrait';
    const pc = await browser.newContext({ ...nothingPhone1(landscape), serviceWorkers: 'block' });
    const p = await pc.newPage();
    for (const [name, q, sel] of PAGES) {
      await p.goto(site + q, { waitUntil: 'domcontentloaded' });
      await p.waitForSelector(sel, { timeout: 120000 });
      await p.waitForTimeout(1500);
      const overflow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      step(`${tag} (emulated) ${name}: no sideways page scroll`, overflow <= 1, { overflow });
      await p.screenshot({ path: join(out, `${tag}-${name}.png`) });
    }
    await pc.close();
  }
} finally {
  await browser.close();
  report.passed = report.steps.every((s) => s.ok);
  writeFileSync(join(out, 'screens.json'), JSON.stringify(report, null, 1) + '\n');
}
console.log(report.passed ? 'R3 SCREENS PASS' : 'R3 SCREENS FAIL');
process.exit(report.passed ? 0 : 1);
