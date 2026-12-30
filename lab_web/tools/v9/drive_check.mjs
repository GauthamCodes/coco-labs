// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9, and V10's screen: Drive's own rules, on a desktop with a keyboard and on a phone on its side. Evidence class: MODEL.
 *
 *   node tools/v9/drive_check.mjs SITE OUT.json [--only desktop|phone|company|shaders]     (G1_GPU: g1/gpu.mjs)
 *
 * STOP is on top and works with every page open, with a finger, a mouse and the keyboard; Space is STOP wherever the
 * focus is; nothing COCO was told to do goes on under an open page; a world's picture starts the drive by itself; the
 * map sets a goal and COCO drives to it; the controls are whole, on the screen and apart from each other; nothing new on
 * the screen has to wait for its shader. V10: whoever stands beside COCO is seen there, and one who comes between it and the camera is seen through; a round
 * begins with its driver; COCO says that a goal is gone when somebody takes over, that something is in the way, and what its arm cannot take.
 */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { GPU, launchOptions } from '../g1/gpu.mjs';
import { nothingPhone1 } from '../phone/nothing-phone-1.mjs';
import { hudGeometry } from './hud.mjs';
import { begin } from '../v10/begin.mjs';

const [site, out, ...rest] = process.argv.slice(2);
assert.ok(site && out, 'usage: drive_check.mjs SITE OUT.json [--only desktop|phone|company|shaders]');
const only = rest[rest.indexOf('--only') + 1] ?? '';
const PAGES = [   // every page behind Pause, and how to get to it from there
  ['Pause', []], ['Challenges', ['v6-challenges-button']], ['Settings', ['dr-settings']], ['How to drive', ['dr-help']],
];

async function run(name, options, test) {
  const browser = await chromium.launch(launchOptions());
  const r = { name, browser: browser.version(), passed: [], errors: [] };
  try {
    const context = await browser.newContext({ ...options, serviceWorkers: 'block' });
    const p = await context.newPage();
    p.setDefaultTimeout(20000);
    p.on('pageerror', (e) => r.errors.push(String(e)));
    p.on('console', (m) => { if (m.type() === 'error') r.errors.push(m.text().slice(0, 300)); });
    const id = (x) => p.getByTestId(x);
    const state = () => p.evaluate(() => {
      const t = window.__cocoGame?.tick;
      return { mode: document.querySelector('[data-testid=mode-chip]')?.dataset.mode, latched: !!document.querySelector('[data-testid=hud-release]'), v: t?.v ?? 0, source: t?.source, tick: t?.tick ?? 0, pose: t?.pose };
    });
    const until = async (what, ok, ms = 15000) => {
      const end = Date.now() + ms;
      for (;;) { const s = await state(); if (ok(s)) return s; if (Date.now() > end) throw new Error(`${what}: ${JSON.stringify(s)}`); await p.waitForTimeout(60); }
    };
    /** STOP is the thing at its own centre: nothing lies over it */
    const stopOnTop = (where) => p.evaluate(() => {
      const b = document.querySelector('.dr-stop')?.getBoundingClientRect();
      if (!b) return 'STOP is not there';
      const at = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
      return at?.closest('.dr-stop') ? '' : `STOP is under ${at?.tagName} ${at?.className}`;
    }).then((bad) => assert.equal(bad, '', where));
    const pass = (words) => { r.passed.push(words); };
    await test({ p, id, state, until, stopOnTop, pass, context });
    assert.deepEqual(r.errors, [], 'errors on the page');
    r.pass = true;
  } catch (e) { r.pass = false; r.error = String(e?.stack ?? e).slice(0, 1500); }
  await browser.close();
  return r;
}

