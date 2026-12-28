// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: Learn as one book. What could go wrong without anyone noticing: a page that lacks one of its parts, an old link that
 * lands nowhere, a question whose right answer is no longer the course's, a claim whose evidence has moved, a picture that
 * is missing, and a number on a page that the recording behind it does not have. What COCO's model itself has to give is
 * in tools/test_lesson_model.py.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement as h, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Course } from '../src/course/types';
import * as Bays from '../src/lesson/Bays';
import * as Blocked from '../src/lesson/Blocked';
import * as Detective from '../src/lesson/Detective';
import * as Fleet from '../src/lesson/Fleet';
import * as Follow from '../src/lesson/Follow';
import * as Grasp from '../src/lesson/Grasp';
import * as Laser from '../src/lesson/Laser';
import * as Mapping from '../src/lesson/Mapping';
import * as Moving from '../src/lesson/Moving';
import * as Talk from '../src/lesson/Talk';
import * as Walls from '../src/lesson/Walls';
import * as Wheels from '../src/lesson/Wheels';
import * as Where from '../src/lesson/Where';
import AstarLesson from '../src/lesson/AstarLesson';
import Contents, { goOn, GROUPS } from '../src/lesson/Contents';
import { chapterOfModule, TESTED, titleOf, Writing } from '../src/lesson/About';
import { STANDING } from '../src/lesson/arena';
import { onProgress, resetProgress, updateLesson } from '../src/course/progress';
import { CASES, counted } from '../src/lesson/Cases';
import { CHAPTERS, chapterOf, chapterWriting, moved, numberOf, partAsked, WRITE, type Chapter } from '../src/lesson/chapters';
import { EVIDENCE } from '../src/lesson/claims';
import { numbers } from '../src/lesson/data';
import { firstWrong, MEASURED } from '../src/lesson/Write';
import { TASKS } from '../src/lesson/write_pages';
import { EXPERIMENTS, experimentHref } from '../src/lesson/research';
import { experimentLink } from '../src/workbench/links';
import { route } from '../src/landing';
import { LAB_WEB, REPO } from './helpers';

vi.stubGlobal('window', { location: { search: '', hash: '', href: 'https://x/' } });   // a reader who came without a link of their own
const text = (path: string) => readFileSync(path, 'utf-8'), json = (path: string) => JSON.parse(text(path));
const generated = (name: string) => join(LAB_WEB, 'public/generated', name), data = (name: string) => json(join(LAB_WEB, `src/lesson/data/${name}.json`));
const course = json(generated('course.json')) as Course, all: readonly Chapter[] = CHAPTERS;
const PAGES: Record<string, ComponentType<{ at?: string | null }>> = { 'two-wheels': Wheels.default, laser: Laser.default, 'chicken-and-egg': Mapping.default, 'drift-and-kidnap': Where.default, 'astar-vs-dijkstra': AstarLesson, 'why-paths-keep-distance': Walls.default, 'what-controllers-optimise': Follow.default, 'replan-or-repair': Blocked.default,
  'stop-wins': Moving.default, 'which-bay-first': Bays.default, grasping: Grasp.default, fleet: Fleet.default, 'read-a-recording': Detective.default, 'topics-and-frames': Talk.default };
