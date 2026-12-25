// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V6.2 (V9: the new Drive): choosing a world and its in-world activities, in a real browser through the page's own controls.
 *
 *   G1_GPU=nvidia node tools/v6/play_check.mjs SITE OUTDIR [--world depot|proving] [--activities park,waypoints,map,safety] [--phone]
 *
 * 1. ?view=play: the two worlds.
 * 2. For each activity: a tap on the world drives there; Pause -> Challenges -> the activity, or its own address if it is
 *    not in that list any more (V9: waypoints, map, safety, find); its line shows at the top;
 *    then the robot is driven with the keyboard (W/A/D, a closed loop on window.__cocoGame's pose: the
 *    way a person steers, not a model shortcut) until the activity reports done, or a time limit.
 *    Records the activity's own setup, status, result and the pose stream; screenshots each.
 * 3. (once) From there the same list starts another activity in place, and the link the page then shows (&activity=)
 *    opens that activity again in a fresh browser.
 * Fails on any page error. Driving is MODEL (the browser model); nothing here touches ROS 2.
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { launchOptions, renderer } from '../g1/gpu.mjs';
import { DEVICE_NAME, nothingPhone1 } from '../phone/nothing-phone-1.mjs';

const [site, out, ...rest] = process.argv.slice(2);
const opt = (k, d) => (rest.includes(k) ? rest[rest.indexOf(k) + 1] : d);
const WORLD = opt('--world', 'depot');
const ACTS = opt('--activities', 'park,waypoints,map,safety').split(',');
const PHONE = rest.includes('--phone');
const profile = `${PHONE ? 'phone' : 'desktop'}-${WORLD}`;
mkdirSync(out, { recursive: true });
const b = await chromium.launch(launchOptions());
const report = { site, profile, world: WORLD, device: PHONE ? `${DEVICE_NAME} (emulated viewport; no CPU throttle)` : 'desktop 1440 x 900',
  gpu: process.env.G1_GPU || 'software', renderer: null, when: new Date().toISOString(), home: {}, activities: {}, sheet: null, shots: [], errors: [] };
