// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * Home as a visitor reads it (V10: four scenes, drawn to HTML with the header and the footer): every number and claim comes from committed data, there are four
 * things to press, each picture is there in both shapes, and what a picture shows is said where it could be taken for something else.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { HOSTED_SESSIONS } from '../site.config';
import { EVIDENCE, EvidenceLabel } from '../src/design/EvidenceLabel';
import { CHECKED, WAY_M } from '../src/design/SearchHall';
import { screenOf } from '../src/design/screens';
import { SiteFooter } from '../src/design/SiteFooter';
import { SiteHeader } from '../src/design/SiteHeader';
import { cover, through } from '../src/design/search_hall';
import { Home } from '../src/home/Home';
import { route } from '../src/landing';
import { CHAPTERS, moved } from '../src/lesson/chapters';
import { AGREED } from '../src/shell/agreed';
import { LAB_WEB } from './helpers';

const BASE = import.meta.env.BASE_URL;
const read = (path: string) => readFileSync(join(LAB_WEB, path), 'utf-8');
const home = renderToStaticMarkup(h(Home)), header = renderToStaticMarkup(h(SiteHeader, { here: null })), footer = renderToStaticMarkup(h(SiteFooter));
/** What is read on the page, without the tags. */
const words = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, '’').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/\s+/g, ' ');
/** The addresses a piece of the page links to, without the site's own folder. */
const links = (html: string) => [...html.matchAll(/<a [^>]*?href="([^"]+)"/g)].map((m) => m[1].replaceAll('&amp;', '&').replace(BASE, ''));
const said = words(home), DEPOT = '?view=play&game=free&world=depot';

describe('Home: what there is to press', () => {
  it('four things: Drive COCO, Learn, COCO’s file, real ROS 2, each to one place', () => {
    expect([...home.matchAll(/<section class="(home-[a-z]+)(?: (home-[a-z]+))?"[^]*?<\/section>/g)].map(([part, a, b]) => [b ?? a, links(part)])).toEqual([['home-top', [DEPOT]], ['home-search', ['?view=learn']], ['home-file', ['?view=urdf']], ['home-ros', ['?view=ros2']]]);
    expect(home).not.toMatch(/<(button|input|select|video)\b/);
    expect(links(home).map((q) => { const to = route(q, 'arena'); return 'app' in to ? to.app : to; })).toEqual(['play', 'learn', 'urdf', 'ros2']);
    // straight into the Depot: a world, not the page on which one is chosen
    expect(screenOf('play', new URLSearchParams(DEPOT))).toBe('drive');
    // two orange buttons, one at each end: drive the model, or start its real software
    expect([...home.matchAll(/class="cl-go"[^>]*>([^<]+)</g)].map((m) => m[1])).toEqual(['Drive COCO', 'Start real ROS 2']);
  });

  it('the header has five words, the same behind Menu on a phone; the footer three', () => {
    const [nav, menu] = [...header.matchAll(/<nav .*?<\/nav>/g)].map(([part]) => [words(part).trim(), links(part)]);
    expect(nav).toEqual(['Drive Learn Build Research Real ROS 2', ['?view=play', '?view=learn', '?view=urdf', '?view=workbench', '?view=ros2']]);
    expect(menu).toEqual(nav);
    expect([...footer.matchAll(/<a [^>]*>([^<]+)</g)].map((m) => m[1])).toEqual(['COCO Lab, by Gautham Anil', 'About', 'Help', 'GitHub']);
  });

  it('what an older Home listed as well is one page further on', () => {
    for (const old of ['?view=concepts', '?view=algorithms']) expect(moved(new URLSearchParams(old))).toBe('?view=learn');
    expect(CHAPTERS.length).toBe(14);
  });
});

