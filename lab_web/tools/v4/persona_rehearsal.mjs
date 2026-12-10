// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
// Local rehearsal of the full V4.7 path endpoints. An independent reviewer
// should perform the audit on the live release candidate in a fresh session.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { nothingPhone1 } from '../phone/nothing-phone-1.mjs';
import { launchAudit } from '../v5/audit_browser.mjs';

const [site, out, desired, sizeFilter, researchMode = 'benchmark'] = process.argv.slice(2);
assert(['benchmark', 'quick'].includes(researchMode));
const profiles = { desktop: { viewport: { width: 1280, height: 900 } }, landscape: nothingPhone1(true), portrait: nothingPhone1(false) };
await mkdir(out, { recursive: true });
// V5.5: G1_GPU is required; each report names and checks the renderer (v5/audit_browser.mjs).
const { browser: b, audit } = await launchAudit(chromium);

try {
  for (const [size, opts] of Object.entries(profiles)) {
    if (sizeFilter && sizeFilter !== size) continue;
    for (const intent of ['play', 'learn', 'research', 'develop']) {
      if (desired && desired !== intent) continue;
      const ctx = await b.newContext(opts);
      const p = await ctx.newPage();
      const report = { site, size, intent, gpu: audit.gpu, renderer: audit.renderer, machine: audit.machine, actions: [], checkpoints: [], errors: [] };
      p.on('pageerror', e => report.errors.push(e.message));
      const start = performance.now();
      const seconds = () => +((performance.now() - start) / 1000).toFixed(3);
      const click = async (el, label) => { await el.click(); report.actions.push(label); report.checkpoints.push([label, seconds()]); };
      const test = id => p.getByTestId(id);
      try {
        await p.goto(site, { waitUntil: 'domcontentloaded' });
        report.hardware = await p.evaluate(() => ({
          logicalCores: navigator.hardwareConcurrency, deviceMemoryGB: navigator.deviceMemory ?? null,
        }));
        report.build = await p.evaluate(() => document.querySelector('meta[name=coco-build]')?.content ?? null);
        await click(test('intent-' + intent), intent);
        if (intent === 'play') {
          await p.locator('[data-testid=g1-play]:not([disabled])').waitFor({ timeout: 120000 });
          await click(test(size === 'portrait' ? 'g1-rotate-portrait' : 'g1-play'), 'Start Play');
          await p.waitForFunction(() => !!window.__cocoGame?.tick?.pose);
          const initial = await p.evaluate(() => window.__cocoGame.tick.pose);
          if (size === 'desktop') await p.keyboard.down('KeyW');
          else {
            const view = p.viewportSize();
            const cdp = await ctx.newCDPSession(p);
            const x = Math.round(view.width * 0.25);
            const y = Math.round(view.height * 0.68);
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - 52 }] });
            report.touch = { cdp };
          }
          const moved = await p.waitForFunction(([x, y]) => {
            const pose = window.__cocoGame?.tick?.pose;
            return pose && Math.hypot(pose[0] - x, pose[1] - y) > 0.05;
          }, initial, { timeout: 15000 });
          assert.ok(moved);
          report.seconds = seconds();
          report.actions.push(size === 'desktop' ? 'Hold W' : 'Drag joystick');
          if (size === 'desktop') await p.keyboard.up('KeyW');
          else { await report.touch.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); delete report.touch; }
          await click(test('hud-stop'), 'Stop');
          await p.waitForFunction(() => window.__cocoGame?.tick?.source === 'stop');
        } else if (intent === 'learn') {
          await click(p.getByRole('radio', { name: /Neither/i }), 'Answer prediction');
          assert.match(await test('verdict').innerText(), /Yes/);
          for (const name of ['Observe', 'Explain', 'Try']) await click(test('next'), name);
          const slider = p.locator('input[type=range]').first();
          await slider.fill('3');
          report.actions.push('Set weight to 3');
          await click(test('check'), 'Check my values');
          await p.locator('[data-testid=verdict][data-passed=true]').waitFor({ timeout: 120000 });
          report.checkpoints.push(['Grade available', seconds()]);
          await click(test('next'), 'ROS 2 evidence');
          await click(p.getByRole('link', { name: 'My progress', exact: true }), 'My progress');
          const lessonRow = test('progress').getByRole('row').filter({ hasText: 'A* against Dijkstra' });
          await lessonRow.getByLabel(/^3 of 3 stars/).waitFor();
          report.checkpoints.push(['Progress shows three stars', seconds()]);
          if (size === 'desktop') {
            await click(p.getByRole('link', { name: 'Course', exact: true }), 'Open Course');
            await p.getByText('1 of 20 lessons passed.', { exact: true }).waitFor();
          }
          report.seconds = seconds();
        } else if (intent === 'research') {
          const presetName = researchMode === 'quick' ? 'Quick · 20 runs' : 'Recorded benchmark · 200 runs';
          const preset = p.getByRole('button', { name: presetName });
          if (await preset.count() && await preset.getAttribute('aria-pressed') !== 'true') await click(preset, presetName);
          report.researchMode = researchMode;
          await click(p.getByRole('button', { name: 'Run this experiment', exact: true }),
            researchMode === 'quick' ? 'Run 20 sampled runs' : 'Run 200 benchmark runs');
          const digest = await test('wb-digest').innerText({ timeout: 600000 });
          const digestPrefix = digest.match(/Digest ([0-9a-f]{16})/)?.[1];
          assert.ok(digestPrefix);
          if (researchMode === 'benchmark') assert.equal(digestPrefix, '637199ac68f3e433');
          report.digest = digest;
          report.completeSeconds = seconds();
          await click(p.getByRole('button', { name: 'Copy link', exact: true }), 'Copy link');
          const href = await test('wb-link').inputValue();
          const download = p.waitForEvent('download');
          await click(p.getByRole('button', { name: 'Export results (zip)' }), 'Download ZIP');
          assert.equal(await (await download).failure(), null);
          const fresh = await b.newContext(opts);
          try {
            const reproduction = await fresh.newPage();
            await reproduction.goto(new URL(href, site).href);
            report.actions.push('Open reproduction in a fresh context');
            await reproduction.getByText(/Reproduced exactly/).waitFor({ timeout: 600000 });
            assert.match(await reproduction.getByTestId('wb-digest').innerText(), new RegExp(digestPrefix));
            report.seconds = seconds();
          } finally { await fresh.close(); }
        } else {
          const pkg = p.waitForEvent('download');
          await click(test('studio-ros2'), 'Download ROS 2 planner');
          assert.equal((await pkg).suggestedFilename(), 'coco_user_planner_astar.zip');
          report.seconds = seconds();
        }
        assert.deepEqual(report.errors, []);
        report.pass = true;
      } catch (e) {
        report.failure = String(e);
        process.exitCode = 1;
      } finally {
        delete report.touch;
        console.log(JSON.stringify(report));
        await writeFile(join(out, `${size}-${intent}.json`), `${JSON.stringify(report, null, 2)}\n`);
        await ctx.close();
      }
    }
  }
} finally { await b.close(); }