const desktop = () => run('desktop', { viewport: { width: 1440, height: 900 } }, async ({ p, id, state, until, stopOnTop, pass }) => {
  // `noFrames(true)`: no frame is drawn until `noFrames(false)`
  await p.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window), late = [];
    let none = false;
    window.requestAnimationFrame = (f) => raf((t) => { if (none) late.push(f); else f(t); });
    window.noFrames = (on) => { none = on; if (!on) for (const f of late.splice(0)) raf(f); };
  });
  await p.goto(`${site}?view=play&game=free&world=proving`, { waitUntil: 'domcontentloaded' });
  // V10: the controls stand there while COCO's model still loads, and what is held then drives as soon as it can
  await id('hud-stop').waitFor();
  assert.equal((await state()).tick, 0, 'the model was there before its controls');
  await p.keyboard.down('KeyW');
  await until('W held from before the model was there', (s) => s.mode === 'manual' && s.v > 0.05, 120000);
  await p.keyboard.up('KeyW');
  await until('COCO stands still when W is let go', (s) => Math.abs(s.v) < 0.005);
  pass('W that is held while COCO gets ready drives as soon as it is.');
  await begin(p);
  const free = async () => { await p.keyboard.press('KeyR'); await id('hud-stop').waitFor(); };

  await p.keyboard.down('KeyW');
  await until('W drives', (s) => s.mode === 'manual' && s.v > 0.05);
  await p.keyboard.press('Space');
  await until('Space stops, with W still down', (s) => s.latched && s.mode === 'stopped' && Math.abs(s.v) < 0.005);
  const at = await until('stopped', (s) => s.latched);
  await until('it stays stopped with W down', (s) => { assert.ok(s.latched && Math.abs(s.v) < 0.005, 'STOP was undone'); return s.tick >= at.tick + 10; });
  await p.keyboard.press('Space');
  await p.waitForTimeout(300);
  assert.ok((await until('Space never releases', () => true)).latched);
  pass('W drives. Space stops it with W still down, stays stopped, and never releases.');

  await p.evaluate(() => window.noFrames(true));
  await p.keyboard.up('KeyW');
  await free();
  await p.keyboard.down('KeyW');
  await p.evaluate(() => window.noFrames(false));
  await until('W drives as soon as R has released STOP', (s) => s.v > 0.05);
  await p.keyboard.up('KeyW');
  await until('COCO stands still when W is let go', (s) => Math.abs(s.v) < 0.005);
  pass('R releases, and W pressed again drives, even when no picture was drawn in between.');

  await id('g1-pause').focus();
  await p.keyboard.press('Space');
  await until('Space on a focused button', (s) => s.latched);
  assert.equal(await id('g1-pause-menu').count(), 0, 'Space pressed the button instead');
  await free();
  pass('With the focus on a button, Space is still STOP.');

  await p.keyboard.down('KeyW');
  await until('W drives again', (s) => s.v > 0.05);
  await p.keyboard.press('Escape');
  await id('g1-pause-menu').waitFor();
  await p.waitForTimeout(300);   // a tick or two may still be on their way from the model (on GitHub's computers it was two)
  const paused = await until('paused', () => true);
  await p.waitForTimeout(500);
  assert.equal((await until('x', () => true)).tick, paused.tick, 'the model went on behind the page');
  await p.keyboard.up('KeyW');
  await p.keyboard.press('Escape');
  await id('g1-pause-menu').waitFor({ state: 'detached' });
  const back = await until('the model goes on', (s) => s.tick > paused.tick + 5 && Math.abs(s.v) < 0.005);
  const later = await until('ten ticks later', (s) => s.tick >= back.tick + 10);
  assert.ok(Math.hypot(later.pose[0] - back.pose[0], later.pose[1] - back.pose[1]) < 0.005, 'COCO drove on after the page closed');
  pass('Esc pauses the model. The key that was held does not drive on under the page or after it.');

  await p.keyboard.down('KeyW');
  await until('W drives before the window goes', (s) => s.v > 0.05);
  await p.evaluate(() => window.dispatchEvent(new Event('blur')));   // another window in front: the key's release never arrives
  await until('COCO stands still when another window is in front', (s) => Math.abs(s.v) < 0.005);
  await p.keyboard.up('KeyW');
  pass('When the window loses the focus, a held key is let go and COCO stops.');

  // the laser is on from the start (V10); V and the switch under Pause do the same; the dots lie where the model's laser hits
  const senses = () => p.evaluate(() => { const s = window.__cocoGame.renderer.day.senses; return { on: s.group.visible, dots: s.dots.geometry.drawRange.count }; });
  const seen = await senses();
  assert.ok(seen.on && seen.dots > 20, JSON.stringify(seen));
  await id('laser-scale').waitFor();
  await p.keyboard.press('KeyV');
  await p.waitForFunction(() => !window.__cocoGame.renderer.day.senses.group.visible);
  await id('laser-scale').waitFor({ state: 'detached' });
  await p.keyboard.press('Escape');
  const shown = p.getByRole('group', { name: 'Sensors' }).getByRole('button', { name: 'Shown' });
  assert.equal(await shown.getAttribute('aria-pressed'), 'false');
  await shown.click();
  await p.keyboard.press('Escape');
  await p.getByRole('dialog').waitFor({ state: 'detached' });
  await p.waitForFunction(() => window.__cocoGame.renderer.day.senses.group.visible);
  await id('laser-scale').waitFor();
  pass('What the laser hits is shown from the start, with its scale of colours; V and the switch under Pause turn both off and on.');

  for (const [name, way] of PAGES) {
    await p.keyboard.press('Escape');
    await id('g1-pause-menu').waitFor();
    for (const x of way) await id(x).click();
    await p.getByRole('dialog', { name: way.length ? name : 'Paused' }).waitFor();
    await stopOnTop(name);
    await id('hud-stop').click();
    await id('hud-release').waitFor();
    await p.keyboard.press('Escape');
    await p.getByRole('dialog').waitFor({ state: 'detached' });
    assert.ok((await until(name, () => true)).latched, `${name}: STOP was lost when the page closed`);
    await free();
  }
  pass(`STOP is on top and works with each page open: ${PAGES.map(([n]) => n).join(', ')}.`);

  await p.keyboard.press('Escape');
  await id('dr-settings').click();
  const sound = p.getByRole('checkbox', { name: 'Sound' });
  await sound.click(); assert.equal(await sound.isChecked(), true);
  await p.keyboard.press('Space'); assert.equal(await sound.isChecked(), false, 'Space on a clicked box, with the model paused');
  assert.equal(await id('hud-stop').count(), 1);
  await p.keyboard.press('Escape');
  pass('With the model paused behind a page, Space works the page as usual.');

  await p.keyboard.press('KeyF');
  await id('tactical-map').waitFor();
  await stopOnTop('the map');
  await p.keyboard.press('Space');
  await until('Space over the map', (s) => s.latched);
  await p.keyboard.press('Escape');
  await id('tactical-map').waitFor({ state: 'detached' });
  await free();
  await p.keyboard.press('KeyP');
  await id('g2-panels').waitFor();
  await stopOnTop('the ROS 2 data');
  await id('g2-tab-plot').click();
  await p.keyboard.press('Space');
  await until('Space over the data', (s) => s.latched);
  await p.keyboard.press('Escape');
  await id('g2-panels').waitFor({ state: 'detached' });
  await free();
  pass('F without a goal opens the map. Space is STOP over the map and beside the ROS 2 data.');

  await p.keyboard.press('KeyN');
  await until('N starts again by itself', (s) => s.tick > 0 && s.tick < 400 && !!s.mode, 60000);
  await id('hud-stop').waitFor({ timeout: 60000 });
  pass('N starts again, and the drive begins by itself.');

  // V10: a gamepad is only read while pictures are drawn, so a tab that goes away with its stick held lets go of it
  await p.evaluate(() => { const pad = { buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), axes: [0, -1, 0, 0] }; navigator.getGamepads = () => [pad]; });
  await until('the gamepad drives', (s) => s.v > 0.05);
  await p.evaluate(() => { window.noFrames(true); Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await until('COCO stands still in a tab that nobody sees', (s) => Math.abs(s.v) < 0.005);
  await p.evaluate(() => { navigator.getGamepads = () => []; delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); window.noFrames(false); });
  pass('A gamepad’s stick that is held when the tab goes away is let go.');

  // V10: STOP counts before COCO can be driven, too. A key that is still held then does not drive it
  await p.goto(`${site}?view=play&game=free&world=proving`, { waitUntil: 'domcontentloaded' });
  await id('hud-stop').waitFor();
  await p.keyboard.down('KeyW');
  assert.equal((await state()).tick, 0, 'the model was there before STOP was pressed');
  await p.keyboard.press('Space');
  await id('hud-release').waitFor({ timeout: 5000 });
  await begin(p);
  const early = await until('the drive begins with STOP on', (s) => s.tick > 3);
  await until('it stays stopped with W down', (s) => { assert.ok(s.latched && Math.abs(s.v) < 0.005, 'STOP from before the start was undone'); return s.tick >= early.tick + 10; });
  await free();
  await p.keyboard.up('KeyW'); await p.keyboard.down('KeyW');
  await until('and W drives once STOP is let go', (s) => s.v > 0.05);
  await p.keyboard.up('KeyW');
  pass('STOP that is pressed while COCO gets ready counts: the drive begins with it on, whatever is held.');
});