describe('Home: the two searches', () => {
  const record = JSON.parse(read('public/scene/search.json')), hall = JSON.parse(read('public/scene/hall.json'));
  it('its numbers are the record’s, which COCO’s own planner made (tools/test_v10_search.py runs it again)', () => {
    expect(CHECKED).toEqual({ astar: record.astar.checked, dijkstra: record.dijkstra.checked });
    expect(record.astar.cost_m).toBe(record.dijkstra.cost_m);   // so "a way of the same length" may be said
    expect(Math.round(record.dijkstra.cost_m)).toBe(WAY_M);
    expect(Math.round(record.far_m.at(-1))).toBe(WAY_M);        // where the scale of colours ends
    expect(said).toContain(`Each square is ${100 * record.size_m} cm of the floor`);
    expect(said).toContain(`${record.astar.checked.toLocaleString('en-US')} squares checked by A*, which looks toward the goal first`);
    expect(said).toContain(`${record.dijkstra.checked.toLocaleString('en-US')} squares checked by Dijkstra, which looks in every direction`);
    expect(said).toMatch(/How far a square is from the start 0 m 10 m 20 m 32 m/);
  });
  it('a square is painted where it is on the floor of the picture, whatever shape the picture has on the screen', () => {
    // there and back: a place on the floor, its point in the picture, and the place that point shows
    for (const p of [[0, 0], [48, 32], record.start_m, record.goal_m] as [number, number][]) { const [u, v] = through(hall.from_floor, ...p), back = through(hall.to_floor, u, v); expect(back[0]).toBeCloseTo(p[0], 3); expect(back[1]).toBeCloseTo(p[1], 3); }
    // the whole hall is in the picture, also in the part a phone shows of it
    for (const [w, tall] of [[720, 634], [412, 272]]) { const at = cover(hall.size, w, tall); for (const p of [[0, 0], [48, 0], [48, 32], [0, 32]]) { const [u, v] = through(hall.from_floor, p[0], p[1]), x = at.x + u * hall.size[0] * at.k, y = at.y + v * hall.size[1] * at.k; expect(x).toBeGreaterThan(0); expect(x).toBeLessThan(w); expect(y).toBeGreaterThan(0); expect(y).toBeLessThan(tall); } }
    expect(cover([100, 50], 100, 100)).toEqual({ k: 2, x: -50, y: 0 });
  });
  it('it runs for less than five seconds, so that nobody needs a button to stop it (WCAG 2.2.2)', () => {
    const [, seconds, way] = /const SECONDS = ([\d.]+), WAY = ([\d.]+);/.exec(read('src/design/SearchHall.tsx'))!;
    expect(Number(seconds) + Number(way)).toBeLessThan(5);
  });
});

