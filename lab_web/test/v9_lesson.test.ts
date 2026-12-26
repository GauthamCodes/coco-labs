// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: the lesson "A* against Dijkstra", drawn to HTML as a reader gets it. What could go wrong without anyone noticing:
 * an old link that lands nowhere, an answer that shows before the race, an exercise that is no longer the course's, a
 * number the recording does not have, a claim whose evidence has moved, and a picture that shows other searches than
 * COCO's model makes.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadPyodide, type PyodideAPI } from 'pyodide';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { boundedGunzip } from '../src/bundle/gzip';
import type { DecodedBundle } from '../src/bundle/model';
import { STEPS, type Course, type Grade, type Step } from '../src/course/types';
import { byCost, COSTS, decodeRace, END, WORDS, type Race } from '../src/design/search_race';
import { heatRgb } from '../src/design/turbo';
import { parseGrade } from '../src/course/grader';
import AstarLesson from '../src/lesson/AstarLesson';
import { advice, limits, stepOf, total, unpack, verdict, type Packed, type Runs, type Trip } from '../src/lesson/bench';
import { chapterOf, CHAPTERS, numberOf, partAsked as asked } from '../src/lesson/chapters';
import { EVIDENCE as ALL } from '../src/lesson/claims';
import { ANSWER, BETTER, EXERCISE, GUESS, LESSON, LIMIT, OPTIONS, RACE, RUNS, SQUARES, TRIPS, WEIGHT } from '../src/lesson/content';
import packed from '../src/lesson/runs.json';
import worlds from '../src/workbench/meta.json';
import { LAB_WEB, loadDir, REPO } from './helpers';