const phone = () => run('phone, on its side', nothingPhone1(true), async ({ p, id, state, until, stopOnTop, pass, context }) => {
  await p.goto(`${site}?view=play`, { waitUntil: 'domcontentloaded' });
  await id('v6-world-depot').tap();
  await id('hud-stop').waitFor({ timeout: 180000 });
  pass('A tap on the Depot’s picture starts the drive by itself.');
  const cdp = await context.newCDPSession(p);
  const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const centre = async (at) => { const b = await at.boundingBox(); return { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) }; };
  const free = async () => {
    const c = await centre(id('hud-release'));
    await touch('touchStart', [{ ...c, id: 9 }]); await p.waitForTimeout(900); await touch('touchEnd', []);
    await id('hud-stop').waitFor();
  };

  // whole, on the screen, and apart
  const g = await hudGeometry(p);
  assert.deepEqual(g.clashes, [], 'overlaps'); assert.deepEqual(g.cut, [], 'cut off');
  assert.deepEqual(g.parts.map((x) => x.name).sort(), ['STOP', 'action', 'label', 'map', 'stick', 'thumbs', 'thumbs'], 'what is on the world');
  for (const x of g.parts) if (x.name === 'STOP' || x.name === 'action') assert.ok(x.right - x.left >= 64 && x.bottom - x.top >= 64, `${x.name} is small`);
  for (const x of g.parts) if (x.name === 'thumbs') assert.ok(x.right - x.left >= 44 && x.bottom - x.top >= 44, 'View or Map is smaller than a finger');
  pass('The map, the label with ROS 2 and Pause, the stick, the action button with View and Map, and STOP are whole and apart (2026-12-29).');

  // a thumb on the stick when the page goes away (another app, a call): the phone never tells the page that it was lifted
  const s0 = await centre(p.locator('.dr-joy'));
  await touch('touchStart', [{ ...s0, id: 1 }]);
  await touch('touchMove', [{ x: s0.x, y: s0.y - 50, id: 1 }]);
  await until('the stick drives', (s) => s.mode === 'manual' && s.v > 0.05);
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await until('COCO stands still when the page goes away with a thumb on the stick', (s) => Math.abs(s.v) < 0.005);
  await p.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
  await touch('touchEnd', []);
  pass('A thumb that is on the stick when the page goes away no longer drives.');

  // a thumb on the stick, then STOP with another finger
  await touch('touchStart', [{ ...s0, id: 1 }]);
  await touch('touchMove', [{ x: s0.x, y: s0.y - 50, id: 1 }]);
  await until('the stick drives', (s) => s.mode === 'manual' && s.v > 0.05);
  const c = await centre(id('hud-stop'));
  await touch('touchStart', [{ x: s0.x, y: s0.y - 50, id: 1 }, { ...c, id: 2 }]);
  await until('STOP with a second finger', (s) => s.latched && Math.abs(s.v) < 0.005);
  await touch('touchEnd', [{ x: s0.x, y: s0.y - 50, id: 1 }]);
  await touch('touchEnd', []);
  assert.ok((await state()).latched);
  await free();
  pass('With one thumb on the stick, another finger on STOP stops COCO at once. A hold releases it.');

  for (const [name, way] of PAGES) {
    await id('g1-pause').tap();
    for (const x of way) await id(x).tap();
    await p.getByRole('dialog', { name: way.length ? name : 'Paused' }).waitFor();
    await stopOnTop(name);
    await id('hud-stop').tap();
    await id('hud-release').waitFor();
    await id('dr-resume').tap();
    await p.getByRole('dialog').waitFor({ state: 'detached' });
    assert.ok((await state()).latched, `${name}: STOP was lost when the page closed`);
    await free();
  }
  pass(`STOP is on top and works with each page open: ${PAGES.map(([n]) => n).join(', ')}.`);

  // the one action button: Set goal, a tap on the map, Go
  assert.match(await id('hud-primary').innerText(), /Set goal/);
  await id('hud-primary').tap();
  const map = id('tactical-map');
  await map.waitFor();
  await stopOnTop('the map');
  await id('hud-stop').tap(); await id('hud-release').waitFor(); await free();
  const from = (await state()).pose;
  const spot = await p.evaluate(([x, y]) => {   // 4 m north of COCO, in the plan's own pixels
    const cv = document.querySelector('[data-testid=tactical-map] canvas').getBoundingClientRect(), w = window.__cocoGame.session.client.world;
    const mpp = Math.max(w.width * w.resolution / cv.width, w.height * w.resolution / cv.height);
    const cx = w.origin[0] + w.width * w.resolution / 2, cy = w.origin[1] + w.height * w.resolution / 2;
    return { x: cv.x + cv.width / 2 + (x - cx) / mpp, y: cv.y + cv.height / 2 - (y + 4 - cy) / mpp };
  }, from);
  await p.touchscreen.tap(spot.x, spot.y);
  await map.waitFor({ state: 'detached' });
  await p.waitForFunction(() => /^Go/.test(document.querySelector('[data-testid=hud-primary]')?.innerText ?? ''));
  await id('hud-primary').tap();
  const going = await until('Go: COCO drives itself', (s) => s.mode === 'auto' && s.v > 0.05, 30000);
  await until('it gets closer to the goal', (s) => s.pose[1] > going.pose[1] + 0.5, 30000);
  await id('g1-pause').tap();
  await id('g1-pause-menu').waitFor();
  await id('dr-resume').tap();
  await until('it goes on after Pause', (s) => s.mode === 'auto' && s.v > 0.05);
  await id('hud-stop').tap();
  await until('STOP wins over a goal', (s) => s.latched && Math.abs(s.v) < 0.005);
  pass('Set goal opens the map, a tap sets the goal, Go drives there, Pause only holds it, and STOP wins.');

  // V10: a drive that begins from a link, the phone held sideways already. A browser gives the whole screen when the first finger is lifted, and refuses it on the way down.
  // (What Playwright evaluates counts as a press for five seconds, and what is asked over the protocol does not.)
  const linked = await context.newPage();
  await linked.addInitScript(() => { window.__asked = []; const ask = Element.prototype.requestFullscreen; Element.prototype.requestFullscreen = function (...a) { const on = window.event?.type ?? '', given = ask.apply(this, a); given.then(() => window.__asked.push([on, 'given']), () => window.__asked.push([on, 'refused'])); return given; }; });
  await linked.goto(`${site}?view=play&game=free&world=proving`, { waitUntil: 'commit' });
  const finger = await context.newCDPSession(linked), send = (type, touchPoints) => finger.send('Input.dispatchTouchEvent', { type, touchPoints });
  for (let k = 0; k < 240; k++) { if ((await finger.send('Runtime.evaluate', { expression: `document.querySelector('main')?.dataset.ready === 'true' && (window.__cocoGame?.tick?.tick ?? 0) > 3`, returnByValue: true })).result.value) break; await linked.waitForTimeout(500); }
  await send('touchStart', [{ x: s0.x, y: s0.y }]); await send('touchMove', [{ x: s0.x, y: s0.y - 40 }]); await linked.waitForTimeout(400); await send('touchEnd', []);
  await linked.waitForTimeout(900);
  const asked = await linked.evaluate(() => [window.__asked, document.querySelector('main')?.dataset.ready, !!document.fullscreenElement]);
  assert.deepEqual(asked, [[['pointerup', 'given']], 'true', true], 'the whole screen for a drive from a link');
  await linked.close();
  pass('A drive that begins from a link gets the whole screen with the first finger that is lifted.');
});

