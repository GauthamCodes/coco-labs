// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: the look check's pictures and measurements (docs/v9/V9_PROMPT.md, section 6).
 *
 *   node tools/v9/look.mjs SITE OUT_DIR [--pages home,learn] [--sizes desktop,landscape,portrait] [--full] [--axe] [--jobs 4]
 *
 * One picture of each page at 1440 x 900, 915 x 412 and 412 x 915 (the emulated Nothing Phone (1)), and one of each
 * state worth seeing (`then`: a menu open, Pause, the map). Then it walks down the page a screen at a time, as a
 * visitor does, and lists what it finds there: text that overlaps, text that is cut off, boxed controls that touch
 * what is next to them, a second evidence label or main action, and anything wider than the screen. It says so if the
 * header is not where Home has it. look.json also has each h1's size and left edge, and the fonts, sizes, colours and
 * corners in use. The measurements find candidates; a person still looks at every picture.
 * --full takes the whole page instead of the first screen. --axe also runs axe on each state: WCAG 2.0 to 2.2, A and AA, best
 * practice, and that a control's name has the words on it. G1_GPU=nvidia|intel draws on the laptop's GPU (g1/gpu.mjs).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { launchOptions } from '../g1/gpu.mjs';
import { nothingPhone1 } from '../phone/nothing-phone-1.mjs';
import { answerLesson } from './answer_lesson.mjs';
import { CHAPTERS } from '../../src/lesson/chapters.ts';   // plain types only: Node reads it as it is
import { begin } from '../v10/begin.mjs';