const page = (id: string, at: string | null) => renderToStaticMarkup(h(PAGES[id], { at })), words = (html: string) => html.replace(/<\/(p|h\d|dt|dd|li|figcaption|button)>/g, ' ').replace(/<[^>]*>/g, '').replace(/&#x27;/g, '’').replace(/&amp;/g, '&').replace(/[\s\u00a0]+/g, ' ');
const whole = Object.fromEntries(all.map((c) => [c.id, page(c.id, c.parts[1].id)]));
const lessonOf = (id: string) => course.modules.flatMap((m) => m.lessons).find((l) => l.id === id);
const source = (id: string) => text(join(LAB_WEB, `src/lesson/${new RegExp(`'?${id}'?: \\(\\) => import\\('\\./(\\w+)'\\)`).exec(text(join(LAB_WEB, 'src/lesson/pages.tsx')))![1]}.tsx`));

describe('V9 Learn: one book', () => {
  it('fourteen chapters in five groups, each with its page, its own heading over every part, its picture and its number', () => {
    expect(GROUPS.flatMap((g) => g.of)).toEqual(all.map((c) => c.id));
    expect(all.length).toBe(14);
    for (const c of all) {
      const html = whole[c.id];
      expect(html).toContain(`<h1><i><span class="cl-sr">Chapter </span>${numberOf(c.id)}<span class="cl-sr"> of 14: </span></i>${c.title.replace(/'/g, '&#x27;')}</h1>`);
      for (const p of c.parts.slice(1)) expect(html, `${c.id}: ${p.title}`).toMatch(new RegExp(`id="lesson-${p.id}"[^>]*>${p.title.replace(/[*?.]/g, '\\$&')}</h2>`));
      // its picture across the whole width, what its colours mean in numbers and what one sees there directly under it, and the way back at the end
      expect(html).toMatch(new RegExp(`<img src="[^"]*learn/${c.id}-s\\.webp" srcSet="[^"]*learn/${c.id}\\.webp 1920w" sizes="100vw" width="1920" height="1200" alt="[^"]{40,}"`));
      expect(html).toMatch(/<\/header><div class="lesson-seen"><div class="cl-scale" role="img" aria-label="[^"]{40,}">.*?<ul><li[^>]*>[^<]*\d|<\/header><div class="lesson-seen"><div class="cl-scale" role="img" aria-label="[^"]{40,}">.*?first/);
      expect(html).toMatch(/<a class="cl-more" href="[^"]*\?view=learn">All chapters<\/a>/);
      const file = readFileSync(join(LAB_WEB, `public/learn/${c.id}.webp`));
      const size = file.toString('latin1', 12, 16) === 'VP8X' ? [1 + file.readUIntLE(24, 3), 1 + file.readUIntLE(27, 3)] : [file.readUInt16LE(26) & 0x3fff, file.readUInt16LE(28) & 0x3fff];
      expect([file.toString('latin1', 0, 4), file.toString('latin1', 8, 12), ...size], c.id).toEqual(['RIFF', 'WEBP', 1920, 1200]);
    }
  });

  it('every band and every exercise in which COCO drives says what drives it, and no other does', () => {
    const LABELS: Partial<Record<string, string[]>> = { 'two-wheels': ['MODEL', 'MODEL'], 'chicken-and-egg': ['STACK', 'MODEL'], 'drift-and-kidnap': ['MODEL'], 'what-controllers-optimise': ['MODEL', 'STACK'],
      'stop-wins': ['MODEL', 'MODEL'], fleet: ['MODEL'], 'read-a-recording': ['MODEL', 'STACK'], 'topics-and-frames': ['STACK'] };
    for (const c of all) expect([...whole[c.id].matchAll(/data-testid="evidence-badge" data-evidence="(\w+)"/g)].map((m) => m[1]), c.id).toEqual(LABELS[c.id] ?? []);
  });

  it('a page begins with its question, and the rest waits until it is answered or skipped', () => {
    for (const c of all) {
      const closed = page(c.id, null);
      expect((closed.match(/<section id="/g) ?? []).length, c.id).toBe(1);
      expect(closed).toContain('skip the question');
      expect(closed).not.toMatch(/right answer|data-testid="verdict"/);
      expect((whole[c.id].match(/<section id="/g) ?? []).length, c.id).toBe(c.parts.length);
    }
  });

  it('the right answer is not always in the same place, and it is the course’s wherever the question is', () => {
    const places = all.map((c) => {
      const src = c.id === 'astar-vs-dijkstra' ? '' : source(c.id), m = /ask=\{\{[\s\S]*?answer: (\d),(?: order: \[([\d, ]+)\],)? options/.exec(src);
      if (c.id === 'astar-vs-dijkstra') return -1;
      expect(m, c.id).not.toBeNull();
      const n = (page(c.id, null).match(/data-testid="option-/g) ?? []).length, answer = Number(m![1]), order = m![2]?.split(',').map(Number) ?? Array.from({ length: n }, (_, i) => i);
      expect([...order].sort(), c.id).toEqual(Array.from({ length: n }, (_, i) => i));
      const lesson = c.id === 'topics-and-frames' ? undefined : lessonOf(c.lesson ?? '');   // (the last chapter asks a question of its own)
      if (lesson) expect([answer, n], c.id).toEqual([course.exercises[lesson.predict].answer, course.exercises[lesson.predict].options!.length]);
      return order.indexOf(answer);
    });
    for (const at of [0, 1, 2, 3]) expect(places.filter((p) => p === at).length).toBeLessThan(7);
  });

  it('everything the course has is in the book: a chapter with its exercise, or a page to write code on', () => {
    const lessons = course.modules.flatMap((m) => m.lessons.map((l) => ({ m: m.id, ...l })));
    for (const l of lessons) {
      const chapter = chapterOf(l.id), write = chapterWriting(l.id);
      expect(Boolean(chapter) !== Boolean(write), l.id).toBe(true);
      expect((chapter ?? write)!.modules, l.id).toContain(l.m);
      if (write) expect(TASKS[l.id].exercise).toBe(l.try);
    }
    expect(Object.keys(WRITE).sort()).toEqual(lessons.filter((l) => !chapterOf(l.id)).map((l) => l.id).sort());
    expect(Object.keys(TASKS).sort()).toEqual(Object.keys(WRITE).sort());
    expect([...TESTED].sort()).toEqual(lessons.map((l) => l.id).sort());
    for (const id of TESTED) expect(titleOf(id)).not.toBe(id);
    for (const m of course.modules) expect(chapterOf(chapterOfModule(m.number)!)!.modules).toContain(m.id);
  });

  it('no old link is lost: modules, tabs of lessons, playgrounds, puzzles and the algorithms path all land on a part that is there', () => {
    const lands = (search: string) => { const q = new URLSearchParams(search), to = moved(q); expect(to, search).not.toBeNull(); const u = new URL(to!, 'https://x/'), c = chapterOf(u.searchParams.get('lesson')); if (u.hash) expect(c?.parts.map((p) => `#${p.id}`), search).toContain(u.hash); return [c?.id ?? null, u.hash.slice(1), u.searchParams.get('setup')]; };
    for (const m of course.modules) expect(lands(`?view=learn&module=${m.id}`)[0], m.id).toBe(chapterOfModule(m.number));
    for (const topic of ['motion', 'sensing', 'maps', 'exploration', 'localisation', 'planning', 'control', 'dynamic', 'grasping', 'multirobot', 'ros2']) expect(lands(`?view=concepts&topic=${topic}`)[1], topic).not.toBe('');
    for (const step of ['planner', 'controller', 'parameter', 'localiser']) expect(lands(`?view=algorithms&step=${step}`)[0], step).not.toBeNull();
    expect(lands('?view=concepts&topic=planning&setup=%7B%22goal%22%3A%5B2%2C2%5D%7D')).toEqual(['astar-vs-dijkstra', 'draw', '{"goal":[2,2]}']);
    expect(lands('?view=concepts')).toEqual([null, '', null]);
    expect(moved(new URLSearchParams('?view=learn&lesson=stop-wins&step=try'))).toBeNull();
    for (const c of all.filter((x) => x.lesson)) for (const step of ['predict', 'observe', 'explain', 'try', 'check', 'ros2']) expect(partAsked(c, `?view=learn&lesson=${c.id}&step=${step}`, ''), `${c.id} ${step}`).not.toBeNull();
    expect(route('?view=concepts&topic=sensing', {} as never, null)).toEqual({ redirect: '?view=learn&lesson=laser#watch' });
    // the old puzzles, with their level and the answer that somebody sent along
    const puzzles = Object.keys(json(generated('play/levels.json')).challenges).filter((c) => !['map-the-arena', 'race-the-ghost'].includes(c));   // those two are driven
    expect(all.flatMap((c) => (c.puzzle ? [c.puzzle[0]] : [])).sort()).toEqual(puzzles.sort());
    for (const c of puzzles) expect(lands(`?view=play&c=${c}&l=x&z=abc`)[1], c).not.toBe('');
    expect(moved(new URLSearchParams('?view=play&c=beat-the-planner&l=bog&z=abc&tier=low'))).toBe('?view=learn&lesson=why-paths-keep-distance&c=beat-the-planner&l=bog&z=abc#mud');
    for (const other of ['?view=play', '?view=play&c=race-the-ghost', '?view=play&game=fetch_rush']) expect(moved(new URLSearchParams(other)), other).toBeNull();
  });

  it('the contents offer one thing to do next: the chapter that was begun, or the first one not opened yet', () => {
    const n = null, d = 'done' as const, b = 'begun' as const;
    expect([goOn([n, n, n]), goOn([d, n, n]), goOn([d, b, n]), goOn([n, d, n]), goOn([n, n, d]), goOn([d, d, d])]).toEqual([0, 1, 1, 2, 0, -1]);
    const html = renderToStaticMarkup(h(Contents));
    expect(html.match(/class="cl-go"/g)!.length).toBe(1);
    // one path of fourteen; the ten pages to write on stand at the end of their chapters, and together on a page of their own
    expect([...html.matchAll(/data-testid="lesson-([\w-]+)"/g)].map((m) => m[1])).toEqual(all.map((c) => c.id));
    expect(html).toMatch(/<a href="[^"]*\?view=learn&amp;page=write">Write it yourself, in Python<\/a>/);
    const written = [...renderToStaticMarkup(h(Writing)).matchAll(/data-testid="lesson-([\w-]+)"/g)].map((m) => m[1]), at = written.map((id) => numberOf(chapterWriting(id)!.id));
    expect([...written].sort()).toEqual(Object.keys(WRITE).sort());
    expect(at).toEqual([...at].sort((a, b) => a - b));   // in the order of the chapters
    expect(all.flatMap((c) => ('write' in c ? c.write as readonly string[] : [])).sort()).toEqual(Object.keys(WRITE).sort());
  });

  it('a chapter whose exercise is done says so at its end, and learns of it without being loaded again', async () => {
    const end = () => page('two-wheels', 'watch').match(/<section class="lesson-part lesson-next".*?<\/section>/)![0], told = vi.fn(), off = onProgress(told);
    expect(end()).not.toContain('You have finished');
    updateLesson('two-wheels', (l) => ({ ...l, passed: true }));
    expect(told).not.toHaveBeenCalled();   // it can be done while a page is being drawn
    await Promise.resolve();
    expect(told).toHaveBeenCalledTimes(1);
    expect(words(end())).toMatch(/You have finished chapter 1\. Next: Seeing with a laser/);
    off(); resetProgress();
  });

  it('no "A*’s": the font draws the star and the apostrophe over each other', () => {
    const says = [...Object.values(whole).map(words), ...Object.values(TASKS).flatMap((t) => [words(renderToStaticMarkup(h('div', null, t.text, t.ros2, ...t.hints))), ...Object.values(t.tests)]), ...all.flatMap((c) => [c.title, c.line, c.names]), ...json(generated('glossary.json')).map((t: { text: string }) => t.text)];
    for (const s of says) expect(s).not.toMatch(/\*[’']/);
  });
});

describe('V9 Learn: what shows that it is true', () => {
  const claims = new Map(course.modules.flatMap((m) => m.claims.map((c) => [c.id, c] as const)));

  it('every claim keeps the course’s label and a file that the course names for it', () => {
    for (const [id, { label, at }] of Object.entries(EVIDENCE)) {
      const c = claims.get(id);
      expect(c, id).toBeDefined();
      expect(label, id).toBe(c!.label);
      expect(c!.resolved.map((r) => r.split('::')[0]), id).toContain(at);
    }
  });

  it('every file a page points to is there, and every heading of the results', () => {
    const results = text(join(REPO, 'docs/RESULTS.md')), seen = new Set<string>();
    for (const at of Object.values(EVIDENCE).map((e) => e.at as string)) {
      const [file, heading] = at.split(' > ');
      expect(existsSync(join(REPO, file)), at).toBe(true);
      if (file === 'docs/RESULTS.md') expect(results, at).toMatch(new RegExp(`^#+ ${heading.replace(/[()]/g, '\\$&')}$`, 'm'));
    }
    for (const html of [...Object.values(whole), ...Object.values(TASKS).map((t) => renderToStaticMarkup(h('div', null, t.ros2)))]) for (const [, path] of html.matchAll(/<a href="https:\/\/github\.com\/[^"]*\/(?:blob|tree)\/[^/]+\/([^"#]+)/g)) { seen.add(path); expect(existsSync(join(REPO, path)), path).toBe(true); }
    expect(seen.size).toBeGreaterThan(30);
  });

  it('every claim is used by a page', () => {
    const used = [...Object.values(whole), ...Object.values(TASKS).map((t) => renderToStaticMarkup(h('div', null, t.ros2)))].join('');
    for (const id of Object.keys(EVIDENCE)) expect(used, id).toContain(`data-testid="claim-${id}"`);
  });
});

const round = (v: number, places = 1) => Number(v.toFixed(places));
describe('V9 Learn: the numbers on the pages are those of the recordings', () => {
  it('1: the wheels counted a fifth too much in 40 recorded drives, and not any more', () => {
    const [before, after] = Wheels.TURN_FILES.map((f) => json(join(REPO, f)));
    expect(Wheels.TURNS).toEqual({ before: before.pooled_turn_scale, after: after.pooled_turn_scale, runs: before.runs });
    const off = [...text(join(REPO, 'docs/v2/FIDELITY_v1.md')).matchAll(/ tour \| 120\.\d m, [\d.]+ rad \| ([\d.]+) m/g)].map((m) => round(Number(m[1])));
    expect(off).toEqual([...Wheels.TOUR]);
  });

  it('2: COCO’s laser is the one in its URDF, and the room is the model’s', () => {
    const urdf = text(join(REPO, 'gazebo_models/urdf/coco_robo2.xacro')), sensor = urdf.slice(urdf.indexOf('type="gpu_lidar"')), get = (re: RegExp) => Number(re.exec(sensor)![1]);
    expect(Laser.LIDAR).toEqual({ beams: get(/<samples>(\d+)/), degrees: Math.round((2 * get(/<max_angle>([\d.]+)/) * 180) / Math.PI), metres: get(/<max>([\d.]+)<\/max>/), hertz: get(/<update_rate>(\d+)/) });
    const py = text(join(LAB_WEB, 'src/lesson/model.py'));
    expect(JSON.parse(`[${/^FURNITURE = \(([\s\S]*?)\)$/m.exec(py)![1].replace(/\(/g, '[').replace(/\)/g, ']').replace(/,\s*$/, '')}]`)).toEqual(Laser.FURNITURE);
  });

  it('3: 120 metres in 7 minutes, 21.6 metres off with the wheels and 0.8 with the scans', async () => {
    const j = data('mapping'), d = await Mapping.readDrive(j), at = await numbers(j.truth.place);
    let metres = 0;
    for (let i = 1; i < d.scans; i++) metres += Math.hypot(at[2 * i] - at[2 * i - 2], at[2 * i + 1] - at[2 * i - 1]);
    expect(Mapping.DRIVE).toEqual({ metres: Math.round(metres / 10) * 10, minutes: Math.round(d.time[d.scans - 1] / 60), wheels: round(d.wheels.wrong[d.scans - 1]), matched: round(d.matched.wrong[d.scans - 1]) });
    const grid = text(join(REPO, 'coco_lab/coco_lab/occgrid.py')), of = (name: string) => Number(new RegExp(`${name}: float = (-?[\\d.]+)`).exec(grid)![1]);
    expect(Mapping.SURE).toEqual({ ends: of('l_occ'), passes: of('l_free'), most: of('l_max') });
  });

  it('4: carried off after 40 seconds: its own guesses stay lost, a few random ones find it again', async () => {
    const j = data('where'), a = await Where.readAway(j), t = a.time, off = (r: 'own' | 'random') => a.runs[r].off, last = a.scans - 1, { AWAY } = Where;
    expect([j.at, a.runs.random.guesses!.n, round(off('own')[last]), round(off('random')[last])]).toEqual([AWAY.at, AWAY.guesses, AWAY.own, AWAY.random]);
    // found again, by Lab 2's own rule: within half a metre and 0.3 radians, and it stays so (docs/data/lab2/sketch_rates.json)
    const turned = (i: number) => { const d = a.runs.random.heading[i] - a.truth.heading[i]; return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); };
    const found = Array.from({ length: a.scans }, (_, i) => i).find((i) => i >= a.carried && off('random').slice(i).every((v, k) => v < 0.5 && turned(i + k) < 0.3))!;
    expect(Math.round(t[found] - j.at)).toBe(AWAY.again);
    expect(round(Math.max(...off('own').slice(a.carried, a.carried + 3)))).toBeCloseTo(AWAY.metres, 0);
  });

  it('6: two soft edges on one trip, the exercise’s limits, and an edge that keeps to them', async () => {
    const j = data('walls'), { TWO, LIMITS } = Walls, e = course.exercises[Walls.EXERCISE], trip = (s: number, w: number, k = 0) => j.runs[s][w][k] as [number, number, number, number];
    expect([j.steep[3], j.weight[0], j.weight[5]]).toEqual([TWO.steep, 0, TWO.weight]);
    expect([trip(3, 0), trip(3, 5)].map(([metres, closest]) => ({ metres: round(metres), cm: Math.round(100 * closest) }))).toEqual([TWO.bare, TWO.soft]);
    expect(e.checks!.map((c) => c.value).filter((v) => v !== undefined).sort()).toEqual([LIMITS.distance, LIMITS.longer].sort());
    const sum = (s: number, w: number) => [0, 1, 2].reduce((n, k) => n + trip(s, w, k)[2], 0), base = j.runs.map((_: unknown, s: number) => sum(s, 0));
    const fits = j.steep.flatMap((_: number, s: number) => j.weight.map((_w: number, w: number) => sum(s, w) >= LIMITS.distance * base[s] && [0, 1, 2].every((k) => trip(s, w, k)[0] <= LIMITS.longer * trip(s, 0, k)[0])));
    expect([fits.some(Boolean), fits.every(Boolean)]).toEqual([true, false]);
    const hung = text(join(REPO, 'docs/agents/C2-NAV.48_RESULTS.md')) + text(join(REPO, 'docs/agents/C2-NAV.49_RESULTS.md'));
    for (const v of ['0.2060', '0.25', String(Walls.STUCK.seconds), '0.2894', '12/12']) expect(hung, v).toContain(v);
  });

  it('7: how far ahead COCO may aim, and who got round the wall in Gazebo', () => {
    const { AHEAD, ROUND } = Follow, runs = data('follow').aims as { ahead: number; arrived: boolean }[];
    expect(runs.map((r) => r.arrived)).toEqual(runs.map((r) => r.ahead <= AHEAD.works));
    expect([runs.some((r) => r.ahead === AHEAD.works), Math.min(...runs.filter((r) => !r.arrived).map((r) => r.ahead)), runs.some((r) => r.ahead === AHEAD.first), runs.some((r) => r.ahead === AHEAD.long)]).toEqual([true, AHEAD.stuck, true, true]);
    const of = (by: string) => (data('follow').drives as { by: string; arrived: boolean }[]).filter((d) => d.by === by);
    expect(ROUND).toEqual({ ...Object.fromEntries(['RPP', 'MPPI', 'DWB'].map((by) => [by, of(by).filter((d) => d.arrived).length])), of: of('RPP').length });
  });

  it('8: a repair can cost more than starting again: the recorded squares, and 200 random worlds', async () => {
    const j = data('blocked'), b = await Blocked.readBlock(j), { BLOCK } = Blocked, sorted = [...j.worlds].sort((x: number, y: number) => x - y);
    expect(BLOCK).toEqual({ again: b.again.seen.length, repair: b.repair.seen.length, cost: j.cost, first: j.first, known: j.known, less: sorted.filter((v: number) => v < 1).length, worlds: sorted.length, half: round((sorted[99] + sorted[100]) / 2, 2) });
    expect(new Set(b.again.seen).size).toBe(b.again.seen.length);
    const py = text(join(LAB_WEB, 'src/lesson/model.py'));
    expect(py).toMatch(/^SHELVES = /m);
  });

  it('7: whoever does what the page says gets the weight to the line, from every setting', () => {
    // a weight of 1 kg with a drag of 0.8, in steps of a thousandth of a second: a second way to work out what model.py does
    const run = (kp: number, ki: number, kd: number) => {
      let x = 0, v = 0, sum = 0, over = 0, settled: number | null = null;
      for (let i = 0; i <= 6000; i++) {
        if (Math.abs(x - 1) > .02) settled = null; else settled ??= i / 1000;
        over = Math.max(over, x - 1);
        const a = kp * (1 - x) + ki * sum - kd * v - .8 * v; sum += (1 - x) / 1000; v += a / 1000; x += v / 1000;
      }
      return { over: Math.round(100 * over), settled, end: x };
    };
    const to = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(10 * v) / 10));
    // each word is something to do, one step of a slider or several; nothing it asks for may be impossible (a slider at its end), and it asks for one thing
    const lost: (number | string)[][] = [], end = new Map<string, boolean>();
    for (const step of [.1, .3]) for (const kp0 of [.2, .4, 1, 3, 6, 8]) for (const ki0 of [0, .3, .4, 1, 2]) for (const kd0 of [0, .1, 1, 3, 5]) {
      let [kp, ki, kd] = [kp0, ki0, kd0], says = '', way: string[] = [], there = false;
      for (let k = 0; k < 160 && !there; k++) {
        const key = [step, kp, ki, kd].join(); if (end.has(key)) { there = end.get(key)!; break; }
        way.push(key);
        const r = run(kp, ki, kd); says = Follow.advice({ kp, ki, kd }, r); there = /^It stops on the line/.test(says);
        const was = [kp, ki, kd].join();
        if (/Add up less\.$/.test(says)) ki = to(ki - step, 0, 2); else if (/Brake more\.$/.test(says)) kd = to(kd + step, 0, 5); else if (/Push less\.$/.test(says)) kp = to(kp - step, .2, 8); else if (/Brake less\.$/.test(says)) kd = to(kd - step, 0, 5); else if (/Push harder\.$/.test(says)) kp = to(kp + step, .2, 8);
        if (!there && [kp, ki, kd].join() === was) break;
      }
      way.forEach((w) => end.set(w, there));
      if (!there) lost.push([step, kp0, ki0, kd0, says]);
    }
    expect(lost).toEqual([]);
  });

  it('9: how long COCO and the forklift touch, and how soon STOP is on', async () => {
    const meet = await Moving.readMeetings(data('meet')), m = meet, of = (rule: string) => m.runs.find((r) => r.scene === 'head on' && r.rule === rule)!;
    expect(Object.fromEntries(['nobody', 'forklift', 'both'].map((r) => [r, round(of(r).touched.at(-1)! / 10)]))).toEqual(Moving.MET);
    // v8.0.1: "neither gets through" stood beside a drive in which COCO got through
    for (const place of ['head on', 'crossing'] as const) for (const rule of ['nobody', 'forklift'] as const) {
      const r = meet.runs.find((x) => x.scene === place && x.rule === rule)!, says = Moving.verdict(rule, place);
      expect([place, rule, /neither gets through/.test(says)]).toEqual([place, rule, !r.arrived]);
      if (r.arrived) expect([says.endsWith('they touch.'), r.touched.at(-1)! > 0]).toEqual([true, true]);
      expect([place, rule, /does not stop/.test(says)]).toEqual([place, rule, rule === 'forklift' && !r.state.some((k) => k & 2)]);
    }
    // and what happens on the right, where both may give way
    for (const place of ['head on', 'crossing'] as const) {
      const r = meet.runs.find((x) => x.scene === place && x.rule === 'both')!, says = Moving.together(place);
      expect([place, r.arrived, r.touched.at(-1)]).toEqual([place, true, 0]);
      expect([place, /the forklift stops/.test(says), /way round/.test(says), /COCO stops/.test(says)]).toEqual([place, r.state.some((k) => k & 2), r.plans > 0, r.state.some((k) => k & 4)]);
    }
    expect([of('nobody').arrived, of('forklift').arrived, of('both').arrived]).toEqual([true, false, true]);
    expect(course.exercises[Moving.EXERCISE].checks).toMatchObject([{ kind: 'tick_within', window: Moving.WITHIN }]);   // tools/test_lesson_model.py holds the moment itself
    const live = JSON.stringify([json(join(REPO, 'docs/v9/data/live/live_drive.json')), json(join(REPO, 'docs/v9/data/live/live_side.json')), json(join(REPO, 'docs/v9/data/live/live_upright.json'))]);
    const ms = [...live.matchAll(/"stop_on_after_ms":(\d+)/g)].map((x) => Number(x[1])), rolled = [...live.matchAll(/"(?:then_)?rolled_m":([\d.]+)/g)].map((x) => Math.round(100 * Number(x[1])));
    if (ms.length) expect([Math.min(...ms), Math.max(...ms)]).toEqual([...Moving.STOPS.ms]);
    if (rolled.length) expect([Math.min(...rolled), Math.max(...rolled)]).toEqual([...Moving.STOPS.cm]);
  });

  it('10: 14 of 16 searches in Gazebo ended with the thing at home', () => {
    const { rows } = json(join(REPO, 'docs/data/lab4/results.json')) as { rows: Record<string, unknown>[] };
    const valid = rows.filter((r) => !r.void);
    expect(Bays.RUNS).toEqual({ all: valid.length, complete: valid.filter((r) => r.outcome === 'COMPLETE').length });
    for (const l of Bays.LEVELS) { const best = Math.min(...Object.values(l.costs)); expect(l.costs[l.optimal]).toBe(best); }
  });

  it('11: the window of 5.5 millimetres, and the tests of camera, arm and whole fetches', () => {
    const robot = text(join(REPO, 'coco_config/coco_config/robot.py')), of = (name: string) => Number(new RegExp(`^${name} = ([\\d.]+)`, 'm').exec(robot)![1]);
    expect(Grasp.WINDOW).toEqual({ near: 1000 * round(of('GRASP_SELF_COLLISION_X') + of('SELF_COLLISION_MARGIN'), 4), far: 1000 * of('GRASP_REACH_X_MAX') });
    const csv = (name: string) => { const [head, ...lines] = text(join(REPO, 'docs/data', name)).trim().split(/\r?\n/), names = head.split(','); return lines.map((l) => Object.fromEntries(l.split(',').map((v, i) => [names[i], v]))); };
    const off = csv('c2m4_benchmark.csv').map((r) => 1000 * Number(r.err_horizontal)).sort((a, b) => a - b), picks = csv('c2m4_grasp.csv');
    expect(Grasp.TESTS).toEqual({ places: off.length, usually: round((off[29] + off[30]) / 2), worst: round(off[59]), picks: picks.filter((r) => r.lift_verified === 'True').length, fetches: 12 });
    expect(picks.length).toBe(Grasp.TESTS.picks);
    expect(text(join(REPO, 'gazebo_models/config/nav2_params.yaml'))).toMatch(new RegExp(`xy_goal_tolerance: ${Grasp.ARRIVED / 1000}\\b`));
  });

  it('12: two and four robots in an aisle, alone and together, and the thirty jobs of the benchmark', async () => {
    const a = await Fleet.readAisle(data('aisle')), of = (robots: number, plan: string) => a.runs.find((r) => r.robots === robots && r.plan === plan)!, { PASSED } = Fleet;
    for (const n of [2, 4] as const) { expect([of(n, 'independent').status, of(n, 'independent').stuck, of(n, 'prioritised').status, of(n, 'cbs').status]).toEqual(['deadlock', n, 'succeeded', 'succeeded']); expect(Math.round((of(n, 'cbs').n - 1) * a.step[n])).toBeCloseTo(n === 2 ? PASSED.two : PASSED.four, -1); }
    const { summary } = json(generated('answers/fleet-deadlocks/answer.json')) as { summary: { groups: { algorithm: string; n: number; status: Record<string, number> }[] } }, group = (id: string) => summary.groups.find((g) => g.algorithm === id)!;
    expect([group('independent').status.deadlock, group('independent').n, group('cbs').status]).toEqual([PASSED.stuck, PASSED.jobs, { succeeded: PASSED.jobs }]);
  });

  it('13: the drive that got stuck twelve seconds before its log said so, run 15, and the four recordings', async () => {
    const s = await Detective.readStuck(data('stuck')), { DRIVE, RUN15 } = Detective;
    expect(DRIVE).toEqual({ corner: s.corner / 10, stuck: s.stuck / 10, message: s.n / 10, tried: s.tried.free, farther: s.tried.free - s.tried.nearer, square: 3 });
    const { timeline, checks } = course.exercises[Detective.EXERCISE];
    expect(checks).toMatchObject([{ kind: 'tick_within', window: Detective.WITHIN }]);
    expect([s.n, timeline!.status]).toEqual([timeline!.ticks, 'failed_to_make_progress']);
    timeline!.series.forEach(([, x, y], i) => { if (Math.abs(s.rows[6 * i] - x) > 0.005 || Math.abs(s.rows[6 * i + 1] - y) > 0.005) throw new Error(`tick ${i + 1}: another place than the course's`); });
    const results = text(join(REPO, 'docs/RESULTS.md')), run15 = results.slice(results.indexOf('#### The one failure: run 15'));
    expect(run15).toContain(`**${RUN15.off} m**`);
    expect(results).toContain(`**${RUN15.fetched}/${RUN15.of} complete.**`);
    const c = await Detective.readCases(data('cases')), levels = json(generated('play/levels.json')).challenges['case-file-detective'].levels as { id: string; moment: { tick: number } }[];
    expect(c.cases.map((x) => [x.id, x.moment])).toEqual(levels.map((l) => [l.id, l.moment.tick]));
    // the dots lie on the walls as long as COCO is right, and leave them at the moment
    const near = (d: readonly number[]) => Math.min(...STANDING.map(([x, y, w, hh]) => Math.hypot(Math.max(x - d[0], 0, d[0] - x - w), Math.max(y - d[1], 0, d[1] - y - hh))));
    for (const x of c.cases) { const k = x.at.indexOf(x.moment), off = (i: number) => { const d = Detective.dotsOf(x, i, c.lidar).map(near); return d.filter((v) => v > 0.3).length / d.length; }; expect([off(k - 1) < 0.12, off(k + 1) > 0.25], x.id).toEqual([true, true]); }
  });

  it('14: one scan, and what came after it within 74 milliseconds', () => {
    const { ONE, TALK, STATIONS, WHEELS, DOTS, seen } = Talk, [x, y, a] = (ONE as unknown as { truth: [number, number, number] }).truth;
    expect(STATIONS.map((s) => s.ms)).toEqual([...STATIONS.map((s) => s.ms)].sort((p, q) => p - q));
    expect([TALK.ms, TALK.driven, TALK.off]).toEqual([STATIONS.at(-1)!.ms, ONE.driven, round(Math.hypot(WHEELS[0] - ONE.amcl.x, WHEELS[1] - ONE.amcl.y))]);
    expect(new Set(ONE.commands.map((c) => `${c.v} ${c.w}`)).size).toBe(1);
    expect(Math.round((Math.abs(ONE.amcl.yaw - a) * 180) / Math.PI)).toBe(TALK.turned);
    expect(Math.hypot(ONE.amcl.x - x, ONE.amcl.y - y)).toBeLessThan(0.2);
    expect(DOTS.every(({ at: [u, v] }) => Math.hypot(u, v) > TALK.circle)).toBe(true);
    // by its wheels alone COCO seemed to have come through a wall
    const through = ONE.trail.wheels.some(([u, v]) => STANDING.some(([l, b, w, hh]) => u > l && u < l + w && v > b && v < b + hh));
    expect([through, ONE.trail.map.some(([u, v]) => STANDING.some(([l, b, w, hh]) => u > l && u < l + w && v > b && v < b + hh))]).toEqual([true, false]);
    expect(seen([1, 2, Math.PI / 2], [1, 0]).map((v) => round(v, 6))).toEqual([1, 3]);
    expect(text(join(REPO, 'gazebo_models/config/nav2_params.yaml'))).toMatch(/PolygonStop:[\s\S]{0,900}?radius: 0\.25/);
  });
});

describe('V9 Learn: experiments in Research', () => {
  it('the links are the ones Research makes itself, and both chapters have theirs', () => {
    for (const id of Object.keys(EXPERIMENTS) as (keyof typeof EXPERIMENTS)[]) expect(experimentHref(id, '/')).toBe(experimentLink(EXPERIMENTS[id], '/'));
    for (const [chapter, id] of [['astar-vs-dijkstra', 'planners'], ['what-controllers-optimise', 'late']] as const) expect(whole[chapter]).toContain(experimentHref(id).replaceAll('&', '&amp;'));
  });
});

describe('V9 Learn: the pages to write code on', () => {
  it('each has the course’s tests in words, and a drawing that fits its exercise', () => {
    for (const [id, t] of Object.entries(TASKS)) {
      const e = course.exercises[t.exercise];
      expect(Object.keys(t.tests).sort(), id).toEqual([...new Set(e.checks!.map((c) => c.kind))].sort());
      for (const kind of Object.keys(t.tests)) expect(MEASURED[kind], kind).toBeTypeOf('function');
      expect(['floor', 'drive'].includes(t.drawing), id).toBe(Boolean(e.public_scenarios));
      if (t.trip !== undefined) expect(e.public_scenarios![t.trip]).toBeDefined();
      // the file as it stands says what is to be done, and COCO's own answer is there to be looked at
      expect([e.starter_code!.length > 100, e.solution_code!.length > 100, e.starter_code === e.solution_code]).toEqual([true, true, id === 'export-a-node']);
    }
  });

  it('what a test measured is told in words', () => {
    const r = (o: Record<string, unknown>) => ({ check: 'x', label: '', which: 'public', scenario: null, target: 1, message: '', passed: true, measured: 1, ...o }) as never;
    expect(MEASURED.ratio_max([r({ measured: 1 }), r({ measured: 1.12, passed: false })])).toBe('12% more at worst');
    expect(MEASURED.ratio_max([r({ measured: null, passed: false })])).toBe('not on every trip');
    expect(MEASURED.sum_ratio_max([r({ measured: 0.18 }), r({ measured: 0.25 })])).toBe('25%');
    expect(MEASURED.function_cases([r({ measured: '20/25', passed: false }), r({ measured: '60/60' })])).toBe('80 of 85');
    expect(MEASURED.zone_avoid([r({ measured: 3, passed: false }), r({ measured: 0 })])).toBe('3 squares inside');
    expect(MEASURED.metric_min([r({ measured: -0.04, passed: false }), r({ measured: 0.1 })])).toBe('4 cm into one');
    expect(firstWrong([r({}), r({ check: 'function_cases', passed: false, message: '3 of 25 cases differ; first: f(0.3) returned 0, expected 113' })])).toBe('f(0.3) returned 0, expected 113');
  });

  it('the drawings ask for what the exercises ask for', () => {
    expect(CASES.costs.length).toBe(71);
    expect(CASES.sure.at(-1)![1]).toHaveLength(25);
    const [guesses, weights] = CASES.copies[0] as unknown as [number[][], number[]];
    expect([guesses.length, weights.length, round(weights.reduce((a, b) => a + b, 0), 9)]).toEqual([60, 60, 1]);
    expect(counted(guesses)).toEqual(Array(60).fill(1));
    expect([counted('no'), counted([[99, 0, 0]])]).toEqual([null, null]);
  });
});
