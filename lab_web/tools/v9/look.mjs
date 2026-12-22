// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: the look check's pictures and measurements (docs/v9/V9_PROMPT.md, section 6).
 *
 *   node tools/v9/look.mjs SITE OUT_DIR [--pages home,learn] [--sizes desktop,landscape,portrait] [--full] [--jobs 4]
 *
 * One picture of each page at 1440 x 900, 915 x 412 and 412 x 915 (the emulated Nothing Phone (1)), and, from the page
 * itself: where the wordmark and header sit, each h1's size and left edge, the fonts, text sizes, colours and corner
 * radii in use, text that overlaps, text that is cut off, boxed controls that touch what is next to them, and anything
 * wider than the screen. The measurements find candidates; a person still looks at every picture.
 * --full takes the whole page instead of the first screen. G1_GPU=nvidia|intel draws on the laptop's GPU (g1/gpu.mjs).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { launchOptions } from '../g1/gpu.mjs';
import { nothingPhone1 } from '../phone/nothing-phone-1.mjs';

const PLAY = '[data-testid="g1-play"]:not([disabled])';
/** name -> query; `ready` is waited for, `steps` runs before the picture. */
export const PAGES = {
  home: { q: '', wait: 2500 },
  drive: { q: '?view=play', wait: 1500 },
  loading: { q: '?view=play&game=free&world=depot&seed=1', wait: 2500, game: true },
  game: { q: '?view=play&game=free&world=depot&seed=1', game: true, wait: 500, steps: async (p) => {
    await p.waitForSelector(PLAY, { timeout: 120000 });
    // until V9.1 the upright phone's "Rotate your phone" sheet covers PLAY: its own button is the way in
    const upright = p.locator('[data-testid="g1-rotate-portrait"]');
    await (await upright.isVisible() ? upright : p.locator(PLAY)).click(); await p.waitForTimeout(1200);
    await p.keyboard.down('KeyW'); await p.waitForTimeout(1800); await p.keyboard.up('KeyW'); await p.waitForTimeout(900); } },
  learn: { q: '?view=learn' },
  lesson: { q: '?view=learn&lesson=astar-vs-dijkstra', wait: 2500 },
  concepts: { q: '?view=concepts' },
  concept: { q: '?view=concepts&topic=planning', wait: 3000 },
  algorithms: { q: '?view=algorithms' },
  build: { q: '?view=urdf', wait: 5000 },
  research: { q: '?view=workbench' },
  question: { q: '?view=workbench&intent=research' },
  recordings: { q: '?view=research', wait: 2500 },
  compare: { q: '?view=compare', wait: 6000 },
  ros2: { q: '?view=ros2' },
  tools: { q: '?view=directory' },
  about: { q: '?view=about' },
  help: { q: '?view=help' },
  privacy: { q: '?view=privacy' },
  licences: { q: '?view=licences' },
  status: { q: '?view=status', wait: 2500 },
  inspect: { q: '?view=arena', wait: 6000 },
};
export const SIZES = {
  desktop: { viewport: { width: 1440, height: 900 } },
  landscape: nothingPhone1(true),
  portrait: nothingPhone1(false),
};

