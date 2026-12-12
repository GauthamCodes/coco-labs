// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V6.6: the three persona journeys from the home page, by clicking (or tapping on the phone), from fresh sessions.
 *
 *   G1_GPU=nvidia node tools/v6/journeys_check.mjs SITE OUTDIR [--phone] [--only player,learner,builder]
 *
 * (a) Player:  home → Play → Depot → the Park challenge → PLAY → driving (window.__cocoGame's tick advances) with the
 *              challenge card on screen. On a portrait phone Play shows its "Rotate your phone" card; the journey
 *              taps "Play in portrait" there (one more tap, counted).
 * (b) Learner: home → "How algorithms move the robot" → step 1 "Watch them side by side" → Compare finished with the
 *              step's caption → "Next →" → step 2's Compare finished with its caption.
 * (c) Builder: home → URDF Studio → COCO's URDF loaded (window.__cocoUrdf.ready, links > 0, every link drawn).
 *
 * Each journey runs in a fresh browser context (no storage, no service worker), the way a first visit does: no
 * tutorial is pre-dismissed. Recorded per milestone: clicks so far and wall time since the home page was requested.
 * Fails on any page error or console error, any request to another origin, horizontal overflow on any milestone
 * screen, or (home) a door that is not wholly on the first screen. Times are wall times on whatever else the machine
 * is running (each milestone records the 1-minute load average): how long a visitor waited here, not a budget.
 * Desktop is 1440 x 900; the phone is the emulated Nothing Phone (1) portrait viewport (no CPU throttle): emulation,
 * not the real device.
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { loadavg } from 'node:os';
import { launchOptions, machine, renderer } from '../g1/gpu.mjs';
import { DEVICE_NAME, nothingPhone1 } from '../phone/nothing-phone-1.mjs';

const [site, out, ...rest] = process.argv.slice(2);
if (!site || !out) { console.error('usage: node tools/v6/journeys_check.mjs SITE OUTDIR [--phone]'); process.exit(2); }
const PHONE = rest.includes('--phone');
const ONLY = rest.includes('--only') ? rest[rest.indexOf('--only') + 1].split(',') : ['player', 'learner', 'builder'];
const profile = PHONE ? 'phone' : 'desktop';
const origin = new URL(site).origin;
mkdirSync(out, { recursive: true });
const report = { site, profile, device: PHONE ? `${DEVICE_NAME} portrait 412 x 915 (emulated viewport; no CPU throttle)` : 'desktop 1440 x 900',
  gpu: process.env.G1_GPU || 'software', renderer: null, when: new Date().toISOString(), machine: machine(), home: null, journeys: {} };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await chromium.launch(launchOptions());

async function journey(name, steps) {
  if (!ONLY.includes(name)) return;
  const ctx = await b.newContext({ ...(PHONE ? nothingPhone1(false) : { viewport: { width: 1440, height: 900 } }), serviceWorkers: 'block' });
  const p = await ctx.newPage();
  const rec = { milestones: [], clicks: 0, page_errors: [], console_errors: [], foreign_requests: [], overflow: [], shots: [], pass: false, failure: null };
  report.journeys[name] = rec;
  p.on('pageerror', (e) => rec.page_errors.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error') rec.console_errors.push(m.text()); });
  p.on('request', (r) => { const u = r.url(); if (/^(data|blob):/.test(u)) return; try { if (new URL(u).origin !== origin) rec.foreign_requests.push(u); } catch { rec.foreign_requests.push(u); } });
  const t0 = Date.now();
  const press = async (locator) => { await locator.waitFor({ state: 'visible', timeout: 60000 }); if (PHONE) await locator.tap(); else await locator.click(); rec.clicks += 1; };
  const milestone = async (id, extra = {}) => {
    const ms = Date.now() - t0;
    const fit = await p.evaluate(() => ({ w: document.documentElement.scrollWidth, vw: innerWidth }));
    if (fit.w > fit.vw + 1) rec.overflow.push({ id, scroll_width: fit.w, viewport: fit.vw });
    const f = `${profile}-${name}-${String(rec.milestones.length + 1).padStart(2, '0')}-${id}.png`;
    await p.screenshot({ path: `${out}/${f}` });
    rec.shots.push(f);
    rec.milestones.push({ id, clicks: rec.clicks, ms, url: p.url().replace(origin, ''), load1: Number(loadavg()[0].toFixed(2)), ...extra });
  };
  try {
    await p.goto(site, { waitUntil: 'domcontentloaded' });
    await p.getByTestId('door-play').waitFor({ timeout: 30000 });
    if (!report.renderer) report.renderer = await renderer(p).catch(() => null);
    const doors = await p.evaluate(() => [...document.querySelectorAll('[data-testid^="door-"]')].map((e) => {
      const r = e.getBoundingClientRect();
      return { id: e.getAttribute('data-testid'), text: e.innerText.replace(/\s+/g, ' ').trim(), top: Math.round(r.top), bottom: Math.round(r.bottom), on_first_screen: r.top >= 0 && r.bottom <= innerHeight };
    }));
    if (!report.home) report.home = { viewport_height: await p.evaluate(() => innerHeight), doors, more_ways_in: await p.locator('[data-testid^="intent-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid'))) };
    rec.doors_on_first_screen = doors.length === 3 && doors.every((d) => d.on_first_screen);
    await milestone('home');
    await steps(p, press, milestone, rec);
    rec.pass = rec.doors_on_first_screen && rec.page_errors.length === 0 && rec.console_errors.length === 0 && rec.foreign_requests.length === 0
      && rec.overflow.length === 0 && rec.failure === null && rec.done === true;
  } catch (e) {
    rec.failure = String(e).split('\n')[0];
    try { const f = `${profile}-${name}-failure.png`; await p.screenshot({ path: `${out}/${f}` }); rec.shots.push(f); } catch { /* page gone */ }
  }
  rec.total = { clicks: rec.clicks, ms: rec.milestones.at(-1)?.ms ?? null };
  await ctx.close();
}

