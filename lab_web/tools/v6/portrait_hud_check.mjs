// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V6.6, V9: Drive's HUD on a phone held upright (chase_hud_check covers landscape).
 * 2026-12-29 (Gautham: "play mode only needs to be in landscape"): a phone held upright, at the emulated Nothing Phone (1) portrait
 * 412 x 915 and a narrow 360 x 740, is asked to turn sideways: the screen that asks is there, nothing else can be pressed, nothing
 * drives and there is no way to drive upright. Turned sideways (the same sizes, swapped), the drive with the Park challenge begins
 * by itself, and no two of the map, the label with Pause, the challenge's line, the stick, the action button and STOP may overlap
 * or be cut off, and the page may not scroll sideways.
 *
 *   G1_GPU=nvidia node tools/v6/portrait_hud_check.mjs SITE OUT.json
 */
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import { launchOptions } from '../g1/gpu.mjs';
import { nothingPhone1 } from '../phone/nothing-phone-1.mjs';
import { DRIVE_HUD, hudGeometry } from '../v9/hud.mjs';
import { begin } from '../v10/begin.mjs';
const [site, out] = process.argv.slice(2);
const rep = { site, when: new Date().toISOString(), device: 'emulated Nothing Phone (1), held upright then turned sideways (no CPU throttle)', sizes: {} };
const b = await chromium.launch(launchOptions());
for (const [w, h] of [[412, 915], [360, 740]]) {
  const ctx = await b.newContext({ ...nothingPhone1(false), viewport: { width: w, height: h } });
  const p = await ctx.newPage();
  await p.goto(`${site}?view=play&game=free&world=depot&tier=low&activity=park`);
  await p.getByTestId('turn-phone').waitFor({ timeout: 60000 });
  const upright = await p.evaluate(() => ({ hud: getComputedStyle(document.querySelector('.dr-hud')).visibility, stop: !!document.querySelector('.dr-stop'),
    upright: !!document.querySelector('[data-testid=drive-upright]'), ticks: window.__cocoGame?.tick?.tick ?? 0 }));
  await p.screenshot({ path: out.replace(/\.json$/, `-${w}x${h}-upright.png`) });
  const asks = upright.hud === 'hidden' && !upright.stop && !upright.upright && upright.ticks === 0;
  await begin(p);   // turns the phone sideways (tools/v10/begin.mjs)
  await p.getByTestId('v6-activity-status').waitFor({ timeout: 60000 });
  await p.waitForTimeout(2000);
  const g = await hudGeometry(p);
  const missing = Object.keys(DRIVE_HUD).filter((k) => !g.parts.some((x) => x.name === k));
  const overflowX = await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  rep.sizes[`${w}x${h}`] = { asks, upright, clash: g.clashes, cut: g.cut, missing, overflowX, parts: Object.fromEntries(g.parts.map((x) => [x.name, [x.left, x.right, x.top, x.bottom].map(Math.round)])) };
  await p.screenshot({ path: out.replace(/\.json$/, `-${w}x${h}.png`) });
  await ctx.close();
}
await b.close();
rep.pass = Object.values(rep.sizes).every((r) => r.asks && !r.clash.length && !r.cut.length && !r.missing.length && !r.overflowX);
writeFileSync(out, JSON.stringify(rep, null, 1) + '\n');
console.log(JSON.stringify({ pass: rep.pass, sizes: Object.fromEntries(Object.entries(rep.sizes).map(([k, r]) => [k, { asks: r.asks, upright: r.upright, clash: r.clash, cut: r.cut, missing: r.missing }])) }));
process.exit(rep.pass ? 0 : 1);
