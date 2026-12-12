// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V6.6: Play's top HUD on a portrait phone (chase_hud_check covers landscape). Free Drive with the Park challenge
 * running, at the emulated Nothing Phone (1) portrait 412 x 915 and a narrow 360 x 740: no two of the minimap, help,
 * title, evidence chip, challenge card and each top-right button may overlap, and no horizontal overflow.
 *
 *   G1_GPU=nvidia node tools/v6/portrait_hud_check.mjs SITE OUT.json
 */
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import { launchOptions } from '../g1/gpu.mjs';
import { nothingPhone1 } from '../phone/nothing-phone-1.mjs';
const [site, out] = process.argv.slice(2);
const rep = { site, when: new Date().toISOString(), device: 'emulated Nothing Phone (1) portrait viewport (no CPU throttle)', sizes: {} };
const b = await chromium.launch(launchOptions());
for (const [w, h] of [[412, 915], [360, 740]]) {
  const ctx = await b.newContext({ ...nothingPhone1(false), viewport: { width: w, height: h } });
  const p = await ctx.newPage();
  await p.addInitScript(() => { try { localStorage.setItem('coco.prefs.v1.tutorial', 'true'); } catch {} });
  await p.goto(`${site}?view=play&game=free&world=depot&tier=low&activity=park`);
  await p.waitForSelector('[data-testid="g1-play"]:not([disabled])', { state: 'attached', timeout: 300000 });
  const rot = p.getByTestId('g1-rotate-portrait');
  if (await rot.isVisible().catch(() => false)) await rot.click(); else await p.click('[data-testid="g1-play"]');
  await p.waitForSelector('.g1-top-right', { timeout: 60000 }); await p.waitForTimeout(2000);
  const r = await p.evaluate(() => { const bx = (s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), Math.round(r.top), Math.round(r.bottom)]; };
    const sels = ['[data-testid="minimap"]', '.g1-drive-help', '[data-testid="objective"]', '.g1-chip', '.v6-activity', ...[...document.querySelectorAll('.g1-top-right > *')].map((e, i) => `.g1-top-right > :nth-child(${i + 1})`)];
    const R = sels.map((s) => [s, document.querySelector(s)?.getBoundingClientRect()]).filter(([, r]) => r && r.width);
    const clash = []; for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) { const a = R[i][1], b = R[j][1]; if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) clash.push(`${R[i][0]} x ${R[j][0]}`); }
    return { clash, overflowX: document.documentElement.scrollWidth > innerWidth + 1, minimap: bx('[data-testid="minimap"]'), help: bx('.g1-drive-help'), pill: bx('[data-testid="objective"]'), right: [...document.querySelectorAll('.g1-top-right > *')].map((e) => { const r = e.getBoundingClientRect(); return [e.getAttribute('data-testid'), Math.round(r.left), Math.round(r.right), Math.round(r.top), Math.round(r.bottom)]; }) }; });
  rep.sizes[`${w}x${h}`] = r;
  await p.screenshot({ path: out.replace(/\.json$/, `-${w}x${h}.png`) });
  await ctx.close();
}
await b.close();
rep.pass = Object.values(rep.sizes).every((r) => r.clash.length === 0 && !r.overflowX);
writeFileSync(out, JSON.stringify(rep, null, 1));
console.log(JSON.stringify({ pass: rep.pass, clashes: Object.fromEntries(Object.entries(rep.sizes).map(([k, r]) => [k, r.clash])) }));
process.exit(rep.pass ? 0 : 1);