// (a) Player
await journey('player', async (p, press, milestone, rec) => {
  await press(p.getByTestId('door-play'));
  await p.waitForSelector('[data-g1="play-home"]', { timeout: 60000 });
  await milestone('play-home');
  await press(p.getByTestId('v6-world-depot'));
  rec.depot_picked = await p.getByTestId('v6-world-depot').getAttribute('aria-checked') === 'true';
  await press(p.getByTestId('v6-challenge-park'));
  await p.waitForSelector('[data-testid="g1-play"]:not([disabled])', { state: 'attached', timeout: 240000 });
  await milestone('park-loaded');
  const rotate = p.getByTestId('g1-rotate-portrait');
  rec.rotate_card = await rotate.isVisible();
  await press(rec.rotate_card ? rotate : p.getByTestId('g1-play'));
  const tick = () => p.evaluate(() => window.__cocoGame?.tick?.t_world ?? null);
  let a = null;
  for (let k = 0; k < 300 && a === null; k++) { a = await tick(); if (a === null) await sleep(100); }
  await sleep(1000);
  const bT = await tick();
  rec.tick = { first: a, one_second_later: bT, advancing: a !== null && bT !== null && bT > a };
  await p.getByTestId('v6-activity').waitFor({ state: 'visible', timeout: 60000 });
  rec.activity = await p.evaluate(() => ({ id: window.__cocoGame?.activity?.id ?? null, status: window.__cocoGame?.activity?.status ?? null }));
  rec.challenge_card = (await p.getByTestId('v6-activity').innerText()).replace(/\s+/g, ' ').trim().slice(0, 200);
  rec.tutorial_shown = await p.getByTestId('g1-tutorial').isVisible().catch(() => false);
  await milestone('driving-with-park-card', { tick_advancing: rec.tick.advancing });
  rec.done = rec.depot_picked && rec.tick.advancing && rec.challenge_card.length > 0;
});

