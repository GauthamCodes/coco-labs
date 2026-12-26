// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: the picture that a shared link shows, one for every page with an address of its own (public_pages.json): the page's own picture from edge to edge,
 * the name of the site, and what the page is called. A question of Research shows its two pictures.
 *
 *   node tools/v10/cards.mjs [--only learn/laser,home]     writes public/social/*.jpg, 1200 x 630
 */
import { mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { CHAPTERS } from '../../src/lesson/chapters.ts';
import { imageFor, pages } from '../build_public_pages.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url)), out = join(root, 'public/social');
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1].split(',') : null;
const css = readFileSync(join(root, 'src/design/design.css'), 'utf8'), value = (name) => css.match(new RegExp(`--${name}: (#[0-9A-F]{6});`))[1];
const data = (path, type) => `data:${type};base64,${readFileSync(join(root, path)).toString('base64')}`;
const FACE = `@font-face { font-family: 'Barlow Condensed'; font-weight: 600; src: url('${data('node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-600-normal.woff2', 'font/woff2')}') format('woff2'); }`;

/** The page's picture, which part of it to show (object-position), and how far to the right to move it, so that the words are not on COCO; or two, one above the other: two methods on the same route. */
const PICTURE = {
  '': ['scene/home-wide', '50% 60%'], drive: ['scene/at-forklifts-wide', '50% 60%'], learn: ['scene/book-wide', '50% 70%'], build: ['scene/file-wide', '50% 50%', 230], research: ['learn/astar-vs-dijkstra', '60% 40%'],
  recordings: ['scene/recorded-wide', '50% 50%'], compare: ['learn/race_astar', 'learn/race_dijkstra'], ros2: ['scene/ros2-wide', '50% 55%'], about: ['scene/home-wide', '50% 60%'], help: ['scene/at-proving-wide', '50% 60%'],
  privacy: ['scene/file-wide', '50% 50%', 230], licences: ['scene/file-wide', '50% 50%', 230], tools: ['scene/at-hall-wide', '50% 60%'], leaderboard: ['research/search-cost-a', 'research/search-cost-b'],
  experiments: ['research/depot-search-a', 'research/depot-search-b'], studio: ['research/any-angle-a', 'research/any-angle-b'], fleet: ['learn/fleet', '50% 70%'],
};
const pictureOf = (page) => (page.lesson ? [`learn/${page.lesson}`, '50% 78%'] : page.question ? [`research/${page.question}-a`, `research/${page.question}-b`] : PICTURE[page.path]);

const escape = (text) => text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
function card(page) {
  const [one, at, right = 0] = pictureOf(page), pair = at.includes('/'), image = (path, more = '') => `<img src="${data(`public/${path}.webp`, 'image/webp')}" alt="" ${more}>`;
  const size = page.title.length > 40 ? 70 : page.title.length > 24 ? 88 : 108, number = page.lesson ? `<i>${CHAPTERS.findIndex((c) => c.id === page.lesson) + 1}</i> ` : '';
  return `<!doctype html><style>${FACE}
    * { box-sizing: border-box; margin: 0; }
    body { position: relative; width: 1200px; height: 630px; overflow: hidden; background: ${value('bg')}; color: ${value('text')}; font-family: 'Barlow Condensed'; font-weight: 600; text-rendering: geometricPrecision; }
    .one img { position: absolute; inset: 0; width: 1200px; height: 630px; object-fit: cover; object-position: ${pair ? '' : at}; transform: translateX(${right}px); }
    .one::after { content: ''; position: absolute; inset: 0; background: linear-gradient(72deg, rgb(5 8 12 / .93), rgb(5 8 12 / .5) 44%, transparent 72%); }
    .two { position: absolute; top: 0; right: 0; display: grid; grid-template-rows: 1fr 1fr; gap: 8px; width: 470px; height: 630px; } .two img { width: 470px; height: 311px; object-fit: cover; }
    p, h1 { position: absolute; z-index: 1; left: 56px; } p { top: 44px; font-size: 46px; line-height: 1; } h1 { bottom: 50px; width: ${pair ? 610 : 760}px; font-size: ${size}px; line-height: .96; letter-spacing: -.012em; text-wrap: balance; } i { padding-right: .18em; color: ${value('go')}; font-style: normal; }
  </style><p>COCO Lab</p><h1>${number}${escape(page.title)}</h1><figure class="${pair ? 'two' : 'one'}">${pair ? image(one) + image(at) : image(one)}</figure>`;
}

mkdirSync(out, { recursive: true });
const wanted = pages.filter((p) => p.at === undefined);
if (!only) for (const old of readdirSync(out)) if (!wanted.some((p) => imageFor(p) === old)) rmSync(join(out, old));   // a card no page shows any more
const browser = await chromium.launch(), todo = wanted.filter((p) => !only || only.includes(p.path || 'home'));
await Promise.all(Array.from({ length: 4 }, async () => {
  const tab = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  for (let page = todo.shift(); page; page = todo.shift()) {
    await tab.setContent(card(page)); await tab.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map((i) => i.decode())); });
    await tab.screenshot({ type: 'jpeg', quality: 82, path: join(out, imageFor(page)) });
  }
}));
await browser.close(); console.log(`${wanted.length} pages`);