let shotN = 0;
const snap = async (p, name) => { shotN += 1; const f = `${profile}-${String(shotN).padStart(2, '0')}-${name}.png`; await p.screenshot({ path: `${out}/${f}` }); report.shots.push(f); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

async function newPage(landscape = true) {
  const ctx = await b.newContext({ ...(PHONE ? nothingPhone1(landscape) : { viewport: { width: 1440, height: 900 } }), serviceWorkers: 'block' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => report.errors.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error') report.errors.push(`console: ${m.text()}`); });
  await p.addInitScript(() => { try { localStorage.setItem('coco.prefs.v1.tutorial', 'true'); } catch { /* none */ } });
  return { ctx, p };
}

// 1. the Play home
{
  for (const landscape of PHONE ? [false, true] : [true]) {
    const { ctx, p } = await newPage(landscape);
    await p.goto(`${site}?view=play`, { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('[data-testid=play][data-ready=true]', { timeout: 60000 });
    const drive = await p.getByTestId(`v6-world-${WORLD}`).getAttribute('href');
    const fits = await p.evaluate(() => ({ w: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth }));   // not innerWidth: an emulated phone's grows with a page that is too wide
    report.home[landscape ? 'landscape' : 'portrait'] = { drive, horizontal_overflow: fits.w > fits.vw + 1 };
    await snap(p, `home-${landscape ? 'landscape' : 'portrait'}`);
    await ctx.close();
  }
}

// 2. each activity, driven to the end
const st = (p) => p.evaluate(() => { const g = window.__cocoGame; const t = g?.tick; return t ? { t: t.t_world, pose: t.pose, v: t.v, blocked: t.blocked, a: g.activity } : null; });
let held = new Set();
async function keys(p, want) {
  for (const k of held) if (!want.has(k)) await p.keyboard.up(k);
  for (const k of want) if (!held.has(k)) await p.keyboard.down(k);
  held = new Set(want);
}
async function driveTo(p, xy, tol, limitS = 90) {
  const t0 = Date.now();
  while (Date.now() - t0 < limitS * 1000) {
    const s = await st(p);
    if (!s) { await sleep(100); continue; }
    const [x, y, th] = s.pose, d = Math.hypot(xy[0] - x, xy[1] - y);
    if (d < tol || s.a?.done) { await keys(p, new Set()); return { reached: d < tol, d }; }
    const err = wrap(Math.atan2(xy[1] - y, xy[0] - x) - th);
    const turn = err > 0 ? 'a' : 'd';
    await keys(p, Math.abs(err) > 0.5 ? new Set([turn]) : Math.abs(err) > 0.12 ? new Set(['w', turn]) : new Set(['w']));
    await sleep(80);
  }
  await keys(p, new Set());
  const s = await st(p);
  return { reached: false, d: s ? Math.hypot(xy[0] - s.pose[0], xy[1] - s.pose[1]) : null, timeout: true };
}
async function faceTo(p, heading, tol = 0.07, limitS = 20) {
  const t0 = Date.now();
  while (Date.now() - t0 < limitS * 1000) {
    const s = await st(p);
    const err = wrap(heading - s.pose[2]);
    if (Math.abs(err) < tol) break;
    await keys(p, new Set([err > 0 ? 'a' : 'd']));
    await sleep(Math.abs(err) < 0.3 ? 40 : 80);
    await keys(p, new Set());
    await sleep(Math.abs(err) < 0.3 ? 120 : 0);
  }
  await keys(p, new Set());
}
async function waitDone(p, limitS) {
  const t0 = Date.now();
  while (Date.now() - t0 < limitS * 1000) { const s = await st(p); if (s?.a?.done) return true; await sleep(200); }
  return false;
}

/** Pause, then the list of challenges: the same way for every activity. */
const challenges = async (p) => { await p.getByTestId('g1-pause').click(); await p.getByTestId('v6-challenges-button').click(); await p.waitForSelector('[data-testid="v6-challenges"]'); };
const LISTED = ['park', 'lost'];
for (const id of ACTS) {
  const { ctx, p } = await newPage(true);
  const rec = { opened_from: 'Pause, Challenges', ok: false };
  report.activities[id] = rec;
  try {
    if (LISTED.includes(id)) {
      await p.goto(`${site}?view=play`, { waitUntil: 'domcontentloaded' });
      await p.getByTestId(`v6-world-${WORLD}`).click();   // the drive starts by itself
    } else {
      rec.opened_from = 'its own address';
      await p.goto(`${site}?view=play&game=free&world=${WORLD}&activity=${id}`, { waitUntil: 'domcontentloaded' });
      await p.getByTestId('g1-play').click({ timeout: 240000 });
    }
    await p.waitForFunction(() => !!window.__cocoGame?.tick, null, { timeout: 240000 });
    if (!report.renderer) report.renderer = await renderer(p).catch(() => null);
    if (LISTED.includes(id)) { await challenges(p); await p.getByTestId(`v6-start-${id}`).click(); }
    await p.waitForSelector('[data-testid="v6-activity"]', { timeout: 60000 });
    rec.url = p.url();
    let s0 = await st(p);
    for (let k = 0; k < 100 && !s0?.a; k++) { await sleep(100); s0 = await st(p); }   // the first tick carries the activity
    rec.setup = s0?.a?.setup ?? null;
    rec.start_status = s0?.a?.status ?? null;
    await sleep(800);
    await snap(p, `${id}-start`);
    if (id === 'park' && rec.setup?.bay) {
      const bay = rec.setup.bay;
      rec.drive = await driveTo(p, [bay.x, bay.y], 0.06);
      await faceTo(p, bay.heading);
      rec.ok = await waitDone(p, 8);
    } else if (id === 'waypoints' && rec.setup?.points) {
      rec.legs = [];
      for (const q of rec.setup.points) { rec.legs.push(await driveTo(p, q, 0.18)); await snap(p, `${id}-ring-${rec.legs.length}`).catch(() => {}); if (rec.legs.length >= 2) break; }
      for (const q of rec.setup.points.slice(2)) rec.legs.push(await driveTo(p, q, 0.18));
      rec.ok = await waitDone(p, 3);
    } else if (id === 'map') {
      // a person mapping: spin in place, then tap far points on the tactical map and let AUTO drive there
      // (session.goal is the GO button's own input), spinning at each; stop as soon as the activity is done
      const spin = async (ms) => { await keys(p, new Set(['a'])); await sleep(ms); await keys(p, new Set()); };
      await spin(8000);
      const w = await p.evaluate(() => { const x = window.__cocoGame.session.world; return { o: x.origin, w: x.width * x.resolution, h: x.height * x.resolution }; });
      rec.goals = [];
      const grid = [[0.25, 0.25], [0.75, 0.25], [0.75, 0.75], [0.25, 0.75], [0.5, 0.5], [0.5, 0.15], [0.85, 0.5], [0.5, 0.85], [0.15, 0.5]];
      for (const [fx, fy] of grid) {
        if ((await st(p)).a?.done) break;
        const goal = [w.o[0] + fx * w.w, w.o[1] + fy * w.h];
        await p.evaluate(([x, y]) => window.__cocoGame.session.goal(x, y), goal);
        const t0 = Date.now(); let arrived = false;
        while (Date.now() - t0 < 45000) { const s = await p.evaluate(() => { const t = window.__cocoGame.tick; return { arrived: t?.arrived, done: window.__cocoGame.activity?.done, plans: t?.plans?.at(-1)?.status }; });
          if (s.done) break; if (s.arrived) { arrived = true; break; } await sleep(250); }
        rec.goals.push({ goal: goal.map((v) => +v.toFixed(2)), arrived, progress: (await st(p)).a?.progress });
        await spin(3000);
      }
      rec.ok = await waitDone(p, 3);
    } else if (id === 'safety') {
      // drive straight ahead until the scan has crossed each zone (the model stops only at contact)
      const t0 = Date.now();
      await keys(p, new Set(['w']));
      let stuck = 0, last = null;
      while (Date.now() - t0 < 60000) {
        const s = await st(p);
        if (s?.a?.zone && s.a.zone !== 'clear' && !rec[`first_${s.a.zone}`]) { rec[`first_${s.a.zone}`] = { t: s.t, pose: s.pose, v: s.v }; if (s.a.zone !== 'stop') await snap(p, `${id}-${s.a.zone}`); }
        if (s?.a?.done) break;
        if (last && Math.hypot(s.pose[0] - last[0], s.pose[1] - last[1]) < 0.002) stuck++; else stuck = 0;
        if (stuck > 30) { await keys(p, new Set(['s'])); await sleep(1200); await keys(p, new Set(['a'])); await sleep(900); await keys(p, new Set(['w'])); stuck = 0; }
        last = s.pose; await sleep(100);
      }
      await keys(p, new Set());
      rec.ok = await waitDone(p, 2);
    }
    const s1 = await st(p);
    rec.end = { done: s1?.a?.done ?? false, status: s1?.a?.status ?? null, progress: s1?.a?.progress ?? null, result: s1?.a?.result ?? null, zones_seen: s1?.a?.zonesSeen ?? null };
    rec.result_shown = await p.getByTestId('v6-activity-result').isVisible().catch(() => false);
    rec.why_shown = await p.getByTestId('v6-activity-why').isVisible().catch(() => false);   // V9: what it teaches comes with the result
    await snap(p, `${id}-end`);
    // 3. (once) start another activity in place, then open its link afresh
    if (!report.sheet) {
      await challenges(p);
      await snap(p, 'sheet');
      const other = id === 'park' ? 'lost' : 'park';
      const listed = await p.locator('[data-testid^="v6-start-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
      const games = await p.locator('[data-testid^="v6-open-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
      await p.getByTestId(`v6-start-${other}`).click();
      await sleep(600);
      const s2 = await st(p);
      report.sheet = { listed, games, started_in_place: s2?.a?.id === other, url_after: p.url() };
      await p.goto('about:blank');   // one 3D page at a time
      const fresh = await newPage(true);
      await fresh.p.goto(report.sheet.url_after, { waitUntil: 'domcontentloaded' });
      await fresh.p.getByTestId('g1-play').click({ timeout: 240000 });
      report.sheet.link_starts_it = await fresh.p.waitForFunction((want) => window.__cocoGame?.activity?.id === want, other, { timeout: 60000 }).then(() => true, () => false);
      await fresh.ctx.close();
    }
  } catch (e) { rec.error = String(e).slice(0, 400); await snap(p, `${id}-error`).catch(() => {}); }
  await ctx.close();
}
await b.close();
const pass = Object.values(report.activities).every((r) => r.ok && r.result_shown && r.why_shown) && report.errors.length === 0 && !!report.sheet?.started_in_place && report.sheet.link_starts_it
  && Object.values(report.home).every((h) => !h.horizontal_overflow);
report.pass = pass;
writeFileSync(`${out}/${profile}.json`, JSON.stringify(report, null, 1));
console.log(JSON.stringify({ profile, pass, activities: Object.fromEntries(Object.entries(report.activities).map(([k, v]) => [k, { ok: v.ok, end: v.end?.status, result: v.end?.result, error: v.error }])), sheet: report.sheet, errors: report.errors.slice(0, 5) }, null, 1));
process.exit(pass ? 0 : 1);
