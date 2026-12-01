// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/*
 * V3: the first visit's welcome. A fresh browser sees it (three steps, Next, Skip); the doors stay clickable
 * under it; once skipped it does not come back (prefs), and a visitor who has seen it never gets it. Screenshots
 * at desktop and the emulated Nothing Phone (1) both ways (viewport only).
 *
 *   node tools/v3/welcome_check.mjs SITE OUT_DIR
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { nothingPhone1 } from '../phone/nothing-phone-1.mjs';

const [site, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ headless: true, args: ['--enable-gpu', '--use-angle=gl', '--ignore-gpu-blocklist'] });
const rec = { steps: {} };
try {
  for (const [name, opts] of [['desktop', { viewport: { width: 1280, height: 800 } }], ['phone_portrait', nothingPhone1(false)], ['phone_landscape', nothingPhone1(true)]]) {
    const ctx = await b.newContext(opts);
    const p = await ctx.newPage();
    await p.goto(site);
    await p.getByTestId('welcome').waitFor({ timeout: 60000 });
    await p.waitForTimeout(2500);
    await p.screenshot({ path: join(out, `welcome_${name}.png`) });
    // the doors are not covered: each door's centre is a point the door itself receives
    const doors = await p.evaluate(() => ['title-play', 'title-learn', 'title-workbench'].map((id) => {
      const el = document.querySelector(`[data-testid="${id}"]`); if (!el) return [id, 'missing'];
      const r = el.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return [id, !!hit && (hit === el || el.contains(hit))];
    }));
    const s = { doors_reachable: Object.fromEntries(doors) };
    if (name === 'desktop') {
      for (let k = 0; k < 2; k++) await p.getByTestId('welcome-next').click();
      s.last_step_cta = await p.getByTestId('welcome-play').textContent();
      await p.getByTestId('welcome-skip').click();
      s.gone_after_skip = !(await p.getByTestId('welcome').isVisible().catch(() => false));
      await p.reload(); await p.waitForTimeout(3000);
      s.not_back_after_reload = !(await p.getByTestId('welcome').isVisible().catch(() => false));
    }
    rec.steps[name] = s;
    await ctx.close();
  }
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('coco.prefs.v1.welcome', 'true'); } catch { /* none */ } });
  const p = await ctx.newPage();
  await p.goto(site); await p.waitForTimeout(4000);
  rec.steps.seen_before = { shown: await p.getByTestId('welcome').isVisible().catch(() => false) };
  await ctx.close();
  const d = rec.steps.desktop;
  rec.pass = Object.values(rec.steps).filter((x) => x.doors_reachable).every((x) => Object.values(x.doors_reachable).every((v) => v === true))
    && d.gone_after_skip && d.not_back_after_reload && rec.steps.seen_before.shown === false;
} catch (e) { rec.error = String(e?.message ?? e).slice(0, 400); rec.pass = false; }
writeFileSync(join(out, 'welcome_check.json'), JSON.stringify(rec, null, 1));
console.log(JSON.stringify(rec));
await b.close();
process.exit(rec.pass ? 0 : 1);
