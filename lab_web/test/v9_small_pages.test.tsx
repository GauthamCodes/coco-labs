// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9: the pages about the site, and what shows when a page cannot be shown. */
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { screenOf } from '../src/design/screens';
import { route } from '../src/landing';
import { About } from '../src/pages/About';
import { PAGES } from '../src/pages/AllPages';
import { BadLink, NoModel, NotFound, PageError } from '../src/pages/Errors';
import { ANSWERS, Help } from '../src/pages/Help';
import { loadProgress, updateLesson } from '../src/course/progress';
import { forgetPerson, Licences, Privacy } from '../src/pages/Small';
import { addressFor, entryRoute, publicPageFor, titleOf } from '../src/publicPages';
import { CHAPTERS } from '../src/lesson/chapters';
import { QUESTIONS } from '../src/workbench/questions';
import { TABS } from '../src/workbench/tabs';
// @ts-expect-error -- a Node tool, plain JavaScript
import { buildPublicPages, imageFor, pages as listed, titleFor } from '../tools/build_public_pages.mjs';

const pages = listed as { path: string; view: string; title?: string; description?: string; at?: string }[];

const BASE = import.meta.env.BASE_URL;
const src = (p: string) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');
const words = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, '’').replace(/\s+/g, ' ');

describe('V10 "Clear it now"', () => {
  it('forgets what this page remembers as well: the next answer does not write the old progress back', () => {
    const kept = new Map<string, string>(), had = Object.getOwnPropertyDescriptor(globalThis, 'window');
    const localStorage = { get length() { return kept.size; }, key: (i: number) => [...kept.keys()][i] ?? null, getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); }, removeItem: (k: string) => { kept.delete(k); } };
    Object.defineProperty(globalThis, 'window', { value: { localStorage }, configurable: true });
    try {
      updateLesson('two-wheels', (l) => ({ ...l, passed: true }));
      expect([...kept.values()].join()).toContain('two-wheels');
      expect(forgetPerson()).toBe(true);
      expect(kept.size).toBe(0);
      expect(loadProgress().lessons).toEqual({});
      updateLesson('laser', (l) => ({ ...l, attempts: 1 }));
      expect([...kept.values()].join()).not.toContain('two-wheels');
    } finally { if (had) Object.defineProperty(globalThis, 'window', had); else Reflect.deleteProperty(globalThis, 'window'); }
  });
});

