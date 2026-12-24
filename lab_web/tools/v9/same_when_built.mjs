// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: does the built site look like the one we work on? Evidence class: SCREEN.
 *
 *   node tools/v9/same_when_built.mjs DEV_SITE BUILT_SITE [--pages build,ros2]
 *
 * The build puts a page's own stylesheet before the ones it shares, development after them, so of two rules of equal
 * weight another one wins. This opens every V9 page in both, at the three sizes, and compares how each element is set:
 * size, weight, colours, space, borders. It exits with 1 and names the elements when they differ.
 * Start the development server after the last build: it reads the list of generated files when it starts.
 */
import { chromium } from 'playwright';
import { PAGES, SIZES } from './look.mjs';
import { CHAPTERS } from '../../src/lesson/chapters.ts';

const args = process.argv.slice(2), at = args.indexOf('--pages'), only = at < 0 ? null : args.splice(at, 2)[1];
const [dev, built] = args, names = only?.split(',') ?? ['home', 'drive', 'learn', ...CHAPTERS.map((c) => c.id), 'write', 'writecases', 'glossary', 'progress', 'teacher', 'research', 'answer', 'fleetanswer', 'experiments', 'studio', 'editor', 'fleettool', 'leaderboard', 'sets', 'gap', 'datasets', 'build', 'ros2'];
const PROPS = ['fontSize', 'fontWeight', 'fontFamily', 'lineHeight', 'color', 'backgroundColor', 'display', 'margin', 'padding', 'maxWidth', 'minHeight', 'borderTopWidth', 'borderRadius'];
const browser = await chromium.launch();

const read = async (site, name, size) => {
  const context = await browser.newContext({ ...SIZES[size], reducedMotion: 'reduce' }), page = await context.newPage(), { q, ready } = PAGES[name];
  try {
    await page.goto(site + q + (CHAPTERS.some((c) => c.id === name) ? '#' + CHAPTERS.find((c) => c.id === name).parts[1].id : ''));   // a link to a part opens the whole chapter
    if (ready) await page.waitForSelector(ready, { timeout: 60000 });
    await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(2500);
    return await page.evaluate((props) => [...document.querySelectorAll('header *, main, main *, footer *')].filter((e) => e.checkVisibility() && !e.closest('.cm-editor, svg')).map((e) => {
      const s = getComputedStyle(e), as = e.computedStyleMap();   // it says "auto" where a margin is only as wide as the text beside it leaves it
      return { at: `${e.tagName.toLowerCase()}.${String(e.className).trim().replace(/\s+/g, '.')}`, text: e.textContent.trim().slice(0, 30), set: props.map((p) => (p === 'margin' ? ['top', 'right', 'bottom', 'left'].map((side) => as.get(`margin-${side}`)).join(' ') : s[p])) };
    }), PROPS);
  } finally { await context.close(); }
};

const jobs = names.flatMap((n) => Object.keys(SIZES).map((s) => [n, s]));
let next = 0, bad = 0;
await Promise.all(Array.from({ length: 4 }, async () => {
  while (next < jobs.length) {
    const [name, size] = jobs[next++], [a, b] = await Promise.all([read(dev, name, size), read(built, name, size)]), out = new Set();
    // what is drawn later than the picture was taken shifts the list: compare each element with its namesake, in order
    const list = (all) => { const m = new Map(); for (const e of all) { const k = `${e.at} "${e.text}"`; m.set(k, [...(m.get(k) ?? []), e.set]); } return m; }, A = list(a), B = list(b);
    for (const [k, sets] of A) for (const [i, set] of sets.entries()) { const other = B.get(k)?.[i]; if (!other) continue;
      const d = set.map((v, j) => (v === other[j] ? null : `${PROPS[j]} ${v} -> ${other[j]}`)).filter(Boolean); if (d.length) out.add(`${k}: ${d.join(', ')}`); }
    const seen = [...A.keys()].filter((k) => B.has(k)).length;
    if (out.size) bad++;
    console.log(`${name} ${size}: ${out.size ? `${out.size} differ` : 'the same'} (${seen} of ${A.size} compared)${[...out].slice(0, 12).map((x) => `\n   ${x}`).join('')}`);
  }
}));
await browser.close();
console.log(bad ? `${bad} of ${jobs.length} differ` : `all ${jobs.length} the same`);
process.exit(bad ? 1 : 0);
