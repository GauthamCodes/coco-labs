// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: how long until you can drive, measured as Gautham did (2026-12-25): a phone-sized window, a line of 10 Mbit/s with 60 ms of delay
 * (tools/v10/line.mjs), drawn without a graphics chip. Each time a new browser; five times each, the middle value.
 *
 *   node tools/v10/times.mjs SITE OUT.json [--times 5] [--only home,press,link,again] [--read 10] [--ignore-power]
 *
 *   home   the first scene is there: first text, and its picture whole and decoded (and the browser's own largest picture or text, LCP)
 *   press  on Home, after --read seconds: from the press on "Drive COCO" until COCO moves under the W key
 *   link   a link straight into a drive, first visit: until the world is on the screen, and until COCO moves
 *   again  a second visit in the same browser: pressed as soon as the button is there, until COCO moves
 *
 * "You can drive" is not a sign on the page: W is held from the press on, and the moment counts in which the model's COCO has moved 1 cm.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { cpus, homedir } from 'node:os';
import { chromium } from 'playwright';
import { lineArgs, startLine, trust } from './line.mjs';

const args = process.argv.slice(2), opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d), [SITE, OUT] = args, TIMES = Number(opt('--times', 5)), READ = Number(opt('--read', 10)), ONLY = opt('--only', 'home,press,link,again').split(',');
const power = readFileSync('/sys/class/power_supply/ACAD/online', 'utf8').trim() === '1';
if (!power && !args.includes('--ignore-power')) { console.error('on mains power only (--ignore-power: a try, not a measurement)'); process.exit(2); }
const SOFT = ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'], PHONE = { viewport: { width: 412, height: 915 } };
const middle = (l) => { const s = l.filter((x) => x !== null).sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };

/** In the page from its start: its first text and its largest picture; when the world is on the screen; when COCO has moved. */
const watch = () => {
  const w = window.v10seen = { lcp: null, what: null, world: null, moved: null, from: null };
  new PerformanceObserver((l) => { for (const e of l.getEntries()) { w.lcp = e.startTime; w.what = `${e.element?.tagName ?? ''} ${e.url?.split('/').at(-1) ?? ''}`.trim(); } }).observe({ type: 'largest-contentful-paint', buffered: true });
  const scene = () => {   // Home's first picture, whole and decoded (a browser's own measure leaves out one that fills the screen)
    const i = document.querySelector('main img');
    if (!i || !i.complete || !i.naturalWidth) { requestAnimationFrame(scene); return; }
    i.decode().then(() => requestAnimationFrame(() => { w.scene = performance.now(); }));
  };
  scene();
  const look = () => {
    const g = window.__cocoGame, c = document.querySelector('canvas[data-testid=arena-canvas]'), pose = g?.tick?.pose;
    // the world counts once it is drawn and nothing lies over it: until V10 a loading page did (its Drive button or its bar)
    if (w.world === null && c && (c.dataset.live === 'true' || (c.dataset.sceneReady === 'true' && !document.querySelector('[data-testid=g1-loading], [data-testid=g1-play]')))) w.world = performance.now();
    if (pose) { w.from ??= [...pose]; if (w.moved === null && Math.hypot(pose[0] - w.from[0], pose[1] - w.from[1]) > 0.01) w.moved = performance.now(); }
    requestAnimationFrame(look);
  };
  look();
};
/** W is held (and pressed again and again, as a hand that waits does) until COCO moves; a start button that asks for a press gets one. */
async function drive(page, most = 60000) {
  const t = Date.now();
  while (Date.now() - t < most) {
    if (await page.evaluate(() => window.v10seen.moved !== null)) { await page.keyboard.up('w'); return page.evaluate(() => window.v10seen.moved); }
    const start = page.locator('[data-testid=g1-play]:not([disabled])');
    if (await start.count()) await start.click({ timeout: 1000 }).catch(() => null);
    if (await page.evaluate(() => !!window.__cocoGame)) await page.keyboard.down('w');
    await page.waitForTimeout(80);
  }
  return null;
}
async function visit(kind) {
  const line = await startLine({ mbit: 10, delay: 60 }), browser = await chromium.launch({ args: [...SOFT, ...lineArgs(line.port), ...trust()] });
  try {
    const context = await browser.newContext(PHONE), open = async (q) => { const p = await context.newPage(); await p.addInitScript(watch); await p.goto(SITE + q, { waitUntil: 'commit' }); return p; };
    const press = async (p) => { const b = p.getByTestId('home-drive'); await b.waitFor(); const at = await p.evaluate(() => performance.now()); await b.click({ noWaitAfter: true }); return at; };
    if (kind === 'home') {
      const p = await open(''); await p.waitForTimeout(6000);
      return await p.evaluate(() => ({ text: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? null, scene: window.v10seen.scene ?? null, largest: window.v10seen.lcp, what: window.v10seen.what }));
    }
    if (kind === 'press') {
      const p = await open(''); await p.getByTestId('home-drive').waitFor(); await p.waitForTimeout(Math.max(0, READ * 1000 - await p.evaluate(() => performance.now())));
      const at = await press(p), moved = await drive(p); return { drive: moved && moved - at, mb: line.bytes / 1e6 };
    }
    if (kind === 'link') { const p = await open('?view=play&game=free&world=depot'), moved = await drive(p); return { world: await p.evaluate(() => window.v10seen.world), drive: moved, mb: line.bytes / 1e6 }; }
    // again: a first visit that drove, then a new tab
    const first = await open(''); await first.getByTestId('home-drive').waitFor(); await first.waitForTimeout(8000); await press(first); await drive(first); await first.waitForTimeout(12000); await first.close();   // the copy for the next visit is made
    const p = await open(''), at = await press(p), moved = await drive(p); return { drive: moved && moved - at };
  } finally { await browser.close(); line.close(); }
}
const runs = {};
for (let k = 0; k < TIMES; k++) for (const kind of ONLY) { const r = await visit(kind).catch((e) => ({ failed: String(e).slice(0, 160) })); (runs[kind] ??= []).push(r); console.log(k + 1, kind, JSON.stringify(r)); }
const summary = Object.fromEntries(Object.entries(runs).map(([k, l]) => [k, Object.fromEntries([...new Set(l.flatMap(Object.keys))].filter((f) => l.some((r) => typeof r[f] === 'number')).map((f) => [f, middle(l.map((r) => (typeof r[f] === 'number' ? Math.round(r[f] * 100) / 100 : null)))]))]));
console.log('middle values', JSON.stringify(summary));
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify({ schema: 'coco_lab.v10_times', site: SITE, when: new Date().toISOString(), how: `a window of 412 x 915, 10 Mbit/s and 60 ms for the whole browser, drawn by SwiftShader (no graphics chip), pressed after ${READ} s of reading`,
  mains: power, profile: execFileSync('powerprofilesctl', ['get'], { encoding: 'utf8' }).trim(), cpu: cpus()[0].model, times: TIMES, summary, runs }, null, 1));
