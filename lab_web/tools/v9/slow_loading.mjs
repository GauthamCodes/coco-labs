// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: what Drive's loading screen says while it is slow: a first visit on an emulated phone (4x CPU, 4G).
 *
 *   node tools/v9/slow_loading.mjs SITE OUT_DIR [--at 3,10,17,24] [--size landscape|portrait|desktop] [--hold-3d 40]
 *
 * --hold-3d S answers the 3D files S seconds late, with no other throttling: the robot model is ready long before the
 * world can be drawn, which is when the V8 screen showed four messages at once.
 *
 * One picture at each time, and every separate line of text on the screen, so two messages at once are countable.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { launchOptions } from '../g1/gpu.mjs';
import { throttlePhone } from '../phone/nothing-phone-1.mjs';
import { SIZES } from './look.mjs';
const [site, out, ...rest] = process.argv.slice(2);
const opt = (k, d) => (rest.includes(k) ? rest[rest.indexOf(k) + 1] : d);
const size = opt('--size', 'landscape'), at = opt('--at', '3,10,17,24').split(',').map(Number);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch(launchOptions());
const context = await browser.newContext(SIZES[size]);
const p = await context.newPage();
const hold = Number(opt('--hold-3d', 0));
if (hold) await context.route(/\/assets3d\/|\.glb/, async (route) => { await new Promise((r) => setTimeout(r, hold * 1000)); await route.continue().catch(() => {}); });
else await throttlePhone(context, p, true);
const t0 = Date.now();
void p.goto(new URL('?view=play&game=free&world=depot&seed=1', site).href).catch(() => {});
const seen = [];
for (const s of at) {
  await p.waitForTimeout(Math.max(0, t0 + s * 1000 - Date.now()));
  await p.screenshot({ path: join(out, `loading-${hold ? 'held-' : ''}${size}-${s}s.jpg`), type: 'jpeg', quality: 78, timeout: 60000 });
  seen.push({ at_s: s, taken_s: +((Date.now() - t0) / 1000).toFixed(1), lines: await p.evaluate(() => (document.body.innerText || '').split('\n').map((l) => l.trim()).filter(Boolean)) });
}
await browser.close();
writeFileSync(join(out, `loading-${hold ? 'held-' : ''}${size}.json`), JSON.stringify({ schema: 'coco.v9.slow_loading', site, size, phone: hold ? `3D files held back ${hold} s, no throttling` : 'emulated, 4x CPU, emulated 4G', seen }, null, 1) + '\n');
for (const s of seen) console.log(`${s.taken_s} s: ${s.lines.join(' | ')}`);
