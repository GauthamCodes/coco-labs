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
import { Licences, Privacy } from '../src/pages/Small';
import { publicPageFor } from '../src/publicPages';
import { TABS } from '../src/workbench/tabs';
// @ts-expect-error -- a Node tool, plain JavaScript
import { buildPublicPages } from '../tools/build_public_pages.mjs';

const BASE = import.meta.env.BASE_URL;
const src = (p: string) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');
const words = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, '’').replace(/\s+/g, ' ');

describe('V9 everything on this site', () => {
  it('has every place of the header, every tool of Research and every page about the site, each once', () => {
    const all = PAGES.flatMap((g) => g.of), hrefs = all.map((e) => e.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    for (const q of ['?view=play', '?view=learn', '?view=urdf', '?view=workbench', '?view=ros2', '?view=about', '?view=help', '?view=privacy', '?view=licences']) expect(hrefs.some((h) => h.endsWith(q)), q).toBe(true);
    for (const t of TABS) expect(hrefs.some((h) => h.endsWith(t.href)), t.href).toBe(true);
    expect(src('design/SiteFooter.tsx')).toMatch(/\?view=directory'\}>All pages</);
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
    expect(named).toEqual(expect.arrayContaining(['Set goal', 'Go', 'Pause', 'Challenges', 'Settings', 'Report a problem']));
    for (const n of named) expect(drive, n).toContain(n);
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
      expect(html.match(/class="cl-btn"/g)).toHaveLength(1);
      expect(html).toMatch(/<a [^>]*href=/);
    }
    expect(renderToStaticMarkup(<PageError error={new Error('Error creating WebGL context.')} />)).toMatch(/data-webgl="false"[\s\S]*hardware accelerat|graphics acceleration/i);
  });
  it('an address that leads nowhere is answered by the app itself, which search engines do not keep', () => {
    const root = mkdtempSync(join(tmpdir(), 'coco-404-'));
    mkdirSync(join(root, 'social'));
    writeFileSync(join(root, 'index.html'), '<!doctype html><html><head><!-- coco-home-preload -->\n<link rel="modulepreload" href="x"><!-- /coco-home-preload -->\n<title>COCO Lab</title></head><body><div id="root"></div></body></html>');
    for (const p of JSON.parse(readFileSync(new URL('../public_pages.json', import.meta.url), 'utf8')) as { path: string; image?: string }[]) writeFileSync(join(root, 'social', p.image ?? (p.path.replaceAll('/', '-') || 'home') + '.jpg'), '');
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