/** Runs in the page. Every list is short: enough to find the place, not a dump. */
export function measure() {
  const see = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const W = document.documentElement.clientWidth;
  const label = (el) => (el.innerText || el.getAttribute('aria-label') || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 48);
  const count = (m, k) => { m[k] = (m[k] ?? 0) + 1; };
  const fonts = {}, sizes = {}, ink = {}, radii = {}, fills = {}, texts = [], cut = [];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const el = n.parentElement;
    if (!n.data.trim() || !el || ['SCRIPT', 'STYLE', 'NOSCRIPT', 'TITLE', 'OPTION'].includes(el.tagName) || !see(el)) continue;
    const r = document.createRange(); r.selectNodeContents(n);
    const boxes = [...r.getClientRects()].filter((b) => b.width > 1 && b.height > 1);
    if (!boxes.length) continue;
    // what the ancestors leave visible of it
    let clip = { l: -1e6, t: -1e6, r: 1e6, b: 1e6 }, hiddenBy = null;
    for (let a = el; a && a !== document.body; a = a.parentElement) {
      const s = getComputedStyle(a);
      if (s.overflowX === 'visible' && s.overflowY === 'visible') { if (s.position === 'fixed') break; continue; }
      const b = a.getBoundingClientRect();
      const c = { l: Math.max(clip.l, b.left), t: Math.max(clip.t, b.top), r: Math.min(clip.r, b.right), b: Math.min(clip.b, b.bottom) };
      if (boxes.some((x) => x.right > b.right + 2 || x.left < b.left - 2)) hiddenBy ??= (s.overflowX === 'hidden' || s.overflowX === 'clip' ? 'hidden' : 'scrolls');
      clip = c; if (s.position === 'fixed') break;
    }
    const seen = boxes.map((b) => ({ l: Math.max(b.left, clip.l), t: Math.max(b.top, clip.t), r: Math.min(b.right, clip.r), b: Math.min(b.bottom, clip.b) }))
      .filter((b) => b.r - b.l > 2 && b.b - b.t > 2);
    if (!seen.length) continue;
    const s = getComputedStyle(el);
    count(fonts, s.fontFamily.split(',')[0].replaceAll('"', '').trim()); count(sizes, String(+parseFloat(s.fontSize).toFixed(1))); count(ink, s.color);
    if (hiddenBy) cut.push(`${hiddenBy}: ${n.data.trim().slice(0, 48)}`);
    else if (seen.some((b) => b.r > W + 1 || b.l < -1)) cut.push(`off screen: ${n.data.trim().slice(0, 48)}`);
    texts.push({ n, el, seen });
  }
  const top = (x, y, ...els) => { if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return true;
    const e = document.elementFromPoint(x, y); return !!e && els.some((q) => q.contains(e) || e.contains(q)); };
  const overlap = [];
  const inner = (b) => { const h = b.b - b.t; return { l: b.l + 1, r: b.r - 1, t: b.t + h * 0.22, b: b.b - h * 0.22 }; };
  const flat = texts.flatMap((t) => t.seen.map((b) => ({ ...t, b: inner(b) }))).sort((a, b) => a.b.t - b.b.t);
  for (let i = 0; i < flat.length; i++) for (let j = i + 1; j < flat.length && flat[j].b.t < flat[i].b.b; j++) {
    const a = flat[i], c = flat[j]; if (a.n === c.n) continue;
    const w = Math.min(a.b.r, c.b.r) - Math.max(a.b.l, c.b.l), h = Math.min(a.b.b, c.b.b) - Math.max(a.b.t, c.b.t);
    if (w > 2 && h > 2 && top(Math.max(a.b.l, c.b.l) + w / 2, Math.max(a.b.t, c.b.t) + h / 2, a.el, c.el)) overlap.push(`"${a.n.data.trim().slice(0, 36)}" over "${c.n.data.trim().slice(0, 36)}"`);
  }
  const boxed = (el) => { const s = getComputedStyle(el); return parseFloat(s.borderTopWidth) > 0 || (s.backgroundColor !== 'rgba(0, 0, 0, 0)' && s.backgroundColor !== getComputedStyle(el.parentElement).backgroundColor); };
  const controls = [...document.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button]')].filter((e) => see(e) && e.getBoundingClientRect().width > 1);
  const touching = [];
  for (const c of controls.filter(boxed)) {
    const b = c.getBoundingClientRect();
    for (const t of flat) { if (c.contains(t.el)) continue;
      const w = Math.min(b.right, t.b.r) - Math.max(b.left, t.b.l), h = Math.min(b.bottom, t.b.b) - Math.max(b.top, t.b.t);
      if (w > 2 && h > 2 && top(Math.max(b.left, t.b.l) + w / 2, Math.max(b.top, t.b.t) + h / 2, c, t.el)) overlap.push(`control "${label(c)}" over "${t.n.data.trim().slice(0, 36)}"`); }
    for (const d of controls) { if (d === c || c.contains(d) || d.contains(c) || !boxed(d) || c.compareDocumentPosition(d) & 2) continue;
      const e = d.getBoundingClientRect(), w = Math.min(b.right, e.right) - Math.max(b.left, e.left), h = Math.min(b.bottom, e.bottom) - Math.max(b.top, e.top);
      if ((w > 4 && h > -4) || (h > 4 && w > -4)) touching.push(`"${label(c)}" and "${label(d)}" are ${Math.round(Math.max(-w, -h, 0) * 10) / 10} px apart`); }
  }
  let boxes = 0;
  for (const el of document.body.querySelectorAll('*')) { if (!see(el)) continue; const s = getComputedStyle(el), b = el.getBoundingClientRect(); if (b.width < 4 || b.height < 4) continue;
    if (s.borderTopLeftRadius !== '0px') count(radii, s.borderTopLeftRadius);
    if (s.backgroundColor !== 'rgba(0, 0, 0, 0)') count(fills, s.backgroundColor);
    if (parseFloat(s.borderTopWidth) > 0 && parseFloat(s.borderBottomWidth) > 0 && parseFloat(s.borderLeftWidth) > 0 && b.width > 90 && b.height > 60) boxes++; }
  const rect = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { x: +b.left.toFixed(1), y: +b.top.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1) }; };
  const words = texts.map((t) => t.n.data).join(' ');
  return {
    title: document.title,
    wordmark: rect([...document.querySelectorAll('header a, header .brand, [data-testid=wordmark]')].find((e) => see(e) && /^coco lab$/i.test(e.textContent.trim()))),
    header: rect([...document.querySelectorAll('[data-testid=site-header],[data-testid=mode-head],header')].find(see)),
    h1: [...document.querySelectorAll('h1')].filter(see).map((e) => ({ text: label(e), size: parseFloat(getComputedStyle(e).fontSize), ...rect(e) })),
    fonts, sizes, ink, fills, radii, bordered_boxes: boxes,
    model_said: (words.match(/\bMODEL\b/g) ?? []).length, browser_model_said: (words.match(/browser model/gi) ?? []).length,
    controls: controls.length, words: words.split(/\s+/).filter(Boolean).length,
    page_height: document.documentElement.scrollHeight, wider_than_screen: document.documentElement.scrollWidth - W,
    small_targets: controls.filter((c) => { const b = c.getBoundingClientRect(); return (b.width < 24 || b.height < 24) && getComputedStyle(c).display !== 'inline'; }).map(label).slice(0, 12),
    overlap: [...new Set(overlap)].slice(0, 20), touching: [...new Set(touching)].slice(0, 20), cut: [...new Set(cut)].slice(0, 20),
  };
}

