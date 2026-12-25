// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: whole pages as pictures, from the top to the footer, after everything on them has been in sight and has come to rest: to be put beside the target, and
 * to be looked at in the three shapes the site is checked on. It also says when something is wider than the screen, cut off, or smaller than 16 px.
 *
 *   node tools/v10/page.mjs SITE OUTDIR NAME=QUERY [NAME=QUERY …] [--shapes wide,tall,side] [--wait ms] [--gpu nvidia|none] [--still]      (--still: with less movement, so that what runs shows its end)
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const args = process.argv.slice(2), opt = (n, d) => { const k = args.indexOf(n); return k < 0 ? d : args.splice(k, 2)[1]; }, shapes = opt('--shapes', 'wide,tall,side').split(','), wait = Number(opt('--wait', 700)), gpu = opt('--gpu', 'nvidia'), still = args.includes('--still'), [site, out, ...pages] = args.filter((a) => a !== '--still');
const SHAPE = { wide: [1440, 900, 1], tall: [412, 915, 2], side: [915, 412, 1.5] }, env = gpu === 'nvidia' ? { ...process.env, __NV_PRIME_RENDER_OFFLOAD: '1', __EGL_VENDOR_LIBRARY_FILENAMES: '/usr/share/glvnd/egl_vendor.d/10_nvidia.json' } : process.env;
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: gpu === 'none' ? [] : ['--use-angle=gl-egl', '--ignore-gpu-blocklist', '--enable-gpu'], env });
const jobs = pages.flatMap((p) => shapes.map((s) => [p.slice(0, p.indexOf('=')), p.slice(p.indexOf('=') + 1), s]));
await Promise.all(Array.from({ length: Math.min(5, jobs.length) }, async () => {
  for (let job = jobs.shift(); job; job = jobs.shift()) {
    const [name, query, shape] = job, [width, height, deviceScaleFactor] = SHAPE[shape], touch = shape !== 'wide', page = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor, isMobile: touch, hasTouch: touch, ignoreHTTPSErrors: true, reducedMotion: still ? 'reduce' : 'no-preference' })).newPage(), said = [];
    page.on('pageerror', (e) => said.push(`page error ${String(e).slice(0, 200)}`));
    try {
      await page.goto(site + query, { waitUntil: 'load' }); await page.waitForSelector('main'); await page.waitForTimeout(500);
      for (let y = 0, end = await page.evaluate(() => document.documentElement.scrollHeight); y < end; y += Math.round(height * 0.6)) { await page.evaluate((v) => window.scrollTo(0, v), y); await page.waitForTimeout(110); end = await page.evaluate(() => document.documentElement.scrollHeight); }
      await page.waitForFunction(() => [...document.images].every((i) => i.complete), null, { timeout: 8000 }).catch(() => said.push('a picture did not load')); await page.waitForTimeout(wait);
      said.push(...await page.evaluate(() => {
        const w = document.documentElement.clientWidth, bad = [], name = (e) => `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}${typeof e.className === 'string' && e.className ? '.' + e.className.split(' ')[0] : ''} "${(e.textContent || '').trim().slice(0, 30)}"`, seen = (e) => { const s = getComputedStyle(e); return s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0; };
        if (document.documentElement.scrollWidth > w + 1) bad.push(`the page is ${document.documentElement.scrollWidth} px wide`);
        const small = new Map();
        for (const e of document.querySelectorAll('body *')) {
          if (!seen(e) || e.closest('.cl-sr, [hidden], svg defs, script, style')) continue;
          const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()), b = e.getBoundingClientRect();
          if (own && b.width && parseFloat(getComputedStyle(e).fontSize) < 15.9 && !e.closest('sup, sub')) small.set(`${getComputedStyle(e).fontSize} ${name(e)}`, 1);
          if (own && b.width && (b.right > w + 2 || b.left < -2) && !e.closest('[style*="overflow"], pre, .rs-scroll, table')) { let p = e.parentElement, inside = false; while (p && !inside) { inside = /auto|scroll|hidden|clip/.test(getComputedStyle(p).overflowX) && p !== document.body; p = p.parentElement; } if (!inside) bad.push(`beyond the edge: ${name(e)}`); }
        }
        return [...bad.slice(0, 5), ...[...small.keys()].slice(0, 5).map((s) => `small: ${s}`)];
      }));
      await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(80); await page.screenshot({ path: join(out, `${name}-${shape}.png`), fullPage: true });
    } catch (e) { said.push(String(e).slice(0, 200)); }
    console.log(name, shape, said.length ? said.join(' | ') : 'ok'); await page.context().close();
  }
}));
await browser.close();
