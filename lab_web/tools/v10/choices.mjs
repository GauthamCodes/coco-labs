// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: what somebody can press on each page of the header, on the driving screen and behind Pause, on a computer: links, buttons, fields and folds that are
 * drawn, each name once. It reads V9's pages too, so that both can be counted the same way.
 *
 *   node tools/v10/choices.mjs OUT.json NAME=SITE [NAME=SITE …]
 */
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { launchOptions } from '../g1/gpu.mjs';

const [out, ...sites] = process.argv.slice(2), PAGES = { home: '', drive: '?view=play', learn: '?view=learn', build: '?view=urdf', research: '?view=workbench', ros2: '?view=ros2' };
const browser = await chromium.launch(launchOptions()), report = { schema: 'coco_lab.v10_choices', when: new Date().toISOString(), window: '1440 x 900', sites: {} };
const names = (page, root) => page.evaluate((root) => {
  const seen = new Set();
  for (const e of document.querySelector(root)?.querySelectorAll('a[href], button, select, summary, [role=radio], [role=slider], input, label:has(input[type=file])') ?? []) {
    const r = e.getBoundingClientRect(); if (e.disabled || r.width < 2 || r.height < 2 || !e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
    seen.add((e.getAttribute('aria-label') ?? e.innerText ?? '').trim().replace(/\s+/g, ' ').slice(0, 60) || e.tagName.toLowerCase());
  }
  return [...seen];
}, root);
const fresh = async () => (await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' })).newPage();
for (const [name, site] of sites.map((s) => [s.slice(0, s.indexOf('=')), s.slice(s.indexOf('=') + 1)])) {
  const got = report.sites[name] = {};
  await Promise.all(Object.entries(PAGES).map(async ([id, q]) => {
    const page = await fresh(); await page.goto(site + q); await page.waitForTimeout(id === 'build' ? 7000 : 3500);
    got[id] = await names(page, 'main'); if (id === 'home') { got.header = await names(page, 'header'); got.footer = await names(page, 'footer'); }
    await page.context().close();
  }));
  const page = await fresh(); await page.goto(`${site}?view=play&game=free&world=depot`);
  const press = page.getByTestId('g1-play');   // V9 had a page in between
  for (let k = 0; k < 300 && !await page.evaluate(() => document.querySelector('main[data-ready=true]') && window.__cocoGame?.tick?.tick > 25); k++) { if (await press.count()) await press.click({ timeout: 500 }).catch(() => {}); await page.waitForTimeout(200); }
  await page.waitForTimeout(3000); got.driving = await names(page, 'main'); await page.getByTestId('g1-pause').click(); await page.waitForTimeout(700); got.pause = await names(page, '[data-testid=g1-pause-menu]'); await page.context().close();
}
await browser.close(); writeFileSync(out, JSON.stringify(report, null, 1) + '\n');
for (const id of Object.keys(Object.values(report.sites)[0])) console.log(id.padEnd(10), Object.entries(report.sites).map(([n, g]) => `${n} ${g[id].length}`).join('   '));
