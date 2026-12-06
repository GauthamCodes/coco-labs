// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
// Capture the rendered site. This script also accepts a local site for rehearsal.
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [site, out, bridge] = process.argv.slice(2);
await mkdir(out, { recursive: true });
const viewport = { width: 1280, height: 720 };
const modelDeadline = 600000;
const browser = await chromium.launch({ args: ['--enable-gpu', '--use-angle=gl', '--ignore-gpu-blocklist'] });
const context = await browser.newContext({ viewport, recordVideo: { dir: out, size: viewport } });
if (bridge && new URL(site).protocol === 'https:') {
  await context.grantPermissions(['local-network-access'], { origin: new URL(site).origin });
}
const page = await context.newPage();
const errors = [];
let build = null;
page.on('pageerror', e => errors.push(e.message));
await page.addInitScript(() => localStorage.setItem('coco.prefs.v1.tutorial', 'true'));
const start = performance.now();
const marks = {};
const mark = name => {
  marks[name] = +((performance.now() - start) / 1000).toFixed(3);
  console.log(name, marks[name]);
};
const hold = ms => page.waitForTimeout(ms);
const section = async (name, duration, action) => {
  mark(name);
  if (action) await action();
  await hold(duration);
  mark(name + '_end');
};
const drive = async (key, duration) => { await page.keyboard.down(key); await hold(duration); await page.keyboard.up(key); };
try {
  await page.goto(site, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.getByTestId('intent-play').waitFor();
  build = await page.locator('meta[name=coco-build]').getAttribute('content');
  if (!build) throw new Error('The page did not identify its build.');
  await section('title', 6500);

  await page.getByTestId('intent-play').click();
  const ready = page.locator('[data-testid=g1-play]:not([disabled])');
  await ready.waitFor({ timeout: modelDeadline });
  await ready.click();
  await page.getByTestId('objective').waitFor();
  await section('play', 1700, async () => { await drive('KeyW', 2800); await drive('KeyA', 650); await drive('KeyW', 1800); });
  await page.getByTestId('g2-view-sim').click();
  await page.getByTestId('g2-sim-caption').waitFor();
  await section('sim', 2500, async () => { await drive('KeyW', 2400); await drive('KeyD', 700); await drive('KeyW', 1600); });

  await page.goto(site, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.getByTestId('intent-research').click();
  await page.getByLabel('Choose a question').selectOption('narrow-search');
  await section('question', 5500);
  mark('experiment');
  await page.getByRole('button', { name: 'Run this experiment', exact: true }).click();
  const answer = page.getByTestId('research-answer');
  await answer.waitFor({ timeout: modelDeadline });
  mark('experiment_end');
  await answer.evaluate(el => el.scrollIntoView({ block: 'start' }));
  await section('answer', 7600);
  await answer.locator('.wb-charts').evaluate(el => el.scrollIntoView({ block: 'center' }));
  await section('figures', 6500);

  await page.goto(site, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.getByTestId('intent-develop').click();
  const starter = page.getByRole('button', { name: 'Load the A* starter' });
  await starter.click();
  const studioRun = page.locator('[data-testid=studio-run]:enabled');
  await studioRun.click({ timeout: modelDeadline });
  const studioStatus = page.getByTestId('studio-status-0').filter({ hasText: 'found' });
  await studioStatus.waitFor({ timeout: modelDeadline });
  await studioStatus.evaluate(el => el.scrollIntoView({ block: 'center' }));
  await section('studio', 6500);

  if (bridge) {
    await page.goto(`${site}?view=live&robot=external&intent=develop`);
    await page.getByLabel('Foxglove Bridge address').fill(bridge);
    await page.getByRole('button', { name: 'Connect', exact: true }).click();
    const map = page.getByLabel(/LIVE occupancy map/);
    await map.waitFor({ timeout: 30000 });
    await map.evaluate(el => el.scrollIntoView({ block: 'center' }));
    await section('external', 6500);
  }

  await page.goto(`${site}?view=workbench&tab=fleet`);
  await page.getByRole('button', { name: 'Free Drive', exact: true }).click({ timeout: modelDeadline });
  await page.locator('[data-testid=fleet-free-start]:enabled').click({ timeout: 180000 });
  const fleet = page.getByTestId('fleet-sim3d');
  await fleet.evaluate(el => el.scrollIntoView({ block: 'center' }));
  await page.waitForFunction(() => /t = ([1-9]\d*\.\d) s/.test(document.body.innerText) && /driving/.test(document.body.innerText), null, { timeout: modelDeadline });
  await section('fleet', 8000);
  if (errors.length) throw new Error(errors.join('\n'));
} catch (e) {
  errors.push(e.message);
  process.exitCode = 1;
} finally {
  const video = page.video();
  try {
    await context.close();
    if (video) await rename(await video.path(), join(out, 'demo_raw.webm'));
  } catch (error) {
    errors.push(String(error).split('\n')[0]);
    process.exitCode = 1;
  }
  await writeFile(join(out, 'shots.json'), `${JSON.stringify({
    site, build, browser: browser.version(), viewport,
    liveSource: bridge ? 'ROS 2 Jazzy test publisher through Foxglove Bridge' : null, marks, errors,
  }, null, 2)}\n`);
  await browser.close();
}
