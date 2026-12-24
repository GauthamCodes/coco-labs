// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * No page goes blank when the browser gives no WebGL (the deployed site did, in Brave, 2026-10-24: one failed 3D context
 * unmounted the whole app). With WebGL refused (--disable-webgl): Home keeps its picture and its links; Drive says what to
 * try and links to what works without 3D; a recording says so where its picture would be, and its facts can be read;
 * Compare, the list of recordings, a chapter of Learn and About need no 3D and are whole. With WebGL working nothing
 * changes. Exit 1 on any blank page or page error.
 *
 *   node tools/webgl_fallback_check.mjs SITE [OUT.json] [SHOT_DIR]
 *
 * SHOT_DIR: a screenshot of every page with WebGL refused (<page>.png).
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const [site, out, shots] = process.argv.slice(2);
if (shots) mkdirSync(shots, { recursive: true });
/** The pages; `without`: what must be there when there is no 3D, `whole`: what must be there in any case. */
const PAGES = [
  ['home', '', { whole: '[data-testid="home-drive"]' }],
  ['drive', '?view=play&game=free&world=depot', { without: '[data-testid="page-error"][data-webgl="false"] [data-testid="no-webgl-links"] a[href$="?view=learn"]', whole: 'body' }],
  ['recording', '?view=research&casefile=lab5_crossing_dwb_1', { without: '[data-testid="arena-no-3d"]', whole: '[data-testid="facts"]' }],
  ['compare', '?view=compare', { whole: '[data-testid="compare-workspace"][data-ready="true"]' }],
  ['recordings', '?view=research', { whole: '[data-testid="test-lab5-move"] .rc-marks a' }],
  ['chapter', '?view=learn&lesson=astar-vs-dijkstra', { whole: '[data-testid="option-0"]' }],
  ['about', '?view=about', { whole: '[data-testid="about"]' }],
];
const rows = [];
for (const [mode, args] of [['webgl-refused', ['--disable-webgl', '--disable-3d-apis']], ['webgl-ok', ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist']]]) {
  const b = await chromium.launch({ args });
  await Promise.all(PAGES.map(async ([page, q, { without, whole }]) => {
    const p = await (await b.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' })).newPage(), errors = [];
    p.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
    await p.goto(site + q, { timeout: 90000 });
    const there = (sel) => p.locator(sel).first().waitFor({ state: 'visible', timeout: 60000 }).then(() => true, () => false);
    const seen = await there(whole), said = without && mode === 'webgl-refused' ? await there(without) : true;
    await p.waitForTimeout(3000);   // a late failure
    const text = (await p.locator('body').innerText()).trim(), quiet = mode === 'webgl-refused' || !without || !(await p.locator(without).count());
    const ok = text.length > 0 && errors.length === 0 && seen && said && quiet;
    if (shots && mode === 'webgl-refused') await p.screenshot({ path: `${shots}/${page}.png` });
    rows.push({ mode, page, ok, seen, said, quiet, blank: text.length === 0, errors });
    console.log(mode, page, ok ? 'ok' : 'FAILED', JSON.stringify({ seen, said, quiet }), errors.join(' | '));
    await p.context().close();
  }));
  await b.close();
}
const passed = rows.every((r) => r.ok);
if (out) writeFileSync(out, JSON.stringify({ site, passed, rows }, null, 1) + '\n');
process.exitCode = passed ? 0 : 1;
