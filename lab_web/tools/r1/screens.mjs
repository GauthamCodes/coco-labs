// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * R1.0 / R1.9: before and after screenshots -- G1's four surfaces (title, Play,
 * Compare, Recordings) plus Learn and, after R1, the Workbench -- at 1440 x 900 and on
 * the emulated Nothing Phone (1) in landscape and portrait. Screenshots catch
 * regressions only; Gautham judges the look (README §9 rule 8).
 *
 *   node tools/r1/screens.mjs SITE OUTDIR [--surfaces title,play,...] [--play QUERY] [--play-click SEL]
 *
 * SITE is a served build (tools/perf/serve_dist.mjs). The emulated phone is viewport,
 * touch and a 4x CPU throttle on this machine's GPU (recorded), never a phone's.
 */
import { chromium } from 'playwright';
import { GPU, launchOptions, machine } from '../g1/gpu.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { nothingPhone1, throttlePhone } from '../phone/nothing-phone-1.mjs';

const [site, out, ...rest] = process.argv.slice(2);
const opt = (k, d) => { const i = rest.indexOf(k); return i >= 0 ? rest[i + 1] : d; };
const ALL = {
  title: { query: '', ready: '[data-testid="title"] canvas[data-scene-ready="true"], [data-testid="title"][data-ready="true"], [data-g1="title"][data-ready="true"]' },
  play: { query: opt('--play', '?view=play'), click: opt('--play-click', null), ready: 'canvas[data-scene-ready="true"], [data-g1="play"][data-ready="true"]', settle: 4000 },
  compare: { query: opt('--compare', '?view=compare'), ready: '[data-testid="compare-workspace"][data-ready="true"]' },
  recordings: { query: '?view=research', ready: '.recording-card' },
  learn: { query: '?view=learn', ready: '[data-testid="carry-on"], [data-testid="course-modules"], [data-testid="learn-page"], [data-testid="compare-workspace"][data-ready="true"]' },
  workbench: { query: '?view=workbench&tab=experiments', ready: '[data-testid="workbench"] .wb-builder' },
  benchmarks: { query: '?view=workbench&tab=benchmarks', ready: '[data-testid="bench-v1"]' },
  datasets: { query: '?view=workbench&tab=datasets', ready: '[data-testid="workbench"] h2' },
};
const names = opt('--surfaces', 'title,compare,recordings,learn').split(',');
const SURFACES = Object.fromEntries(names.map((n) => { if (!ALL[n]) throw new Error(`no surface ${n}`); return [n, ALL[n]]; }));
const PROFILES = [['desktop', { viewport: { width: 1440, height: 900 } }], ['phone-landscape', nothingPhone1(true)], ['phone-portrait', nothingPhone1(false)]];
mkdirSync(out, { recursive: true });
const browser = await chromium.launch(launchOptions());
const report = { site, when: new Date().toISOString(), gpu: GPU, machine: machine(), renderer: null, shots: [] };
for (const [profile, options] of PROFILES) {
  for (const [name, s] of Object.entries(SURFACES)) {
    const ctx = await browser.newContext({ ...options, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    if (profile.startsWith('phone')) await throttlePhone(ctx, page);
    await page.addInitScript(() => { try { localStorage.setItem('coco.prefs.v1.tutorial', 'true'); } catch { /* storage may be off */ } });
    const t0 = Date.now();
    let ready = true;
    try {
      await page.goto(site + s.query, { waitUntil: 'load' });
      if (s.click) { await page.waitForSelector(`${s.click}:not([disabled])`, { timeout: 180000 }); await page.click(s.click); }
      await page.waitForSelector(s.ready, { timeout: 180000 });
      await page.evaluate(() => window.dispatchEvent(new Event('coco:skip-tutorial')));
      await page.waitForTimeout(s.settle ?? 1500);
    } catch (e) { ready = false; errors.push('not ready: ' + String(e).split('\n')[0]); }
    if (!report.renderer) report.renderer = await page.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'); const d = g?.getExtension('WEBGL_debug_renderer_info'); return d ? g.getParameter(d.UNMASKED_RENDERER_WEBGL) : null; }).catch(() => null);
    const file = `${profile}-${name}.png`;
    await page.screenshot({ path: `${out}/${file}`, scale: 'css' });
    report.shots.push({ profile, surface: name, query: s.query, final_url: page.url().replace(site, ''), file, ready, ms: Date.now() - t0, errors });
    console.log(profile, name, ready ? 'ok' : 'NOT READY', errors.length ? errors.slice(0, 2) : '');
    await ctx.close();
  }
}
await browser.close();
report.note = 'Emulated Nothing Phone (1): viewport, touch, 4x CPU throttle; rendered by this machine (see renderer). Not a phone measurement.';
writeFileSync(`${out}/shots.json`, JSON.stringify(report, null, 1) + '\n');
