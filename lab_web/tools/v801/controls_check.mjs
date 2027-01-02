// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1: Drive's controls in a real browser: the keys, a gamepad (this script's own, put in the place of the browser's), STOP, Pause, and that nothing which stands
 * over the world lies over anything else, over COCO or is cut off, in twenty-one windows from a small phone's to a large screen's. The rules behind them are in test/v10_controls.test.tsx and test/v801_joined.test.tsx.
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

// -- the keys -----------------------------------------------------------------------------------------------------------
if (only !== 'sizes') {
  const p = await open();
  await p.keyboard.down('KeyW'); await run(p, 1200);
  const held = await p.evaluate(() => ({ lit: [...document.querySelectorAll('.dr-joy kbd[data-down]')].map((k) => k.textContent), dial: Number(document.querySelector('.dr-dial').getAttribute('aria-valuenow')), v: window.__cocoGame.tick.v }));
  await picture(p, 'desktop-keys');
  check('W drives, is lit, and the dial shows the speed', (await moved(p, 400)) > .1 && held.lit.join() === 'W' && held.dial > 90 && (await mode(p)) === 'manual', held);
  await p.keyboard.up('KeyW'); await run(p, 500);
  check('let go, COCO stands', (await moved(p, 700)) === 0, await p.evaluate(() => window.__cocoGame.tick.v));
  await p.keyboard.down('KeyW'); await run(p, 500); await p.keyboard.press('Space'); await run(p, 300);
  check('Space is STOP, whatever is held', (await moved(p, 600)) === 0 && (await mode(p)) === 'stopped', await mode(p));
  await picture(p, 'desktop-stopped');
  await p.keyboard.up('KeyW'); await p.keyboard.press('KeyR'); await p.keyboard.down('KeyW'); await run(p, 600);
  check('R lets it drive again', (await moved(p, 400)) > .05, await mode(p));
  await p.keyboard.press('Escape'); await wait(p, 250);
  const at = await p.evaluate(() => window.__cocoGame.tick.tick); await wait(p, 900);
  check('Pause holds the model at once', (await p.evaluate(() => window.__cocoGame.tick.tick)) - at <= 1, at);
  await p.keyboard.press('Escape'); await run(p, 900);
  check('and what was held behind it does not drive on', (await moved(p, 500)) === 0, await mode(p));
  await p.keyboard.up('KeyW');
  // a goal: how far and which way, and Go
  await aim(p, 26, 6); await wait(p, 500);
  const told = await p.getByTestId('goal-readout').innerText().catch(() => ''); await picture(p, 'desktop-goal');
  const far = await p.evaluate(() => { const g = window.__cocoGame, [x, y] = g.renderer.goalAt; return Math.hypot(x - g.tick.pose[0], y - g.tick.pose[1]); });
  check('a goal says how far it is, and which way', Math.abs(Number(/([\d.]+)\s*m/.exec(told)?.[1]) - far) < .06 && /ahead/.test(told), [told, far]);
  await p.getByTestId('hud-primary').click(); await run(p, 2500);
  check('Go: COCO drives itself, and the line says so', (await mode(p)) === 'auto' && (await moved(p, 500)) > .05, await mode(p));
  await p.context().close();
}

