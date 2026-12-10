// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
// node tools/v4/intent_paths.mjs SITE OUT [v3|v4] [desktop|landscape|portrait] [intent] [expected digest prefix] [benchmark|quick]
// Fresh context per goal. Timings stop at the same first useful action in both versions.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { nothingPhone1 } from '../phone/nothing-phone-1.mjs';
import { assertGpu, launchOptions, renderer } from '../g1/gpu.mjs';

const [site, out, version = 'v4', sizeFilter, intentFilter, expectedDigest, researchMode = 'benchmark'] = process.argv.slice(2);
assert(['v3', 'v4'].includes(version));
assert(['benchmark', 'quick'].includes(researchMode));
assert(version !== 'v3' || researchMode === 'benchmark');
mkdirSync(out, { recursive: true });
// V5.5: G1_GPU=nvidia|intel|software launches through gpu.mjs and refuses a run on another renderer.
// Unset keeps the V4 launch, whose --use-angle=gl silently falls back to SwiftShader when the
// installed NVIDIA libraries and the loaded driver differ (docs/v5/V5_STATUS.md). Every record
// now names the renderer it ran on.
const browser = await chromium.launch(process.env.G1_GPU ? launchOptions() : { args: ['--enable-gpu', '--use-angle=gl', '--ignore-gpu-blocklist'] });
const profiles = { desktop: { viewport: { width: 1280, height: 900 } },
  landscape: nothingPhone1(true), portrait: nothingPhone1(false) };
const goals = ['play', 'learn', 'research', 'develop'];
const oldDoors = { play: 'play', learn: 'learn', research: 'workbench', develop: 'workbench' };
try {
  for (const [size, opts] of Object.entries(profiles)) {
    if (sizeFilter && sizeFilter !== size) continue;
    for (const intent of goals) {
      if (intentFilter && intentFilter !== intent) continue;
      const ctx = await browser.newContext(opts);
      const p = await ctx.newPage();
      const errors = [];
      p.on('pageerror', e => errors.push(e.message));
      const record = { site, version, size, intent, browser: browser.version(), started: new Date().toISOString(), actions: [], errors };
      const file = join(out, version + '-' + size + '-' + intent);
      const click = async (target, label) => { await target.click(); record.actions.push(label); };
      const start = performance.now();
      try {
        await p.goto(site, { waitUntil: 'domcontentloaded' });
        record.build = await p.locator('meta[name=coco-build]').getAttribute('content');
        if (version === 'v3') {
          await click(p.getByTestId('welcome-skip'), 'Skip welcome');
          await click(p.getByTestId('title-' + oldDoors[intent]), oldDoors[intent]);
          if (intent === 'play') await click(p.getByTestId('mode-free-drive').getByText('DEPOT', { exact: true }), 'Depot Free Drive');
          if (intent === 'learn') await click(p.getByTestId('lesson-astar-vs-dijkstra'), 'A* against Dijkstra');
          if (intent === 'develop') await click(p.getByTestId('wb-tab-studio'), 'Algorithm Studio');
          if (intent === 'research') {
            await click(p.getByLabel('Benchmark suite', { exact: true }), 'Benchmark suite');
            const suite = p.locator('select').filter({ has: p.locator('option[value=depot-nav-100]') });
            if (await suite.inputValue() !== 'depot-nav-100') {
              await suite.selectOption('depot-nav-100');
              record.actions.push('Select depot-nav-100');
            }
          }
        } else {
          await click(p.getByTestId('intent-' + intent), intent);
          await p.getByRole('navigation').getByText(/You are here/).first().waitFor();
        }
        if (intent === 'play') {
          await p.locator('[data-testid="g1-play"]:not([disabled])').waitFor({ timeout: 120000 });
          await click(p.getByTestId(size === 'portrait' ? 'g1-rotate-portrait' : 'g1-play'), 'Start driving');
          await p.getByTestId('objective').waitFor();
          record.goal = 'Free Drive started, HUD visible';
        } else if (intent === 'learn') {
          await click(p.getByRole('radio', { name: /Neither/i }), 'Make prediction');
          record.result = await p.getByTestId('verdict').innerText();
          assert.match(record.result, /Yes/);
          record.goal = 'Graded first prediction';
        } else if (intent === 'research') {
          if (version === 'v4') {
            const name = researchMode === 'quick' ? 'Quick · 20 runs' : 'Recorded benchmark · 200 runs';
            const preset = p.getByRole('button', { name });
            if (await preset.count() && await preset.getAttribute('aria-pressed') !== 'true') {
              await click(preset, name);
            }
          }
          await click(p.getByRole('button', { name: version === 'v3' ? 'Run 200 runs' : 'Run this experiment', exact: true }), 'Run A* and Dijkstra');
          record.result = await p.getByTestId('wb-digest').innerText({ timeout: 600000 });
          record.digest = record.result.match(/Digest ([0-9a-f]{16})/)?.[1];
          assert.ok(record.digest);
          if (expectedDigest) assert.ok(record.digest.startsWith(expectedDigest), record.result);
          record.goal = researchMode === 'quick' ? '20 sampled Depot runs' : '200 depot-nav-100 runs';
          record.researchMode = researchMode;
        } else {
          const download = p.waitForEvent('download');
          await click(p.getByTestId('studio-ros2'), 'Export ROS 2 package');
          const pkg = await download;
          assert.equal(await pkg.failure(), null);
          record.result = pkg.suggestedFilename();
          assert.match(record.result, /\.zip$/);
          record.goal = 'Download the starter ROS 2 package';
        }
        record.seconds = +(0.001 * (performance.now() - start)).toFixed(3);
        record.clicks_or_selections = record.actions.length;
        record.renderer = await renderer(p);
        if (process.env.G1_GPU) assertGpu(record.renderer);
        assert.deepEqual(errors, []);
        if (version === 'v4') {
          if (intent === 'learn') {
            await p.getByTestId('next').click();
            await p.getByRole('navigation').getByText(/You are here.*Observe/i).waitFor();
          }
          if (intent === 'develop') {
            await p.getByRole('link', { name: /Connect.*ROS 2/i }).first().click();
            await p.getByRole('navigation').getByText(/You are here.*Connect/).waitFor();
          }
          if (intent === 'play') {
            await p.goto(site);
            await p.getByTestId('title').and(p.locator('[data-ready=true]')).waitFor();
            await p.locator('canvas[data-scene-ready=true], .home-demo video').waitFor();
            await p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
            await p.screenshot({ path: join(out, 'home-' + size + '.jpg'), quality: 80 });
            await p.getByText('Skip to everything').click();
            await p.getByRole('navigation', { name: 'All tools' }).getByRole('link', { name: 'Fleet' }).waitFor();
          }
        }
        record.pass = true;
      } catch (e) {
        record.pass = false;
        record.failure = String(e).slice(0, 700);
        await p.screenshot({ path: file + '-failed.jpg', quality: 70 }).catch(() => {});
        process.exitCode = 1;
      } finally {
        writeFileSync(file + '.json', JSON.stringify(record, null, 2) + '\n');
        console.log(size, intent, record.pass, record.seconds ?? record.failure);
        await ctx.close();
      }
    }
  }
} finally { await browser.close(); }
