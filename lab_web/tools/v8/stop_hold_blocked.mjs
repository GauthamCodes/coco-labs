// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V8 close: STOP's hold-to-release survives a blocked main thread (the cause of live_play_controls' CI flake).
 *
 *   node tools/v8/stop_hold_blocked.mjs SITE OUT.json [--block-ms 2500]
 *
 * Phone landscape, model Play. Tap STOP (it latches), then hold the latched button with a real touch for 1.5 s of
 * wall time while the page's main thread is blocked for --block-ms: starting 50 ms after the finger goes down
 * ('during': the 600 ms timer and the release wait behind it), and already running when it goes down ('before':
 * the page sees the down and the up together, as behind CI's software-WebGL stalls). The hold lasted 1.5 s, so STOP must release. Then the same hold without a block (control), and a 200 ms
 * tap on the latched button, unblocked and with the block starting during it, which must NOT release (the old
 * timer released a 200 ms tap when the page stalled during it: its timer ran before the queued lift). Evidence class: MODEL (browser model; no ROS 2).
 */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { nothingPhone1 } from '../phone/nothing-phone-1.mjs';

const [site, out, ...rest] = process.argv.slice(2);
assert.ok(site && out, 'usage: stop_hold_blocked.mjs SITE OUT.json [--block-ms N]');
const bi = rest.indexOf('--block-ms');
const blockMs = bi >= 0 ? Number(rest[bi + 1]) : 2500;
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
const r = { site, blockMs, browser: browser.version(), cases: {}, errors: [] };
try {
  const context = await browser.newContext(nothingPhone1(true));
  const p = await context.newPage();
  p.setDefaultTimeout(30000);
  p.on('pageerror', (e) => r.errors.push(String(e)));
  await p.addInitScript(() => { try { localStorage.setItem('coco.prefs.v1.tutorial', 'true'); } catch { /* none */ } });
  await p.goto(`${site}?view=play&game=free&world=depot`, { waitUntil: 'domcontentloaded' });
  await p.locator('[data-testid=g1-play]:not([disabled])').waitFor({ timeout: 240000 });
  await p.getByTestId('g1-play').click();
  const cdp = await context.newCDPSession(p);
  const centre = async (id) => { const b = await p.getByTestId(id).boundingBox(); return { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) }; };
  const latch = async () => {
    const c = await centre('hud-stop');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [c] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await p.getByTestId('hud-release').waitFor({ timeout: 10000 });
  };
  // arriveMs: when the lift is dispatched, if later than holdMs; its timestamp still says holdMs (the finger came up
  // then, and the lift reached the page late, as a starved input path delivers it)
  const hold = async (name, holdMs, block, arriveMs = holdMs) => {
    await latch();
    await p.waitForTimeout(500);
    const c = await centre('hud-release');
    // 'during': the block starts 50 ms after the finger goes down; 'before': it is already running when the finger
    // goes down, so the page sees the finger's down and up only after it (both waited behind one CI stall)
    if (block) await p.evaluate(([ms, delay]) => { setTimeout(() => { const end = performance.now() + ms; while (performance.now() < end) { /* blocked */ } }, delay); }, [blockMs, block === 'before' ? 0 : 50]);
    if (block === 'before') await p.waitForTimeout(100);
    const t0 = Date.now() / 1000;
    const touched = cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [c], timestamp: t0 });
    if (block !== 'before') await touched;
    await p.waitForTimeout(arriveMs);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [], timestamp: t0 + holdMs / 1000 });
    await touched;
    await p.waitForTimeout((block ? blockMs : 0) + 1500);
    const released = await p.getByTestId('hud-stop').isVisible();
    r.cases[name] = { holdMs, arriveMs, blocked: block, released };
    if (!released) { // leave it released for the next case (R releases a latched STOP on desktop and phone alike)
      await p.keyboard.press('KeyR'); await p.getByTestId('hud-stop').waitFor({ timeout: 10000 });
    }
  };
  await hold('hold_1500_unblocked', 1500, false);
  await hold('hold_1500_blocked_during', 1500, 'during');
  await hold('hold_1500_blocked_before', 1500, 'before');
  await hold('tap_200_unblocked', 200, false);
  await hold('tap_200_blocked_during', 200, 'during');
  await hold('tap_200_blocked_lift_arrives_800', 200, 'during', 800);
  r.checks = {
    control_hold_releases: r.cases.hold_1500_unblocked.released === true,
    blocked_during_hold_releases: r.cases.hold_1500_blocked_during.released === true,
    blocked_before_hold_releases: r.cases.hold_1500_blocked_before.released === true,
    short_tap_does_not_release: r.cases.tap_200_unblocked.released === false,
    blocked_short_tap_does_not_release: r.cases.tap_200_blocked_during.released === false,
    late_lift_short_tap_does_not_release: r.cases.tap_200_blocked_lift_arrives_800.released === false,
    no_page_errors: r.errors.length === 0,
  };
  r.pass = Object.values(r.checks).every(Boolean);
} catch (e) {
  r.error = String(e).slice(0, 800); r.pass = false;
}
await browser.close();
writeFileSync(out, JSON.stringify(r, null, 1) + '\n');
console.log(JSON.stringify({ pass: r.pass, checks: r.checks, cases: r.cases, error: r.error }));
process.exitCode = r.pass ? 0 : 1;
