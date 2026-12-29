// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1: Drive's controls in a real browser: the keys, a gamepad (this script's own, put in the place of the browser's), STOP, Pause, and that the instruments
 * leave the stick free, in windows from a phone's to a large screen's. The rules behind them are in test/v10_controls.test.tsx and test/v801_joined.test.tsx.
 *
 *   node tools/v801/controls_check.mjs SITE OUT.json [--pictures DIR]     (G1_GPU: g1/gpu.mjs)
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { launchOptions } from '../g1/gpu.mjs';
import { begin } from '../v10/begin.mjs';

const [site, out, ...rest] = process.argv.slice(2), dir = rest.includes('--pictures') ? rest[rest.indexOf('--pictures') + 1] : null;
if (dir) mkdirSync(dir, { recursive: true });
const b = await chromium.launch(launchOptions()), found = [], errors = [], t0 = Date.now();
const check = (what, ok, saw) => { found.push({ what, ok: !!ok, saw, s: Number(((Date.now() - t0) / 1000).toFixed(1)) }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok ? '' : `: ${JSON.stringify(saw)}`}`); };
const DEPOT = '?view=play&game=free&world=depot';
const open = async (o = {}) => {
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', ...o })).newPage();
  p.setDefaultTimeout(60000); p.on('pageerror', (e) => errors.push(String(e)));
  // pads that this script holds: window.pads
  await p.addInitScript(() => { window.pads = []; navigator.getGamepads = () => window.pads; });
  await p.goto(site + DEPOT); await begin(p); await p.evaluate(() => window.__cocoGame.session.send([{ kind: 'kidnap', x: 23, y: 6, theta: 0, has_theta: true }])); await p.waitForTimeout(900);
  return p;
};
const picture = async (p, name) => { if (dir) await p.screenshot({ path: `${dir}/${name}.jpg`, type: 'jpeg', quality: 82 }); };
const pose = (p) => p.evaluate(() => window.__cocoGame.tick.pose), mode = (p) => p.getByTestId('mode-chip').getAttribute('data-mode'), wait = (p, ms) => p.waitForTimeout(ms);
const moved = async (p, ms) => { const a = await pose(p); await wait(p, ms); const c = await pose(p); return Math.hypot(c[0] - a[0], c[1] - a[1]) + Math.abs(c[2] - a[2]); };
/** One pad as it is now: the stick, and which buttons are down. */
const pad = (p, index, axes = [0, 0], down = []) => p.evaluate(([index, axes, down]) => {
  window.pads[index] = { index, id: `pad ${index}`, connected: true, mapping: 'standard', timestamp: performance.now(), axes, buttons: Array.from({ length: 17 }, (_, k) => ({ pressed: down.includes(k), touched: false, value: down.includes(k) ? 1 : 0 })) };
}, [index, axes, down]);
const gone = (p, index) => p.evaluate((i) => { window.pads[i] = null; }, index);

// -- the keys -----------------------------------------------------------------------------------------------------------
{
  const p = await open();
  await p.keyboard.down('KeyW'); await wait(p, 1200);
  const held = await p.evaluate(() => ({ lit: [...document.querySelectorAll('.dr-joy kbd[data-down]')].map((k) => k.textContent), bar: Number(document.querySelector('.dr-bar').getAttribute('aria-valuenow')), v: window.__cocoGame.tick.v }));
  await picture(p, 'desktop-keys');
  check('W drives, is lit, and the bar shows the speed', (await moved(p, 400)) > .1 && held.lit.join() === 'W' && held.bar > 90 && (await mode(p)) === 'manual', held);
  await p.keyboard.up('KeyW'); await wait(p, 500);
  check('let go, COCO stands', (await moved(p, 700)) === 0, await p.evaluate(() => window.__cocoGame.tick.v));
  await p.keyboard.down('KeyW'); await wait(p, 500); await p.keyboard.press('Space'); await wait(p, 300);
  check('Space is STOP, whatever is held', (await moved(p, 600)) === 0 && (await mode(p)) === 'stopped', await mode(p));
  await picture(p, 'desktop-stopped');
  await p.keyboard.up('KeyW'); await p.keyboard.press('KeyR'); await p.keyboard.down('KeyW'); await wait(p, 600);
  check('R lets it drive again', (await moved(p, 400)) > .05, await mode(p));
  await p.keyboard.press('Escape'); await wait(p, 250);
  const at = await p.evaluate(() => window.__cocoGame.tick.tick); await wait(p, 900);
  check('Pause holds the model at once', (await p.evaluate(() => window.__cocoGame.tick.tick)) - at <= 1, at);
  await p.keyboard.press('Escape'); await wait(p, 900);
  check('and what was held behind it does not drive on', (await moved(p, 500)) === 0, await mode(p));
  await p.keyboard.up('KeyW');
  // a goal: how far and which way, and Go
  const where = () => p.evaluate(() => { const r = window.__cocoGame.renderer, c = r.cam.camera; c.updateMatrixWorld(); const v = c.position.clone().set(26, 6, 0).project(c), q = r.canvas.getBoundingClientRect(); return [q.left + (v.x + 1) / 2 * q.width, q.top + (1 - v.y) / 2 * q.height]; });
  let spot = await where(); for (let k = 0; k < 60; k++) { await wait(p, 300); const now = await where(), still = Math.hypot(now[0] - spot[0], now[1] - spot[1]) < .5; spot = now; if (still) break; }   // (until the camera stands still)
  await p.mouse.click(...spot); await wait(p, 500);
  const told = await p.getByTestId('goal-readout').innerText().catch(() => ''); await picture(p, 'desktop-goal');
  const far = await p.evaluate(() => { const g = window.__cocoGame, [x, y] = g.renderer.goalAt; return Math.hypot(x - g.tick.pose[0], y - g.tick.pose[1]); });
  check('a goal says how far it is, and which way', Math.abs(Number(/([\d.]+)\s*m/.exec(told)?.[1]) - far) < .06 && /ahead/.test(told), [told, far]);
  await p.getByTestId('hud-primary').click(); await wait(p, 2500);
  check('Go: COCO drives itself, and the line says so', (await mode(p)) === 'auto' && (await moved(p, 500)) > .05, await mode(p));
  await p.context().close();
}

// -- a gamepad ----------------------------------------------------------------------------------------------------------
{
  const p = await open(), says = () => p.getByTestId('play-message').innerText().catch(() => '');
  await pad(p, 0); await wait(p, 200); await pad(p, 0, [0, -1]); await wait(p, 900);
  check('the stick of a gamepad drives', (await moved(p, 400)) > .1 && /Gamepad: the left stick drives/.test(await says()), await says());
  await picture(p, 'desktop-gamepad');
  // a stick that springs back passes a place just outside its dead zone
  await pad(p, 0, [0, -.165]); await wait(p, 120); await pad(p, 0); await wait(p, 900);
  check('let go, COCO stands and does not creep', (await moved(p, 1500)) === 0, await p.evaluate(() => window.__cocoGame.tick.v));
  // a second pad that trembles, while the first one is held
  await pad(p, 0, [0, -1]); await wait(p, 500); for (let k = 0; k < 8; k++) { await pad(p, 1, [.03 * (k % 2), 0]); await wait(p, 60); }
  check('a second gamepad does not take the wheel by trembling', (await moved(p, 400)) > .1, await mode(p));
  // B is STOP at once; pressed twice in a hurry it stays; a hold and a lift let COCO drive again
  await pad(p, 0, [0, -1], [1]); await wait(p, 250); await pad(p, 0); await wait(p, 200);
  check('B stops at once', (await mode(p)) === 'stopped' && (await moved(p, 400)) === 0, await mode(p));
  await pad(p, 0, [0, 0], [1]); await wait(p, 90); await pad(p, 0); await wait(p, 250);
  check('B again, in a hurry, leaves it stopped', (await mode(p)) === 'stopped', await mode(p));
  // the pad drops out while B is held to drive again
  await pad(p, 0, [0, 0], [1]); await wait(p, 250); await gone(p, 0); await gone(p, 1); await wait(p, 1200);
  const lone = await p.locator('.dr-stop').innerText(); await pad(p, 0); await wait(p, 400);
  check('a gamepad that is gone holds nothing, and coming back does not let COCO drive', !/let go/i.test(lone) && (await mode(p)) === 'stopped', [lone, await mode(p)]);
  await pad(p, 0, [0, 0], [1]); await wait(p, 900); await pad(p, 0); await wait(p, 300);
  check('B held and let go lets it drive again', (await mode(p)) !== 'stopped', await mode(p));
  await pad(p, 0, [0, 0], [9]); await wait(p, 150); await pad(p, 0); await wait(p, 300);
  check('Start opens Pause', await p.locator('[data-testid=dr-pause-sheet], .dr-sheet').first().isVisible(), '');
  await p.context().close();
}

// -- what stands over the world leaves the stick and the world free ---------------------------------------------------------
for (const [name, width, height, touch] of [['large', 1440, 900], ['laptop', 1366, 620], ['low', 1280, 560], ['lower', 1024, 500], ['phone-sideways', 915, 412, true], ['small-phone', 740, 360, true], ['phone-upright', 412, 915, true]]) {
  const p = await open({ viewport: { width, height }, ...(touch ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) });
  await p.evaluate(() => window.__cocoGame.session.send([{ kind: 'goal', x: 26, y: 6 }])); await wait(p, 700);
  const boxes = await p.evaluate(() => {
    const seen = (s) => [...document.querySelectorAll(s)].filter((e) => { const c = getComputedStyle(e); return c.display !== 'none' && c.visibility !== 'hidden' && e.getClientRects().length; }).map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map((v) => Math.round(v)); });
    return { panel: [...seen('.dr-map'), ...seen('.dr-inst'), ...seen('.dr-gauge .cl-scale')], stick: [...seen('.dr-joy'), ...seen('.dr-joy kbd')], stop: seen('.dr-stop'), act: seen('.dr-act'), corner: seen('.dr-pause'), wide: document.documentElement.scrollWidth };
  });
  const over = (a, c) => a[0] < c[2] && c[0] < a[2] && a[1] < c[3] && c[1] < a[3], all = Object.entries(boxes).filter(([k]) => k !== 'wide');
  const clash = all.flatMap(([k, list], i) => all.slice(i + 1).flatMap(([l, more]) => list.flatMap((x) => more.filter((y) => over(x, y)).map((y) => `${k} ${x} over ${l} ${y}`))));
  const outside = all.flatMap(([k, list]) => list.filter((x) => x[0] < 0 || x[1] < 0 || x[2] > width || x[3] > height).map((x) => `${k} ${x} outside`));
  await picture(p, `size-${name}`);
  check(`${width} x ${height}: nothing over the stick, STOP or the button, nothing outside`, !clash.length && !outside.length && boxes.panel.length > 1, [...clash, ...outside]);
  await p.context().close();
}
await b.close();
const bad = found.filter((f) => !f.ok).length + errors.length;
if (out) writeFileSync(out, `${JSON.stringify({ site, found, errors, at: new Date().toISOString() }, null, 1)}\n`);
console.log(`${found.length - found.filter((f) => !f.ok).length} of ${found.length} right${errors.length ? `, page errors: ${errors.slice(0, 3).join(' | ')}` : ''}, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
process.exit(bad ? 1 : 0);
