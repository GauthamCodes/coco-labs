// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/*
 * V3 (Part D): the demo video, recorded from the LIVE SITE with Playwright's own screen capture (no voice, no music):
 * title -> Play -> SIM -> a Workbench experiment -> the Studio -> Connect to ROS 2 (a running coco-ros2 container)
 * -> the Fleet in the 3D SIM view. 1280 x 720. Prints each shot's start time (s) for the shot list.
 *
 *   node tools/v3/demo_video.mjs SITE OUT_DIR CONTROL_CODE
 *
 * The browser asks a real visitor before a website reaches localhost; here the context is granted
 * 'local-network-access', the permission a visitor's Allow gives.
 */
import { mkdirSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [site, out, code] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ headless: true, args: ['--enable-gpu', '--use-angle=gl', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir: out, size: { width: 1280, height: 720 } } });
await ctx.grantPermissions(['local-network-access'], { origin: new URL(site).origin }).catch(() => {});
const p = await ctx.newPage();
const t0 = Date.now();
const shots = [];
const shot = (name) => shots.push({ name, at_s: +((Date.now() - t0) / 1000).toFixed(1) });
const hold = (ms) => p.waitForTimeout(ms);
const key = async (k, ms) => { await p.keyboard.down(k); await hold(ms); await p.keyboard.up(k); };
try {
  // 1 · title, with the first-visit welcome
  shot('title (first-visit welcome)');
  await p.goto(site);
  await p.getByTestId('welcome').waitFor({ timeout: 60000 });
  await hold(3500);
  await p.getByTestId('welcome-skip').click();
  await hold(1500);
  // 2 · Play: Free Drive in the Depot
  shot('Play: Free Drive in the Depot');
  await p.goto(`${site}?view=play&game=free&world=depot`);
  await p.getByTestId('g1-play').waitFor({ timeout: 120000 });
  await p.waitForFunction(() => !document.querySelector('[data-testid=g1-play]')?.disabled, null, { timeout: 180000 });
  await p.getByTestId('g1-play').click();
  await hold(800);
  await p.getByRole('button', { name: 'SKIP' }).click().catch(() => {});
  await key('KeyW', 2500); await key('KeyA', 700); await key('KeyW', 1500);
  // 3 · SIM: the same moment as RViz would draw it
  shot('SIM view');
  await p.getByTestId('g2-view-sim').click();
  await key('KeyW', 2000); await key('KeyD', 600); await key('KeyW', 1500);
  await hold(1500);
  // 4 · a Workbench experiment (its default: three sampled scenarios is small)
  shot('Workbench: an experiment');
  await p.goto(`${site}?view=workbench`);
  await p.locator('.wb-runbar button[type=submit]').waitFor({ timeout: 120000 });
  await hold(1200);
  await p.locator('.wb-runbar button[type=submit]').click();
  await p.waitForFunction(() => /of \d+ runs/.test(document.querySelector('.wb-results h2')?.textContent ?? '') && !/Running/.test(document.querySelector('.wb-runbar button')?.textContent ?? ''), null, { timeout: 240000 });
  await p.locator('.wb-results').scrollIntoViewIfNeeded();
  await hold(4000);
  // 5 · the Algorithm Studio: the A* starter runs
  shot('Algorithm Studio');
  await p.goto(`${site}?view=workbench&tab=studio`);
  await p.getByTestId('studio-run').waitFor({ timeout: 120000 });
  await p.waitForFunction(() => !document.querySelector('[data-testid=studio-run]')?.disabled, null, { timeout: 120000 });
  await hold(1500);
  await p.getByTestId('studio-run').click();
  await hold(7000);
  // 6 · Connect to ROS 2: COCO's real stack in Gazebo, LIVE
  shot('Connect to ROS 2 (LIVE)');
  await p.goto(`${site}?view=play&game=free&world=depot`);
  await p.waitForFunction(() => !document.querySelector('[data-testid=g1-play]')?.disabled, null, { timeout: 180000 });
  await p.getByTestId('g1-play').click();
  await p.getByRole('button', { name: 'SKIP' }).click().catch(() => {});
  await p.getByTestId('r5-live-button').click();
  await p.getByTestId('r5-live-code').fill(code);
  await hold(1200);
  await p.getByTestId('r5-live-connect').click();
  await p.waitForFunction(() => /LIVE/.test(document.querySelector('[data-testid=r5-evidence-chip]')?.textContent ?? ''), null, { timeout: 60000 });
  await hold(1500);
  await key('KeyW', 2500);
  const box = await p.getByTestId('arena-canvas').boundingBox();
  await p.mouse.click(box.x + box.width / 2, box.y + box.height * 0.35);
  await p.keyboard.press('KeyG');
  await hold(9000);
  // 7 · the Fleet in the 3D SIM view
  shot('Fleet: 4 COCOs in the 3D SIM view');
  await p.goto(`${site}?view=workbench&tab=fleet`);
  await p.getByRole('button', { name: 'Free Drive' }).click({ timeout: 120000 });
  await p.waitForFunction(() => !document.querySelector('[data-testid=fleet-free-start]')?.disabled, null, { timeout: 180000 });
  await p.getByTestId('fleet-free-start').click();
  await p.getByTestId('fleet-sim3d').scrollIntoViewIfNeeded();
  await hold(9000);
  shot('end');
} catch (e) { shots.push({ error: String(e?.message ?? e).slice(0, 300) }); }
await ctx.close();
await b.close();
const webm = readdirSync(out).filter((f) => f.endsWith('.webm'));
if (webm.length) renameSync(join(out, webm[0]), join(out, 'demo_raw.webm'));
writeFileSync(join(out, 'shots.json'), JSON.stringify({ site, shots }, null, 1));
console.log(JSON.stringify(shots));