vi.stubGlobal('window', { location: { search: '', hash: '', href: 'https://x/' } });   // a reader who came without a link of their own
const generated = (path: string) => join(LAB_WEB, 'public/generated', path);
const json = (path: string) => JSON.parse(readFileSync(path, 'utf-8'));
const course = json(generated('course.json')) as Course;
const chapter = course.modules.find((m) => m.lessons.some((l) => l.id === LESSON))!, lesson = chapter.lessons.find((l) => l.id === LESSON)!;
const book = chapterOf(LESSON)!, PARTS = book.parts, partAsked = (search: string, hash: string) => asked(book, search, hash);
const graded = (text: string) => parseGrade(text, EXERCISE), request = (w: number) => ({ op: 'grade', exercise: EXERCISE, answer: { params: { heuristic_weight: w } } });
const page = (at: string | null) => renderToStaticMarkup(h(AstarLesson, { at }));
/** What is read on the page, without the tags. */
const words = (html: string) => html.replace(/<\/(p|h\d|dt|dd|li|figcaption|button)>/g, ' ').replace(/<[^>]*>/g, '').replace(/&#x27;/g, '’').replace(/&amp;/g, '&').replace(/[\s\u00a0]+/g, ' ');
const whole = page('watch'), said = words(whole);

let race: Race, runs: Runs, bundle: Record<'astar' | 'dijkstra', DecodedBundle>;
beforeAll(async () => {
  const meta = json(generated('v9/search_race.json'));
  race = decodeRace(meta, await boundedGunzip(new Uint8Array(readFileSync(generated('v9/search_race.bin.gz'))), 6 * meta.width * meta.height));
  runs = await unpack(packed as unknown as Packed);
  bundle = { astar: await loadDir(generated('bundles/lab1c_astar')), dijkstra: await loadDir(generated('bundles/lab1c_dijkstra')) };
});

describe('V9 lesson: old links and what is open', () => {
  const lands: Record<Step, string> = { predict: 'question', observe: 'watch', explain: 'why', try: 'bolder', check: 'bolder', ros2: 'ros2' };

  it.each(STEPS)('&step=%s lands on its part of the page', (step) => {
    const at = partAsked(`?view=learn&lesson=${LESSON}&step=${step}`, '');
    expect(at).toBe(lands[step]);
    expect(page(at)).toContain(`id="${at}"`);
  });

  it('a link to the question leaves the rest closed until it is answered; a link to any other part opens the page', () => {
    const parts = (html: string) => PARTS.filter((p) => html.includes(`<section id="${p.id}"`)).length;
    for (const at of [null, 'question'] as const) expect([parts(page(at)), page(at).includes('skip the question')]).toEqual([1, true]);
    for (const { id } of PARTS.slice(1)) expect([parts(page(id)), page(id).includes('skip the question')]).toEqual([PARTS.length, false]);
  });

  it('the contents name every part by its own heading, and #part wins over an old step', () => {
    for (const { id, title } of PARTS.slice(1)) expect(whole).toMatch(new RegExp(`id="lesson-${id}"[^>]*>${title.replace('*', '\\*')}</h2>`));
    expect(partAsked('?step=try', '#why')).toBe('why');
    expect([partAsked('', ''), partAsked('?step=nonsense', '#nonsense')]).toEqual([null, null]);
  });

  it('there is one column and no margin beside it, and every part has a heading that a link can lead to', () => {
    expect(whole).not.toContain('lesson-margin');
    for (const p of PARTS) expect(whole, p.id).toMatch(new RegExp(`<section id="${p.id}"[^>]* aria-labelledby="lesson-${p.id}"`));
  });

  it('the answer is not given away before both searches have been watched', () => {
    for (const { why } of OPTIONS) expect(said).not.toContain(why);
    expect(said).not.toMatch(/right answer|Two different paths|same cost/);
    expect(said).toContain('The white path appears when a search reaches the goal.');
  });
});

describe('V9 lesson: it is the course’s lesson', () => {
  it('the question has the course’s answer and its four options in the course’s order, each with something to say to whoever chose it', () => {
    const { answer, options } = course.exercises[lesson.predict];
    expect(ANSWER).toBe(answer);
    const kind = (says: string) => ['A*', 'Dijkstra', 'Neither', 'It depends on the map'].find((start) => says.startsWith(start));
    expect(OPTIONS.map((o) => kind(o.says))).toEqual(options!.map(kind));
    for (const o of OPTIONS) expect(o.why.length).toBeGreaterThan(40);
  });

  it('the exercise is the course’s: its trips, its slider and its limits, in words', () => {
    const e = course.exercises[lesson.try] as Course['exercises'][string] & { scenarios: { hidden: number } };
    expect([EXERCISE, e.world]).toEqual([e.id, 'coco_depot_v1']);
    expect(TRIPS).toEqual(e.public_scenarios);
    const { min, max, step, default: first } = e.params!.heuristic_weight;
    expect(WEIGHT).toEqual({ min, max, step, first });
    expect(e.checks!.map((c) => [c.kind, c.metric, c.vs, c.value])).toEqual([['success_all', undefined, undefined, undefined], ['ratio_max', 'path_length_m', 'astar', LIMIT.longer], ['sum_ratio_max', 'expansions', 'astar', LIMIT.squares]]);
    expect(LIMIT).toEqual({ longer: 1.1, squares: 0.5 });
    expect(said).toMatch(/\bthree trips\b.*\bat most half the squares plain A\* checks, with no path more than 10% longer\b.*\bfour more trips that you can’t see\b/);
    expect([TRIPS.length, e.scenarios.hidden]).toEqual([3, 4]);
  });

  it('its number is in the margin, what its module lets you write is at the end, and then comes the next chapter', () => {
    expect(said).toContain(`Chapter ${numberOf(LESSON)} of ${CHAPTERS.length}`);
    for (const { id } of chapter.lessons.filter((l) => l.id !== LESSON)) expect(whole).toMatch(new RegExp(`href="[^"]*\\?view=learn&amp;lesson=${id}" data-testid="write-${id}"`));
    expect(whole).toMatch(new RegExp(`data-testid="next" href="[^"]*\\?view=learn&amp;lesson=${CHAPTERS[numberOf(LESSON)].id}"`));
  });
});

describe('V9 lesson: the numbers are the recording’s', () => {
  const straight = ([a, b]: readonly number[], [c, d]: readonly number[]) => Math.hypot(a - c, b - d);
  const EXPAND = 1;

  it('squares checked, both costs, the start, the goal, and how long each search took', () => {
    const { astar, dijkstra, start, goal } = race, { seconds, ...recorded } = RACE;
    expect(recorded).toEqual({ astar: astar.checked, dijkstra: dijkstra.checked, cost: Number(astar.path_cost.toFixed(2)), start, goal });
    expect(END).toEqual({ astar: RACE.astar, dijkstra: RACE.dijkstra, cost: RACE.cost.toFixed(2) });
    expect(astar.path_cost).toBe(dijkstra.path_cost);
    const { runs: real } = json(join(REPO, 'docs/data/lab1c/runs.json')) as { runs: { metrics: { planned: { plan_wall_s: number; summary: { expansions: number } } } }[] };
    expect(real.slice(0, 2).map(({ metrics: { planned } }) => [planned.summary.expansions, Number(planned.plan_wall_s.toFixed(2))])).toEqual([[RACE.astar, seconds[0]], [RACE.dijkstra, seconds[1]]]);
    expect(said).toContain('Here A* took 0.15 seconds and Dijkstra 0.47.');
    expect(readFileSync(join(REPO, RUNS.split(' > ')[0]), 'utf-8')).toMatch(/\| FollowPath result \| \*\*SUCCEEDED\*\* \| \*\*SUCCEEDED\*\* \|/);
  });

  it('COCO’s computer plans again once a second: its Nav2 settings name the behaviour tree that does', () => {
    expect(readFileSync(join(REPO, 'gazebo_models/config/nav2_params.yaml'), 'utf-8')).toMatch(/^\s*default_nav_to_pose_bt_xml: .*navigate_to_pose_w_replanning_and_recovery\.xml/m);
    expect(said).toContain('normally plans again every second while it drives');
  });

  it('two paths that cost the same are not the same path, and the page never says they are', () => {
    expect(race.astar.path).not.toEqual(race.dijkstra.path);
    for (const text of [said, ...OPTIONS.map((o) => o.why)]) expect(text).not.toMatch(/\bsame (path|route|way)\b/i);
  });

  it('the words "start" and "goal" stand on open floor that A* never checks, at every size the maps are drawn', () => {
    // 14 px words, at most 32 px wide, ending at their square; from the narrowest phone to a wide screen, in pixels per square
    for (const scale of [0.5, 0.6, 0.7, 0.8, 1, 1.3]) for (const [[row, end], up, down] of [[WORDS.start, 6, 6], [WORDS.goal, 15, 0]] as const) {
      for (let r = Math.floor(row - up / scale); r < row + down / scale; r++) for (let c = Math.floor(end - 32 / scale); c < end; c++) {
        const i = r * race.width + c;
        if (race.occupancy[i] || race.astar.order[i]) throw new Error(`at ${scale}: row ${r}, column ${c} is not free`);
      }
    }
  });

  it('the two squares in the drawing: one on the path, one that A* never checked and Dijkstra did, each with its recorded cost and its straight line', () => {
    const { kind, row, col, g } = bundle.dijkstra.trace.events, [on, off] = SQUARES;
    for (const { at, ...drawn } of SQUARES) {
      const k = kind.findIndex((v, i) => v === EXPAND && row[i] === at[0] && col[i] === at[1]);
      expect(drawn).toEqual({ g: Number(g[k].toFixed(1)), h: Number(straight(at, race.goal).toFixed(1)) });
    }
    const at = ([r, c]: readonly number[]) => r * race.width + c;
    expect(race.astar.path).toContainEqual([...on.at]);
    expect([race.astar.order[at(off.at)], race.dijkstra.order[at(off.at)] > 0]).toEqual([0, true]);
    // two metres from the start, away from the goal, and more than the whole path even if the rest were a straight line
    expect(straight(off.at, race.start) * race.resolution).toBeCloseTo(2, 9);
    expect(Math.sign(off.at[0] - race.start[0])).toBe(-Math.sign(race.goal[0] - race.start[0]));
    expect(off.g + off.h).toBeGreaterThan(race.astar.path_cost);
    expect(said).toContain('two metres from the start in the wrong direction. Any path through it costs at least 207.6, and the whole path to the goal costs 160.');
  });

  it('the colour of a square is what the recorded Dijkstra says it cost to get there, on a scale that ends with the path’s own cost', () => {
    const { kind, g, row, col } = bundle.dijkstra.trace.events, turns = Array.from(kind, (k, i) => (k === EXPAND ? i : -1)).filter((i) => i >= 0), colour = byCost(race), n = race.costs.length;
    expect(turns.length).toBe(race.dijkstra.checked);
    race.costs.forEach((c, k) => expect(c).toBeCloseTo(g[turns[Math.ceil(((k + 1) * turns.length) / n) - 1]], 1));
    expect(race.costs.every((c, k) => !k || c >= race.costs[k - 1])).toBe(true);
    // a square has the colour of a cost no more than one of those steps away from its own; near the start that is blue, near the goal red
    const last = race.costs[n - 1], step = Math.max(...race.costs.map((c, k) => c - (race.costs[k - 1] ?? 0)));
    expect(step).toBeLessThan(8);
    for (let t = 0; t < turns.length; t += 97) {
      const i = turns[t], cost = race.costs[Math.ceil(((t + 1) * n) / turns.length) - 1], [red, , blue] = colour(row[i] * race.width + col[i]);
      expect(colour(row[i] * race.width + col[i])).toEqual(heatRgb(cost / last));
      expect(Math.abs(cost - g[i])).toBeLessThanOrEqual(step + 0.05);
      if (g[i] < 10) expect(blue).toBeGreaterThan(red);
      if (g[i] > 150) expect(red).toBeGreaterThan(blue);
    }
    expect([COSTS[0], COSTS.at(-1)]).toEqual([0, Math.floor(race.dijkstra.path_cost)]);
    expect(Math.round(last)).toBe(COSTS.at(-1));
  });

  it('the better guess of the next lesson checks fewer squares on this trip, for a path that costs the same', () => {
    expect([runs.better.squares, runs.better.cost]).toEqual([BETTER, race.astar.path_cost]);
    expect(said).toContain('checks 6,118 squares on the trip above instead of 7,100, for a path that costs the same.');
  });
});

describe('V9 lesson: every claim keeps its evidence', () => {
  const file = (ref: string) => ref.split('::')[0], ids = [...lesson.explain.claims!, ...lesson.ros2.claims], claim = (id: string) => chapter.claims.find((c) => c.id === id)!, EVIDENCE = Object.fromEntries(ids.map((id) => [id, ALL[id as keyof typeof ALL]]));

  it('the claims are the ones this lesson had, with the course’s labels, each one linked to a file the course names for it', () => {
    for (const [id, { label, at }] of Object.entries(EVIDENCE)) {
      expect(label).toBe(claim(id).label);
      expect(claim(id).resolved.map(file)).toContain(at);
      expect(whole).toMatch(new RegExp(`<a href="https://github\\.com/[^"]*"[^>]*data-testid="claim-${id}"`));
    }
  });

  it('every file the course names for them is one link away, and it is there', () => {
    const linked = [...Object.values(EVIDENCE).map((e) => e.at as string), GUESS, RUNS];
    for (const ref of ids.flatMap((id) => claim(id).resolved.map(file))) expect(linked).toContain(ref);
    for (const ref of linked) expect(existsSync(join(REPO, ref.split(' > ')[0])), ref).toBe(true);
    const links = [...whole.matchAll(/<a href="https:\/\/github\.com\/[^"]*\/(?:blob|tree)\/[^/]+\/([^"#]+)/g)].map(([, path]) => path);
    expect(new Set(links)).toEqual(new Set(linked.map((ref) => ref.split(' > ')[0])));
    for (const heading of linked.filter((ref) => ref.startsWith('docs/RESULTS.md')).map((ref) => ref.split(' > ')[1])) expect(readFileSync(join(REPO, 'docs/RESULTS.md'), 'utf-8')).toMatch(new RegExp(`^#+ ${heading.replace(/[()]/g, '\\$&')}$`, 'm'));
  });

  it('"1,000 random maps" is what the tests run', () => {
    expect(readFileSync(join(REPO, 'coco_lab/test/lab_maps.py'), 'utf-8')).toMatch(/^MAPS_PER_PROPERTY = 1000$/m);
    expect(said).toContain('We test this on 1,000 random maps');
  });

  it('Nav2: 50 of 50, 36 of 36, and the other 14 a square or two short, counted in the measured data', () => {
    interface Pair { goal_cell: number[]; lab: Record<string, { E: number }>; smac_raw: { E: number; end_cell: number[] } }
    const { pairs } = json(join(REPO, EVIDENCE['smac-agrees'].at)) as { pairs: Pair[] };
    const equal = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * b, optimum = (p: Pair) => p.lab.C1_dijkstra.E;
    expect([pairs.length, pairs.filter((p) => equal(p.lab.C1_astar.E, optimum(p))).length]).toEqual([50, 50]);
    const short = pairs.map((p) => Math.max(...p.goal_cell.map((v, i) => Math.abs(v - p.smac_raw.end_cell[i]))));
    const compared = pairs.filter((_, i) => short[i] === 0);
    expect([compared.length, compared.filter((p) => equal(p.smac_raw.E, optimum(p))).length]).toEqual([36, 36]);
    expect(short.filter((n) => n === 1 || n === 2).length).toBe(14);
  });
});

describe('V9 lesson: the exercise', () => {
  const trips = (w: number) => runs.steps[stepOf(w)].trips;

  it('its file has every step of the slider: three whole paths across free floor, and as many squares as it says', () => {
    const { floor, steps } = runs, { origin, resolution } = worlds.worlds.find((w) => w.id === 'coco_depot_v1')!;
    expect(steps.length).toBe(stepOf(WEIGHT.max) + 1);
    const ones = (bits: Uint8Array) => bits.reduce((n, b) => { for (; b; b &= b - 1) n++; return n; }, 0);
    for (const { trips: all, checked } of steps) {
      expect(all.length).toBe(TRIPS.length);
      // together they are one picture: a square that two trips checked is coloured once
      expect(ones(checked)).toBeLessThanOrEqual(total(all));
      expect(ones(checked)).toBeGreaterThanOrEqual(Math.max(...all.map((t) => t.squares)));
      for (const [i, { metres, path }] of all.entries()) {
        const free = path.every(([r, c]) => floor.kinds[r * floor.width + c] < 2), was = path.every(([r, c]) => checked[(r * floor.width + c) >> 3] & (128 >> ((r * floor.width + c) & 7)));
        expect([free, was]).toEqual([true, true]);
        expect(path.slice(1).reduce((sum, p, k) => sum + Math.hypot(p[0] - path[k][0], p[1] - path[k][1]), 0) * packed.depot.resolution).toBeCloseTo(metres, 2);
        // from the trip's start to its goal, to within a square: the map's lower left corner is at its origin, and row 0 is its north edge
        const near = ([r, c]: [number, number], [x, y]: number[]) => Math.hypot(origin[0] + (c + 0.5) * resolution - x, origin[1] + (floor.height - r - 0.5) * resolution - y);
        expect(near(path[0], TRIPS[i].start)).toBeLessThan(resolution);
        expect(near(path[path.length - 1], TRIPS[i].goal)).toBeLessThan(resolution);
      }
    }
  });

  it('the table and the advice under it never disagree', () => {
    const plain = trips(1), most = limits(plain), told = (w: number) => advice(w, trips(w), plain);
    expect([most.metres.map((m) => m.toFixed(1)), most.squares]).toEqual([['39.7', '42.7', '26.5'], 28286]);
    for (let k = 0; k < runs.steps.length; k++) {
      const { trips: now } = runs.steps[k], w = Number((1 + k / 10).toFixed(1)), long = now.findIndex((t, i) => t.metres > most.metres[i]), many = total(now) > most.squares;
      expect(told(w)).toMatch(long >= 0 ? new RegExp(`^Trip ${long + 1} is now 1\\d% longer\\. Lower w\\.$`) : many ? /^(This is plain A\*\. Drag w to the right\.|Still \d\d% of the squares\. Raise w\.)$/ : /^All three trips are within the limits\./);
      // a length on the page has one decimal: it is over its limit there exactly when it is over it
      now.forEach((t, i) => expect(Number(t.metres.toFixed(1)) <= Number(most.metres[i].toFixed(1)), `w ${w}, trip ${i + 1}`).toBe(t.metres <= most.metres[i]));
    }
    expect([1, 1.4, 3, 5].map(told)).toEqual(['This is plain A*. Drag w to the right.', 'Still 69% of the squares. Raise w.', 'All three trips are within the limits. Does this w also work on trips you can’t see?', 'Trip 1 is now 12% longer. Lower w.']);
  });

  /** A finished check, from the model's own numbers for a w: each path against plain A*, and all squares against plain A*. */
  const check = (seen: number[], seenAll: number, unseen: number[], unseenAll: number): Grade => {
    const one = (which: 'public' | 'hidden', paths: number[], all: number) => [
      ...paths.map((measured, i) => ({ check: 'ratio_max', which, scenario: `${which === 'public' ? 'p' : 'h'}${i + 1}`, measured, target: 1.1, passed: measured <= 1.1 })),
      { check: 'sum_ratio_max', which, scenario: null, measured: all, target: 0.5, passed: all <= 0.5 }];
    const results = [...one('public', seen, seenAll), ...one('hidden', unseen, unseenAll)].map((r) => ({ ...r, label: '', message: '' }));
    return { schema: 'coco.lesson.grade.v1', exercise: EXERCISE, type: 'tune', answer_sha256: '', digest: 'd', passed: results.every((r) => r.passed), checks_passed: 0, checks: results.length, results } as Grade;
  };

  it('one press asks for the course’s own check of this w, and only a check counts as an answer', () => {
    expect(request(2.4)).toEqual({ op: 'grade', exercise: EXERCISE, answer: { params: { heuristic_weight: 2.4 } } });
    for (const bad of ['', '[]', '{"passed":true}', JSON.stringify({ ...check([1], 0.4, [1], 0.4), exercise: 'another' })]) expect(() => graded(bad)).toThrow();
  });

  it('the result says what to change, or what the table does not show (the model’s numbers for w = 1.4, 2, 3 and 5)', () => {
    expect(verdict(check([1.0407, 1.022, 0.9966], 0.6891, [0.9981, 1.0165, 1.0257, 0.9954], 0.6748))).toBe('It still checks 69% of the squares A* checks. The limit is half. Raise w.');
    expect(verdict(check([1.0634, 1.0153, 0.9931], 0.2495, [1.0126, 1.0194, 1.0187, 1.0006], 0.5321))).toBe('On the four trips you can’t see, it still checks 53% of the squares A* checks. Raise w.');
    expect(verdict(check([1.082, 1.0223, 0.9897], 0.1511, [1.0266, 1.0237, 1.0164, 1.0084], 0.3692))).toBe('On the four trips you can’t see, it checks only 37% of the squares A* checks. What is the smallest w that passes?');
    expect(verdict(check([1.1166, 1.0479, 0.9897], 0.1397, [1.0316, 1.0081, 1.0164, 1.0445], 0.2861))).toBe('One path is 12% longer. The limit is 10%. Lower w.');
    // what no w does today
    expect(verdict(check([1, 1, 1], 0.4, [1, 1.2, 1, 1], 0.4))).toBe('One path is 20% longer. The limit is 10%. Lower w.');
    const lost = check([1, 1, 1], 0.4, [1, 1, 1, 1], 0.4);
    expect(verdict({ ...lost, passed: false, results: [{ ...lost.results[0], check: 'success_all', passed: false }, ...lost.results] })).toBe('On one trip it found no path at all.');
  });
});

describe('V9 lesson: COCO’s model gives what the page shows', () => {
  let py: PyodideAPI, ask: (request: Record<string, unknown>) => string;
  beforeAll(async () => {   // as the page's worker starts it (src/studio/sandbox.worker.ts), in Node
    const file = (name: string) => new Uint8Array(readFileSync(generated(name)));
    const { packs } = json(generated('arena/manifest.json')) as { packs: Record<string, { file: string; requires: string[] }> };
    const needed = new Set<string>(), need = (pack: string) => { packs[pack].requires.forEach(need); needed.add(packs[pack].file); };
    need('experiments'); need('course');
    py = await loadPyodide({ indexURL: join(LAB_WEB, 'node_modules/pyodide') + '/', stdLibURL: generated('pyodide/python_stdlib.zip') });
    for (const name of ['coco_lab.zip', ...needed]) py.unpackArchive(file(`arena/${name}`), 'zip', { extractDir: '/home/pyodide' });
    py.FS.writeFile('/home/pyodide/sandbox_glue.py', readFileSync(join(LAB_WEB, 'src/studio/sandbox_glue.py'), 'utf-8'));
    // the script that made runs.json, where it finds what it reads
    for (const dir of ['/lab_web/tools/v9', '/lab_web/public/generated/v9']) py.FS.mkdirTree(dir);
    py.FS.writeFile('/lab_web/tools/v9/make_lesson_runs.py', readFileSync(join(LAB_WEB, 'tools/v9/make_lesson_runs.py'), 'utf-8'));
    for (const name of ['v9/search_race.json', 'v9/search_race.bin.gz']) py.FS.writeFile(`/lab_web/public/generated/${name}`, file(name));
    py.runPython("import sys\nsys.path[:0] = ['/home/pyodide', '/lab_web/tools/v9']");
    const glue = py.pyimport('sandbox_glue');
    glue.register_worlds(JSON.stringify({ coco_depot_v1: readFileSync(generated('arena/coco_depot_v1.json'), 'utf-8') }));
    glue.set_post(() => {});
    ask = (request) => glue.run(JSON.stringify({ id: 1, ...request })) as string;
  }, 180_000);

  it.each([1, 3])('the three trips with w = %d', (w) => {
    const spec = { schema: 'coco.experiment.v1', title: 'lesson', world: 'coco_depot_v1', family: 'planning', seed: 1, algorithms: [{ name: 'weighted_astar', params: { heuristic_weight: w } }], scenarios: { kind: 'inline', scenarios: TRIPS } };
    const found = JSON.parse(ask({ op: 'runs', spec, indices: [0, 1, 2] })) as { success: boolean; metrics: { path_length_m: number; expansions: number } }[];
    expect(found.map(({ success, metrics }) => [success, Number(metrics.path_length_m.toFixed(3)), metrics.expansions])).toEqual(runs.steps[stepOf(w)].trips.map((t: Trip) => [true, t.metres, t.squares]));
  }, 90_000);

  it('the race’s trip with the better guess, square for square', () => {
    const made = JSON.parse(py.runPython('import json, make_lesson_runs\njson.dumps(make_lesson_runs.octile())') as string);
    expect([made.squares, made.cost]).toEqual([packed.octile.squares, packed.octile.cost]);
    return boundedGunzip(Uint8Array.from(atob(made.checked), (c) => c.charCodeAt(0)), 1e6).then((bits) => expect(Buffer.compare(Buffer.from(bits), Buffer.from(runs.better.checked))).toBe(0));
  }, 60_000);

  it('one press with w = 3: it passes, with the grade the course recorded for it outside the browser', () => {
    const grade = graded(ask(request(3)));
    expect([grade.passed, verdict(grade)]).toEqual([true, 'On the four trips you can’t see, it checks only 37% of the squares A* checks. What is the smallest w that passes?']);
    const { cases } = json(join(REPO, 'docs/v2/r4/data/r47/course_check.json')) as { cases: Record<string, { native: string }> };
    expect(grade.digest).toBe(cases[`${EXERCISE}:w3`].native);
    // what the table showed for the same w is what the check measured
    const [now, plain] = [runs.steps[stepOf(3)].trips, runs.steps[0].trips], measured = grade.results.filter((r) => r.which === 'public' && r.check !== 'success_all').map((r) => Number(r.measured));
    [...now.map((t, i) => t.metres / plain[i].metres), total(now) / total(plain)].forEach((v, i) => expect(measured[i]).toBeCloseTo(v, 3));
  }, 90_000);
});

it('V9 lesson: no "A*’s" on the page (Barlow draws the star and the apostrophe over each other)', () => {
  for (const text of [said, ...OPTIONS.flatMap((o) => [o.says, o.why])]) expect(text).not.toMatch(/\*[’']/);
});
