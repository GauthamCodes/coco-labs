// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/*
 * V3 (audit A-P0-3, A-P1-1, A-P1-12, A-P1-14): the emulated Nothing Phone (1) checks of the fixes.
 * - Compare and the Studio in portrait: the page must not scroll sideways; the widest elements are listed.
 * - Play in portrait: "Play in portrait" lifts the rotate gate.
 * - Play in landscape: with the first tutorial card up, a drag on the left half drives (odom moves).
 * Emulation (viewport and touch), not a phone.
 *
 *   node tools/v3/phone_probe.mjs SITE OUT_DIR
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { nothingPhone1 } from '../phone/nothing-phone-1.mjs';

const [site, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ headless: true, args: ['--enable-gpu', '--use-angle=gl', '--ignore-gpu-blocklist'] });
const rec = { device: 'emulated Nothing Phone (1)', steps: {} };
const wide = () => {
  const w = window.innerWidth, out = [];
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.right > w + 1) out.push({ tag: el.tagName.toLowerCase(), cls: String(el.className).slice(0, 60), right: Math.round(r.right), width: Math.round(r.width) });
  }
  return { scroll: document.documentElement.scrollWidth, inner: w, over: out.slice(0, 12) };
};
try {
  for (const [name, path] of [['compare', '?view=compare'], ['studio', '?view=workbench&tab=studio']]) {
    const ctx = await b.newContext(nothingPhone1(false));
    const p = await ctx.newPage();
    await p.goto(`${site}${path}`);
    await p.waitForTimeout(name === 'compare' ? 25000 : 8000);
    rec.steps[name] = await p.evaluate(wide);
    await p.screenshot({ path: join(out, `${name}_portrait.png`) });
    await ctx.close();
  }
  // Play in portrait: the rotate gate and its new option
  {
    const ctx = await b.newContext(nothingPhone1(false));
    await ctx.addInitScript(() => { try { localStorage.setItem('coco.prefs.v1.tutorial', 'true'); } catch { /* none */ } });
    const p = await ctx.newPage();
    await p.goto(`${site}?view=play&game=free&world=depot`);
    await p.getByTestId('g1-rotate-portrait').waitFor({ timeout: 120000 });
    const gateBefore = await p.locator('.g1-rotate').isVisible();
    await p.getByTestId('g1-rotate-portrait').click();
    await p.waitForTimeout(8000);
    rec.steps.portrait = { gate_before: gateBefore, gate_after: await p.locator('.g1-rotate').isVisible() };
    await p.screenshot({ path: join(out, 'play_portrait_after.png') });
    await ctx.close();
  }
  // Play in landscape: drag under the first tutorial card
  {
    const ctx = await b.newContext(nothingPhone1(true));
    const p = await ctx.newPage();
    await p.goto(`${site}?view=play&game=fetch_rush&seed=1`);
    await p.getByRole('button', { name: /^▶ PLAY$/ }).first().click({ timeout: 180000 });
    await p.getByTestId('g1-tutorial').waitFor({ timeout: 120000 });
    await p.waitForTimeout(500);
    const odom = async () => p.evaluate(() => (document.body.innerText.match(/\/cmd_vel[^\n]*/) || [])[0] ?? null);
    const before = await odom();
    const cdp = await ctx.newCDPSession(p);
    const pt = (x, y) => [{ x, y, id: 1 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(200, 260) });
    for (let k = 1; k <= 20; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(200, 260 - 4 * k) }); await p.waitForTimeout(100); }
    await p.waitForTimeout(1500);
    const during = await odom();
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    rec.steps.tutorial_drag = { tutorial_up: await p.getByTestId('g1-tutorial').isVisible().catch(() => false), cmd_vel_before: before, cmd_vel_during: during };
    await p.screenshot({ path: join(out, 'play_landscape_tutorial_drag.png') });
    await ctx.close();
  }
} catch (e) { rec.error = String(e?.message ?? e).slice(0, 400); }
writeFileSync(join(out, 'phone_probe.json'), JSON.stringify(rec, null, 1));
console.log(JSON.stringify(rec, null, 1));
await b.close();