// -- a goal and the keys together, from the first press on ------------------------------------------------------------------
if (only !== 'sizes') {
  const p = await open();
  await aim(p, 26, 6); await p.waitForFunction(() => window.__cocoGame.renderer.goalAt, null, { timeout: 8000 }).catch(() => check('a click on the floor sets a goal, however slowly the picture is drawn', false, '')); await wait(p, 300); await tap(p, 'KeyA');
  check('a goal that was only set stays while one drives oneself', !!(await goalAt(p)) && /^Go/.test(await p.getByTestId('hud-primary').innerText()), [await goalAt(p), await p.getByTestId('play-message').innerText().catch(() => '')]);
  await p.getByTestId('hud-primary').click(); await run(p, 2000); const itself = await mode(p); await tap(p, 'KeyW');
  check('who takes over from COCO ends its drive, and its goal goes', itself === 'auto' && !(await goalAt(p)) && (await mode(p)) === 'manual', [itself, await goalAt(p), await mode(p)]);
  await p.keyboard.down('KeyW'); await run(p, 500); await p.keyboard.press('Space'); await run(p, 300); await p.keyboard.press('KeyR'); await run(p, 400);
  check('a key held since before STOP does not drive on after R, and is not lit', (await lit(p)) === '' && (await moved(p, 400)) === 0, await lit(p));
  await p.keyboard.up('KeyW'); await p.keyboard.down('KeyW'); await run(p, 500); const ring = await p.locator('.dr-joy').boundingBox();
  await p.mouse.click(ring.x + ring.width / 2, ring.y + ring.height / 2); await run(p, 500);
  check('a click on the ring does not end a drive by a key that is still held', (await lit(p)) === 'W' && (await moved(p, 400)) > .1, await lit(p));
  await p.keyboard.up('KeyW'); await p.context().close();
}