describe('Home: COCO’s file and its real software', () => {
  it('the lines of the file are the file’s own, shortened only where it says so', () => {
    const wheel = read('tools/assets/coco_robo2.urdf').match(/<link name="wheel1">.*?<\/link>/s)![0], shown = words(home.match(/<pre>.*?<\/pre>/s)![0].replace(/<\/?em>/g, '')).trim().split('…').map((part) => part.trim());
    expect(shown).toHaveLength(2);
    for (const line of [shown[0], shown[1].replace(' </link>', ''), '</link>']) expect(wheel).toContain(line);
  });
  it('the picture of its real software is a recorded drive, and says so and when', () => {
    const moment = JSON.parse(read('public/scene/recorded.json'));
    expect(moment.evidence).toBe('STACK');
    expect(moment.bag_sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(moment.ranges).toHaveLength(moment.lidar.samples);
    expect(moment.plan_age_s).toBeLessThan(1);
    const day = new Date(moment.wall).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    expect(said).toContain(`Recorded ROS 2: COCO’s place, laser and path in this picture come from a drive of that software in Gazebo, on ${day}.`);
  });
  it('real ROS 2 runs in the visitor’s own Codespace, and Home says so while no hosted server is configured', () => {
    expect(HOSTED_SESSIONS).toBeNull();   // V7 (2026-12-14): no paid hosting; V6.5's host is parked
    // a free account has 120 core hours a month (docs/v7/CODESPACES.md); how many hours that is depends on the machine
    const cores = Number(/"cpus": (\d+)/.exec(readFileSync(new URL('../../.devcontainer/devcontainer.json', import.meta.url), 'utf-8'))![1]);
    expect(readFileSync(new URL('../../docs/v7/CODESPACES.md', import.meta.url), 'utf-8')).toContain(`**${120 / cores} hours a month** for a GitHub Free account`);
    expect(said).toContain(`in the Gazebo simulator, on a computer that GitHub lends you, free for ${120 / cores} hours a month.`);
  });
  it('how the browser model and ROS 2 compare is counted from the runs, on the routes that both can do', () => {
    interface Pair { n: number; label: string; confusion: Record<'both' | 'neither' | 'model_only' | 'stack_only', number> }
    const gap: Record<'planning' | 'control', Record<string, Record<string, Pair>>> = JSON.parse(read('public/generated/r3/same_ends.json'));
    const add = (list: Pair[], f: (p: Pair) => number) => list.reduce((n, p) => n + f(p), 0), n = (p: Pair) => p.n;
    // planning: the same A* file in the browser and as a ROS 2 node, over the four suites
    const routes = Object.values(gap.planning).map((suite) => suite.user_compute_path_to_pose);
    expect(new Set(routes.map((p) => p.label))).toEqual(new Set(['the same A* file, browser vs ROS 2 node']));
    expect(AGREED.routes).toEqual([add(routes, (p) => p.confusion.both), add(routes, n)]);
    // driving: three steering methods, each beside Nav2's own
    const drives = ['rpp', 'dwb', 'mppi'].map((method) => Object.values(gap.control).map((suite) => suite[method])), span = (f: (p: Pair) => number) => { const v = drives.map((d) => add(d, f)); return [Math.min(...v), Math.max(...v)]; };
    expect(AGREED.drives).toEqual({ of: add(drives[0], n), ros2: span((p) => p.confusion.both + p.confusion.stack_only), browser: span((p) => p.confusion.both + p.confusion.model_only) });
    expect(new Set(drives.map((d) => add(d, n))).size).toBe(1);
  });
});

describe('Home: pictures and labels', () => {
  it('every picture is in public/, wide and upright, as AVIF and for older browsers as WebP', () => {
    const files = [...home.matchAll(/ (?:src|srcSet|srcset)="([^"]+)"/gi)].map((m) => m[1].replace(BASE, ''));
    expect(files.length).toBeGreaterThan(12);
    expect(files.filter((f) => !existsSync(join(LAB_WEB, 'public', f)))).toEqual([]);
    for (const of of ['home', 'recorded', 'file']) for (const shape of ['wide', 'tall']) for (const type of ['avif', 'webp']) expect(files).toContain(`scene/${of}-${shape}.${type}`);
  });
  it('the header says nothing about models and recordings: the screens on which COCO drives do, in the same words everywhere', () => {
    expect(header + home).not.toContain('evidence-badge');
    expect(said).not.toMatch(/\b(MODEL|STACK|LIVE|REMOTE)\b/);
    expect(read('src/drive/Hud.tsx')).toContain('<EvidenceLabel evidence={evidence}>');
    expect(Object.fromEntries(Object.entries(EVIDENCE).map(([k, v]) => [k, v.name]))).toEqual({ MODEL: 'Browser model', STACK: 'Recorded ROS 2', LIVE: 'Live ROS 2', REMOTE: 'Live ROS 2', EXTERNAL: 'Live ROS 2' });
    const says = (evidence: 'MODEL' | 'STACK' | readonly ['MODEL', 'STACK']) => words(renderToStaticMarkup(h(EvidenceLabel, { evidence })).match(/<button .*?<\/button>/)![0]).trim();
    expect([says('MODEL'), says('STACK'), says(['MODEL', 'STACK'])]).toEqual(['Browser model', 'Recorded ROS 2', 'Browser model and recorded ROS 2']);
    expect(EVIDENCE.MODEL.says).toMatch(/runs in your browser, not ROS 2 and not Gazebo\..*friction, contact forces and tipping/);
    expect(EVIDENCE.STACK.says).toMatch(/recorded from COCO’s full ROS 2 software running in the Gazebo simulator/);
    for (const { says: what } of Object.values(EVIDENCE).slice(0, 4)) expect(what).toMatch(/No physical COCO exists\.$/);
  });
});
