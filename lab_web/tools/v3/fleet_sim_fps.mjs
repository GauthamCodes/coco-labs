// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/*
 * V3 (Part B): the fleet in the 3D SIM view -- 4 robots (multi-depot-30 m003), Free Drive -- frame rate on the
 * emulated Nothing Phone (1) (landscape, 4x CPU throttle, the page's default quality tier) and on desktop.
 * The rate is the scene's own requestAnimationFrame count per second (FleetSim3D.fps), sampled once a second for
 * 15 s after the robots are moving. Emulation (viewport, touch, CPU throttle), not a phone.
 *
 *   node tools/v3/fleet_sim_fps.mjs SITE OUT_DIR
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { nothingPhone1, throttlePhone } from '../phone/nothing-phone-1.mjs';

const [site, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ headless: true, args: ['--enable-gpu', '--use-angle=gl', '--ignore-gpu-blocklist'] });
const rec = { scenario: 'multi-depot-30 m003 (4 robots)', runs: {} };
for (const [name, opts, throttle] of [['phone_landscape', nothingPhone1(true), true], ['desktop', { viewport: { width: 1280, height: 800 } }, false]]) {
  const ctx = await b.newContext(opts);
  await ctx.addInitScript(() => { try { localStorage.setItem('coco.prefs.v1.welcome', 'true'); } catch { /* none */ } });
  const p = await ctx.newPage();
  const r = { renderer: null, samples: [] };
  try {
    await p.goto(`${site}?view=workbench&tab=fleet`);
    await p.getByRole('button', { name: 'Free Drive' }).click({ timeout: 120000 });
    await p.getByTestId('fleet-free-start').waitFor({ timeout: 180000 });
    await p.waitForFunction(() => !document.querySelector('[data-testid=fleet-free-start]')?.disabled, null, { timeout: 180000 });
    if (throttle) await throttlePhone(ctx, p);
    await p.getByTestId('fleet-free-start').click();
    await p.getByTestId('fleet-free-status').waitFor({ timeout: 180000 });
    await p.waitForTimeout(5000);
    r.renderer = await p.evaluate(() => { const gl = document.querySelector('[data-testid=fleet-sim3d]')?.getContext('webgl2'); const d = gl?.getExtension('WEBGL_debug_renderer_info'); return d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : null; });
    r.tier = await p.evaluate(() => window.__fleetSim?.tier ?? null);
    for (let k = 0; k < 15; k++) { await p.waitForTimeout(1000); r.samples.push(await p.evaluate(() => Math.round((window.__fleetSim?.fps ?? 0) * 10) / 10)); }
    r.robots = await p.evaluate(() => (document.querySelector('[data-testid=fleet-free-status]')?.textContent ?? '').match(/robot_\d/g)?.length ?? 0);
    const s = [...r.samples].sort((a, c) => a - c);
    r.median_fps = s[Math.floor(s.length / 2)]; r.min_fps = s[0];
    await p.screenshot({ path: join(out, `fleet_sim3d_${name}.png`) });
  } catch (e) { r.error = String(e?.message ?? e).slice(0, 300); }
  rec.runs[name] = r;
  await ctx.close();
}
writeFileSync(join(out, 'fleet_sim_fps.json'), JSON.stringify(rec, null, 1));
console.log(JSON.stringify(rec, null, 1));
await b.close();