// A picture with something new on it waits for the shader that draws it (0.3 s on one of the laptop's chips), so all of them are made
// before COCO can be driven, while the picture of the place still stands there. A small window: what is counted does not depend on its size
const company = () => run('company', { viewport: { width: 1280, height: 720 } }, async ({ p, id, pass }) => {
  await p.goto(`${site}?view=play&game=free&world=depot`, { waitUntil: 'domcontentloaded' });
  await begin(p);
  await id('hud-stop').waitFor();
  const message = () => id('play-message').innerText(), says = (words) => p.waitForFunction((w) => document.querySelector('[data-testid=play-message]').innerText.includes(w), words, { timeout: 15000 }).catch(async () => { throw new Error(`“${words}” is not said, but “${await message()}”`); });
  /**
   * COCO set down beside somebody: `ahead` and `left` of them (m), turned `turn` from their heading; and how much of their body is seen then. The model is held as soon as COCO stands there: a
   * forklift drives 1.5 m in a second, and a processor that draws the pictures itself may need seconds until the picture has settled. Only the one it is about counts: somebody else may be walking
   * through the camera just then, and does not get drawn for that (found 2026-12-26: twice on GitHub, whose machine always came to the same moment of the round).
   */
  const beside = async (who, ahead, left, turn = 0) => {
    const to = await p.evaluate(([who, ahead, left, turn]) => {
      const g = window.__cocoGame, [name, x, y, th] = g.tick.game.actors.find((a) => a[0].startsWith(who)), at = { name, x: x + ahead * Math.cos(th) - left * Math.sin(th), y: y + ahead * Math.sin(th) + left * Math.cos(th) };
      g.session.send([{ kind: 'kidnap', x: at.x, y: at.y, theta: th + turn, has_theta: true }]);
      return at;
    }, [who, ahead, left, turn]);
    const drawn = await p.waitForFunction((to) => { const g = window.__cocoGame; if (Math.hypot(g.tick.pose[0] - to.x, g.tick.pose[1] - to.y) > 0.3) return false; g.session.pause(); return g.renderer.clock || 1e-9; }, to, { timeout: 60000 }).then((h) => h.jsonValue());
    await p.waitForFunction((t) => window.__cocoGame.renderer.clock > t + 0.9, drawn, { timeout: 60000 });
    return p.evaluate((name) => {
      const g = window.__cocoGame, r = g.renderer, them = r.dayActors.get(name), b = r.bodies.find((b) => b.of === them), away = Math.hypot(them.position.x - r.pose[0], them.position.y - r.pose[1]);
      g.session.resume();
      return { seen: b.body.visible ? b.body.material.opacity : 0, away };
    }, to.name);
  };
  for (const [who, ahead, left] of [['forklift', 0, 1.1], ['forklift', 0.2, -1.1], ['walker', 0.2, 0.6]]) {
    const { seen, away } = await beside(who, ahead, left);
    assert.ok(away < 2, `the ${who} is ${away.toFixed(1)} m from COCO, not beside it`);
    assert.ok(seen > 0.95, `a ${who} beside COCO is seen only ${seen.toFixed(2)}`);
  }
  const { seen: through } = await beside('forklift', 2.4, 0);   // before the forks, and so the camera behind COCO is in the truck
  assert.ok(through < 0.5, `a forklift between the camera and COCO hides it (${through.toFixed(2)})`);
  pass('A forklift and a person beside COCO are seen, and one between it and the camera is seen through.');

  const put = (x, y, theta) => p.evaluate(([x, y, theta]) => window.__cocoGame.session.send([{ kind: 'kidnap', x, y, theta, has_theta: true }]), [x, y, theta]);
  await put(27.5, 16.6, -Math.PI / 2);
  await p.keyboard.down('KeyW'); await says('Something is in the way.'); await p.keyboard.up('KeyW');
  const thing = await p.evaluate(() => window.__cocoGame.tick.game.objects.find((o) => o[0] === 'bad_not_magnetic').slice(1, 3));
  await put(thing[0] - 0.45, thing[1], 0); await says('that is not magnetic');
  assert.equal(await id('hud-primary').getAttribute('data-kind'), 'set', 'the button for the goal');
  pass('COCO says that something is in the way, and what its arm cannot take; the button for the goal stays.');
  await id('hud-primary').click(); const map = await p.locator('.dr-plan canvas').boundingBox(); await p.mouse.click(map.x + map.width * 0.6, map.y + map.height * 0.62);
  await says('Press Go.'); await p.keyboard.press('KeyG'); await p.waitForFunction(() => window.__cocoGame.tick.v > 0.05, null, { timeout: 30000 });
  await p.keyboard.down('KeyW'); await says('You drive now, and the goal is gone.'); await p.keyboard.up('KeyW');
  pass('Whoever takes over is told that the goal is gone.');

  await p.goto(`${site}?view=play&game=fetch_colour&colour=red`, { waitUntil: 'domcontentloaded' });
  await begin(p);
  await id('round-status').filter({ hasText: 'Starts when you move.' }).waitFor({ timeout: 60000 });
  const tick = () => p.evaluate(() => window.__cocoGame.tick.tick), first = await tick();
  await p.waitForTimeout(1500);
  assert.equal(await tick(), first, 'the round went on without its driver');
  await p.keyboard.down('KeyW'); await p.waitForFunction((t) => window.__cocoGame.tick.tick > t + 5, first, { timeout: 20000 }); await p.keyboard.up('KeyW');
  assert.match(await id('round-status').innerText(), /left/);
  await id('hud-primary').click(); await p.waitForFunction(() => window.__cocoGame.tick.source === 'planner' && window.__cocoGame.tick.v > 0.05, null, { timeout: 30000 });
  await p.keyboard.down('KeyW'); await says('You drive now.'); await p.keyboard.up('KeyW');
  pass('A round, its clock and its forklifts begin when somebody drives; and it says when COCO has given the wheel back.');
});