describe('V9 everything on this site', () => {
  it('has every place of the header, every tool of Research and every page about the site, each once', () => {
    const all = PAGES.flatMap((g) => g.of), hrefs = all.map((e) => e.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect(hrefs.filter((h) => h.includes('?view=play&game=free&world=')).length).toBeGreaterThan(2);   // both worlds, and the challenges in them
    for (const q of ['?view=learn', '?view=urdf', '?view=workbench', '?view=ros2', '?view=about', '?view=help', '?view=privacy', '?view=licences']) expect(hrefs.some((h) => h.endsWith(q)), q).toBe(true);
    for (const t of TABS) expect(hrefs.some((h) => h.endsWith(t.href)), t.href).toBe(true);
    expect(src('pages/Help.tsx')).toMatch(/\['All pages', '[^']+', '\?view=directory'\]/);   // V10: the footer has About, Help and GitHub, and Help leads here
    expect([...src('design/SiteFooter.tsx').matchAll(/>(About|Help|GitHub|[A-Z][a-z]+ [a-z]+)<\/a>/g)].map((m) => m[1])).toEqual(['About', 'Help', 'GitHub']);
  });
  it('and every address in it opens a page of the new design or the kept first version', () => {
    for (const { href } of PAGES.flatMap((g) => g.of)) {
      const q = /\?[^#]*/.exec(href)?.[0];
      if (!q) { expect(href).toMatch(/^https:\/\/github\.com\/|\/v1\/$/); continue; }
      const to = route(q, 'arena');
      expect(to, href).toHaveProperty('app');
    }
  });
});

describe('V9 Help, About, Privacy, Licences', () => {
  it('Help names the buttons as they are', () => {
    const drive = ['drive/action.ts', 'drive/PauseSheet.tsx', 'drive/Hud.tsx', 'drive/Challenges.tsx', 'shell/ReportProblem.tsx'].map(src).join('\n');
    const named = [...renderToStaticMarkup(<Help />).matchAll(/<b>([^<]+)<\/b>/g)].map((m) => m[1]);
    expect(named).toEqual(expect.arrayContaining(['Set goal', 'Go', 'Pause', 'Challenges']));
    for (const n of named) expect(drive, n).toContain(n);
    // the settings open from here, as they do behind Pause; and it says how to install the app
    const page = renderToStaticMarkup(<Help />);
    expect(page).toMatch(/<button type="button" class="tl-plain">Settings<\/button>/);
    expect(words(page)).toMatch(/Can I put it on my home screen\? Yes\..*without a connection\..*choose Install or Add to Home Screen/);
    expect(page).toContain('?view=learn&amp;page=teacher');
    // V10: it is where a problem is reported, and where everything that stands in no shorter list is found
    expect(page).toMatch(/<button type="button" class="[^"]*pg-report">Report a problem<\/button>/);
    for (const q of ['?view=directory', '?view=privacy', '?view=licences']) expect(page, q).toContain(q);
    expect(ANSWERS.flatMap((g) => g.of).length).toBeGreaterThan(12);
  });
  it('they say that nobody has built COCO, and what each label means', () => {
    for (const page of [<Help />, <About />]) {
      const text = words(renderToStaticMarkup(page));
      expect(text).toMatch(/Nobody has built one|has never been built/);
      for (const label of ['Browser model', 'Recorded ROS 2', 'Live ROS 2']) expect(text).toContain(label);
    }
  });
  it('Privacy says what GitHub stores, and asks before it clears anything', () => {
    const text = words(renderToStaticMarkup(<Privacy />));
    expect(text).toMatch(/stores the IP address of every visitor/);
    expect(text).toContain('Clear what this browser keeps');
    expect(text).not.toContain('Clear it now');
    expect(words(renderToStaticMarkup(<Licences />))).toContain('Apache 2.0 licence');
  });
  it('the words that were on Help are in Learn’s list, and the page about our server leads to the real thing', () => {
    expect(route('?view=help&term=costmap', 'arena')).toEqual({ redirect: '?view=learn&page=glossary&term=costmap' });
    expect(route('?view=help', 'arena')).toEqual({ app: 'help' });
    expect(route('?view=status', 'arena')).toEqual({ redirect: '?view=ros2' });
    for (const app of ['about', 'directory', 'help', 'privacy', 'licences'] as const) expect(screenOf(app, new URLSearchParams())).toBe('site');
  });
});

describe('V9 when a page cannot be shown', () => {
  it('says what happened, and always has a way on', () => {
    for (const page of [<PageError error={new Error('boom')} />, <PageError error={new Error('Error creating WebGL context.')} />, <NoModel />, <BadLink why="too long" />, <NotFound />]) {
      const html = renderToStaticMarkup(page);
      expect(html).toMatch(/<h1>[^<]+<\/h1><p>/);
      expect(html.match(/class="cl-go"/g)).toHaveLength(1);
      expect(html).toMatch(/scene\/(nowhere|file)-wide\.webp/);
      expect(html).toMatch(/<a [^>]*href=/);
    }
    expect(renderToStaticMarkup(<PageError error={new Error('Error creating WebGL context.')} />)).toMatch(/data-webgl="false"[\s\S]*hardware accelerat|graphics acceleration/i);
  });
  it('an address that leads nowhere is answered by the app itself, which search engines do not keep', () => {
    const root = mkdtempSync(join(tmpdir(), 'coco-404-'));
    mkdirSync(join(root, 'social'));
    writeFileSync(join(root, 'index.html'), '<!doctype html><html><head><!-- coco-home-preload -->\n<link rel="modulepreload" href="x"><!-- /coco-home-preload -->\n<title>COCO Lab</title></head><body><div id="root"></div></body></html>');
    for (const p of pages) writeFileSync(join(root, 'social', imageFor(p)), '');
    buildPublicPages(root, '/coco-labs/');
    const html = readFileSync(join(root, '404.html'), 'utf8');
    expect(html).toContain('<title>There is no page here · COCO Lab</title>');
    expect(html).toContain('<meta name="robots" content="noindex">');
    expect(html).toContain('<div id="root"></div>');
    expect(html).not.toContain('modulepreload');
    expect(src('main.tsx')).toMatch(/if \(!publicPageFor\(window\.location\.pathname\)\) \{[^\n]*<NotFound \/>/);
    // the same page under every address a server gives it, and nothing for one that is mistyped
    for (const at of ['', 'index.html', 'learn', 'learn/', 'learn/index.html']) expect(publicPageFor(BASE + at), at).toBeDefined();
    expect([publicPageFor(BASE), publicPageFor(`${BASE}index.html`)].map((p) => p?.path)).toEqual(['', '']);
    for (const at of ['nowhere', 'index.htm', 'learn/index', 'xindex.html']) expect(publicPageFor(BASE + at), at).toBeUndefined();
    // a page that throws keeps the footer, where a problem can be reported
    expect(src('main.tsx')).toContain('fallback={(error) => <><PageError error={error} /><SiteFooter /></>}');
  });
});

describe('V9 a page has an address of its own, and a link to it says what it is', () => {
  it('every chapter and every question has one, with its own title, and old addresses say what the new ones do', () => {
    for (const c of CHAPTERS) expect(pages.find((p) => p.path === `learn/${c.id}`), c.id).toMatchObject({ view: 'learn', lesson: c.id, title: c.title, description: c.line });
    for (const q of QUESTIONS) expect(pages.find((p) => p.path === `research/${q.id}`), q.id).toMatchObject({ view: 'workbench', question: q.id, title: q.question });
    for (const p of pages) {
      expect(titleFor(p), p.path).toBe(titleOf(p.at === undefined ? p : pages.find((x) => x.path === p.at)!));
      if (p.at === undefined) { expect(p.description!.length, p.path).toBeGreaterThan(20); expect(p.description!.length, p.path).toBeLessThan(180); } else expect(pages.some((x) => x.path === p.at && x.at === undefined), p.path).toBe(true);
    }
    expect(new Set(pages.map((p) => p.path)).size).toBe(pages.length);
  });
  it('is shown whichever way somebody came, unless their address says more', () => {
    const at = (pathname: string, search = '') => addressFor(entryRoute({ pathname, search }));
    expect(at(BASE, '?view=learn&lesson=two-wheels')).toBe(`${BASE}learn/two-wheels/`);
    expect(at(`${BASE}learn/two-wheels/`)).toBe(`${BASE}learn/two-wheels/`);
    expect(at(BASE, '?view=workbench&question=any-angle')).toBe(`${BASE}research/any-angle/`);
    expect([at(BASE), at(BASE, '?view=urdf'), at(BASE, '?view=research')]).toEqual([BASE, `${BASE}build/`, `${BASE}recordings/`]);
    // more than which page: a setting, a run, a world; and a page that is only one of many
    for (const q of ['?view=learn&lesson=two-wheels&setup=1', '?view=play&game=free&world=depot', '?view=research&case=lab5-move', '?view=workbench&tab=gap', '?view=workbench&tab=studio&template=planner_empty', '?view=learn&lesson=write-the-heuristic']) expect(at(BASE, q), q).toBeNull();
    // the app is not answerable for the server's other addresses
    expect(publicPageFor('/another-site/')).toBeUndefined();
  });
  it('the words in the header and the names of the tools can be typed as addresses', () => {
    const opens = (path: string) => { const q = entryRoute({ pathname: `${BASE}${path}/`, search: '' }), to = route(`?${q}`, 'arena'); return ['app' in to ? to.app : to.redirect, q.get('tab') ?? null, addressFor(q)]; };
    expect(['drive', 'learn', 'build', 'research'].map((p) => opens(p)[0])).toEqual(['play', 'learn', 'urdf', 'workbench']);
    // /play/ was Drive's address until V9 and leads to it; /urdf/ is what somebody types who knows the word
    expect([opens('play'), opens('drive')]).toEqual([['play', null, `${BASE}drive/`], ['play', null, `${BASE}drive/`]]);
    expect(opens('urdf')).toEqual(['urdf', null, `${BASE}build/`]);
    for (const tab of ['leaderboard', 'experiments', 'fleet', 'studio']) expect(opens(tab), tab).toEqual(['workbench', tab, `${BASE}${tab}/`]);
  });
  it('the file on the server has it all: title, words, picture, the address to keep, and something to read without JavaScript', () => {
    const root = mkdtempSync(join(tmpdir(), 'coco-pages-')); mkdirSync(join(root, 'social'));
    writeFileSync(join(root, 'index.html'), '<!doctype html><html><head><title>COCO Lab</title></head><body><div id="root"></div><noscript><p>It needs JavaScript.</p></noscript></body></html>');
    for (const p of pages) writeFileSync(join(root, 'social', imageFor(p)), '');
    buildPublicPages(root, '/coco-labs/');
    const wheels = readFileSync(join(root, 'learn/two-wheels/index.html'), 'utf8'), old = readFileSync(join(root, 'concepts/motion/index.html'), 'utf8');
    for (const html of [wheels, old]) {
      expect(html).toContain('<title>Steering without a steering wheel · COCO Lab</title>');
      expect(html).toContain('<link rel="canonical" href="https://gauthamcodes.github.io/coco-labs/learn/two-wheels/">');
      expect(html).toContain('/social/learn-two-wheels.jpg"');
      expect(html).toMatch(/<noscript><h1>Steering without a steering wheel<\/h1><p>COCO’s wheels can’t swivel[^<]*<\/p><p>It needs JavaScript\.<\/p>/);
    }
    const map = readFileSync(join(root, 'sitemap.xml'), 'utf8');
    expect(map).toContain('/coco-labs/learn/two-wheels/</loc>'); expect(map).not.toContain('/concepts/');
  });
});