// -- a gamepad ----------------------------------------------------------------------------------------------------------
if (only !== 'sizes') {
  const p = await open();
  const heard = p.waitForFunction(() => /Gamepad: the left stick drives/.test(document.querySelector('[data-testid=play-message]')?.innerText ?? ''), null, { timeout: 60000 }).then(() => true, () => false);   // (it is there for a few seconds)
  await pad(p, 0); await seen(p, 200); await pad(p, 0, [0, -1]); await seen(p, 900);
  check('the stick of a gamepad drives, and what its buttons do is said', (await moved(p, 400)) > .1 && await heard, await mode(p));
  await picture(p, 'desktop-gamepad');
  // a stick that springs back passes a place just outside its dead zone
  await pad(p, 0, [0, -.165]); await seen(p, 120); await pad(p, 0); await seen(p, 900);
  check('let go, COCO stands and does not creep', (await moved(p, 1500)) === 0, await p.evaluate(() => window.__cocoGame.tick.v));
  // a second pad that trembles, while the first one is held
  await pad(p, 0, [0, -1]); await seen(p, 500); for (let k = 0; k < 8; k++) { await pad(p, 1, [.03 * (k % 2), 0]); await seen(p, 60); }
  check('a second gamepad does not take the wheel by trembling', (await moved(p, 400)) > .1, await mode(p));
  // B is STOP at once; pressed twice in a hurry it stays; a hold and a lift let COCO drive again
  await pad(p, 0, [0, -1], [1]); await seen(p, 250); await pad(p, 0); await seen(p, 200);
  check('B stops at once', (await mode(p)) === 'stopped' && (await moved(p, 400)) === 0, await mode(p));
  await pad(p, 0, [0, 0], [1]); await seen(p, 90); await pad(p, 0); await seen(p, 250);
  check('B again, in a hurry, leaves it stopped', (await mode(p)) === 'stopped', await mode(p));
  // the pad drops out while B is held to drive again
  await pad(p, 0, [0, 0], [1]); await seen(p, 250); await gone(p, 0); await gone(p, 1); await seen(p, 1200);
  const lone = await p.locator('.dr-stop').innerText(); await pad(p, 0); await seen(p, 400);
  check('a gamepad that is gone holds nothing, and coming back does not let COCO drive', !/let go/i.test(lone) && (await mode(p)) === 'stopped', [lone, await mode(p)]);
  await pad(p, 0, [0, 0], [1]); await seen(p, 900); await pad(p, 0); await seen(p, 300);
  check('B held and let go lets it drive again', (await mode(p)) !== 'stopped', await mode(p));
  await pad(p, 0, [0, 0], [9]); await seen(p, 150); await pad(p, 0); await seen(p, 300);
  check('Start opens Pause', await p.locator('[data-testid=dr-pause-sheet], .dr-sheet').first().isVisible(), '');
  const button = async (i) => { await pad(p, 0, [0, 0], [i]); await seen(p, 150); await pad(p, 0); await seen(p, 400); }, open_ = () => p.evaluate(() => [document.querySelector('.dr-sheet') ? 'pause' : '', document.querySelector('.dr-plan') ? 'map' : ''].join(''));
  await button(9); await button(0); const withA = await open_(); await button(9);
  check('A opens the map, and Start closes it again', withA === 'map' && (await open_()) === '', [withA, await open_()]);
  await p.context().close();
}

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
  // COCO itself, a little smaller than the box round it, whose corners are empty: no button and no line stands on it while one drives (a result may, on the smallest screens)
  const c = !page && !plan && window.__cocoGame?.tick && window.__cocoGame.renderer.robotScreenRect();
  if (c) { const x = .1 * (c.right - c.left), y = .1 * (c.bottom - c.top); for (const a of all) if (/thumb|main|name|line|loading/.test(a.name) && !a.e.matches('[data-done=true]') && Math.min(a.r, c.right - x) - Math.max(a.l, c.left + x) > 5 && Math.min(a.b, c.bottom - y) - Math.max(a.t, c.top + y) > 5) bad.push(`${a.name} stands on COCO`); }
  const shut = document.querySelector('.dr-plan header button'); if (shut) { const r = shut.getBoundingClientRect(); for (const x of [.1, .5, .9]) if (document.elementFromPoint(r.left + x * r.width, r.top + r.height / 2) !== shut) bad.push('something lies over Close'); }
  return bad;
}, [PARTS, page, under, MAP]);
/** Until the picture belongs to the window's new size and COCO stands still in it: a computer without a graphics chip draws one or two a second, and the camera follows picture by picture. */
const settled = async (p, w, h) => {
  let was = null;
  for (const end = Date.now() + 20000; Date.now() < end; await wait(p, 100)) {
    const now = await p.evaluate(([w, h]) => { const g = window.__cocoGame, r = g?.tick && g.renderer; if (!r) return 'no drive'; const c = r.robotScreenRect(); return c && Math.abs(r.cam.camera.aspect - w / h) < .03 ? [r.clock, c.left, c.top, c.right, c.bottom] : null; }, [w, h]);
    if (now === 'no drive') return;
    if (now && was && now[0] - was[0] < .12) continue;   // (no new picture yet)
    if (now && was && now.slice(1).every((v, i) => Math.abs(v - was[i + 1]) < 1.5)) return;
    was = now;
  }
};
const TOUCH = { hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, LEFT = ['map', 'scale', 'dial', 'words', 'stick', 'hint'], ALL = Object.keys(PARTS).filter((n) => n !== 'STOP');
if (only !== 'drive') for (const [kind, o, sizes] of [
  ['computer', {}, [[1920, 1080], [1440, 900], [1366, 620], [1280, 560], [1024, 500], [900, 700], [700, 900], [500, 800], [400, 700]]],
  ['tablet', TOUCH, [[1180, 820], [1024, 768], [820, 1180], [768, 1024], [744, 1133], [600, 960]]],
  ['phone', TOUCH, [[915, 412], [844, 390], [740, 360], [667, 375], [710, 269], [568, 320]]],
]) {
  const bad = [], [width, height] = sizes[0];
  const page = async (query, holds) => {
    const p = await (await b.newContext({ viewport: { width, height }, screen: { width, height }, serviceWorkers: 'block', ...o })).newPage(); p.setDefaultTimeout(60000); p.on('pageerror', (e) => errors.push(String(e)));
    await p.addInitScript(() => { Element.prototype.requestFullscreen = () => Promise.reject(new Error('this check changes the size of the window')); });
    if (holds) await p.route(/\.wasm(\?|$)/, () => {});   // (the model never comes: what stands there while it loads stays)
    await p.goto(site + query); return p;
  };
  const measure = async (p, state, open = '', under = []) => { for (const [w, h] of sizes) { await p.setViewportSize({ width: w, height: h }); await wait(p, 200); if (!open && state !== 'map') await settled(p, w, h); for (const x of await lies(p, open, under)) bad.push(`${w} x ${h}, ${state}: ${x}`); await picture(p, `${kind}-${w}x${h}-${state}`); } await p.setViewportSize({ width, height }); };
  const press = (p, q) => (o.hasTouch ? p.locator(q).tap() : p.locator(q).click());
  let p = await page(DEPOT, true); await p.locator('.dr-get').waitFor(); await measure(p, 'loading'); await p.context().close();
  p = await page(DEPOT); await begin(p); await p.evaluate(() => window.__cocoGame.session.send([{ kind: 'kidnap', x: 23, y: 6, theta: 0, has_theta: true }])); await run(p, 300); await measure(p, 'free');
  await press(p, '.dr-ros'); await p.locator('.dr-data').waitFor(); await measure(p, 'data', 'data', LEFT); await press(p, '.dr-data-close');
  await press(p, '.dr-act'); await p.locator('.dr-plan canvas').waitFor(); const f = await p.locator('.dr-plan canvas').boundingBox(), at = [f.x + f.width * .72, f.y + f.height * .62]; if (o.hasTouch) await p.touchscreen.tap(...at); else await p.mouse.click(...at);
  await p.getByTestId('goal-readout').waitFor(); await measure(p, 'goal'); await press(p, '.dr-thumb[data-kind=map]'); await p.locator('.dr-legend').waitFor(); await measure(p, 'map'); await press(p, '.dr-plan header button');
  await press(p, '.dr-pause'); await p.locator('.dr-sheet').waitFor(); await measure(p, 'pause', 'sheet', ALL); await p.context().close();
  p = await page(`${DEPOT}&activity=park`); await begin(p); await p.getByTestId('v6-activity-status').waitFor(); await measure(p, 'challenge'); await p.context().close();
  p = await page('?view=play&game=free&world=proving&activity=lost'); await begin(p); await p.waitForFunction(() => window.__cocoGame.activity?.id === 'lost'); await run(p, 500); await press(p, '[data-testid=hud-primary]');
  const c = await p.locator('.dr-plan canvas').boundingBox(); if (o.hasTouch) await p.touchscreen.tap(c.x + c.width / 2, c.y + c.height / 2); else await p.mouse.click(c.x + c.width / 2, c.y + c.height / 2);
  await p.getByTestId('v6-activity-result').waitFor(); await measure(p, 'result'); await press(p, '.dr-ros'); await p.locator('.dr-data').waitFor(); await measure(p, 'result and data', 'data', LEFT); await p.context().close();
  check(`${sizes.length} windows of a ${kind}, in nine states: nothing lies over anything else, nothing is cut off, and the map can be closed`, !bad.length, bad.slice(0, 12));
}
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
// -- a phone that is turned upright while one drives: only the words that ask to turn it back, and STOP ---------------------------------------------------------
if (only !== 'drive') {
  const p = await open({ viewport: { width: 915, height: 412 }, screen: { width: 915, height: 412 }, ...TOUCH });
  await p.setViewportSize({ width: 412, height: 915 }); await p.getByTestId('turn-phone').waitFor(); await wait(p, 600);
  const seen_ = () => p.evaluate(() => ['.dr-turn', '.dr-stop', '.dr-sheet', '.dr-scrim', '.dr-joy', '.dr-act', '.dr-corner .cl-label'].filter((q) => { const e = document.querySelector(q); if (!e) return false; for (let x = e; x; x = x.parentElement) { const c = getComputedStyle(x); if (c.display === 'none' || c.opacity === '0') return false; } return getComputedStyle(e).visibility !== 'hidden'; }));
  const saw = await seen_(), at = await p.evaluate(() => window.__cocoGame.tick.tick); await wait(p, 900); await picture(p, 'turned-upright');
  check('a phone turned upright: the page asks to turn it back, nothing shows through but STOP, and the model stands still', saw.join() === '.dr-turn,.dr-stop' && (await p.evaluate(() => window.__cocoGame.tick.tick)) - at <= 1, saw);
  // whatever is pressed meanwhile: only STOP does anything (Esc closed the hidden Pause, and COCO drove on behind the words)
  const still = await p.evaluate(() => window.__cocoGame.tick.tick); await p.keyboard.press('Escape'); await p.keyboard.down('KeyW'); await wait(p, 500); await p.keyboard.up('KeyW'); await pad(p, 0, [0, -1], [9]); await wait(p, 300); await pad(p, 0, [0, -1]); await wait(p, 500); await pad(p, 0); await gone(p, 0);
  check('neither Esc, a key nor a gamepad sets the drive going behind those words', (await p.evaluate(() => window.__cocoGame.tick.tick)) - still <= 1 && !!(await p.getByTestId('turn-phone').count()), await seen_());
  await p.setViewportSize({ width: 915, height: 412 }); await p.getByTestId('dr-resume').tap(); await run(p, 300);
  check('turned back, “Keep driving” goes on', !(await p.locator('.dr-sheet').count()) && !(await p.getByTestId('turn-phone').count()), await seen_());
  await p.context().close();
}
// -- a small phone, in a challenge: what STOP says can be read, and a finger that slides off it lets nothing drive ----
if (only !== 'drive') for (const [width, height] of [[640, 360], [568, 320]]) {
  const p = await (await b.newContext({ viewport: { width, height }, serviceWorkers: 'block', hasTouch: true, isMobile: true, deviceScaleFactor: 2 })).newPage(); p.setDefaultTimeout(60000); p.on('pageerror', (e) => errors.push(String(e)));
  await p.goto(`${site}?view=play&game=free&world=proving&activity=lost`); await begin(p); await wait(p, 600);
  const cdp = await p.context().newCDPSession(p), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
  const at = await p.locator('.dr-stop').boundingBox(), x = at.x + at.width / 2, y = at.y + at.height / 2;
  await touch('touchStart', x, y); await wait(p, 120); await touch('touchEnd'); await wait(p, 500);
  const boxes = await p.evaluate(() => {
    const of = (s) => [...document.querySelectorAll(s)].filter((e) => { const c = getComputedStyle(e); return c.display !== 'none' && c.visibility !== 'hidden' && e.getClientRects().length; }).map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); });
    return { notes: [...of('.dr-notes .dr-note'), ...of('.dr-says p')], stop: of('.dr-stop')[0], scale: of('.dr-gauge .cl-scale li') };
  });
  await picture(p, `stopped-${width}`);
  check(`${width} x ${height}: what STOP says is not under the sign, and the scale's numbers stand apart`, boxes.notes.length > 0 && boxes.notes.every((n) => n[3] <= boxes.stop[1] || n[2] <= boxes.stop[0]) && boxes.scale.length > 1 && boxes.scale.slice(1).every((c, k) => c[0] - boxes.scale[k][2] >= 4), boxes);
  // held until the sign says that it is long enough (at least 0.6 s; a slow computer says it later)
  const longEnough = () => p.waitForFunction(() => /let go/i.test(document.querySelector('.dr-stop')?.innerText ?? ''), null, { timeout: 30000 }).then(() => true, () => false);
  await touch('touchStart', x, y); await longEnough(); const ready = await p.locator('.dr-stop').innerText();
  for (let k = 1; k <= 5; k++) { await touch('touchMove', x - 30 * k, y); await wait(p, 40); } await touch('touchEnd'); await wait(p, 400);
  check(`${width} x ${height}: a finger that slides off the sign lets nothing drive`, /let go/i.test(ready) && (await p.locator('main.dr').getAttribute('data-stopped')) === 'true', [ready, await p.locator('.dr-stop').innerText()]);
  await touch('touchStart', x, y); await longEnough(); await touch('touchMove', x + 6, y + 4); await wait(p, 60); await touch('touchEnd'); await wait(p, 400);
  check(`${width} x ${height}: one that stays on it, and lifts, does`, (await p.locator('main.dr').getAttribute('data-stopped')) === null, await p.locator('.dr-stop').innerText());
  await p.context().close();
}
await b.close();
const bad = found.filter((f) => !f.ok).length + errors.length;
if (out) writeFileSync(out, `${JSON.stringify({ site, found, errors, at: new Date().toISOString() }, null, 1)}\n`);
console.log(`${found.length - found.filter((f) => !f.ok).length} of ${found.length} right${errors.length ? `, page errors: ${errors.slice(0, 3).join(' | ')}` : ''}, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
process.exit(bad ? 1 : 0);
