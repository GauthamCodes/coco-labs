// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9.4: the picture that a shared link shows, one for every page with an address of its own (public_pages.json): the name of the
 * site, what the page is called, and a real picture from it.
 *
 *   node tools/v9/render_cards.mjs [--only learn/laser,home]     writes public/social/*.jpg, 1200 x 630
 */
import { mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { imageFor, pages } from '../build_public_pages.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url)), out = join(root, 'public/social');
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1].split(',') : null;
const css = readFileSync(join(root, 'src/design/design.css'), 'utf8'), value = (name) => css.match(new RegExp(`--${name}: (#[0-9A-F]{6});`))[1];
const data = (path, type) => `data:${type};base64,${readFileSync(join(root, path)).toString('base64')}`;
const face = (family, weight, file) => `@font-face { font-family: '${family}'; font-weight: ${weight}; src: url('${data(`node_modules/@fontsource/${file}`, 'font/woff2')}') format('woff2'); }`;
const FACES = face('Barlow', 600, 'barlow/files/barlow-latin-600-normal.woff2') + face('Barlow Condensed', 600, 'barlow-condensed/files/barlow-condensed-latin-600-normal.woff2');

/** The page's picture, and which part of it to show (as object-position). Two pictures stand one above the other: two methods on the same way. */
const LEARN = { 'two-wheels': '50% 62%', laser: '50% 62%', 'chicken-and-egg': '50% 70%', 'drift-and-kidnap': '50% 52%', 'astar-vs-dijkstra': '50% 55%', 'why-paths-keep-distance': '50% 62%', 'what-controllers-optimise': '50% 55%',
  'replan-or-repair': '50% 100%', 'stop-wins': '50% 60%', 'which-bay-first': '50% 100%', grasping: '50% 50%', fleet: '50% 60%', 'read-a-recording': '50% 62%', 'topics-and-frames': '50% 78%' };
const PICTURE = {
  '': ['home/coco.webp', '50% 50%', 'whole'], drive: ['drive/depot.webp', '92% 60%'], learn: ['learn/topics-and-frames.webp', '50% 78%'], build: ['home/apart.webp', '50% 50%', 'wide'], research: ['research/depot-search', 'pair'],
  recordings: ['home/gazebo.webp', '50% 60%'], compare: ['learn/race', 'race'], ros2: ['guide/codespace/aisle.webp', '50% 70%'], about: ['home/depot.webp', '40% 70%'],
  help: ['drive/proving.webp', '30% 60%'], privacy: ['home/coco.webp', '50% 50%', 'whole'], licences: ['home/coco.webp', '50% 50%', 'whole'], tools: ['home/apart.webp', '50% 50%', 'wide'],
  leaderboard: ['research/search-cost', 'pair'], experiments: ['research/depot-search', 'pair'], studio: ['research/any-angle', 'pair'], fleet: ['learn/fleet.webp', '50% 60%'],
};
const pictureOf = (page) => page.lesson ? [`learn/${page.lesson}.webp`, LEARN[page.lesson]] : page.question ? [`research/${page.question}`, 'pair'] : PICTURE[page.path];

const escape = (text) => text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
function card(page) {
  const [file, at, how] = pictureOf(page), image = (path, more = '') => `<img src="${data(`public/${path}`, 'image/webp')}" alt="" ${more}>`;
  const picture = at === 'pair' ? image(`${file}-a.webp`) + image(`${file}-b.webp`) : at === 'race' ? ['astar', 'dijkstra'].map((way) => image(`${file}_${way}.webp`, 'style="object-position:50% 20%"')).join('') : image(file, `style="object-position:${at}"${how ? ` class="${how}"` : ''}`);
  const size = page.title.length > 40 ? 52 : page.title.length > 24 ? 60 : 72;
  return `<!doctype html><style>${FACES}
    * { box-sizing: border-box; margin: 0; }
    body { display: grid; grid-template-columns: 540px 660px; width: 1200px; height: 630px; background: ${value('page')}; color: ${value('ink')}; font-family: Barlow; text-rendering: geometricPrecision; }
    main { display: flex; flex-direction: column; justify-content: space-between; padding: 52px 44px 56px 60px; }
    p { font: 600 44px/1 'Barlow Condensed'; } h1 { font-size: ${size}px; font-weight: 600; line-height: 1.06; letter-spacing: -.012em; text-wrap: balance; }
    figure { display: grid; height: 630px; overflow: hidden; } figure:has(img + img) { grid-template-rows: 1fr 1fr; gap: 6px; background: ${value('page')}; }
    img { display: block; width: 100%; height: 100%; min-height: 0; object-fit: cover; } .whole, .wide { object-fit: contain; } .wide { transform: translateX(-2%); } .whole { transform: scale(1.34) translateX(-5%); }
  </style><main><p>COCO Lab</p><h1>${escape(page.title)}</h1></main><figure>${picture}</figure>`;
}

mkdirSync(out, { recursive: true });
const wanted = pages.filter((p) => p.at === undefined);
if (!only) for (const old of readdirSync(out)) if (!wanted.some((p) => imageFor(p) === old)) rmSync(join(out, old));   // a card no page shows any more
const browser = await chromium.launch(), tab = await browser.newPage({ viewport: { width: 1200, height: 630 } });
for (const page of wanted.filter((p) => !only || only.includes(p.path || 'home'))) {
  await tab.setContent(card(page)); await tab.evaluate(() => document.fonts.ready);
  await tab.screenshot({ type: 'jpeg', quality: 84, path: join(out, imageFor(page)) }); console.log(imageFor(page));
}
await browser.close();
