// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: Home as a visitor reads it (drawn to HTML, with the header above it): every number and claim comes from committed
 * evidence, each place is linked once, and MODEL is said once.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { HOSTED_SESSIONS } from '../site.config';
import { EVIDENCE, EvidenceLabel } from '../src/design/EvidenceLabel';
import { evidenceOf, screenOf } from '../src/design/screens';
import { SiteHeader } from '../src/design/SiteHeader';
import agreement from '../src/home/agreement.json';
import { Home } from '../src/home/Home';
import { route } from '../src/landing';
import { CHAPTERS, moved } from '../src/lesson/chapters';
import { cocoForBrowser } from '../src/urdf/edit';
import { checkUrdf } from '../src/urdf/model';
import { TABS } from '../src/workbench/tabs';
import { LAB_WEB } from './helpers';

const BASE = import.meta.env.BASE_URL;
const read = (path: string) => readFileSync(join(LAB_WEB, path), 'utf-8');
const home = renderToStaticMarkup(h(Home)), header = renderToStaticMarkup(h(SiteHeader, { here: null, evidence: 'MODEL' }));
/** What is read on the page, without the tags. */
const words = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, '’').replace(/\s+/g, ' ');
/** The addresses a piece of the page links to, without the site's own folder. */
const links = (html: string) => [...html.matchAll(/<a [^>]*?href="([^"]+)"/g)].map((m) => m[1].replaceAll('&amp;', '&').replace(BASE, ''));
const said = words(home);

describe('V9 Home: the comparison with ROS 2 is the committed one', () => {
  interface Pair { n: number; label: string; confusion: Record<'both' | 'neither' | 'model_only' | 'stack_only', number> }
  const gap: Record<'planning' | 'control', Record<string, Record<string, Pair>>> = JSON.parse(read('public/generated/r3/gap.json'));
  // planning: the same A* file in the browser and as a ROS 2 node, over the four suites (R3_RESULTS.md: 77/80)
  const pairs: Record<string, Pair[]> = { planning: Object.values(gap.planning).map((suite) => suite.user_compute_path_to_pose) };
  for (const id of ['ctrl-corners-30', 'ctrl-corridor-30', 'ctrl-dynamic-30']) pairs[id] = [gap.control[id].dwb];

  it('each row counts the jobs that ended the same way: both succeeded or neither did', () => {
    const sum = (list: Pair[], of: (p: Pair) => number) => list.reduce((n, p) => n + of(p), 0);
    expect(agreement.rows.map(({ id, same, of }) => ({ id, same, of }))).toEqual(Object.entries(pairs).map(([id, list]) =>
      ({ id, same: sum(list, (p) => p.confusion.both + p.confusion.neither), of: sum(list, (p) => p.n) })));
    expect(new Set(pairs.planning.map((p) => p.label))).toEqual(new Set(['the same A* file, browser vs ROS 2 node']));
    for (const id of Object.keys(pairs).slice(1)) expect(pairs[id][0].label).toBe('model dwa vs Nav2 DWB');
    expect(said).toMatch(/the model steers with a method called DWA, and the real software with DWB\b/);
  });

  it('one square for each job, filled when they agree, and the sentence above says what the squares show', () => {
    const rows = [...home.matchAll(/<tr>.*?<\/tr>/g)].map(([row]) => row);
    expect(rows.map((row) => [row.match(/<i[ />]/g)!.length, row.match(/data-same/g)!.length])).toEqual(agreement.rows.map((r) => [r.of, r.same]));
    expect(rows.map(words).map((row) => row.trim())).toEqual(agreement.rows.map((r) => `${r.name} ${r.same} of ${r.of}`));
    const share = (id: string) => { const r = agreement.rows.find((row) => row.id === id)!; return r.same / r.of; };
    const jobs = (id: string) => { const r = agreement.rows.find((row) => row.id === id)!; return `${r.same} of ${r.of}`; };
    expect(said).toMatch(/\bWhen COCO plans a route, nearly always\. When it drives, often not\b/);
    expect(share('planning')).toBeGreaterThan(0.9);
    expect(said).toContain(`in narrow corridors in ${jobs('ctrl-corridor-30')} jobs, and among moving forklifts and people in only ${jobs('ctrl-dynamic-30')}.`);
    expect(share('ctrl-corridor-30')).toBeLessThan(0.6);
    expect(share('ctrl-dynamic-30')).toBeLessThan(0.5);
  });
});