const press = (id) => (p) => p.getByTestId(id).click();
const go = (p, css) => p.locator(css).evaluate((e) => e.scrollIntoView({ block: 'start' }));
const GAME = '?view=play&game=free&world=depot&seed=1';
/** Sends COCO to a place `ahead` and `left` of where it stands (m), as a visitor does: Set goal, a press on the map, Go. */
const sendTo = (ahead, left) => async (p) => {
  await p.getByTestId('hud-primary').click();
  await p.getByTestId('tactical-map').waitFor();
  const [x, y] = await p.evaluate(([ahead, left]) => {
    const { session: { client: { world: w } }, tick: { pose: [x, y, th] } } = window.__cocoGame, canvas = document.querySelector('[data-testid=tactical-map] canvas'), c = canvas.getBoundingClientRect(), turned = canvas.hasAttribute('data-turned');
    const [cw, ch] = turned ? [c.height, c.width] : [c.width, c.height], mpp = Math.max(w.width * w.resolution / cw, w.height * w.resolution / ch), gx = x + ahead * Math.cos(th) - left * Math.sin(th), gy = y + ahead * Math.sin(th) + left * Math.cos(th);
    const right = (gx - w.origin[0] - w.width * w.resolution / 2) / mpp, up = (gy - w.origin[1] - w.height * w.resolution / 2) / mpp;
    return turned ? [c.x + c.width / 2 - up, c.y + c.height / 2 - right] : [c.x + c.width / 2 + right, c.y + c.height / 2 - up];   // on an upright phone it lies on its side
  }, [ahead, left]);
  await p.mouse.click(x, y);
  await p.getByTestId('tactical-map').waitFor({ state: 'detached' });
  await p.getByTestId('hud-primary').click();
  await p.waitForFunction(() => window.__cocoGame.tick.v > 0.1, null, { timeout: 30000 }); await p.waitForTimeout(1500);
};
/** A drive begins by itself; a phone that is held upright is asked to turn, and goes on upright here when it is told to. */
const start = async (p) => {
  await p.locator('[data-testid=turn-phone], .dr-hud').first().waitFor({ timeout: 60000 });
  if (await p.getByTestId('turn-phone').isVisible()) await p.getByTestId('drive-upright').click();
  await p.waitForFunction(() => (window.__cocoGame?.tick?.tick ?? 0) > 8, null, { timeout: 120000 });
};
/** A recording, stopped at one of its ticks. */
const at = (tick) => async (p) => { await p.waitForFunction((t) => (window.__cocoArena?.session()?.head ?? 0) >= t, tick, { timeout: 90000 }); await p.evaluate((t) => { const s = window.__cocoArena.session(); s.playing = false; s.seekTick(s.history[0].tick + t); }, tick); };
const compared = (p) => p.waitForSelector('[data-testid=compare-workspace][data-ready=true]', { timeout: 120000 });
/** name -> query; `ready` is waited for, `steps` runs before the picture, and each of `then` gives one more picture. */
export const PAGES = {
  home: { q: '', ready: '[data-testid=title][data-ready=true]', wait: 2500, then: {
    menu: async (p) => { if (!await p.getByTestId('menu').isVisible()) return false; await p.getByTestId('menu').click(); },
    searches: async (p) => { const menu = p.getByTestId('menu'); if (await menu.getAttribute('aria-expanded').catch(() => null) === 'true') await menu.click(); await go(p, '.home-search'); await p.waitForTimeout(12000); },
    file: (p) => go(p, '.home-file'),
    real: (p) => go(p, '.home-ros') } },
  drive: { q: '?view=play', wait: 1500, then: { challenges: (p) => go(p, '.dw-challenges') } },
  loading: { q: GAME, ready: '.dr', wait: 200, game: true },
  game: { q: GAME, ready: '.dr', game: true, wait: 900, steps: async (p) => {
    await start(p); await p.waitForTimeout(1200);
    await p.keyboard.down('KeyW'); await p.waitForTimeout(1800); await p.keyboard.up('KeyW'); }, then: {
    going: sendTo(6, 3),
    stopped: press('hud-stop'),
    pause: press('g1-pause'),
    hidden: async (p) => { await p.getByRole('group', { name: 'Sensors' }).getByRole('button', { name: 'Hidden' }).click(); await p.waitForTimeout(400); },
    settings: async (p) => { await press('dr-settings')(p); await p.waitForTimeout(300); },
    help: async (p) => { await p.getByRole('button', { name: 'Back', exact: true }).click(); await press('dr-help')(p); },
    map: async (p) => { await p.getByRole('dialog').getByRole('button', { name: /^(Close|Drive|Keep driving)/ }).first().click(); await p.getByTestId('minimap').click(); } } },
  // the pages about the site, the dialogs of its footer, and what shows when a page cannot be shown
  pages: { q: '?view=directory' }, help: { q: '?view=help' }, about: { q: '?view=about', then: { labels: (p) => p.locator('details > summary').first().click() } },
  privacy: { q: '?view=privacy', then: { clear: (p) => p.getByRole('button', { name: 'Clear what this browser keeps' }).click() } }, licences: { q: '?view=licences' },
  settings: { q: '?view=help', steps: (p) => p.getByRole('main').getByRole('button', { name: 'Settings' }).click(), wait: 500, then: { keys: (p) => p.getByTestId('settings').locator('summary').click() } },
  report: { q: '?view=help', steps: (p) => p.getByRole('main').getByRole('button', { name: 'Report a problem' }).click(), wait: 400 },
  nowhere: { q: 'there/is/nothing/here' }, badlink: { q: '?view=play&c=race-the-ghost&l=warm-up&z=broken', then: { why: (p) => p.locator('details > summary').click() } },
  learn: { q: '?view=learn', then: { end: (p) => go(p, '#g-write') } }, writing: { q: '?view=learn&page=write' },
  lesson: { q: '?view=learn&lesson=astar-vs-dijkstra', wait: 2500, then: {   // the rest of the page opens with the answer
    answered: (p) => p.getByRole('radio', { name: /^Dijkstra/ }).click(),
    watched: async (p) => { await answerLesson(p, /^Neither/); await p.locator('#watch').evaluate((e) => e.scrollIntoView()); },
    tried: async (p) => { await p.getByTestId('slider-heuristic_weight').fill('3'); await p.getByTestId('check').click(); await p.getByTestId('check-result').waitFor({ timeout: 90000 }); } } },
  // every chapter, with a picture of each of its parts
  ...Object.fromEntries(CHAPTERS.map((c) => [c.id, { q: `?view=learn&lesson=${c.id}`, ready: '[data-testid=option-0]', wait: 600, then: Object.fromEntries(c.parts.slice(1).map(({ id }) => [id, async (p) => {
    if (!await p.locator('#' + id).count()) await p.locator('#question .lesson-foot a').last().click();
    await go(p, '#' + id);
    await p.waitForFunction((part) => ![...document.getElementById(part).querySelectorAll('[data-model]')].some((e) => !e.hasAttribute('data-ready')), id, { timeout: 60000 });
    await p.waitForTimeout(400); }])) }])),
  write: { q: '?view=learn&lesson=write-the-heuristic', ready: '.cm-content', wait: 1200, then: {
    tested: async (p) => { await p.getByTestId('check').click(); await p.getByTestId('check-result').getByTestId('verdict').waitFor({ timeout: 120000 }); } } },
  writecases: { q: '?view=learn&lesson=goal-tolerance', ready: '.cm-content', wait: 1200 },
  glossary: { q: '?view=learn&page=glossary', ready: '[data-testid=glossary] dt' },
  progress: { q: '?view=learn&page=progress', ready: '[data-testid=make-completion]' },
  teacher: { q: '?view=learn&page=teacher', ready: '[data-testid=check-class]' },
  build: { q: '?view=urdf', ready: '[data-testid=urdf-studio]', steps: (p) => p.waitForFunction(() => window.__cocoUrdf?.shownLinks === 16, null, { timeout: 60000 }), wait: 1500, then: {
    wheels: async (p) => { await p.getByRole('button', { name: /^Bigger wheels/ }).click(); await p.waitForTimeout(500); },
    changes: press('urdf-tab-changes'),
    wrong: async (p) => { await p.evaluate(() => window.__cocoUrdf.setText(window.__cocoUrdf.text.replace('<child link="lidar_link"/>', '<child link="lidar"/>'))); await p.getByTestId('urdf-stale').waitFor(); },
    file: press('urdf-tab-xml'),
    gazebo: async (p) => { await p.getByTestId('urdf-reset').click(); await p.getByTestId('urdf-tab-gazebo').click(); },
    joints: async (p) => { const parts = p.getByTestId('urdf-tab-parts'); if (await parts.isVisible()) await parts.click(); await p.getByTestId('urdf-sliders').locator('summary').click(); await go(p, '[data-testid=urdf-sliders]'); } } },
  research: { q: '?view=workbench', then: { tools: (p) => go(p, '#tools') } },
  answer: { q: '?view=workbench&question=depot-search', ready: '[data-testid=pair-chart]', then: {
    aisles: async (p) => { await go(p, '[data-testid=rs-also]'); } } },
  narrow: { q: '?view=workbench&question=narrow-search', ready: '[data-testid=pair-chart]' },
  fleetanswer: { q: '?view=workbench&question=fleet-deadlocks', ready: '[data-testid=pair-chart]', then: {
    running: async (p) => { await p.getByTestId('rs-again-start').click(); await p.getByText(/seconds so far/).waitFor({ timeout: 60000 }); },
    done: (p) => p.getByText(/came out exactly the same/).waitFor({ timeout: 180000 }) } },
  experiments: { q: '?view=workbench&tab=experiments', ready: '.wb-runbar', then: {
    results: async (p) => { await p.locator('.wb-runbar button[type=submit]').click(); await p.getByTestId('wb-digest').waitFor({ timeout: 240000 }); await go(p, '.wb-results'); } } },
  studio: { q: '?view=workbench&tab=studio', ready: '[data-testid=studio-editor] .cm-content', wait: 2500, then: {
    ran: async (p) => { await p.getByTestId('studio-run').click(); await p.locator('[data-testid=studio-status-0]:not([data-status=running])').waitFor({ timeout: 240000 });
    await p.waitForFunction(() => document.querySelector('.st-view .race-bar button').textContent === 'Play again', null, { timeout: 30000 }); } } },   // it plays by itself, to the end
  editor: { q: '?view=workbench&tab=editor', ready: '[data-testid=r5-check][data-ok]', wait: 1500 },
  fleettool: { q: '?view=workbench&tab=fleet', ready: '[data-testid=fleet-run]:not([disabled])', wait: 1500, then: {
    ran: async (p) => { await p.getByTestId('fleet-run').click(); await p.waitForFunction(() => { const s = [...document.querySelectorAll('[data-testid=fleet-status]')]; return s.length > 1 && s.every((c) => c.dataset.chain); }, null, { timeout: 240000 });
    await p.waitForFunction(() => document.querySelector('.race-bar button')?.textContent === 'Play again', null, { timeout: 60000 }); } } },
  leaderboard: { q: '?view=workbench&tab=leaderboard', ready: '[data-testid=leaderboard] table', then: {
    more: (p) => p.locator('.tl-act button').first().click() } },
  sets: { q: '?view=workbench&tab=benchmarks', ready: '[data-testid=bench-v1]', wait: 2000 },
  gap: { q: '?view=workbench&tab=gap', ready: '[data-testid=gap-contents] a' },
  datasets: { q: '?view=workbench&tab=datasets', ready: 'main h2' },
  // the recordings: all of them, one test, a question, a drive, a fetch, and a search of our own; each drive stands still at one moment
  recordings: { q: '?view=research', ready: '[data-testid=test-lab5-move] .rc-marks a', then: { searches: (p) => go(p, '[aria-labelledby=rc-search]') } },
  test: { q: '?view=research&case=lab5-move', ready: '[data-testid=explain]', then: { drives: (p) => go(p, '[aria-labelledby=rc-each]') } },
  maps: { q: '?view=research&case=lab3-slam', ready: '[data-testid=backends]' }, question: { q: '?view=research&case=run15', ready: '[data-testid=explain]' },
  recording: { q: '?view=research&casefile=lab5_crossing_dwb_1', steps: at(60), wait: 600, then: {
    numbers: async (p) => { const f = p.getByText('Every number at this moment'); await f.click(); await f.evaluate((e) => e.scrollIntoView()); },
    behind: async (p) => { await p.getByTestId('camera-follow').click(); await go(p, '.tl-band'); await p.waitForTimeout(2500); },
    facts: (p) => go(p, '[aria-labelledby=in-facts]') } },
  fetching: { q: '?view=research&casefile=lab4_b2_colours_s1_red', steps: at(900), wait: 600 },
  search: { q: '?view=arena&replay=astar_open', ready: '[data-testid=tl-seq]', wait: 2500 },
  inside: { q: '?view=arena', wait: 1500, steps: (p) => p.waitForFunction(() => !!window.__cocoArena?.client?.world, null, { timeout: 90000 }), then: Object.fromEntries(['localise', 'map', 'move', 'decide'].map((l) => [l, async (p) => { await p.getByTestId(`lens-${l}`).click(); await p.waitForTimeout(3000); }])) },
  compare: { q: '?view=compare', ready: '[data-testid=compare-workspace][data-ready=true]', then: {
    four: async (p) => { await p.getByTestId('compare-count').selectOption('4'); await compared(p); await p.getByTestId('compare-alone').check(); },
    route: async (p) => { await p.getByTestId('compare-count').selectOption('2'); await compared(p); await p.getByTestId('compare-source').selectOption('random'); await compared(p); await go(p, '[aria-labelledby=cmp-change]'); },
    drives: async (p) => { await p.getByTestId('compare-source').selectOption('live'); await compared(p); await p.getByTestId('compare-family-control').click(); await compared(p); await go(p, 'body'); },
    places: async (p) => { await p.getByTestId('compare-family-localise').click(); await compared(p); } } },
  // ROS 2 that runs now: before anything is connected; and COCO's own when a server is named (LOOK_LIVE=ws://127.0.0.1:8790/ws)
  live: { q: '?view=live&setup=docker' }, ownrobot: { q: '?view=live&robot=external' },
  ...(process.env.LOOK_LIVE ? { liveon: { q: `?view=live&live=${encodeURIComponent(process.env.LOOK_LIVE)}`, ready: '[data-testid=live][data-connected]', wait: 2000, then: {
    send: press('live-panel-nav2'), fetch: async (p) => { await press('live-panel-auto')(p); await press('live-colour-red')(p); }, stopped: press('live-stop') } } } : {}),
  ros2: { q: '?view=ros2', wait: 1500, then: {
    steps: (p) => go(p, '.r2-steps'),
    facts: (p) => go(p, '[aria-labelledby=r2-facts]'),
    trouble: async (p) => { await p.getByText('No link and no second question').click(); await go(p, '[data-testid=v7-guide-trouble]'); } } },
  // the challenges: the list in both worlds, a round and its end, and the two that hide something (rounds_check.mjs plays them all)
  challenges: { q: GAME, game: true, wait: 600, steps: async (p) => { await start(p); await press('g1-pause')(p); await press('v6-challenges-button')(p); } },
  proving: { q: '?view=play&game=free&world=proving&activity=race', game: true, wait: 900, steps: async (p) => { await start(p); await p.keyboard.down('KeyW'); await p.waitForTimeout(700); await p.keyboard.up('KeyW'); await p.waitForTimeout(1200); }, then: {
    over: async (p) => { await p.evaluate(() => { const [x, y] = window.__cocoGame.activity.setup.goal; window.__cocoGame.session.send([{ kind: 'kidnap', x, y, theta: 0, has_theta: true }]); }); await p.locator('[data-testid=v6-activity][data-done=true]').waitFor(); await p.waitForTimeout(900); },
    list: async (p) => { await press('g1-pause')(p); await press('v6-challenges-button')(p); } } },
  rods: { q: '?view=play&game=fetch_colour', wait: 900 },
  round: { q: '?view=play&game=fetch_colour&colour=yellow', game: true, wait: 900, steps: start, then: {
    going: async (p) => { await press('hud-primary')(p); await p.waitForTimeout(2500); },
    pause: press('g1-pause'),
    settings: async (p) => { await p.getByRole('dialog').getByRole('button', { name: /^Settings/ }).click(); } } },
  lost: { q: '?view=play&game=free&world=proving&activity=lost', game: true, wait: 1500, steps: start, then: {
    point: press('hud-primary'),
    over: async (p) => { const c = p.getByTestId('tactical-map').locator('canvas'), b = await c.boundingBox(); await c.click({ position: { x: b.width * .6, y: b.height * .45 } }); await p.locator('[data-testid=v6-activity][data-done=true]').waitFor(); await p.waitForTimeout(500); } } },
  waiting: { q: '?view=play&game=free&world=depot&live=codespace-wait', game: true, wait: 900, then: {   // the tab it leaves behind
    driving: async (p) => { await begin(p); await p.waitForTimeout(1500); },
    stages: (p) => p.getByTestId('v8-wait-note').getByRole('button').click() } },
};
export const SIZES = {
  desktop: { viewport: { width: 1440, height: 900 } },
  landscape: nothingPhone1(true),
  portrait: nothingPhone1(false),
};

