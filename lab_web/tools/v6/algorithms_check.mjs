// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V6.4: the Learners' path in a real browser.
 *
 *   G1_GPU=nvidia node tools/v6/algorithms_check.mjs SITE OUTDIR [--phone]
 *
 * From Learn's front page to ?view=algorithms; each step's "Watch them side by side" opens Compare; Compare
 * must finish its run, show the step's caption and the two algorithms the path names, and its "Next" link
 * must reach the next step. On the parameter step the inflation radius is moved and the results must change
 * (same map, start, goal, seed). "Try it in real ROS 2" must be present and disabled (no hosted sessions yet).
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { launchOptions, renderer } from '../g1/gpu.mjs';
import { DEVICE_NAME, nothingPhone1 } from '../phone/nothing-phone-1.mjs';

const [site, out, ...rest] = process.argv.slice(2);
const PHONE = rest.includes('--phone');
const profile = PHONE ? 'phone' : 'desktop';
mkdirSync(out, { recursive: true });
const report = { site, profile, device: PHONE ? `${DEVICE_NAME} (emulated viewport; no CPU throttle)` : 'desktop 1440 x 900', gpu: process.env.G1_GPU || 'software', renderer: null,
  when: new Date().toISOString(), learn_link: null, path: null, steps: {}, shots: [], errors: [] };
let n = 0;
const snap = async (p, name) => { n += 1; const f = `${profile}-${String(n).padStart(2, '0')}-${name}.png`; await p.screenshot({ path: `${out}/${f}` }); report.shots.push(f); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await chromium.launch(launchOptions());
const ctx = await b.newContext({ ...(PHONE ? nothingPhone1(false) : { viewport: { width: 1440, height: 900 } }), serviceWorkers: 'block' });
const p = await ctx.newPage();
p.on('pageerror', (e) => report.errors.push(String(e)));
p.on('console', (m) => { if (m.type() === 'error') report.errors.push(`console: ${m.text()}`); });
const ready = () => p.waitForSelector('[data-testid=compare-workspace][data-ready=true]', { timeout: 90000 });
const results = () => p.locator('.compare-results').innerText();

await p.goto(`${site}?view=learn`, { waitUntil: 'domcontentloaded' });
await p.getByTestId('course-algorithms-link').waitFor({ timeout: 30000 });
report.learn_link = await p.getByTestId('course-algorithms-link').locator('a').getAttribute('href');
await p.getByTestId('course-algorithms-link').locator('a').click();
await p.getByTestId('algorithms-path').waitFor();
report.renderer = await renderer(p).catch(() => null);
report.path = {
  steps: await p.locator('[data-testid^="algo-step-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid').replace('algo-step-', ''))),
  try_real_disabled: await p.locator('[data-testid^="try-real-"] button').evaluateAll((els) => els.map((e) => e.disabled)),
  overflow: await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1),
};
await snap(p, 'path');

for (const id of ['planner', 'controller', 'parameter', 'localiser']) {
  await p.goto(`${site}?view=algorithms`, { waitUntil: 'domcontentloaded' });
  await p.getByTestId(`algo-open-${id}`).click();
  await ready(); await sleep(1500);
  if (!(await p.getByTestId('compare-path-why').count())) await p.getByRole('button', { name: 'Why do they differ?' }).click();
  const rec = { url: p.url(), caption: await p.getByTestId('compare-path-why').innerText().catch(() => null),
    labels: await p.locator('.compare-labels strong').allInnerTexts(), results: await results(),
    next: await p.getByTestId('compare-path-next').getAttribute('href').catch(() => null) };
  await snap(p, `compare-${id}`);
  if (PHONE) await p.getByRole('button', { name: 'Hide why' }).click();   // a person folds it to see the map and the controls
  if (id === 'parameter') {
    const before = rec.results;
    const slider = p.locator('label:has-text("Inflation radius") input[type=range]');
    if (!(await slider.isVisible())) await p.locator('.compare-controls-toggle').click();
    await slider.evaluate((el) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, '1.2'); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
    await sleep(500); await ready(); await sleep(1500);
    rec.inflation_after = await p.locator('label:has-text("Inflation radius")').innerText();
    rec.results_after = await results();
    rec.results_changed = rec.results_after !== before;
    await snap(p, 'compare-parameter-inflation-1.2');
  }
  if (rec.next) { if (PHONE && await p.locator('.compare-close-controls').isVisible()) await p.locator('.compare-close-controls').click();
    await p.getByTestId('compare-path-next').click(); await ready(); rec.next_reached = new URL(p.url()).searchParams.get('path'); }
  report.steps[id] = rec;
}
const want = { planner: ['A*', 'Dijkstra'], controller: ['DWA-style sampler', 'Pure pursuit'], parameter: ['A*', 'Dijkstra'], localiser: ['MCL · no injection', 'MCL · injection'] };
report.pass = report.path.steps.join() === 'planner,controller,parameter,localiser' && report.path.try_real_disabled.every(Boolean) && !report.path.overflow
  && Object.entries(want).every(([k, v]) => report.steps[k]?.caption && v.every((name, i) => report.steps[k].labels[i]?.endsWith(name)))
  && report.steps.parameter.results_changed && report.steps.planner.next_reached === 'controller' && report.errors.length === 0;
writeFileSync(`${out}/${profile}.json`, JSON.stringify(report, null, 1));
console.log(JSON.stringify({ pass: report.pass, path: report.path, steps: Object.fromEntries(Object.entries(report.steps).map(([k, v]) => [k, { labels: v.labels, caption: !!v.caption, next: v.next_reached, changed: v.results_changed }])), errors: report.errors.slice(0, 5) }, null, 1));
await b.close();
process.exit(report.pass ? 0 : 1);