describe('V9 Home: what it says about COCO is in COCO’s own files', () => {
  const coco = checkUrdf(cocoForBrowser(read('tools/assets/coco_robo2.urdf'))).robot!;

  it('the file lists 16 links and the 15 joints between them, and every name on the picture is one of those links', () => {
    expect([coco.links.length, coco.joints.length]).toEqual([16, 15]);
    expect(said).toMatch(/\b16 parts, called links, and the 15 joints\b/);
    const names = [...home.match(/<div class="home-names".*?<\/div>/)![0].matchAll(/<span>([^<]+)<\/span>/g)].map((m) => m[1]);
    expect(names.length).toBeGreaterThan(5);
    expect(names.filter((name) => !coco.links.some((link) => link.name === name))).toEqual([]);
  });

  it('two searches: it says what they are, asks which finds the better path, and leaves the answer to the lesson', () => {
    const part = home.match(/<section class="home-learn .*?<\/section>/)![0], asks = `${words(part.match(/<div class="home-learn-say">.*?<\/div>/)![0])} ${words(part.match(/<a class="cl-link".*?<\/a>/)![0])}`;
    expect(asks).toMatch(/\bA\* and Dijkstra are two methods of finding one, both recorded with its real software in Gazebo\b.*\bWhich one finds the better path\?/);
    expect(asks).not.toMatch(/\b(costs?|cheap\w*|equal\w*|same|both find)\b/i);   // test/v9_lesson.test.ts holds the lesson's answer to the recording
    const { astar, dijkstra } = JSON.parse(read('public/generated/v9/search_race.json'));
    if (JSON.stringify(astar.path) !== JSON.stringify(dijkstra.path)) expect(said).not.toMatch(/\bsame (path|route|way)\b/i);
    // the recording is of coco_navigation.world, a floor with walls and bays: nothing on it is a shelf
    expect(read('../gazebo_models/worlds/coco_navigation.world')).not.toMatch(/name="[^"]*(shelf|rack)/i);
    expect(words(home.match(/<section class="home-learn .*?<\/section>/)![0])).not.toMatch(/\b(shelf|shelves|racks?)\b/i);
  });

  it('real ROS 2 runs in the visitor’s own Codespace, and Home says so while no hosted server is configured', () => {
    expect(HOSTED_SESSIONS).toBeNull();   // V7 (2026-12-14): no paid hosting; V6.5's host is parked
    expect(said).toMatch(/You start it on one of GitHub’s computers, within your account’s free hours, with nothing to install\b/);
  });

  it('every picture and recording it shows is in public/', () => {
    const files = [...home.matchAll(/ src="([^"]+)"/g)].map((m) => m[1].replace(BASE, ''));
    const clips = files.filter((f) => f.endsWith('.mp4'));
    expect(clips).toHaveLength(2);
    // a clip shows its first picture (.webp) until it plays
    expect([...files, ...clips.map((f) => f.replace('.mp4', '.webp'))].filter((f) => !existsSync(join(LAB_WEB, 'public', f)))).toEqual([]);
  });
});

describe('V9 Home: one way to each place, and one label', () => {
  it('each place is linked once and opens what its words say', () => {
    const places = links(home);
    expect(new Set(places).size).toBe(places.length);
    expect(Object.fromEntries(places.map((q) => [q, route(q, 'arena')]))).toEqual({
      '?view=play': { app: 'play' }, '?view=ros2': { app: 'ros2' }, '?view=learn&lesson=astar-vs-dijkstra': { app: 'learn' },
      '?view=urdf': { app: 'urdf' }, '?view=workbench': { app: 'workbench' },
    });
    expect(screenOf('learn', new URLSearchParams('view=learn&lesson=astar-vs-dijkstra'))).toBe('learn');
    // the main action: one filled button on the page, to drive
    expect(home.match(/class="cl-btn"/g)).toHaveLength(1);
    expect(home).toMatch(/<a class="cl-btn" href="[^"]*\?view=play"[^>]*>Drive COCO<\/a>/);
  });

  it('the header carries the four places and Run real ROS 2, and the same list is behind Menu on a phone', () => {
    const [nav, menu] = [...header.matchAll(/<nav .*?<\/nav>/g)].map(([part]) => links(part));
    expect(nav).toEqual(['?view=play', '?view=learn', '?view=urdf', '?view=workbench']);
    expect(menu).toEqual([...nav, '?view=ros2']);
    // all of them once more outside the menu, where a wide screen shows them, and the name goes Home
    expect(links(header).sort()).toEqual(['', ...menu, ...menu].sort());
  });

  it('what the old Home listed as well is one page further on: the concepts and the algorithms path in Learn, testing your own algorithm in Research', () => {
    for (const old of ['?view=concepts', '?view=algorithms']) expect(moved(new URLSearchParams(old))).toBe('?view=learn');
    expect(CHAPTERS.length).toBe(14);
    expect(TABS.map((tab) => tab.href)).toContain('?view=workbench&tab=studio');   // Research
  });

  it('MODEL is said once, by the header’s label; the page itself never writes an evidence word', () => {
    expect(header.match(/data-testid="evidence-badge"/g)).toHaveLength(1);
    expect(home).not.toContain('evidence-badge');
    expect(said).not.toMatch(/\b(MODEL|STACK|LIVE|REMOTE)\b/);
    // the two recordings say in words what they are
    const [model, real] = [...home.matchAll(/<figcaption>.*?<\/figcaption>/g)].map(([part]) => words(part));
    expect(model).toMatch(/\bThe model\b.*\bIt runs in this page\b/);
    expect(real).toMatch(/\bCOCO’s real software\b.*\bbuilt with ROS 2\b.*\bdrives COCO in Gazebo, a robot simulator\. There is no physical COCO\./);
    // main.tsx draws that header above Home (and above every V9 page but the game, which carries its own label)
    expect(read('src/main.tsx')).toContain("{screen !== 'drive' && <SiteHeader here={PLACE[screen]} evidence={evidenceOf(screen, ");
    for (const screen of ['home', 'worlds', 'learn'] as const) expect(evidenceOf(screen, new URLSearchParams()), screen).toBe('MODEL');
  });

  it('the label says what each word means, and that no physical COCO exists', () => {
    expect(Object.fromEntries(Object.entries(EVIDENCE).map(([k, v]) => [k, v.name]))).toEqual({ MODEL: 'Browser model', STACK: 'Recorded ROS 2', LIVE: 'Live ROS 2', REMOTE: 'Live ROS 2', EXTERNAL: 'Live ROS 2' });
    const says = (research: boolean) => words(renderToStaticMarkup(h(EvidenceLabel, { evidence: 'MODEL', research })));
    expect([says(false).includes('Browser model'), says(true).includes('Browser model'), /\bMODEL\b/.test(says(true))]).toEqual([true, false, true]);
    expect(EVIDENCE.MODEL.says).toMatch(/runs in your browser, not ROS 2 and not Gazebo\..*friction, contact forces and tipping/);
    expect(EVIDENCE.STACK.says).toMatch(/recorded from COCO’s full ROS 2 software running in the Gazebo simulator/);
    const { EXTERNAL, ...coco } = EVIDENCE;
    for (const { says } of Object.values(coco)) expect(says).toMatch(/No physical COCO exists\.$/);
    expect(EXTERNAL.says).toMatch(/^This comes from your own robot or simulator/);   // that one may be physical
  });
});