/** Runs in the page, for the part of it that is on the screen. Every list is short: enough to find the place, not a dump. */
export function measure() {
  const W = document.documentElement.clientWidth, H = innerHeight;
  const gone = new Set([...document.querySelectorAll('body *')].filter((e) => !e.checkVisibility({ opacityProperty: true, visibilityProperty: true }))), see = (el) => !gone.has(el);
  const label = (el) => (el.innerText || (el.ownerSVGElement && el.textContent) || el.getAttribute('aria-label') || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 48);
  const rect = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { x: +b.left.toFixed(1), y: +b.top.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1) }; };
  const count = (m, k) => { m[k] = (m[k] ?? 0) + 1; };
  // while measuring, a point finds everything that is drawn there: also what lets a finger through, or waits behind a dialog
  const all = new CSSStyleSheet(); all.replaceSync('* { pointer-events: auto !important }');
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, all];
  const inert = [...document.querySelectorAll('[inert]')]; for (const el of inert) el.inert = false;
  const solid = (el) => { const s = getComputedStyle(el), c = s.backgroundColor.match(/[\d.]+/g) ?? [0, 0, 0, 0]; return s.backgroundImage !== 'none' || Number(c[3] ?? 1) > 0.9; };
  /** Can `el` be seen at this point (if `without` were not there)? Not when something solid lies over it, such as a dialog. */
  const seenAt = (x, y, el, without) => {
    for (const e of document.elementsFromPoint(x, y)) {
      if (gone.has(e) || without?.contains(e)) continue;
      if (el.contains(e)) return true;
      if (solid(e)) return false;
    }
    return false;
  };
  /** Is any of it in view? */
  const inView = (el, boxes) => boxes.some((b) => [0.1, 0.5, 0.9].some((x) => [0.1, 0.5, 0.9].some((y) => seenAt(b.l + x * (b.r - b.l), b.t + y * (b.b - b.t), el))));
  const bothSeen = (x, y, a, b) => (a.contains(b) || b.contains(a) ? seenAt(x, y, a) && seenAt(x, y, b) : seenAt(x, y, a, b) && seenAt(x, y, b, a));
  /** the middle of what two boxes share, if that is on the screen */
  const shared = (a, b) => { const l = Math.max(a.l, b.l), r = Math.min(a.r, b.r), t = Math.max(a.t, b.t), d = Math.min(a.b, b.b), x = (l + r) / 2, y = (t + d) / 2;
    return r - l > 2 && d - t > 2 && x >= 0 && x < W && y >= 0 && y < H ? [x, y] : null; };

  /** the ancestors that hide what sticks out of them */
  const clippers = (el) => { const list = []; for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) { const s = getComputedStyle(a); if (s.overflowX !== 'visible') list.push(a); if (s.position === 'fixed') break; } return list; };

  const fonts = {}, sizes = {}, ink = {}, radii = {}, fills = {}, texts = [], cut = [], strange = [];
  // the design's typefaces and its smallest text (src/design/design.css)
  const design = getComputedStyle(document.documentElement), families = ['--sans', '--sign', '--mono'].map((n) => design.getPropertyValue(n).split(',')[0].replaceAll(/["']/g, '').trim()), smallest = parseFloat(design.getPropertyValue('--t14')) || 14;
  const scrolls = document.documentElement.scrollHeight > H + 1;
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const el = n.parentElement, says = n.data.trim().replace(/\s+/g, ' ').slice(0, 48);
    if (!says || !el || ['SCRIPT', 'STYLE', 'NOSCRIPT', 'TITLE', 'OPTION'].includes(el.tagName) || !see(el)) continue;
    const r = document.createRange(); r.selectNodeContents(n);
    let seen = [...r.getClientRects()].filter((b) => b.width > 1 && b.height > 1).map((b) => ({ l: b.left, t: b.top, r: b.right, b: b.bottom })), hiddenBy = null;
    // what each ancestor leaves of it, from the inside out: what a list has scrolled away is not cut again by its frame
    for (let a = el; a && a !== document.body && seen.length; a = a.parentElement) {
      const s = getComputedStyle(a);
      if (s.overflowX !== 'visible' || s.overflowY !== 'visible') {
        const c = a.getBoundingClientRect(), hides = /hidden|clip/;
        if (seen.some((x) => x.r > c.right + 2 || x.l < c.left - 2)) hiddenBy ??= hides.test(s.overflowX) ? 'hidden' : 'scrolls sideways';
        // a line cut through its height
        if (hides.test(s.overflowY) && seen.some((x) => { const k = (x.b - x.t) * 0.25; return (x.b > c.bottom + k && x.t < c.bottom - k) || (x.t < c.top - k && x.b > c.top + k); })) hiddenBy ??= 'half hidden';
        seen = seen.map((x) => ({ l: Math.max(x.l, c.left), t: Math.max(x.t, c.top), r: Math.min(x.r, c.right), b: Math.min(x.b, c.bottom) })).filter((x) => x.r - x.l > 2 && x.b - x.t > 2);
      }
      if (s.position === 'fixed') break;
    }
    if (!seen.length) continue;
    const s = getComputedStyle(el), family = s.fontFamily.split(',')[0].replaceAll('"', '').trim();
    const drawn = el.ownerSVGElement ? el.getScreenCTM() : null, size = +(parseFloat(s.fontSize) * (drawn ? Math.hypot(drawn.a, drawn.b) : 1)).toFixed(1);   // a drawing that is scaled takes its words with it
    count(fonts, family); count(sizes, String(size)); count(ink, s.color);
    const here = seen.filter((b) => b.b > 0 && b.t < H);   // on this screen
    if (!here.length) continue;
    const shows = inView(el, here);   // not when a dialog lies over it
    const code = hiddenBy === 'scrolls sideways' && el.closest('.cm-scroller, pre');   // a long line of code is meant to
    if (!shows || code) { /* nothing to say about it */ } else if (hiddenBy) cut.push(`${hiddenBy}: ${says}`);
    else if (here.some((b) => b.r > W + 1 || b.l < -1)) cut.push(`off the side: ${says}`);
    else if (!scrolls && here.some((b) => b.b > H + 2 || b.t < -2)) cut.push(`off the ${here.some((b) => b.b > H + 2) ? 'bottom' : 'top'}: ${says}`);
    if (shows && (size < smallest - 0.05 || !families.includes(family))) strange.push(`${family} at ${size} px: ${says}`);
    texts.push({ n, el, says, here, shows });
  }

  const overlap = [], touching = [];
  // a line's letters fill the middle of its box
  const flat = texts.flatMap((t) => t.here.map((b) => { const h = (b.b - b.t) * 0.22; return { ...t, b: { l: b.l + 1, r: b.r - 1, t: b.t + h, b: b.b - h } }; })).sort((a, b) => a.b.t - b.b.t);
  for (let i = 0; i < flat.length; i++) for (let j = i + 1; j < flat.length && flat[j].b.t < flat[i].b.b; j++) {
    const a = flat[i], c = flat[j], at = a.n === c.n ? null : shared(a.b, c.b);
    if (at && bothSeen(...at, a.el, c.el)) overlap.push(`"${a.says.slice(0, 36)}" and "${c.says.slice(0, 36)}"`);
  }
  // in a drawing, a shape that is drawn later hides the words under it
  for (const t of flat) {
    const svg = t.el.closest('svg'), at = (x, y) => document.elementsFromPoint(t.b.l + x * (t.b.r - t.b.l), t.b.t + y * (t.b.b - t.b.t)).find((e) => e !== svg && svg.contains(e));
    const over = svg && [0.1, 0.5, 0.9].flatMap((x) => [0.1, 0.5, 0.9].map((y) => at(x, y))).find((e) => e && t.el !== e && t.el.compareDocumentPosition(e) & 4 && !e.contains(t.el) && getComputedStyle(e).fill !== 'none');
    if (over) overlap.push(`"${t.says.slice(0, 36)}" is under "${label(over.closest('g') ?? over)}"`);
  }
  const boxed = (el) => { const s = getComputedStyle(el); return parseFloat(s.borderTopWidth) > 0 || (s.backgroundColor !== 'rgba(0, 0, 0, 0)' && s.backgroundColor !== getComputedStyle(el.parentElement).backgroundColor); };
  const box = (el) => { const b = el.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; };
  const controls = [...document.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button]')].filter((e) => see(e) && e.getBoundingClientRect().width > 1);
  const shown = controls.map((el) => ({ el, b: box(el), at: shared(box(el), box(el)) })).filter((c) => c.at && seenAt(...c.at, c.el));
  // what stays in place while the page goes by under it is not beside what passes
  const stuck = (e) => { for (let a = e; a && a !== document.body; a = a.parentElement) if (getComputedStyle(a).position === 'sticky') return a; return null; };
  const passing = (c, d) => scrolls && stuck(c.el) !== stuck(d.el);
  // the squares of a board are meant to touch
  const board = (c, d) => c.el.parentElement === d.el.parentElement && c.el.parentElement.children.length > 12 && Math.abs(c.b.r - c.b.l - d.b.r + d.b.l) < 1 && Math.abs(c.b.b - c.b.t - d.b.b + d.b.t) < 1;
  for (const c of shown.filter((x) => boxed(x.el))) {
    for (const t of flat) { const at = c.el.contains(t.el) ? null : shared(c.b, t.b);
      if (at && bothSeen(...at, c.el, t.el)) overlap.push(`the control "${label(c.el)}" and "${t.says.slice(0, 36)}"`); }
    for (const d of shown) { if (d === c || c.el.contains(d.el) || d.el.contains(c.el) || !boxed(d.el) || c.el.compareDocumentPosition(d.el) & 2 || board(c, d) || passing(c, d)) continue;
      const w = Math.min(c.b.r, d.b.r) - Math.max(c.b.l, d.b.l), h = Math.min(c.b.b, d.b.b) - Math.max(c.b.t, d.b.t);
      if ((w > 4 && h > -4) || (h > 4 && w > -4)) touching.push(`"${label(c.el)}" and "${label(d.el)}" are ${Math.round(Math.max(-w, -h, 0) * 10) / 10} px apart`); }
  }

  let boxes = 0; const off = [];
  const edged = (s) => ['Top', 'Right', 'Bottom', 'Left'].some((side) => parseFloat(s[`border${side}Width`]) > 0 && !/, 0\)$/.test(s[`border${side}Color`]));
  for (const el of document.body.querySelectorAll('*')) { if (!see(el)) continue; const s = getComputedStyle(el), b = el.getBoundingClientRect(); if (b.width < 4 || b.height < 4) continue;
    // a frame, a picture or a filled box that leaves the screen at one side; the outermost one says where to look
    if ((b.left < -1) !== (b.right > W + 1) && b.right > 1 && b.left < W - 1 && b.bottom > 0 && b.top < H && (edged(s) || s.backgroundColor !== 'rgba(0, 0, 0, 0)' || ['IMG', 'VIDEO', 'CANVAS', 'svg'].includes(el.tagName))
      && !off.some((o) => o.contains(el)) && !clippers(el).some((c) => { const k = c.getBoundingClientRect(); return k.left >= -1 && k.right <= W + 1; })) { off.push(el); cut.push(`a box off the side by ${Math.round(Math.max(-b.left, b.right - W))} px: ${label(el)}`); }
    if (s.borderTopLeftRadius !== '0px') count(radii, s.borderTopLeftRadius);
    if (s.backgroundColor !== 'rgba(0, 0, 0, 0)') count(fills, s.backgroundColor);
    if (parseFloat(s.borderTopWidth) > 0 && parseFloat(s.borderBottomWidth) > 0 && parseFloat(s.borderLeftWidth) > 0 && b.width > 90 && b.height > 60) boxes++; }

  const orange = design.getPropertyValue('--orange').trim(), probe = Object.assign(document.createElement('i'), { style: `color:${orange}` });
  document.body.append(probe); const filled = orange && getComputedStyle(probe).color; probe.remove();
  const onPage = (r) => ({ ...r, y: Math.round((r.y + scrollY) * 10) / 10 });   // a dialog opened at the end of a page leaves it scrolled
  const labels = shown.map((c) => c.el).filter((e) => e.dataset.testid === 'evidence-badge'), head = [...document.querySelectorAll('[data-testid=site-header],[data-testid=mode-head],header')].find(see);
  const words = texts.map((t) => t.says).join(' ');
  const there = (e) => { let o = 1; for (let n = e; n; n = n.parentElement) o *= Number(getComputedStyle(n).opacity); return o; };
  const found = {
    title: document.title,
    wordmark: rect([...document.querySelectorAll('header a, header .brand, [data-testid=wordmark]')].find((e) => see(e) && /^coco lab$/i.test(e.textContent.trim()))),
    header: head && onPage(rect(head)),
    // what is in the header and where, but not the label, whose words change with the page
    header_items: head?.dataset.testid === 'site-header' ? [...head.querySelectorAll('a, button')].filter((e) => see(e) && !labels.includes(e) && !e.closest('.cl-says, #cl-menu')).map((e) => ({ text: label(e), ...onPage(rect(e)) })) : null,
    h1: [...document.querySelectorAll('h1')].filter((e) => see(e) && e.getBoundingClientRect().width > 1).map((e) => ({ text: label(e), size: parseFloat(getComputedStyle(e).fontSize), ...rect(e) })),
    fonts, sizes, ink, fills, radii, bordered_boxes: boxes,
    labels: labels.map(label), evidence_words: texts.filter((t) => t.shows && /\b(MODEL|STACK|LIVE|REMOTE)\b/.test(t.n.data) && !labels.some((l) => l.contains(t.el)) && !t.el.closest('dt') /* About explains them there */).map((t) => t.says),
    main_actions: [...shown.map((c) => c.el), ...[...document.querySelectorAll('a[href] .cl-btn, label.cl-btn')].filter((e) => see(e) && inView(e, [box(e)]))].filter((e) => filled && getComputedStyle(e).backgroundColor === filled && there(e) > 0.5).map(label),   // (behind a page the driving screen's own is dimmed)
    // views of COCO that do not say in words, beside them or in the same dark panel, whether they are the model or a recording: they need the label.
    // Where the label itself says that nothing is simulated (Build draws a file), the view is a drawing, and the label at the top of the page is enough
    // and one that says one thing speaks for its whole page
    views: /nothing is simulated/.test(document.querySelector('.cl-says')?.textContent) || (/^(Browser model|Recorded ROS 2)$/.test(document.querySelector('[data-testid=evidence-badge]')?.innerText ?? '')) ? 0 : [...document.querySelectorAll('canvas, video')].filter((e) => { const b = e.getBoundingClientRect(); return see(e) && b.width * b.height > 40000 && inView(e, [{ l: b.left, r: b.right, t: b.top, b: b.bottom }]) && !/\b(model|recorded|Gazebo)\b/i.test([e.closest('figure') ?? e.parentElement, e.closest('section'), e.closest('.cl-live')].map((x) => x?.innerText ?? '').join(' ')); }).length,
    strange_text: [...new Set(strange)].slice(0, 20),
    controls: controls.length, words: words.split(/\s+/).filter(Boolean).length,
    page_height: document.documentElement.scrollHeight, wider_than_screen: document.documentElement.scrollWidth - W,
    small_targets: controls.filter((c) => { const b = c.getBoundingClientRect(); return (b.width < 24 || b.height < 24) && getComputedStyle(c).display !== 'inline'; }).map(label).slice(0, 12),
    overlap: [...new Set(overlap)].slice(0, 20), touching: [...new Set(touching)].slice(0, 20), cut: [...new Set(cut)].slice(0, 20),
  };
  document.adoptedStyleSheets = document.adoptedStyleSheets.filter((x) => x !== all);
  for (const el of inert) el.inert = true;
  return found;
}

