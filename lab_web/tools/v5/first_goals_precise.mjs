// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
// G1_GPU=nvidia node tools/v5/first_goals_precise.mjs SITE OUTPUT_DIR [desktop|landscape|portrait] [play|learn|develop]
//
// V5.5: the short first goals (play, learn, develop) along intent_paths.mjs's v4 route, timed with frame precision.
// Playwright's locator waits and clicks poll with a back-off: an element that appears 300 ms after
// the wait starts is seen at about 780 ms, and one at 800 ms at about 1,280 ms
// (docs/v5/data/v57-v4ref/playwright-quantization.txt). On a goal under 2 s that step is larger than
// the differences being compared. Here every wait polls on requestAnimationFrame (page.waitForFunction
// with polling 'raf'), so a click is issued within a frame of its target appearing and the
// goal's end is read within a frame. The endpoints match intent_paths.mjs's v4 path.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { nothingPhone1 } from '../phone/nothing-phone-1.mjs';
import { checkedRenderer, launchAudit, machine } from './audit_browser.mjs';

const [site, out, sizeFilter, intentFilter] = process.argv.slice(2);
assert.ok(site && out);
mkdirSync(out, { recursive: true });
const { browser, audit } = await launchAudit(chromium);
const profiles = { desktop: { viewport: { width: 1280, height: 900 } }, landscape: nothingPhone1(true), portrait: nothingPhone1(false) };

// Frame-precise waits: each resolves within one animation frame of its condition becoming true.
const raf = (p, fn, arg) => p.waitForFunction(fn, arg, { polling: 'raf', timeout: 120000 });
// The page's CSP forbids eval, so the visibility test is written out inside each predicate.
const byTestId = (p, id) => raf(p, id => {
  const el = document.querySelector(`[data-testid="${id}"]`);
  return !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden' && !el.disabled;
}, id);
const youAreHere = p => raf(p, () => [...document.querySelectorAll('nav')].some(n => /You are here/.test(n.textContent)));
const radio = (p, re) => raf(p, src => [...document.querySelectorAll('[role=radio]')].some(b => new RegExp(src, 'i').test(b.textContent) && b.getClientRects().length), re);

try {
  for (const [size, opts] of Object.entries(profiles)) {
    if (sizeFilter && sizeFilter !== size) continue;
    for (const intent of ['play', 'learn', 'develop']) {
      if (intentFilter && intentFilter !== intent) continue;
      const ctx = await browser.newContext(opts);
      const p = await ctx.newPage();
      const errors = [];
      p.on('pageerror', e => errors.push(e.message));
      const record = { site, size, intent, browser: browser.version(), gpu: audit.gpu, method: 'raf-polled waits', started: new Date().toISOString(), actions: [], errors };
      const wasm = {};
      ctx.on('request', r => { if (r.url().endsWith('/pyodide.asm.wasm')) wasm.start ??= performance.now(); });
      ctx.on('requestfinished', r => { if (r.url().endsWith('/pyodide.asm.wasm')) wasm.end ??= performance.now(); });
      const start = performance.now();
      const at = label => record.actions.push({ action: label, seconds: +((performance.now() - start) / 1000).toFixed(3) });
      try {
        await p.goto(site, { waitUntil: 'domcontentloaded' });
        record.build = await p.locator('meta[name=coco-build]').getAttribute('content');
        await byTestId(p, 'intent-' + intent);
        await p.getByTestId('intent-' + intent).click(); at(intent);
        await youAreHere(p);
        if (intent === 'play') {
          // As intent_paths.mjs: PLAY must be enabled (model and scene ready) before either start control works;
          // the portrait control is enabled earlier, and a tap before then starts nothing.
          await byTestId(p, 'g1-play');
          const target = size === 'portrait' ? 'g1-rotate-portrait' : 'g1-play';
          await byTestId(p, target);
          await p.getByTestId(target).click(); at('Start driving');
          await byTestId(p, 'objective');
          record.goal = 'Free Drive started, HUD visible';
        } else if (intent === 'learn') {
          await radio(p, 'Neither');
          await p.getByRole('radio', { name: /Neither/i }).click(); at('Make prediction');
          await byTestId(p, 'verdict');
          record.result = await p.getByTestId('verdict').innerText();
          assert.match(record.result, /Yes/);
          record.goal = 'Graded first prediction';
        } else {
          await byTestId(p, 'studio-ros2');
          const download = p.waitForEvent('download');
          await p.getByTestId('studio-ros2').click(); at('Export ROS 2 package');
          const pkg = await download;
          assert.equal(await pkg.failure(), null);
          record.result = pkg.suggestedFilename();
          assert.match(record.result, /\.zip$/);
          record.goal = 'Download the starter ROS 2 package';
        }
        record.seconds = +((performance.now() - start) / 1000).toFixed(3);
        if (wasm.start !== undefined && wasm.end !== undefined) record.wasm_download_seconds = +((wasm.end - wasm.start) / 1000).toFixed(3);
        record.renderer = await checkedRenderer(p);
        record.machine = machine();
        assert.deepEqual(errors, []);
        record.pass = true;
      } catch (e) {
        record.pass = false;
        record.failure = String(e).slice(0, 700);
        process.exitCode = 1;
      } finally {
        writeFileSync(join(out, `${size}-${intent}.json`), JSON.stringify(record, null, 2) + '\n');
        console.log(size, intent, record.pass, record.seconds ?? record.failure);
        await ctx.close();
      }
    }
  }
} finally { await browser.close(); }
