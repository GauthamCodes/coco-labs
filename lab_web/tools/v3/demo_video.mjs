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
// marks: when each shot's content is on screen (after its loading), for tools/v3/cut_demo.py
const marks = {};
const mark = (name) => { marks[name] = +((Date.now() - t0) / 1000).toFixed(2); };
const hold = (ms) => p.waitForTimeout(ms);
const key = async (k, ms) => { await p.keyboard.down(k); await hold(ms); await p.keyboard.up(k); };
try {
  // 1 · title, with the first-visit welcome
  shot('title (first-visit welcome)');
  await p.goto(site);
  await p.getByTestId('welcome').waitFor({ timeout: 60000 });
  mark('title');
  await hold(3500);
  await p.getByTestId('welcome-skip').click();
  await hold(1500);
  // 2 · Play: Free Drive in the Depot
  shot('Play: Free Drive in the Depot');
  await p.goto(`${site}?view=play&game=free&world=depot`);
  await p.getByTestId('g1-play').waitFor({ timeout: 120000 });
  await p.waitForFunction(() => !document.querySelector('[data-testid=g1-play]')?.disabled, null, { timeout: 180000 });
  await p.getByTestId('g1-play').click();
  mark('play');
  await hold(800);
  await p.getByRole('button', { name: 'SKIP' }).click({ timeout: 1500 }).catch(() => {});   // only on a first round
  await key('KeyW', 2500); await key('KeyA', 700); await key('KeyW', 1500);
  // 3 · SIM: the browser model's moment as RViz would draw it
  shot('SIM view');
  await p.getByTestId('g2-view-sim').click();
  mark('sim');
  await key('KeyW', 2000); await key('KeyD', 600); await key('KeyW', 1500);
  await hold(1500);
  // 4 · a Workbench experiment (its default: three sampled scenarios is small)
  shot('Workbench: an experiment');
  await p.goto(`${site}?view=workbench`);
  await p.locator('.wb-runbar button[type=submit]').waitFor({ timeout: 120000 });
  mark('wb_form');
  await hold(1200);
  await p.locator('.wb-runbar button[type=submit]').click();
  mark('wb_run');
  await p.waitForFunction(() => /of \d+ runs/.test(document.querySelector('.wb-results h2')?.textContent ?? '') && !/Running/.test(document.querySelector('.wb-runbar button')?.textContent ?? ''), null, { timeout: 240000 });
  await p.locator('.wb-results').scrollIntoViewIfNeeded();
  mark('wb_done');
  await hold(4000);
  // 5 · the Algorithm Studio: the A* starter runs
  shot('Algorithm Studio');
  await p.goto(`${site}?view=workbench&tab=studio`);
  await p.getByTestId('studio-run').waitFor({ timeout: 120000 });
  await p.waitForFunction(() => !document.querySelector('[data-testid=studio-run]')?.disabled, null, { timeout: 120000 });
  mark('studio');
  await hold(1500);
  await p.getByTestId('studio-run').click();
  // the run's own pane (the planner's expansions and path) into view, until the run is done
  await hold(600);
  await p.evaluate(() => window.scrollBy({ top: 380, behavior: 'smooth' }));
  await p.waitForFunction(() => { const e = document.querySelector('[data-testid=studio-status-0]'); return e && e.textContent && !/running/.test(e.textContent); }, null, { timeout: 120000 });
  await hold(3500);
  mark('studio_end');
  // 6 · Connect to ROS 2: COCO's full ROS 2 stack (Nav2 in Gazebo, a simulation), LIVE
  shot('Connect to ROS 2 (LIVE)');
  await p.goto(`${site}?view=play&game=free&world=depot`);
  await p.waitForFunction(() => !document.querySelector('[data-testid=g1-play]')?.disabled, null, { timeout: 180000 });
  await p.getByTestId('g1-play').click();
  await p.getByRole('button', { name: 'SKIP' }).click({ timeout: 1500 }).catch(() => {});   // only on a first round
  await p.getByTestId('r5-live-button').click();
  mark('live');
  await p.getByTestId('r5-live-code').fill(code);
  await hold(1200);
  await p.getByTestId('r5-live-connect').click();
  await p.waitForFunction(() => /LIVE/.test(document.querySelector('[data-testid=r5-evidence-chip]')?.textContent ?? ''), null, { timeout: 60000 });
  await hold(1500);
  await key('KeyW', 2500);
  // a goal metres ahead of COCO in the chase view (R5's live_e2e: nearer clicks land inside Nav2's 0.25 m
  // tolerance), then GO (G while LIVE)
  await p.mouse.click(640, 190);
  await hold(400);
  await p.keyboard.press('KeyG');
  await hold(5000);
  await p.screenshot({ path: join(out, 'live_compare.png') });   // the MODEL vs LIVE panel, for review
  await hold(4000);
  mark('live_end');
  // 7 · the Fleet in the 3D SIM view
  shot('Fleet: 4 COCOs in the 3D SIM view');
  await p.goto(`${site}?view=workbench&tab=fleet`);
  await p.getByRole('button', { name: 'Free Drive' }).click({ timeout: 120000 });
  await p.waitForFunction(() => !document.querySelector('[data-testid=fleet-free-start]')?.disabled, null, { timeout: 180000 });
  await p.getByTestId('fleet-free-start').click();
  // the 3D view centred in the frame; once the fleet drives (after CBS plans) and the camera has framed it,
  // ten steps out so all four robots are in it
  await p.getByTestId('fleet-sim3d').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await p.waitForFunction(() => /t = ([1-9]\d*\.\d) s/.test(document.body.innerText) && /driving/.test(document.body.innerText), null, { timeout: 120000 });
  await hold(500);
  const fb = await p.getByTestId('fleet-sim3d').boundingBox();
  await p.mouse.move(fb.x + fb.width / 2, fb.y + fb.height / 2);
  for (let i = 0; i < 2; i++) { await p.mouse.wheel(0, 100); await hold(120); }   // the default frame holds the fleet (V3 R-P2-6); 2 × 10 % out
  mark('fleet');
  await key('KeyW', 2500);   // robot_1 is the visitor's: drive it a little
  await hold(10000);
  mark('end');
  shot('end');
} catch (e) { shots.push({ error: String(e?.message ?? e).slice(0, 300) }); }
await ctx.close();
await b.close();
const webm = readdirSync(out).filter((f) => f.endsWith('.webm'));
if (webm.length) renameSync(join(out, webm[0]), join(out, 'demo_raw.webm'));
writeFileSync(join(out, 'shots.json'), JSON.stringify({ site, shots, marks }, null, 1));
console.log(JSON.stringify(shots));