/** Measure the page a screen at a time, from the top to its end: what is only drawn when it comes near is there too. Then back to where it was. */
async function walkDown(p) {
  const top = await p.evaluate(measure);
  const { page_height, screen, from } = await p.evaluate(() => ({ page_height: document.documentElement.scrollHeight, screen: innerHeight, from: scrollY }));
  for (let y = screen * 0.8; y < page_height - screen * 0.2; y += screen * 0.8) {
    await p.evaluate((to) => window.scrollTo(0, to), y); await p.waitForTimeout(350);
    const m = await p.evaluate(measure);
    for (const list of ['overlap', 'touching', 'cut', 'evidence_words', 'strange_text']) top[list] = [...new Set([...top[list], ...m[list]])];
    if (m.main_actions.length > top.main_actions.length) top.main_actions = m.main_actions;
    top.wider_than_screen = Math.max(top.wider_than_screen, m.wider_than_screen);
  }
  await p.evaluate((y) => window.scrollTo(0, y), from); await p.waitForTimeout(350);
  return top;
}

/** Runs in the page: axe's faults, and what it could not decide by itself (mostly contrast over a picture). */
async function access() {
  const r = await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'], rules: { 'label-content-name-mismatch': { enabled: true } } });
  const list = (rows) => rows.map((x) => `${x.id} (${x.impact}) at ${x.nodes.length}: ${x.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
  return { rules_passed: r.passes.length, faults: list(r.violations), undecided: list(r.incomplete) };
}

/** What a person should look at first, in words. */
export function findings(m, home) {
  const found = [...(m.access?.faults ?? []).map((x) => `access: ${x}`), ...m.overlap.map((x) => `overlap: ${x}`), ...m.cut.map((x) => `cut: ${x}`), ...m.touching.map((x) => `touching: ${x}`), ...m.errors.map((x) => `page error: ${x}`)];
  if (m.wider_than_screen > 0) found.push(`the page is ${m.wider_than_screen} px wider than the screen`);
  if (!m.labels.length && m.views) found.push('a view of COCO, and neither the evidence label nor a word beside it says what it is');
  if (m.labels.length > 1) found.push(`${m.labels.length} evidence labels: ${m.labels.join(', ')}`);
  if (m.evidence_words.length) found.push(`an evidence word outside the label: ${m.evidence_words.join(' · ')}`);
  const kinds = Map.groupBy(m.strange_text, (x) => x.split(' px: ')[0]);
  for (const [kind, list] of kinds) found.push(`another typeface, or under 14 px: ${kind} px, ${list.length} times, such as "${list[0].split(' px: ')[1]}"`);
  if (m.main_actions.length > 1) found.push(`${m.main_actions.length} main actions at once: ${m.main_actions.join(', ')}`);
  if (home?.header_items && m.header_items) {
    const was = [home.header, ...home.header_items].map((x) => JSON.stringify(x)), moved = [m.header, ...m.header_items].filter((x) => !was.includes(JSON.stringify(x)));
    if (moved.length || m.header_items.length !== home.header_items.length) found.push(`the header is not as Home has it: ${JSON.stringify(moved)}`);
  }
  return found;
}

async function main() {
  const [site, out, ...rest] = process.argv.slice(2);
  const opt = (k, d) => (rest.includes(k) ? rest[rest.indexOf(k) + 1] : d);
  const pages = opt('--pages', Object.keys(PAGES).join(',')).split(','), sizes = opt('--sizes', 'desktop,landscape,portrait').split(',');
  mkdirSync(out, { recursive: true });
  const axe = rest.includes('--axe') && readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf-8');
  const browser = await chromium.launch(launchOptions());
  const report = { schema: 'coco.v9.look', site, taken_utc: new Date().toISOString(), phone: 'emulated Nothing Phone (1)', pages: {} };
  const work = pages.flatMap((name) => sizes.map((size) => ({ name, size }))).sort((a, b) => !!PAGES[a.name].game - !!PAGES[b.name].game);
  const one = async ({ name, size }) => {
    const page = PAGES[name], errors = []; let at = name;
    const context = await browser.newContext(SIZES[size]);
    await context.addInitScript(() => { try { localStorage.setItem('coco.prefs.v1.tutorial', 'true'); } catch { /* none */ } });
    const p = await context.newPage();
    p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    try {
      await p.goto(new URL(page.q, site).href, { waitUntil: 'load', timeout: 60000 });
      await p.waitForSelector(page.ready ?? 'main, h1, canvas', { timeout: 60000 });
      await page.steps?.(p, size);
      await p.waitForTimeout(page.wait ?? 1200);
      const take = async (as) => {
        await p.mouse.move(1, 1); await p.waitForTimeout(150);   // a button under the pointer has another colour
        const m = await walkDown(p);
        await p.screenshot({ path: join(out, `${as}-${size}.jpg`), type: 'jpeg', quality: 78, fullPage: rest.includes('--full') && !page.game, timeout: 60000 });
        if (axe) { await p.evaluate(axe); m.access = await p.evaluate(access); }
        (report.pages[as] ??= {})[size] = { ...m, errors: errors.splice(0) };
      };
      await take(name);
      for (const [state, step] of Object.entries(page.then ?? {})) {
        at = `${name}-${state}`;
        if (await step(p) === false) continue;   // not at this size
        await p.waitForTimeout(700); await take(at);
      }
    } catch (e) { (report.pages[at] ??= {})[size] = { failed: String(e).split('\n')[0], errors }; }
    await context.close();
  };
  const light = work.filter((w) => !PAGES[w.name].game), heavy = work.filter((w) => PAGES[w.name].game);
  const lane = async (list) => { for (let w = list.shift(); w; w = list.shift()) await one(w); };
  await Promise.all(Array.from({ length: Number(opt('--jobs', '4')) }, () => lane(light)));
  await Promise.all(Array.from({ length: Number(opt('--game-jobs', '2')) }, () => lane(heavy)));
  await browser.close();
  for (const [name, bySize] of Object.entries(report.pages)) for (const [size, m] of Object.entries(bySize)) {
    if (m.failed) { console.log(`${name} ${size}: FAILED ${m.failed}`); continue; }
    m.findings = findings(m, PAGES[name] && report.pages.home?.[size]);   // not its states: an open menu's button says Close
    console.log(`${name.padEnd(13)}${size.padEnd(10)} mark x ${m.wordmark?.x ?? '-'}  header ${m.header ? `${m.header.h} px` : '-'}  h1 ${m.h1.map((h) => `${h.size}@${h.x}`).join(' ') || '-'}  label ${m.labels.length}  main ${m.main_actions.length}  findings ${m.findings.length}`);
    for (const f of m.findings) console.log(`    ${f}`);
  }
  writeFileSync(join(out, 'look.json'), JSON.stringify(report, null, 1) + '\n');
}
if (process.argv[1]?.endsWith('look.mjs')) await main();
