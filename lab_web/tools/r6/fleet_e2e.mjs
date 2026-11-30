// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/*
 * R6.B3: the Fleet view end to end in a real browser (MODEL only).
 *
 * Compare: multi-depot-30 m003 (4 COCOs crossing a rack aisle head on), Independent A* against
 * CBS, run in the browser; each pane's status and chain must equal CPython's record of the same
 * run (NATIVE: the JSON tools/r6/fleet_native.py printed for those run indices). A Workbench
 * row's link (#xexp=..&xrun=i) opens that run. Free Drive: robot_1 driven by the arrow key for a
 * few seconds moves; the others' frames are namespaced. Screenshots: desktop, and the emulated
 * Nothing Phone (1) both ways (viewport only; not a real phone).
 *
 *   node tools/r6/fleet_e2e.mjs SITE OUT_DIR NATIVE_JSON [chromium|firefox]
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, firefox } from 'playwright';
import { nothingPhone1 } from '../phone/nothing-phone-1.mjs';

const [site, out, nativePath, which = 'chromium'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const native = JSON.parse(readFileSync(nativePath, 'utf-8')).runs;
const SPEC = { schema: 'coco.experiment.v1', title: 'Fleet: planners compared', world: 'coco_depot_v1', family: 'multirobot', seed: 1,
  algorithms: [{ name: 'independent' }, { name: 'prioritised' }, { name: 'cbs' }], scenarios: { kind: 'suite', id: 'multi-depot-30', version: 1 },
  limits: { max_ticks: 6000 } };
const b64 = (s) => Buffer.from(s, 'utf-8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b = await (which === 'firefox' ? firefox : chromium).launch({ headless: true,
  ...(which === 'chromium' ? { args: ['--enable-gpu', '--use-angle=gl', '--ignore-gpu-blocklist'] } : {}) });
const rec = { browser: which, steps: {}, page_errors: [] };
const shots = [];
try {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => rec.page_errors.push(e.message));
  // 1. Compare: scenario m003 (index 2), A = independent (run 2), B = CBS (run 62)
  const t0 = Date.now();
  await page.goto(`${site}?view=fleet`);
  await page.getByTestId('fleet-run').waitFor({ timeout: 180000 });
  await page.waitForFunction(() => !document.querySelector('[data-testid=fleet-run]')?.disabled, null, { timeout: 180000 });
  await page.getByTestId('fleet-run').click();
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=fleet-status]').length === 2, null, { timeout: 1500000 });
  const panes = await page.locator('.fleet-pane').evaluateAll((els) => els.map((el) => ({
    status: el.querySelector('[data-testid=fleet-status]')?.textContent, chain: el.querySelector('code')?.textContent })));
  rec.steps.compare = { seconds: (Date.now() - t0) / 1000, panes,
    native: [2, 62].map((i) => ({ status: native[i].status, chain: native[i].chain.slice(0, 12) })) };
  rec.steps.compare.match = panes.every((p, k) => p.status === rec.steps.compare.native[k].status && p.chain === rec.steps.compare.native[k].chain);
  await page.locator('.fleet-scrub input').fill('120');
  await page.screenshot({ path: join(out, `${which}_compare_desktop.png`) }); shots.push(`${which}_compare_desktop.png`);
  // 2. a Workbench row's link: the prioritised run of m003 (run 32)
  await page.goto(`${site}?view=fleet&xrun=32#xexp=${b64(JSON.stringify(SPEC))}`);
  await page.getByTestId('fleet-linked').waitFor({ timeout: 120000 });
  await page.locator('[data-testid=fleet-status]').waitFor({ timeout: 1500000 });
  const linked = { status: await page.getByTestId('fleet-status').textContent(), chain: await page.locator('.fleet-pane code').first().textContent() };
  rec.steps.linked = { ...linked, native: { status: native[32].status, chain: native[32].chain.slice(0, 12) } };
  rec.steps.linked.match = linked.status === native[32].status && linked.chain === native[32].chain.slice(0, 12);
  // 3. Free Drive on m003: drive robot_1 forward for 4 s
  await page.goto(`${site}?view=fleet`);
  await page.getByRole('button', { name: 'Free Drive' }).click();
  await page.getByTestId('fleet-free-start').waitFor({ timeout: 180000 });
  await page.waitForFunction(() => !document.querySelector('[data-testid=fleet-free-start]')?.disabled, null, { timeout: 180000 });
  await page.getByTestId('fleet-free-start').click();
  await page.getByTestId('fleet-free-status').waitFor({ timeout: 180000 });
  const before = await page.getByTestId('fleet-free-status').textContent();
  await page.keyboard.down('ArrowUp'); await page.waitForTimeout(4000); await page.keyboard.up('ArrowUp');
  await page.waitForTimeout(1500);
  const after = await page.getByTestId('fleet-free-status').textContent();
  const pos = (s) => /robot_1 at \(([-\d.]+), ([-\d.]+)\)/.exec(s)?.slice(1).map(Number);
  const [p0, p1] = [pos(before), pos(after)];
  const frames = await page.getByTestId('fleet-frames').textContent();
  rec.steps.free = { before: before.replace(/\s+/g, ' ').slice(0, 220), after: after.replace(/\s+/g, ' ').slice(0, 300),
    moved_m: p0 && p1 ? Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) : null, namespaced: /robot_2\/base_link/.test(frames) && /robot_1\/odom/.test(frames),
    rate: /running at ([\d.]+)×/.exec(after)?.[1] ?? null };
  await page.screenshot({ path: join(out, `${which}_free_desktop.png`) }); shots.push(`${which}_free_desktop.png`);
  await page.getByRole('button', { name: 'Stop' }).click().catch(() => {});
  await ctx.close();
  // 4. the emulated phone, both ways: the view lays out (Compare before a run, Free Drive started)
  for (const landscape of [false, true]) {
    const pc = await b.newContext(nothingPhone1(landscape));
    const pp = await pc.newPage();
    pp.on('pageerror', (e) => rec.page_errors.push(e.message));
    await pp.goto(`${site}?view=fleet`);
    await pp.getByTestId('fleet-run').waitFor({ timeout: 180000 });
    await pp.waitForFunction(() => !document.querySelector('[data-testid=fleet-run]')?.disabled, null, { timeout: 180000 });
    await pp.waitForTimeout(1500);
    const name = `${which}_compare_phone_${landscape ? 'landscape' : 'portrait'}.png`;
    await pp.screenshot({ path: join(out, name) }); shots.push(name);
    rec.steps[`phone_${landscape ? 'landscape' : 'portrait'}`] = { overflow_x: await pp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1) };
    await pc.close();
  }
  rec.pass = rec.steps.compare.match && rec.steps.linked.match && (rec.steps.free.moved_m ?? 0) > 0.3 && rec.steps.free.namespaced
    && !rec.steps.phone_portrait.overflow_x && !rec.steps.phone_landscape.overflow_x && rec.page_errors.length === 0;
} catch (e) {
  rec.error = String(e?.message ?? e).slice(0, 500);
  rec.pass = false;
}
rec.screenshots = shots;
writeFileSync(join(out, `${which}.json`), JSON.stringify(rec, null, 1));
console.log(JSON.stringify(rec));
await b.close();
process.exit(rec.pass ? 0 : 1);
