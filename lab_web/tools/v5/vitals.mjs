// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
// node tools/v5/vitals.mjs LIVE_SITE OUTPUT
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';
import { nothingPhone1, throttlePhone } from '../phone/nothing-phone-1.mjs';
import { checkedRenderer, launchAudit } from './audit_browser.mjs';

const [site, file] = process.argv.slice(2);
assert.equal(new URL(site).origin, 'https://gauthamcodes.github.io');
const ac = () => assert.equal(readFileSync('/sys/class/power_supply/ACAD/online', 'utf8').trim(), '1');
const require = createRequire(import.meta.url);
const library = readFileSync(join(dirname(require.resolve('web-vitals')), 'web-vitals.iife.js'), 'utf8');
const observer = `${library}
window.cocoVitals = { values: {}, marks: [], phase: Infinity };
for (const name of ['LCP','INP','CLS']) webVitals['on'+name](metric => {
  window.cocoVitals.values[name] = metric.value;
}, { reportAllChanges: true });
new PerformanceObserver(list => {
  for (const entry of list.getEntries()) {
    if (entry.startTime >= window.cocoVitals.phase) window.cocoVitals.marks.push({ start: entry.startTime, duration: entry.duration });
  }
}).observe({ type: 'longtask', buffered: true });`;

async function clickThenEscape(page, locator, shown = page.getByRole('dialog')) {
  await locator.click();
  await shown.waitFor();
  await page.keyboard.press('Escape');
}
const journeys = {
  // V9: Home's one popup in the first screen is the label's explanation (its Help button is now a link in the footer)
  home: { path: '', ready: page => page.getByTestId('home-drive'), action: page =>
    clickThenEscape(page, page.getByTestId('evidence-badge'), page.getByTestId('evidence-says')) },
  play: { path: '?view=play&game=free&world=depot&tier=medium', ready: page => page.locator('[data-testid=g1-play]:enabled'),
    action: async page => {
      await page.locator('[data-testid=g1-play]:enabled').click();
      await page.waitForFunction(() => window.__cocoGame?.tick?.pose, null, { timeout: 90000 });
      await page.keyboard.down('KeyW');
      await page.waitForTimeout(600);
      await page.keyboard.up('KeyW');
    } },
  concepts: { path: 'concepts/motion/', ready: page => page.locator('#watch [data-model][data-ready]'), action: page =>
    page.locator('#watch').getByRole('slider', { name: 'Right wheels' }).press('Home') },
  learn: { path: 'learn/?lesson=astar-vs-dijkstra', ready: page => page.getByRole('radio', { name: /Neither/i }),
    action: page => page.getByRole('radio', { name: /Neither/i }).click() },
  // V5.5: selectOption sets the value from script, which records no Event Timing entry, so INP
  // stayed null. A trusted key press on the focused select is a real interaction.
  research: { path: 'research/?intent=research', ready: page => page.getByLabel('Choose a question'),
    action: async page => {
      const question = page.getByLabel('Choose a question');
      const before = await question.inputValue();
      await question.focus();
      await page.keyboard.press('ArrowDown');
      assert.notEqual(await question.inputValue(), before);
    } },
  connect: { path: 'connect/', ready: page => page.getByRole('heading', { level: 1 }).first(),
    action: page => clickThenEscape(page, page.getByRole('button', { name: 'Help with Connect ROS 2' })) },
};
const results = [];
for (const profile of ['desktop', 'phone-landscape']) {
  for (const [area, journey] of Object.entries(journeys)) {
    ac();
    // V5.5: G1_GPU is required; each result names and checks its renderer (audit_browser.mjs).
    const { browser, audit } = await launchAudit(chromium);
    try {
      const context = await browser.newContext(profile === 'desktop' ? { viewport: { width: 1280, height: 900 } } : nothingPhone1(true));
      const page = await context.newPage();
      await page.addInitScript({ content: observer });
      if (profile === 'phone-landscape') await throttlePhone(context, page, true);
      else {
        const cdp = await context.newCDPSession(page);
        await cdp.send('Network.enable');
        await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 170,
          downloadThroughput: 9e6 / 8, uploadThroughput: 1.5e6 / 8 });
      }
      await page.goto(new URL(journey.path, site).href, { waitUntil: 'domcontentloaded' });
      const build = await page.locator('meta[name=coco-build]').getAttribute('content');
      await journey.ready(page).waitFor({ timeout: 150000 });
      // V5.5: input ends LCP observation. On the GPU the ready element can exist before the first
      // LCP entry is dispatched, so the scripted input left LCP unreported (null). Wait for the
      // browser's first candidate; a visitor cannot act before the first paint either.
      await page.waitForFunction(() => window.cocoVitals.values.LCP !== undefined, null, { timeout: 30000 });
      await page.evaluate(() => { window.cocoVitals.phase = performance.now(); });
      await journey.action(page);
      // V5.5: the Event Timing entry can arrive after a fixed short wait; give it up to 5 s.
      await page.waitForFunction(() => window.cocoVitals.values.INP !== undefined, null, { timeout: 5000 }).catch(() => {});
      await page.waitForTimeout(650);
      const metrics = await page.evaluate(() => window.cocoVitals);
      const { LCP: lcp = null, INP: inp = null, CLS: cls = null } = metrics.values;
      const longTask = Math.max(0, ...metrics.marks.map(mark => mark.duration));
      const gl = await checkedRenderer(page);
      const pass = lcp !== null && lcp <= 2500 && inp !== null && inp <= 200 && cls !== null && cls <= .1 && longTask <= 200;
      ac();
      results.push({ area, profile, build, browser: browser.version(), gpu: audit.gpu, renderer: gl, machine: audit.machine, lcpMs: lcp, inpMs: inp, cls, longestTaskMs: longTask, pass });
      console.log(JSON.stringify(results.at(-1)));
    } catch (error) {
      results.push({ area, profile, pass: false, error: String(error) });
      console.error(area, profile, error);
    } finally {
      await browser.close();
      writeFileSync(file, JSON.stringify({ site, profile: 'AC. Both profiles 170 ms and 9/1.5 Mbps. Phone CPU 4×.',
        method: 'Lab navigation and synthetic interactions. INP is the measured scripted journey, not field data.', results }, null, 2) + '\n');
    }
  }
}