async function main() {
  const [site, out, ...rest] = process.argv.slice(2);
  const opt = (k, d) => (rest.includes(k) ? rest[rest.indexOf(k) + 1] : d);
  const pages = opt('--pages', Object.keys(PAGES).join(',')).split(','), sizes = opt('--sizes', 'desktop,landscape,portrait').split(',');
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch(launchOptions());
  const report = { schema: 'coco.v9.look', site, taken_utc: new Date().toISOString(), phone: 'emulated Nothing Phone (1)', pages: {} };
  const work = pages.flatMap((name) => sizes.map((size) => ({ name, size }))).sort((a, b) => !!PAGES[a.name].game - !!PAGES[b.name].game);
  const one = async ({ name, size }) => {
    const page = PAGES[name], errors = [];
    const context = await browser.newContext(SIZES[size]);
    await context.addInitScript(() => { try { localStorage.setItem('coco.prefs.v1.tutorial', 'true'); } catch { /* none */ } });
    const p = await context.newPage();
    p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    try {
      await p.goto(new URL(page.q, site).href, { waitUntil: 'load', timeout: 60000 });
      await p.waitForSelector(page.ready ?? 'main, h1, canvas', { timeout: 60000 });
      await page.steps?.(p, size);
      await p.waitForTimeout(page.wait ?? 1200);
      const m = await p.evaluate(measure);
      await p.screenshot({ path: join(out, `${name}-${size}.jpg`), type: 'jpeg', quality: 78, fullPage: rest.includes('--full') && !page.game, timeout: 60000 });
      (report.pages[name] ??= {})[size] = { ...m, errors };
    } catch (e) { (report.pages[name] ??= {})[size] = { failed: String(e).split('\n')[0], errors }; }
    await context.close();
  };
  const light = work.filter((w) => !PAGES[w.name].game), heavy = work.filter((w) => PAGES[w.name].game);
  const lane = async (list) => { for (let w = list.shift(); w; w = list.shift()) await one(w); };
  await Promise.all(Array.from({ length: Number(opt('--jobs', '4')) }, () => lane(light)));
  await Promise.all(Array.from({ length: Number(opt('--game-jobs', '2')) }, () => lane(heavy)));
  await browser.close();
  writeFileSync(join(out, 'look.json'), JSON.stringify(report, null, 1) + '\n');
  for (const [name, bySize] of Object.entries(report.pages)) for (const [size, m] of Object.entries(bySize)) {
    if (m.failed) { console.log(`${name} ${size}: FAILED ${m.failed}`); continue; }
    console.log(`${name.padEnd(11)}${size.padEnd(10)} mark x ${m.wordmark?.x ?? '-'}  header ${m.header ? `${m.header.h} px` : '-'}  h1 ${m.h1.map((h) => `${h.size}@${h.x}`).join(' ') || '-'}  MODEL ${m.model_said}  overlap ${m.overlap.length} touch ${m.touching.length} cut ${m.cut.length} wide ${m.wider_than_screen}${m.errors.length ? '  ERRORS ' + m.errors.length : ''}`);
  }
}
if (process.argv[1]?.endsWith('look.mjs')) await main();