// (b) Learner
await journey('learner', async (p, press, milestone, rec) => {
  const ready = () => p.waitForSelector('[data-testid=compare-workspace][data-ready=true]', { timeout: 90000 });
  const strip = async () => ({ title: await p.locator('[data-testid=compare-path] strong').innerText(),
    // folded on a phone (no element): read it only when shown, never wait for it
    why: (await p.getByTestId('compare-path-why').count()) ? await p.getByTestId('compare-path-why').innerText() : null,
    labels: await p.locator('.compare-labels strong').allInnerTexts() });
  await press(p.getByTestId('door-algorithms'));
  await p.getByTestId('algorithms-path').waitFor({ timeout: 60000 });
  const titles = await p.locator('[data-testid^="algo-step-"] h2').allInnerTexts();
  rec.path_steps = titles;
  await milestone('algorithms-path');
  const open1 = p.getByTestId('algo-open-planner');
  rec.step1_button = await open1.innerText();
  await press(open1);
  await ready();
  await p.getByTestId('compare-path').waitFor({ state: 'visible' });
  rec.step1 = { path: new URL(p.url()).searchParams.get('path'), ...(await strip()) };
  await milestone('step1-compare-ready');
  if (await p.locator('.compare-close-controls').isVisible()) { await press(p.locator('.compare-close-controls')); rec.closed_controls = true; }
  // "Next →" loads a new page: wait for it (the old page's ready flag and caption stay on screen until it commits)
  await press(p.getByTestId('compare-path-next'));
  await p.waitForURL((u) => u.searchParams.get('path') === 'controller', { timeout: 60000 });
  await p.waitForFunction((old) => { const s = document.querySelector('[data-testid=compare-path] strong'); return s && s.textContent !== old; }, rec.step1.title, { timeout: 90000 });
  await ready();
  await p.getByTestId('compare-path').waitFor({ state: 'visible' });
  rec.step2 = { path: new URL(p.url()).searchParams.get('path'), ...(await strip()) };
  await milestone('step2-compare-ready');
  rec.done = rec.step1_button === 'Watch them side by side' && rec.step1.path === 'planner' && rec.step1.title === titles[0]
    && rec.step2.path === 'controller' && rec.step2.title === titles[1] && (PHONE || (!!rec.step1.why && !!rec.step2.why));
});

// (c) Builder
await journey('builder', async (p, press, milestone, rec) => {
  await press(p.getByTestId('door-urdf'));
  await p.waitForFunction(() => window.__cocoUrdf?.ready && window.__cocoUrdf.links.length > 0, null, { timeout: 90000 });
  await sleep(500);
  rec.urdf = await p.evaluate(() => ({ links: window.__cocoUrdf.links.length, joints: window.__cocoUrdf.joints.length, shown_links: window.__cocoUrdf.shownLinks,
    missing: window.__cocoUrdf.missing, errors: window.__cocoUrdf.findings.filter((f) => f.level === 'error').length }));
  await milestone('coco-loaded', { links: rec.urdf.links });
  rec.done = rec.urdf.links > 0 && rec.urdf.shown_links === rec.urdf.links && rec.urdf.errors === 0;
});

await b.close();
report.pass = ONLY.every((name) => report.journeys[name]?.pass);
writeFileSync(`${out}/${profile}${ONLY.length < 3 ? '-' + ONLY.join('-') : ''}.json`, JSON.stringify(report, null, 1) + '\n');
console.log(JSON.stringify({ profile, pass: report.pass, doors: report.home?.doors.map((d) => [d.id, d.bottom, d.on_first_screen]),
  journeys: Object.fromEntries(Object.entries(report.journeys).map(([k, j]) => [k, { pass: j.pass, clicks: j.total.clicks, ms: j.total.ms,
    milestones: j.milestones.map((m) => `${m.id}@${m.clicks}c/${m.ms}ms`), failure: j.failure, errors: [...j.page_errors, ...j.console_errors].slice(0, 3),
    foreign: j.foreign_requests.slice(0, 3), overflow: j.overflow }])) }, null, 1));
process.exit(report.pass ? 0 : 1);
