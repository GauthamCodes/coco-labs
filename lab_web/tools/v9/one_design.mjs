// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9.2: is every page of the site in the one design? Evidence class: SCREEN. CI runs it on the built site.
 *
 *   node tools/v9/one_design.mjs SITE [--pages home,learn] [--sizes desktop,landscape,portrait] [--jobs 4] [--out FILE]
 *
 * It opens every page of look.mjs at the three sizes, and every public address (public_pages.json) once, and reads what
 * the browser really draws: typeface, size and weight of every text, every colour, every corner, every shadow. Anything
 * that is not a value of src/design/design.css fails, and so does a page without the one header, with a header that
 * moved, with two labels, or with two filled main buttons on one screen. A page of the old design has none of these.
 * What is drawn on a canvas is not read; test/v9_design.test.ts holds the source of those colours.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { launchOptions } from '../g1/gpu.mjs';
import { findings, measure, PAGES, SIZES } from './look.mjs';

const css = readFileSync(new URL('../../src/design/design.css', import.meta.url), 'utf-8');
const values = Object.fromEntries([...css.match(/:root \{([^}]*)\}/)[1].matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
export const DESIGN = {
  colours: [...new Set(Object.values(values).filter((v) => /^#[\da-f]{6}$/i.test(v)).map((v) => [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16)).join(',')))],
  sizes: Object.entries(values).filter(([n]) => /^--t\d\d$/.test(n)).map(([, v]) => parseFloat(v)),
  faces: ['--sans', '--sign', '--mono'].map((n) => values[n].split(',')[0].replaceAll("'", '')),
  weights: ['400', '500', '600'], corner: parseFloat(values['--corner']),
};

/** Runs in the page: every element that is drawn, against the values. */
export function strangers(d) {
  const colours = new Set(d.colours), sizes = new Set(d.sizes), faces = new Set(d.faces), weights = new Set(d.weights), found = new Map();
  const rgb = (c) => { const m = c.match(/^rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)$/); return m ? { is: `${m[1]},${m[2]},${m[3]}`, seen: m[4] !== '0' } : c.startsWith('color(') || c.startsWith('oklab(') ? { is: 'mixed', seen: false } : { is: c, seen: true }; };
  const name = (e) => `${e.tagName.toLowerCase()}${typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/).join('.') : ''}`;
  const add = (what, e) => { const k = `${what} on ${name(e)}`; found.set(k, (found.get(k) ?? 0) + 1); };
  for (const e of document.querySelectorAll('body, body *')) {
    if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || ['SCRIPT', 'STYLE', 'NOSCRIPT', 'BR', 'OPTION', 'OPTGROUP', 'SOURCE', 'TRACK'].includes(e.tagName)) continue;
    const s = getComputedStyle(e), svg = !!e.closest('svg'), says = [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) || (/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName) && !/^(range|checkbox|radio|color)$/.test(e.type));
    const swatch = !says && (e.hasAttribute('style') || e.hasAttribute('data-rod'));   // a sample of a data colour carries it itself
    if (says) {
      const face = s.fontFamily.split(',')[0].replaceAll(/["']/g, ''), size = parseFloat(s.fontSize);
      if (!faces.has(face)) add(`typeface ${face}`, e);
      if (!weights.has(s.fontWeight)) add(`weight ${s.fontWeight}`, e);
      if (!svg && !sizes.has(size)) add(`text of ${size} px`, e);
      const c = rgb(svg ? s.fill : s.color); if (c.seen && c.is !== 'none' && !colours.has(c.is)) add(`text colour ${c.is}`, e);
    }
    if (svg || swatch) continue;
    const bg = rgb(s.backgroundColor); if (bg.seen && !colours.has(bg.is)) add(`background ${bg.is}`, e);
    if (/gradient/.test(s.backgroundImage)) add('a gradient', e);
    if (/^(INPUT)$/.test(e.tagName) && /^(checkbox|radio|color)$/.test(e.type)) continue;   // the browser draws them
    for (const side of ['Top', 'Right', 'Bottom', 'Left']) if (parseFloat(s[`border${side}Width`]) && s[`border${side}Style`] !== 'none') { const c = rgb(s[`border${side}Color`]); if (c.seen && !colours.has(c.is)) { add(`border ${c.is}`, e); break; } }
    for (const corner of ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft']) { const r = s[`border${corner}Radius`]; if (!(r === '0px' || r === '50%' || parseFloat(r) === d.corner)) { add(`corner ${r}`, e); break; } }
    for (const shadow of [s.boxShadow, s.textShadow]) if (shadow !== 'none') { const blur = shadow.match(/-?[\d.]+px -?[\d.]+px (-?[\d.]+)px/); if (blur && parseFloat(blur[1]) > 0) add('a soft shadow', e); }
  }
  return [...found].map(([k, n]) => (n > 1 ? `${k} (${n} times)` : k));
}

async function main() {
  const [site, ...rest] = process.argv.slice(2), opt = (k, d) => (rest.includes(k) ? rest[rest.indexOf(k) + 1] : d);
  const only = opt('--pages', null)?.split(','), sizes = opt('--sizes', Object.keys(SIZES).join(',')).split(',');
  const paths = JSON.parse(readFileSync(new URL('../../public_pages.json', import.meta.url), 'utf-8')).map((p) => p.path).filter(Boolean);
  const names = (only ?? Object.keys(PAGES)).filter((n) => n !== 'home');
  const work = [...names.flatMap((name) => sizes.map((size) => ({ name, size, ...PAGES[name] }))), ...(only ? [] : paths.map((path) => ({ name: `/${path}/`, size: 'desktop', q: `${path}/` })))];
  const browser = await chromium.launch(launchOptions()), report = { schema: 'coco.v9.one_design', site, design: DESIGN, pages: {}, wrong: 0 }, homes = {};
  const visit = async ({ name, size, q, ready, steps, wait, game }) => {
    const context = await browser.newContext({ ...SIZES[size], reducedMotion: 'reduce' }), p = await context.newPage(), wrong = [];
    p.on('pageerror', (e) => wrong.push(`the page failed: ${String(e).slice(0, 160)}`));
    try {
      await p.goto(new URL(q, site).href, { waitUntil: 'load', timeout: 60000 });
      await p.waitForSelector(ready ?? 'main, h1, canvas', { timeout: 60000 });
      await steps?.(p, size); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(Math.min(wait ?? 600, 1500)); await p.evaluate(() => window.scrollTo(0, 0)); await p.mouse.move(1, 1); await p.waitForTimeout(150);
      wrong.push(...await p.evaluate(strangers, DESIGN));
      const m = { ...await p.evaluate(measure), errors: [] }, drive = game || !!await p.locator('.dr').count();   // the world is the whole screen there
      if (name === 'home') homes[size] = m;
      if (!drive && !m.header) wrong.push('without the header every page has');
      if (m.labels.length > 1) wrong.push(`${m.labels.length} labels`);
      wrong.push(...findings(m, homes[size]).filter((f) => /^(\d+ main actions|the header)/.test(f)));
    } catch (e) { wrong.push(`could not be read: ${String(e).split('\n')[0]}`); }
    await context.close();
    (report.pages[name] ??= {})[size] = wrong; if (wrong.length) report.wrong++;
    if (wrong.length) console.log(`${name} ${size}\n${wrong.slice(0, 14).map((w) => `   ${w}`).join('\n')}`);
  };
  await Promise.all(sizes.map((size) => visit({ name: 'home', size, ...PAGES.home })));   // the header every other page is held to
  const light = work.filter((w) => !w.game), heavy = work.filter((w) => w.game), lane = async (list) => { for (let w = list.shift(); w; w = list.shift()) await visit(w); };
  await Promise.all(Array.from({ length: +opt('--jobs', '4') }, () => lane(light))); await lane(heavy);
  await browser.close();
  const n = Object.values(report.pages).reduce((sum, bySize) => sum + Object.keys(bySize).length, 0);
  console.log(report.wrong ? `${report.wrong} of ${n} pages are not in the one design` : `all ${n} pages are in the one design (${Object.keys(report.pages).length} addresses)`);
  if (opt('--out', null)) writeFileSync(opt('--out', null), JSON.stringify(report, null, 1) + '\n');
  process.exitCode = report.wrong ? 1 : 0;
}
if (process.argv[1]?.endsWith('one_design.mjs')) await main();
