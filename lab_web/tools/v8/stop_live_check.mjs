// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V8 close: STOP on a deployed site, with a real touch (phone landscape, model Play).
 *
 *   G1_GPU=nvidia node tools/v8/stop_live_check.mjs SITE OUT.json
 *
 * Without G1_GPU the picture is drawn on the processor (as V8's record was: 95 to 150 ms). STOP then waits for the
 * picture being drawn, which takes longer since V9's world; on a graphics card, as a visitor has, it is a few ms.
 * - engages at once: the time from the finger's pointerdown to the button becoming the latched one, measured in
 *   the page (a MutationObserver), over 3 taps;
 * - a 300 ms hold and lift does not release;
 * - during a 1500 ms hold STOP stays latched (checked at 900 ms, after the 600 ms hold), says Let go, and releases
 *   only on the lift.
 * Evidence class: MODEL (the browser model on the live site; no ROS 2).
 */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { launchOptions, renderer } from '../g1/gpu.mjs';
import { nothingPhone1 } from '../phone/nothing-phone-1.mjs';

const [site, out] = process.argv.slice(2);
assert.ok(site && out, 'usage: stop_live_check.mjs SITE OUT.json');
const browser = await chromium.launch(launchOptions());
const r = { site, browser: browser.version(), started_utc: new Date().toISOString(), engage_ms: [], errors: [] };
try {
  const context = await browser.newContext(nothingPhone1(true));
  const p = await context.newPage();
  p.setDefaultTimeout(30000);
  p.on('pageerror', (e) => r.errors.push(String(e)));
  await p.addInitScript(() => {
    try { localStorage.setItem('coco.prefs.v1.tutorial', 'true'); } catch { /* none */ }
    window.__stopTimes = [];
    addEventListener('pointerdown', (e) => { if (e.target?.closest?.('[data-testid=hud-stop]')) window.__stopDown = e.timeStamp; }, { capture: true });
    new MutationObserver((ms) => { for (const m of ms) if (m.attributeName === 'data-testid' && m.target.getAttribute('data-testid') === 'hud-release' && window.__stopDown != null) { window.__stopTimes.push(performance.now() - window.__stopDown); window.__stopDown = null; } })
      .observe(document, { subtree: true, attributes: true, attributeFilter: ['data-testid'] });
  });
  await p.goto(`${site}?view=play&game=free&world=depot`, { waitUntil: 'domcontentloaded' });
  r.build = await p.locator('meta[name=coco-build]').getAttribute('content');
  r.renderer = await renderer(p);
  await p.locator('[data-testid=g1-play]:not([disabled])').waitFor({ timeout: 240000 });
  await p.getByTestId('g1-play').click();
  const cdp = await context.newCDPSession(p);
  const centre = async (id) => { const b = await p.getByTestId(id).boundingBox(); return { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) }; };
  const touch = async (type, c) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [c] });
  const label = () => p.evaluate(() => document.querySelector('.dr-stop span:not(.cl-sr)')?.textContent ?? null);
  const latched = () => p.getByTestId('hud-release').isVisible();
  for (let i = 0; i < 3; i++) {
    const c = await centre('hud-stop');
    await touch('touchStart', c); await touch('touchEnd');
    await p.getByTestId('hud-release').waitFor({ timeout: 5000 });
    await p.waitForTimeout(400);
    if (i < 2) { await p.keyboard.press('KeyR'); await p.getByTestId('hud-stop').waitFor({ timeout: 5000 }); await p.waitForTimeout(300); }
  }
  r.engage_ms = (await p.evaluate(() => window.__stopTimes)).map((x) => Math.round(x * 10) / 10);
  // still latched from the 3rd tap
  const c = await centre('hud-release');
  await touch('touchStart', c); await p.waitForTimeout(300); await touch('touchEnd'); await p.waitForTimeout(1200);
  r.short_hold_300ms_released = !(await latched());
  await touch('touchStart', c); await p.waitForTimeout(900);
  r.during_hold_900ms = { latched: await latched(), label: await label() };
  await p.waitForTimeout(600); await touch('touchEnd'); await p.waitForTimeout(1200);
  r.after_lift_1500ms_released = !(await latched());
  r.checks = {
    engages_at_once: r.engage_ms.length === 3 && r.engage_ms.every((x) => x < 250),
    short_hold_does_not_release: r.short_hold_300ms_released === false,
    stays_latched_while_held: r.during_hold_900ms.latched === true,
    says_let_go_after_600ms: r.during_hold_900ms.label === 'Let go',
    releases_on_lift: r.after_lift_1500ms_released === true,
    no_page_errors: r.errors.length === 0,
  };
  r.pass = Object.values(r.checks).every(Boolean);
} catch (e) { r.error = String(e).slice(0, 800); r.pass = false; }
await browser.close();
writeFileSync(out, JSON.stringify(r, null, 1) + '\n');
console.log(JSON.stringify({ pass: r.pass, checks: r.checks, engage_ms: r.engage_ms, during: r.during_hold_900ms, error: r.error }));
process.exitCode = r.pass ? 0 : 1;
