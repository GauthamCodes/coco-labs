// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * Every v1 URL form still resolves (M2.10, B.3 "Links"):
 *
 *   node tools/perf/v1_links_check.mjs --site URL --out DIR
 *
 * Opens each form a v1 page understood -- the six views, the deep links
 * into a lab, Lab 1's bundle links and share links (plain, with settings,
 * with map edits), the bare URL and the archive itself -- and asserts where
 * it lands (a Learn mission, a converted run in the Arena, the Live view,
 * or the frozen v1 build at v1/ with its query intact) and what renders
 * there, with 0 console errors and 0 page errors on every one. The site
 * must be served with the v1 archive at v1/ (lab_web/tools/build_v1_archive.sh).
 *
 * Then each of the archive's six views (v1/?view=..., Lab 1 Plan, Localise,
 * Map, Search, Move, Live Stack (simulated)) opens with 0 console and 0 page
 * errors and none of them says "real robot" (M2 review, 2026-10-10: the
 * archive is built from 9f58b83, which carries M0's public fixes).
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { conditions } from './conditions.mjs';
import { launchOptions } from '../g1/gpu.mjs';
const CONDITIONS_AT_START = conditions();

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => {
  if (a.startsWith('--')) acc.push([a.slice(2), all[i + 1]]);
  return acc;
}, []));
const SITE = args.site ?? 'http://127.0.0.1:4194/coco-labs/';
const OUT = args.out ?? 'v1-links-out';
mkdirSync(OUT, { recursive: true });

// a share link with settings (weighted A*, Manhattan, 4-connected, FIFO, w 2.25 -- indices into the
// catalog's lists) and one with a map edit (cell 189 made occupied: LEB128 gap 189, then (1-1)*2+1)
const SETTINGS = '4.1.4.1.9';
const EDIT = Buffer.from([0xbd, 0x01, 0x01]).toString('base64url');

// V9: what a mission or a guided tour told is in a chapter of Learn now (src/lesson/chapters.ts, toldIn)
const TOLD = { 'find-a-path': ['astar-vs-dijkstra'], 'world-changes': ['replan-or-repair'], 'where-it-is': ['drift-and-kidnap'], 'build-a-map': ['chicken-and-egg'], 'avoid-things': ['what-controllers-optimise'], 'where-to-look': ['which-bay-first'], 'why-did-it-fail': ['read-a-recording'],
  'story-44mm': ['why-paths-keep-distance', 'ros2'], 'story-astar': ['astar-vs-dijkstra', 'why'], 'story-dstar': ['replan-or-repair', 'why'], 'story-hairpin': ['what-controllers-optimise', 'watch'], 'story-run15': ['read-a-recording', 'why'] };
const mission = (id) => ({ kind: 'part', lesson: TOLD[id][0], part: TOLD[id][1] ?? null });
const v1 = (pressed) => ({ kind: 'v1', pressed });
const FORMS = [
  ['', { kind: 'title' }],
  ['?view=plan', mission('find-a-path')],
  ['?view=localise', mission('where-it-is')],
  ['?view=map', mission('build-a-map')],
  ['?view=search', mission('where-to-look')],
  ['?view=move', mission('avoid-things')],
  ['?view=plan&perf', mission('find-a-path')],
  ['?view=live&setup=docker', { kind: 'live', id: 'live' }],
  ['?view=live&robot=external', { kind: 'live', id: 'own-robot' }],
  ['index.html?view=about', { kind: 'about' }],
  ['?view=exhibit', v1('view-exhibit')], // the README links here; v1 opens the exhibit once its catalog loads
  ['?view=localise&loc=exhibits', v1('view-localise')],
  ['?view=map&scene=map_loop', v1('view-map')],
  ['?view=move&move=replan', v1('view-move')],
  ['?view=search&search=matrix', v1('view-search')],
  ['?bundle=astar_open', { kind: 'replay', id: 'astar_open' }],
  ['?bundle=astar_open&v=1', { kind: 'replay', id: 'astar_open' }],
  ['?view=plan&bundle=astar_open&v=1', { kind: 'replay', id: 'astar_open' }],
  ['?bundle=lab1c_astar', { kind: 'replay', id: 'lab1c_astar' }],
  ['?v=1', v1('view-lab')],
  [`?v=1&bundle=astar_open&s=${SETTINGS}`, v1('view-lab')],
  [`?v=1&bundle=astar_open&e=${EDIT}`, v1('view-lab')],
  ['?bundle=not_a_bundle', v1('view-lab')],
  ['v1/', v1('view-lab')],
];

