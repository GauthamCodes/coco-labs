// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
// node tools/v5/concepts_performance.mjs LIVE_SITE OUTPUT [initial|applied|all]
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { nothingPhone1, throttlePhone } from '../phone/nothing-phone-1.mjs';
import { launchAudit } from './audit_browser.mjs';

const [site, output, scope = 'all'] = process.argv.slice(2);
assert.equal(new URL(site).origin, 'https://gauthamcodes.github.io');
const ac = () => assert.equal(readFileSync('/sys/class/power_supply/ACAD/online', 'utf8').trim(), '1');
const ready = page => page.locator('[data-model-ready=true]').waitFor({ timeout: 90000 });
const switchBetween = (label, a, b) => async (page, i) => {
  await page.getByLabel(label).selectOption(i % 2 ? a : b);
};
const moveSlider = (name) => async (page, i) => {
  await page.getByRole('slider', { name }).press(i % 2 ? 'Home' : 'End');
};
const button = (name) => async page => { await page.getByRole('button', { name }).click(); };

const initial = {
  motion: moveSlider('Right wheel speed'),
  sensing: moveSlider('Turn the laser'),
  planning: switchBetween('Search method', 'astar', 'dijkstra'),
  localisation: button('Take the next scan'),
};
const applied = {
  maps: { action: button('Add a scan'), repeat: true },
  control: { action: moveSlider('Look ahead'), repeat: true },
  dynamic: { action: button('Watch the run'), repeat: false, animated: true },
  exploration: { action: button('Explore the next spot'), repeat: true },
  grasping: { action: switchBetween(/^Object$/, 'canister', 'paint_tin'), repeat: true },
  multirobot: { action: button('Watch the robots'), repeat: false, animated: true },
  ros2: { action: switchBetween(/Which part of the route/, 'tf', 'map'), repeat: true, guide: true },
};
const configs = {
  ...(scope !== 'applied' ? Object.fromEntries(Object.entries(initial).map(([key, action]) => [key, { action, repeat: true }])) : {}),
  ...(scope !== 'initial' ? applied : {}),
};
const results = [];
let audit;
for (const [topic, config] of Object.entries(configs)) {
  ac();
  // V5.5: G1_GPU is required; the output names and checks the renderer (audit_browser.mjs).
  const launched = await launchAudit(chromium);
  const browser = launched.browser;
  audit = launched.audit;
  try {
    const context = await browser.newContext({ ...nothingPhone1(true), serviceWorkers: 'block' });
    const page = await context.newPage();
    await throttlePhone(context, page, true);
    const start = performance.now();
    await page.goto(site, { waitUntil: 'domcontentloaded' });
    const build = await page.locator('meta[name=coco-build]').getAttribute('content');
    await page.getByRole('link', { name: /Explore (robotics )?concepts/i }).first().click();
    await page.locator(`a[href$="topic=${topic}"]`).click();
    const caption = page.getByTestId('concept-caption');
    if (!config.guide) await ready(page);
    await caption.waitFor();
    const before = await caption.innerText();
    await config.action(page, 0);
    if (!config.guide) await ready(page);
    const after = await caption.innerText();
    if (!config.animated) assert.notEqual(after, before);
    const seconds = +(0.001 * (performance.now() - start)).toFixed(3);
    const intervals = page.evaluate(() => new Promise(resolve => {
      const samples = [];
      let previous;
      let first;
      const tick = time => {
        first ??= time;
        if (previous !== undefined) samples.push(time - previous);
        previous = time;
        if (time - first >= 2800) resolve(samples);
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }));
    if (config.repeat) {
      for (const i of [2, 3, 4]) {
        await config.action(page, i);
        if (!config.guide) await ready(page);
      }
    }
    const frames = (await intervals).sort((a, b) => a - b);
    ac();
    const middle = frames[Math.floor(frames.length / 2)];
    results.push({ topic, build, secondsToComparison: seconds, caption: after,
      rafMedianHz: +(1000 / middle).toFixed(2), rafP95Ms: +frames[Math.floor(frames.length * .95)].toFixed(2), frames: frames.length });
    console.log(topic, seconds, results.at(-1).rafMedianHz);
  } finally {
    await browser.close();
    writeFileSync(output, JSON.stringify({
      site, scope, audit, proxy: 'Emulated Nothing Phone (1), landscape, CPU 4×, 4G, AC power',
      measurement: 'requestAnimationFrame cadence during scripted input or playback, not physical display or GPU measurement',
      results,
    }, null, 2) + '\n');
  }
}
