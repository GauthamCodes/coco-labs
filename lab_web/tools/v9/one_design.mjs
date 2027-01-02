// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9.2, and V10's rules since 2026-12-26 (docs/v10/DESIGN.md): is every page of the site in the one design? Evidence class: SCREEN. CI runs it on the built site.
 *
 *   node tools/v9/one_design.mjs SITE [--pages home,learn] [--sizes desktop,landscape,portrait] [--jobs 4] [--out FILE]
 *
 * It opens every page of look.mjs at the three sizes, every chapter with all its parts, and every public address
 * (public_pages.json) once, and reads what the browser really draws: typeface, size and weight of every text, every
 * colour, every corner, every shadow (Drive's controls alone may round theirs, 2026-12-29). Anything that is not a value of src/design/design.css fails, and so does a page
 * without the one header, with a header that moved, with two labels, with two filled main buttons on one screen, or with
 * anything light that is larger than a button: there is no light page. Text has the four sizes; only a heading, which is
 * in Barlow Condensed, may grow with the window (28 to 156 px). A gradient may only darken a picture under its words, or be
 * the one scale of colours; a soft shadow may only be the dark of the page round words that lie on a moving picture.
 * A page of the old design has none of these.
 * A slider's handle has no style that can be read, so a picture of it is: it has to stand out from what is behind it.
 * What is drawn on a canvas is not read; test/v10_design.test.ts holds the source of those colours.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { launchOptions } from '../g1/gpu.mjs';
import { CHAPTERS } from '../../src/lesson/chapters.ts';   // plain types only: Node reads it as it is
import { findings, measure, PAGES, SIZES } from './look.mjs';

const css = readFileSync(new URL('../../src/design/design.css', import.meta.url), 'utf-8');
const values = Object.fromEntries([...css.match(/:root \{([^}]*)\}/)[1].matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
export const DESIGN = {
  colours: [...new Set(Object.values(values).filter((v) => /^#[\da-f]{6}$/i.test(v)).map((v) => [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16)).join(',')))],
  sizes: Object.entries(values).filter(([n]) => /^--t\d\d$/.test(n)).map(([, v]) => parseFloat(v)),
  faces: ['--sans', '--sign', '--mono'].map((n) => values[n].split(',')[0].replaceAll("'", '')),
  weights: ['400', '500', '600'], corner: parseFloat(values['--corner']), round: parseFloat(values['--round']),
  sign: values['--sign'].split(',')[0].replaceAll("'", ''), night: [1, 3, 5].map((i) => parseInt(values['--bg'].slice(i, i + 2), 16)).join(','),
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
      if (!svg && !sizes.has(size) && !(face === d.sign && size >= 25 && size <= 156)) add(`text of ${size} px`, e);
      const c = rgb(svg ? s.fill : s.color); if (c.seen && c.is !== 'none' && !colours.has(c.is)) add(`text colour ${c.is}`, e);
    }
    if (svg || swatch) continue;
    const bg = rgb(s.backgroundColor); if (bg.seen && !colours.has(bg.is)) add(`background ${bg.is}`, e);
    // what is light and larger than a button is a light page, or a piece of one
    const box = e.getBoundingClientRect(), [r, g, b] = bg.is.split(',').map(Number); if (bg.seen && 0.2126 * r + 0.7152 * g + 0.0722 * b > 110 && box.width * box.height > 60000) add(`a light surface ${bg.is}`, e);
    if (/gradient/.test(s.backgroundImage) && !e.closest('.cl-scale, .cl-key, .in-ends, .in-heat') && !s.backgroundImage.match(/rgba?\([^)]*\)/g)?.every((c) => c.replace(/^rgba?\(|\)$/g, '').split(', ').slice(0, 3).join(',') === d.night || /, 0\)$/.test(c))) add('a gradient', e);
    if (/^(INPUT)$/.test(e.tagName) && /^(checkbox|radio|color)$/.test(e.type)) continue;   // the browser draws them
    for (const side of ['Top', 'Right', 'Bottom', 'Left']) if (parseFloat(s[`border${side}Width`]) && s[`border${side}Style`] !== 'none') { const c = rgb(s[`border${side}Color`]); if (c.seen && !colours.has(c.is)) { add(`border ${c.is}`, e); break; } }
    for (const corner of ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft']) { const r = s[`border${corner}Radius`]; if (!(r === '0px' || r === '50%' || parseFloat(r) === d.corner || (parseFloat(r) === d.round && e.closest('.dr, .dr-stop-layer')))) { add(`corner ${r}`, e); break; } }
    for (const shadow of [s.boxShadow, s.textShadow]) if (shadow !== 'none') { const blur = shadow.match(/-?[\d.]+px -?[\d.]+px (-?[\d.]+)px/); if (blur && parseFloat(blur[1]) > 0 && !shadow.startsWith(`rgb(${d.night.replaceAll(',', ', ')})`)) add('a soft shadow', e); }
  }
  return [...found].map(([k, n]) => (n > 1 ? `${k} (${n} times)` : k));
}

/** The sliders nobody can see: the names of those without a handle that stands out 3 to 1 (WCAG 1.4.11). It is looked for along the whole line, because
 *  the handle of something that runs moves while the picture is taken. `reader` is an empty page that opens the pictures. */
export async function unseen(p, reader) {
  const names = [];
  for (const slider of await p.locator('input[type=range]:enabled:visible').elementHandles()) {   // the elements themselves: one more can appear meanwhile
    const { width, name } = await slider.evaluate((e) => ({ width: e.getBoundingClientRect().width, name: e.getAttribute('aria-label') ?? e.closest('label, .dial, div')?.innerText.split('\n')[0] ?? '' }));
    await slider.evaluate((e) => e.scrollIntoView({ block: 'center' }));   // not under the bar with STOP
    const look = async () => reader.evaluate(async ({ png, width }) => {
      const picture = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob()), c = new OffscreenCanvas(picture.width, picture.height).getContext('2d'); c.drawImage(picture, 0, 0);
      const k = picture.width / width, light = (r, g, b) => { const f = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
      const behind = light(...c.getImageData(Math.round(picture.width / 2), 1, 1, 1).data), h = Math.round(20 * k), band = c.getImageData(0, Math.round(picture.height / 2 - h / 2), picture.width, h).data;
      let run = 0;   // columns next to each other that are the handle's: 20 px high, where the line has 4
      for (let x = 0; x < picture.width; x++) {
        let out = 0; for (let y = 0; y < h; y++) { const at = (y * picture.width + x) * 4, l = light(band[at], band[at + 1], band[at + 2]); if ((Math.max(l, behind) + 0.05) / (Math.min(l, behind) + 0.05) >= 3) out++; }
        run = out >= 0.8 * h ? run + 1 : 0; if (run >= 10 * k) return true;
      }
      return false;
    }, { png: (await slider.screenshot({ timeout: 60000, animations: 'disabled' })).toString('base64'), width });
    // what runs is drawn while the picture is taken: a handle that is there is on one of three
    let seen = await look();
    for (let k = 0; k < 2 && !seen; k++) { await p.waitForTimeout(400); seen = await look(); }
    if (!seen) names.push(name.trim());
  }
  return names;
}

async function main() {
  const [site, ...rest] = process.argv.slice(2), opt = (k, d) => (rest.includes(k) ? rest[rest.indexOf(k) + 1] : d);
  const only = opt('--pages', null)?.split(','), sizes = opt('--sizes', Object.keys(SIZES).join(',')).split(',');
  const paths = JSON.parse(readFileSync(new URL('../../public_pages.json', import.meta.url), 'utf-8')).map((p) => p.path).filter(Boolean);
  const names = (only ?? Object.keys(PAGES)).filter((n) => n !== 'home');
  const work = [...names.flatMap((name) => sizes.map((size) => ({ name, size, ...PAGES[name] }))), ...(only ? [] : paths.map((path) => ({ name: `/${path}/`, size: 'desktop', q: `${path}/` })))];
  const last = Object.fromEntries(CHAPTERS.map((c) => [c.id, `#${c.parts.at(-1).id}`]));   // an address of its last part opens all of a chapter
  const browser = await chromium.launch(launchOptions()), report = { schema: 'coco.v9.one_design', site, design: DESIGN, pages: {}, wrong: 0 }, homes = {};
  const reader = await browser.newPage();
  const visit = async ({ name, size, q, ready, steps, wait, game }) => {
    const context = await browser.newContext({ ...SIZES[size], reducedMotion: 'reduce' }), p = await context.newPage(), wrong = [];
    p.on('pageerror', (e) => wrong.push(`the page failed: ${String(e).slice(0, 160)}`));
    try {
      await p.goto(new URL(q + (last[name] ?? ''), site).href, { waitUntil: 'load', timeout: 60000 });
      await p.waitForSelector(ready ?? 'main, h1, canvas', { timeout: 60000 }); if (last[name]) await p.waitForSelector(last[name], { timeout: 60000 });
      await steps?.(p, size); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(Math.min(wait ?? 600, 1500)); await p.evaluate(() => window.scrollTo(0, 0)); await p.mouse.move(1, 1); await p.waitForTimeout(150);
      wrong.push(...await p.evaluate(strangers, DESIGN));
      const m = { ...await p.evaluate(measure), errors: [] }, drive = game || !!await p.locator('.dr').count();   // the world is the whole screen there
      if (name === 'home') homes[size] = m;
      if (!drive && !m.header) wrong.push('without the header every page has');
      if (m.labels.length > 1) wrong.push(`${m.labels.length} labels`);
      wrong.push(...findings(m, homes[size]).filter((f) => /^(\d+ main actions|the header)/.test(f)));
      wrong.push(...(await unseen(p, reader)).map((n) => `a slider nobody can see: ${n}`));   // last: it scrolls to each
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