// M5.5 keeps the original 22 forms above and adds all M3/M4 link families.
const corpus = JSON.parse(readFileSync(new URL('../../../docs/v2/data/m5/defects/link-corpus-v2.json', import.meta.url)));
const publicQuery = (link) => new URL(link, SITE).search;
for (const field of ['s', 'z']) {
  const candidates = corpus.links.map(row => row.link).filter(link => new URL(link, SITE).searchParams.has(field)).sort((a,b) => a.length-b.length);
  if (!candidates.length) throw new Error('No committed '+field+' link');
  FORMS.push([publicQuery(candidates[0]), { kind:'shared', field }]);
}
const levels = JSON.parse(readFileSync(new URL('../../public/generated/play/levels.json', import.meta.url)));
FORMS.push(['?view=play', { kind:'play' }], ['?view=arena', { kind:'arena' }],
 ['?view=arena&world=v2&camera=follow', { kind:'arena' }],
 ['?view=arena&lens=localise&level=inspect&camera=topdown', { kind:'arena' }],
 ['?view=compare', { kind:'compare' }], ['?view=about', { kind:'about' }],
 ...Object.keys(TOLD).map((id) => [id.startsWith('story-') ? `?view=compare&tour=${id}` : `?view=learn&mission=${id}`, mission(id)]),
 ['?view=compare&tour=find-a-path', mission('find-a-path')]);
// V9: four of the old puzzles are parts of Learn's chapters now
const DRIVEN = { 'race-the-ghost': { kind:'driven', activity:'race' }, 'map-the-arena': { kind:'driven', activity:'map' } };
const PART = { 'next-node': ['astar-vs-dijkstra', 'hand'], 'beat-the-planner': ['why-paths-keep-distance', 'mud'], 'search-the-bays': ['which-bay-first', 'watch'], 'case-file-detective': ['read-a-recording', 'cases'] };
for (const [challenge, data] of Object.entries(levels.challenges)) FORMS.push([`?view=play&c=${challenge}&l=${data.levels[0].id}`, PART[challenge] ? { kind:'part', lesson: PART[challenge][0], part: PART[challenge][1] } : DRIVEN[challenge]]);
// and the older games are challenges in Drive's two worlds
for (const [game, want] of [['fog_scout', 'find'], ['lost_found', 'lost'], ['fetch_rush&seed=1', null], ['fetch_colour&colour=blue', null], ['rush_hour', null]]) FORMS.push([`?view=play&game=${game}`, { kind:'driven', activity: want }]);
FORMS.push(['?view=play&menu=all', { kind:'play' }], ['?view=play&list=1', { kind:'play' }]);
for (const challenge of ['map-the-arena','case-file-detective','race-the-ghost']) {
 const level=levels.challenges[challenge].levels[0];
 const query=new URLSearchParams({view:'arena',play:challenge,pl:level.id});
 if(challenge==='race-the-ghost'){query.set('camera','follow');query.set('seed',String(level.seed));query.set('lens','plan');}
 else if(challenge==='map-the-arena'){query.set('lens','map');for(const cfg of level.config)query.append('cfg',cfg);}
 else {query.set('casefile',level.casefile);query.set('lens','localise');}
 FORMS.push(['?'+query.toString(), DRIVEN[challenge] ?? { kind:'part', lesson:PART[challenge][0], part:PART[challenge][1] }]);
}
const cases = JSON.parse(readFileSync(new URL('../../public/generated/casefiles/cases.json', import.meta.url)));
const group = cases.groups.find(group => group.casefiles.some(file => !file.void));
const file = group.casefiles.find(file => !file.void);
FORMS.push(['?view=casefiles', { kind:'library' }], ['?view=research', { kind:'library' }],
 [`?view=casefiles&case=${group.id}`, { kind:'case-group' }],
 [`?view=casefiles&case=${group.id}&file=${file.id}`, { kind:'case-detail' }],
 [`?view=arena&casefile=${file.id}`, { kind:'recording' }]);
{
 const runs = JSON.parse(readFileSync(args.runs ?? new URL('../../../docs/v2/data/m5/app-shell/warm-model.json', import.meta.url)));
 for (const row of runs.rows) FORMS.push([row.link,{kind:'run',hashVersion:row.hashVersion,spec:row.spec}]);
}

