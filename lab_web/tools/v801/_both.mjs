// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1: Drive's controls in a real browser: the keys, a gamepad (this script's own, put in the place of the browser's), STOP, Pause, and that nothing which stands
 * over the world lies over anything else or is cut off, in twenty windows from a small phone's to a large screen's. The rules behind them are in test/v10_controls.test.tsx and test/v801_joined.test.tsx.
 *
 *   node tools/v801/controls_check.mjs SITE OUT.json [--pictures DIR] [--only drive|sizes]     (G1_GPU: g1/gpu.mjs)
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { launchOptions } from '../g1/gpu.mjs';
import { begin } from '../v10/begin.mjs';

const [site, out, ...rest] = process.argv.slice(2), only = rest.includes('--only') ? rest[rest.indexOf('--only') + 1] : null, dir = rest.includes('--pictures') ? rest[rest.indexOf('--pictures') + 1] : null;
if (dir) mkdirSync(dir, { recursive: true });
const b = await chromium.launch(launchOptions()), found = [], errors = [], t0 = Date.now();
const check = (what, ok, saw) => { found.push({ what, ok: !!ok, saw, s: Number(((Date.now() - t0) / 1000).toFixed(1)) }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok ? '' : `: ${JSON.stringify(saw)}`}`); };
const DEPOT = '?view=play&game=free&world=depot';
const open = async (o = {}) => {
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', ...o })).newPage();
  p.setDefaultTimeout(60000); p.on('pageerror', (e) => errors.push(String(e)));
  // pads that this script holds: window.pads
  await p.addInitScript(() => { window.pads = []; window.read = 0; navigator.getGamepads = () => { window.read++; return window.pads; }; });
  await p.goto(site + DEPOT); await begin(p); await p.evaluate(() => window.__cocoGame.session.send([{ kind: 'kidnap', x: 23, y: 6, theta: 0, has_theta: true }])); await p.waitForTimeout(900);
  return p;
};
const picture = async (p, name) => { if (dir) await p.screenshot({ path: `${dir}/${name}.jpg`, type: 'jpeg', quality: 82 }); };
const pose = (p) => p.evaluate(() => window.__cocoGame.tick.pose), mode = (p) => p.getByTestId('mode-chip').getAttribute('data-mode'), wait = (p, ms) => p.waitForTimeout(ms);
/** Until so many milliseconds have gone by in the model: a slow computer (GitHub's) makes three steps a second, not ten, and what COCO does is judged by its own clock. */
const run = async (p, ms) => { const to = await p.evaluate((n) => window.__cocoGame.tick.tick + n, Math.round(ms / 100)); await p.waitForFunction((n) => window.__cocoGame.tick.tick >= n, to, { timeout: 40000 }); };
const moved = async (p, ms) => { const a = await pose(p); await run(p, ms); const c = await pose(p); return Math.hypot(c[0] - a[0], c[1] - a[1]) + Math.abs(c[2] - a[2]); };
/** One pad as it is now: the stick, and which buttons are down. */
const pad = (p, index, axes = [0, 0], down = []) => p.evaluate(([index, axes, down]) => {
  window.pads[index] = { index, id: `pad ${index}`, connected: true, mapping: 'standard', timestamp: performance.now(), axes, buttons: Array.from({ length: 17 }, (_, k) => ({ pressed: down.includes(k), touched: false, value: down.includes(k) ? 1 : 0 })) };
}, [index, axes, down]);
const gone = (p, index) => p.evaluate((i) => { window.pads[i] = null; }, index);
/** Until so many milliseconds have gone by, and the page has read the pads (once for every picture it draws) and the model has made two steps since. */
const seen = async (p, ms) => { const n = await p.evaluate(() => window.read); await wait(p, ms); await p.waitForFunction((k) => window.read >= k, n + 3, { timeout: 40000 }); if (await p.evaluate(() => !document.querySelector('.dr-sheet'))) await run(p, 200); };
/** Click the floor at (x, y), once the camera stands still. */
const aim = async (p, x, y) => {
  const where = () => p.evaluate(([x, y]) => { const r = window.__cocoGame.renderer, c = r.cam.camera; c.updateMatrixWorld(); const v = c.position.clone().set(x, y, 0).project(c), q = r.canvas.getBoundingClientRect(); return [q.left + (v.x + 1) / 2 * q.width, q.top + (1 - v.y) / 2 * q.height]; }, [x, y]);
  // still: in the window, and for two seconds in one place (one processor without a graphics chip draws a picture a second)
  let spot = await where(), since = Date.now();
  for (const end = Date.now() + 60000; Date.now() < end && (Date.now() - since < 2000 || !(spot[0] > 0 && spot[0] < p.viewportSize().width && spot[1] > 0 && spot[1] < p.viewportSize().height));) { await wait(p, 200); const now = await where(); if (Math.hypot(now[0] - spot[0], now[1] - spot[1]) >= .5) since = Date.now(); spot = now; }
  await p.mouse.click(...spot);
};
const lit = (p) => p.evaluate(() => [...document.querySelectorAll('.dr-joy kbd[data-down]')].map((k) => k.textContent).join('')), goalAt = (p) => p.evaluate(() => window.__cocoGame.renderer.goalAt);
const tap = async (p, key, ms = 200) => { await p.keyboard.down(key); await run(p, ms); await p.keyboard.up(key); await run(p, 400); };

// -- what stands over the world: nothing lies over anything else and nothing is cut off, whatever the window is and whatever is open -------------------------
const PARTS = { map: '.dr-map', scale: '.dr-gauge .cl-scale', dial: '.dr-dial', words: '.dr-read li', loading: '.dr-get', name: '.dr-obj', line: '.dr-note', says: '.dr-says p', label: '.dr-corner .cl-label > button', ros: '.dr-ros', pause: '.dr-pause', keys: '.dr-corner kbd',
  stick: '.dr-joy', hint: '.dr-joy-hint', STOP: '.dr-stop', main: '.dr-act', thumb: '.dr-thumb', data: '.dr-data', sheet: '.dr-sheet', title: '.dr-plan h2', close: '.dr-plan header button', legend: '.dr-legend li' };
/** `under`: what an open page may cover, and `page`, which covers it. The map covers all but `MAP`, so only those are looked at then */
const MAP = ['title', 'close', 'legend', 'label', 'STOP'];
const lies = (p, page, under) => p.evaluate(([PARTS, page, under, MAP]) => {
  const plan = document.querySelector('.dr-plan'), all = Object.entries(PARTS).filter(([name]) => !plan || MAP.includes(name)).flatMap(([name, q]) => [...document.querySelectorAll(q)].filter((e) => { const c = getComputedStyle(e), r = e.getBoundingClientRect(); return c.display !== 'none' && c.visibility !== 'hidden' && r.width > 2 && r.height > 2; }).map((e) => { const r = e.getBoundingClientRect(); return { name, e, l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) }; }));
  const bad = document.documentElement.scrollWidth > innerWidth ? ['the page is wider than the window'] : [], open = (a, c) => a.name === page && under.includes(c.name);
  all.forEach((a, i) => {
    if (a.l < 0 || a.t < 0 || a.r > innerWidth || a.b > innerHeight) bad.push(`${a.name} is cut off`);
    if (/line|says/.test(a.name) && a.r - a.l < 150) bad.push(`${a.name} is ${a.r - a.l} wide`);
    for (const c of all.slice(i + 1)) if (Math.min(a.r, c.r) - Math.max(a.l, c.l) > 5 && Math.min(a.b, c.b) - Math.max(a.t, c.t) > 5 && !a.e.contains(c.e) && !open(a, c) && !open(c, a)) bad.push(`${a.name} over ${c.name}`);
  });
  const shut = document.querySelector('.dr-plan header button'); if (shut) { const r = shut.getBoundingClientRect(); for (const x of [.1, .5, .9]) if (document.elementFromPoint(r.left + x * r.width, r.top + r.height / 2) !== shut) bad.push('something lies over Close'); }
  return bad;
}, [PARTS, page, under, MAP]);
const TOUCH = { hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, LEFT = ['map', 'scale', 'dial', 'words', 'stick', 'hint'], ALL = Object.keys(PARTS).filter((n) => n !== 'STOP');
// -- both thumbs at once: the left one holds the stick, and the buttons under the right one work (a browser makes no click of a second finger) ------------------------
if (only !== 'drive') {
  const p = await open({ viewport: { width: 915, height: 412 }, screen: { width: 915, height: 412 }, ...TOUCH }), cdp = await p.context().newCDPSession(p), left = [120, 290];
  await p.evaluate(() => { Element.prototype.requestFullscreen = () => Promise.reject(new Error('not here')); });
  const fingers = (type, ...points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y, id]) => ({ x, y, id })) }), thumb = [left[0], left[1] - 45, 1];
  const both = async (q) => {
    await fingers('touchStart', [...left, 1]); await fingers('touchMove', thumb); await run(p, 500);
    const v = await p.evaluate(() => window.__cocoGame.tick.v), at = await p.locator(q).boundingBox(), second = [at.x + at.width / 2, at.y + at.height / 2, 2];
    await fingers('touchStart', thumb, second); await wait(p, 70); await fingers('touchEnd', second); await wait(p, 350); return v > .1;   // (a "touchEnd" names the finger that lifts)
  };
  const did = {}; const cam = () => p.evaluate(() => window.__cocoGame.renderer.cam.mode);
  const was = await cam(); did.View = await both('.dr-thumb[data-kind=view]') && (await cam()) !== was && (await moved(p, 300)) > .05; await fingers('touchEnd');
  for (const [name, q, opens] of [['ROS 2', '.dr-ros', '.dr-data'], ['Map', '.dr-thumb[data-kind=map]', '.dr-plan'], ['the main button', '.dr-act', '.dr-plan'], ['Pause', '.dr-pause', '.dr-sheet']]) {
    did[name] = await both(q) && await p.locator(opens).isVisible(); await fingers('touchEnd'); await wait(p, 150);
    if (opens === '.dr-data') await p.locator('.dr-data-close').tap(); else if (opens === '.dr-plan') await p.locator('.dr-plan header button').tap(); await wait(p, 250);
  }
  check('with the left thumb on the stick, a second finger works View, ROS 2, Map, the main button and Pause', Object.values(did).every(Boolean), did);
  await p.context().close();
}
await b.close();
const bad = found.filter((f) => !f.ok).length + errors.length;
if (out) writeFileSync(out, `${JSON.stringify({ site, found, errors, at: new Date().toISOString() }, null, 1)}\n`);
console.log(`${found.length - found.filter((f) => !f.ok).length} of ${found.length} right${errors.length ? `, page errors: ${errors.slice(0, 3).join(' | ')}` : ''}, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
process.exit(bad ? 1 : 0);