const shaders = () => run('shaders', { viewport: { width: 640, height: 400 } }, async ({ p, id, pass }) => {
  await p.goto(`${site}?view=play&game=free&world=depot&tier=high`, { waitUntil: 'domcontentloaded' });
  await begin(p);
  const made = () => p.evaluate(() => window.__cocoGame.renderer.renderer.info.programs.map((x) => x.cacheKey));
  const before = new Set(await made());
  const none = async (what) => {
    const drawn = await p.evaluate(() => window.__cocoGame.renderer.clock);
    await p.waitForFunction((t) => window.__cocoGame.renderer.clock > t + 0.3, drawn, { timeout: 60000 });
    const late = (await made()).filter((k) => !before.has(k));
    assert.deepEqual(late, [], `${what}: made while driving`);
  };
  await id('hud-stop').waitFor();
  await none('the first pictures');
  await p.evaluate(() => { const g = window.__cocoGame, [x, y] = g.tick.pose; g.session.goal(x, y + 4); });
  await p.waitForFunction(() => window.__cocoGame.tick.v > 0.05, null, { timeout: 60000 });
  await none('a goal and the way there');
  await p.keyboard.press('KeyV'); await none('without Sensors'); await p.keyboard.press('KeyV'); await none('and with them again');
  // V10: the engineer's view is made beside the drive when somebody asks for it, and shown when all of it is there
  await p.keyboard.press('KeyX'); await p.waitForFunction(() => window.__cocoGame.renderer.view === 'sim', null, { timeout: 60000 });
  for (const k of await made()) before.add(k);
  await none('the engineer’s view');
  await p.keyboard.press('KeyX'); await none('and back');
  for (const other of ['park', 'lost', 'waypoints', 'map', 'safety', 'find']) {   // the Depot's (most are not in the list any more, but at their own addresses)
    await p.evaluate((a) => window.__cocoGame.begin(a), other);
    await p.waitForFunction((a) => window.__cocoGame.activity?.id === a, other, { timeout: 60000 });
    await none(other);
  }
  pass('Every shader is made before the drive starts, or for the engineer’s view before that is shown: none for a goal, for Sensors or for any challenge.');
});

const parts = { desktop, phone, company, shaders }, chosen = Object.keys(parts).filter((k) => !only || k === only);
const results = [];
if (GPU === 'software') for (const k of chosen) results.push(await parts[k]());   // drawn by the processor, pages side by side starve each other
else results.push(...await Promise.all(chosen.map((k) => parts[k]())));
const report = { site, evidence: 'MODEL', results, pass: results.every((r) => r.pass) };
writeFileSync(out, JSON.stringify(report, null, 1) + '\n');
for (const r of results) { console.log(`${r.name}: ${r.pass ? 'pass' : 'FAIL'}`); for (const x of r.passed) console.log(`  ok  ${x}`); if (r.error) console.log(`  ${r.error}`); if (r.errors.length) console.log(`  page errors: ${r.errors.join(' | ')}`); }
process.exitCode = report.pass ? 0 : 1;