// the archive's own six views, each opened directly
const ARCHIVE_VIEWS = [
  ['v1/', 'view-lab'], ['v1/?view=localise', 'view-localise'], ['v1/?view=map', 'view-map'],
  ['v1/?view=search', 'view-search'], ['v1/?view=move', 'view-move'], ['v1/?view=live', 'view-live'],
];

const browser = await chromium.launch(launchOptions());   // G1_GPU (gpu.mjs); software by default, as in CI
const only = args.only ? new RegExp(args.only) : null;   // --only REGEX: these forms alone
const out = { site: SITE, forms: [], archive_views: [], conditions: null };
let failed = 0;
for (const [form, want] of FORMS.filter(([f]) => !only || only.test(f))) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  const row = { form, want, errors };
  try {
    await page.goto(`${SITE}${form}`);
    if (want.kind === 'title') {
      const title = page.locator('[data-testid="title"][data-ready="true"]');
      await title.getByRole('heading', { level: 1 }).waitFor({ timeout:60000 });
      await title.getByTestId('home-drive').waitFor();
    } else if (want.kind === 'compare') {
      await page.waitForSelector('[data-testid="compare-workspace"][data-ready="true"]', { timeout:60000 });
    } else if (want.kind === 'about') {
      await page.waitForSelector('[data-testid="about"]');
    } else if (want.kind === 'play') {
      await page.waitForSelector('[data-testid="play"]', { timeout:60000 });
    } else if (want.kind === 'shared') {
      if (/[?&]c=(race|map)-/.test(form)) await page.locator('[data-testid="g1-play"]:not([disabled])').click({ timeout:120000 });
      // somebody's answer in an old puzzle link: the chapter scores it again, and says if it is not what the link claims
      await page.waitForFunction(() => /^Somebody sent you their answer\. (?!We are)/.test(document.querySelector('[data-testid="sent"]')?.textContent ?? ''), null, { timeout:120000 });
      row.reproduced = await page.getByTestId('sent').textContent();
      if (/may have been changed/.test(row.reproduced)) throw new Error(row.reproduced);
    } else if (want.kind === 'part') {
      await page.locator(want.part ? `#${want.part}` : '#question').waitFor({ timeout:60000 });
      const at = new URL(page.url()), lesson = at.searchParams.get('lesson') ?? at.pathname.match(/\/learn\/([\w-]+)\/$/)?.[1];   // a chapter shows the address of its own
      if (lesson !== want.lesson || at.hash !== (want.part ? `#${want.part}` : '')) throw new Error(`landed on ${page.url()}`);
      if (want.part) await page.waitForFunction((part) => { const b = document.getElementById(part).getBoundingClientRect(); return b.top < innerHeight && b.bottom > 0; }, want.part, { timeout:30000 });
    } else if (want.kind === 'driven') {
      await page.locator('[data-testid="g1-play"]:not([disabled])').click({ timeout:120000 });
      await page.locator(want.activity ? `[data-testid="v6-activity"][data-activity="${want.activity}"]` : '[data-testid="round"]').waitFor({ timeout:60000 });
    } else if (want.kind === 'library') {
      await page.waitForSelector('[data-testid="casefiles"]', { timeout:60000 });
    } else if (want.kind === 'case-group') {
      await page.waitForSelector('[data-testid="casefile-group"]', { timeout:60000 });
    } else if (want.kind === 'case-detail') {
      await page.waitForSelector('[data-testid="same-in-model"]', { timeout:60000 });
      await page.waitForFunction(() => document.querySelector('[data-testid="arena-mode"]')?.dataset.mode === 'recording', null, { timeout:60000 });
    } else if (want.kind === 'recording') {
      await page.waitForFunction(() => document.querySelector('[data-testid="arena-mode"]')?.dataset.mode === 'recording', null, { timeout:60000 });
    } else if (want.kind === 'run') {
      await page.waitForFunction(() => document.querySelector('[data-testid="arena-mode"]')?.dataset.status === 'same', null, { timeout:120000 });
      row.reproduced = await page.getByTestId('arena-mode').textContent();
    } else if (want.kind === 'replay') {
      await page.waitForFunction(() => document.querySelector('[data-testid="arena-mode"]')?.dataset.mode === 'recording', null, { timeout: 60_000 });
      await page.waitForFunction(() => !!window.__cocoArena?.session()?.shownTick, null, { timeout:120000 });
      if (!page.url().includes(`replay=${want.id}`)) throw new Error(`landed on ${page.url()}`);
    } else if (want.kind === 'arena') {
      await page.waitForSelector('[data-testid="arena"]', { timeout: 60_000 });
      await page.waitForFunction(() => !!window.__cocoArena?.client?.world, null, { timeout:120000 });
    } else if (want.kind === 'live') {
      await page.getByTestId(want.id).getByRole('heading', { level: 1 }).waitFor({ timeout: 30_000 });
      if (await page.getByTestId('evidence-badge').count()) throw new Error('it says what it shows before anything is connected');
    } else {
      await page.waitForURL((u) => u.pathname.endsWith('/coco-labs/v1/'), { timeout: 30_000 });
      await page.waitForSelector(`[data-testid="${want.pressed}"][aria-pressed="true"]`, { timeout: 60_000 });
      // the query must survive the forward intact
      const q = form.startsWith('v1/') ? form.slice(3) : form;
      if (new URL(page.url()).search !== q) throw new Error(`query ${new URL(page.url()).search} != ${q}`);
    }
    await page.waitForTimeout(2500); // late errors: a v1 share link recomputes in its worker
    row.landed = page.url().replace(SITE, '');
    row.ok = errors.length === 0;
  } catch (e) {
    row.ok = false;
    row.failure = String(e);
    row.landed = page.url().replace(SITE, '');
  }
  if (!row.ok) failed++;
  out.forms.push(row);
  console.log(`${row.ok ? 'ok  ' : 'FAIL'} ${form || '(bare)'} -> ${row.landed}${row.failure ? ' ' + row.failure : ''}${errors.length ? ' errors: ' + errors.join(' | ') : ''}`);
  await page.close();
}
for (const [form, pressed] of only ? [] : ARCHIVE_VIEWS) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  const row = { form, pressed, errors };
  try {
    await page.goto(`${SITE}${form}`);
    await page.waitForSelector(`[data-testid="${pressed}"][aria-pressed="true"]`, { timeout: 60_000 });
    await page.waitForTimeout(5000); // the Live view's probe, a lab's worker: late errors
    const text = await page.evaluate(() => document.body.innerText);
    row.real_robot = (text.match(/real robot/gi) ?? []).length;
    row.live_label = await page.getByTestId('view-live').textContent();
    row.ok = errors.length === 0 && row.real_robot === 0 && row.live_label === 'Live Stack (simulated)';
  } catch (e) {
    row.ok = false;
    row.failure = String(e);
  }
  if (!row.ok) failed++;
  out.archive_views.push(row);
  console.log(`${row.ok ? 'ok  ' : 'FAIL'} ${form} [${pressed}] real_robot=${row.real_robot} live="${row.live_label}"${row.failure ? ' ' + row.failure : ''}${errors.length ? ' errors: ' + errors.join(' | ') : ''}`);
  await page.close();
}
await browser.close();
out.ok = failed === 0;
writeFileSync(join(OUT, 'v1_links_check.json'), JSON.stringify({ conditions: { start: CONDITIONS_AT_START, end: conditions() }, ...out }, null, 1) + '\n');
console.log(JSON.stringify({ ok: out.ok, forms: FORMS.length, archive_views: ARCHIVE_VIEWS.length, failed }));
process.exit(out.ok ? 0 : 1);
