// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: the lesson "A* against Dijkstra", drawn to HTML as a reader gets it. What could go wrong without anyone noticing:
 * an old link that lands nowhere, an answer or an exercise that is no longer the course's, a number the recording does
 * not have, a claim whose evidence has moved, and a check that is told wrongly.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadPyodide } from 'pyodide';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { boundedGunzip } from '../src/bundle/gzip';
import { STEPS, type Course, type Grade, type Step } from '../src/course/types';
import { decodeRace, WORDS, type Race } from '../src/design/search_race';
import { AstarLesson } from '../src/lesson/AstarLesson';
import { longer, request, verdict, withAnswer, type Bench } from '../src/lesson/bench';
import { ANSWER, EXERCISE, HINTS, KNOWN, LESSON, OPTIONS, PARTS, partAsked, PROOFS, RACE, ROUTES, SQUARE, TARGET, WEIGHT, type Part } from '../src/lesson/content';
import meta from '../src/workbench/meta.json';
import { LAB_WEB, REPO } from './helpers';

const generated = (path: string) => join(LAB_WEB, 'public/generated', path);
const course = JSON.parse(readFileSync(generated('course.json'), 'utf-8')) as Course;
const chapter = course.modules.find((m) => m.lessons.some((l) => l.id === LESSON))!, lesson = chapter.lessons.find((l) => l.id === LESSON)!;
const page = (at: Part | null) => renderToStaticMarkup(h(AstarLesson, { at }));
/** What is read on the page, without the tags. */
const words = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, '’').replace(/&amp;/g, '&').replace(/[\s\u00a0]+/g, ' ');
const whole = page('watch'), said = words(whole);

describe('V9 lesson: old links and what is open', () => {
  const lands: Record<Step, Part> = { predict: 'question', observe: 'watch', explain: 'why', try: 'bolder', check: 'bolder', ros2: 'ros2' };

  it.each(STEPS)('&step=%s lands on its part of the page', (step) => {
    const at = partAsked(`?view=learn&lesson=${LESSON}&step=${step}`, '');
    expect(at).toBe(lands[step]);
    expect(page(at)).toContain(`id="${at}"`);
  });

  it('a link to the question leaves the rest closed until it is answered; a link to any other part opens the page', () => {
    const parts = (html: string) => PARTS.filter((p) => html.includes(`<section id="${p.id}"`)).length;
    for (const at of [null, 'question'] as const) expect([parts(page(at)), page(at).includes('Skip the question')]).toEqual([1, true]);
    for (const { id } of PARTS.slice(1)) expect([parts(page(id)), page(id).includes('Skip the question')]).toEqual([PARTS.length, false]);
  });

  it('the contents name every part by its own heading, and #part wins over an old step', () => {
    for (const { id, title } of PARTS.slice(1)) expect(whole).toMatch(new RegExp(`id="lesson-${id}"[^>]*>${title.replace('*', '\\*')}</h2>`));
    expect(partAsked('?step=try', '#why')).toBe('why');
    expect([partAsked('', ''), partAsked('?step=nonsense', '#nonsense')]).toEqual([null, null]);
  });

  it('the margin stands on both sides of the dark band, and the second one is for the eye and the mouse only', () => {
    const margins = [...whole.matchAll(/<div class="lesson-margin"( aria-hidden="true")?>(.*?)<\/nav>/g)].map(([, hidden, html]) => [Boolean(hidden), html.match(/<a /g)!.length, html.match(/ tabindex="-1"/g)?.length ?? 0]);
    expect(margins).toEqual([[false, PARTS.length + 1, 0], [true, PARTS.length + 1, PARTS.length + 1]]);
  });
});

describe('V9 lesson: it is the course’s lesson', () => {
  it('the question has the course’s answer and its four options, each with something to say to whoever chose it', () => {
    const { answer, options, misconceptions } = course.exercises[lesson.predict];
    expect(ANSWER).toBe(answer);
    const kind = (says: string) => ['A*', 'Dijkstra', 'Neither', 'It depends on the map'].find((start) => says.startsWith(start));
    expect(OPTIONS.map((o) => kind(o.says))).toEqual(options!.map(kind));
    expect(OPTIONS.flatMap((o, i) => (i === ANSWER || !o.why ? [] : [String(i)]))).toEqual(Object.keys(misconceptions!));
    for (const [i, o] of OPTIONS.entries()) if (i !== ANSWER) expect(o.why).toMatch(/\bcost exactly the same\b/);
  });

  it('the exercise is the course’s: its routes, its slider, its hints and its target, in words', () => {
    const e = course.exercises[lesson.try] as Course['exercises'][string] & { scenarios: { hidden: number } };
    expect(EXERCISE).toBe(e.id);
    expect(ROUTES.map(({ id, start, goal, seed }) => ({ id, start, goal, seed }))).toEqual(e.public_scenarios);
    const { min, max, step, default: first } = e.params!.heuristic_weight;
    expect(WEIGHT).toEqual({ min, max, step, first });
    expect(HINTS.length).toBe(e.hints!.length);
    expect(e.checks!.map((c) => [c.kind, c.metric, c.vs, c.value])).toEqual([['success_all', undefined, undefined, undefined], ['ratio_max', 'path_length_m', 'astar', TARGET.longer], ['sum_ratio_max', 'expansions', 'astar', TARGET.squares]]);
    expect(TARGET).toEqual({ longer: 1.1, squares: 0.5 });
    expect(said).toMatch(/at most half as many squares as A\*, with no path more than 10 % longer\b.*\bthree routes\b.*\bfour more that you don’t see\b/);
    expect([ROUTES.length, e.scenarios.hidden]).toEqual([3, 4]);
  });

  it('the routes are named after where they are in the Depot', () => {
    const { regions, origin, width, resolution } = meta.worlds.find((w) => w.id === 'coco_depot_v1')!;
    const inside = (zone: keyof typeof regions, [x, y]: number[]) => { const [x0, x1, y0, y1] = regions[zone]!; return x > x0 && x < x1 && y > y0 && y < y1; };
    const [p1, p2, p3] = ROUTES;
    expect(ROUTES.map((r) => r.name)).toEqual(['Office to south side', 'South side to workshop', 'Shelves to east wall']);
    expect([inside('zone_office', p1.start), inside('zone_workshop', p2.goal), inside('zone_high_bay', p3.start)]).toEqual([true, true, true]);
    for (const [, y] of [p1.goal, p2.start]) expect(y).toBeLessThan(8);   // the building is 32 m from south to north
    expect(origin[0] + width * resolution - p3.goal[0]).toBeLessThan(1.5);
  });

  it('the chapter in the margin and the next lesson are the ones in the course', () => {
    expect(said).toContain(`Chapter ${chapter.number} : ${chapter.title}`);
    const next = chapter.lessons[chapter.lessons.indexOf(lesson) + 1];
    expect(whole).toMatch(new RegExp(`data-testid="next" href="[^"]*\\?view=learn&amp;lesson=${next.id}&amp;`));
    expect(whole).toContain(`?view=learn&amp;module=${chapter.id}"`);
  });
});

describe('V9 lesson: the numbers are the recording’s', () => {
  let race: Race;
  const diagonal = ([a, b]: readonly number[], [c, d]: readonly number[]) => Math.hypot(a - c, b - d);
  const length = (path: [number, number][]) => path.slice(1).reduce((sum, square, i) => sum + diagonal(square, path[i]), 0);
  beforeAll(async () => {
    const json = JSON.parse(readFileSync(generated('v9/search_race.json'), 'utf-8'));
    race = decodeRace(json, await boundedGunzip(new Uint8Array(readFileSync(generated('v9/search_race.bin.gz'))), 6 * json.width * json.height));
  });

  it('squares checked, both costs, the start and the goal', () => {
    const { astar, dijkstra, start, goal } = race;
    expect(RACE).toEqual({ astar: astar.checked, dijkstra: dijkstra.checked, cost: Number(astar.path_cost.toFixed(2)), start, goal });
    expect(astar.path_cost).toBe(dijkstra.path_cost);
    expect(said).toContain('A* was done after 7,100 squares. Dijkstra needed 33,374, almost five times as many, and its path costs exactly the same: 160.04.');
    expect(dijkstra.checked / astar.checked).toBeGreaterThan(4.5);
    expect(dijkstra.checked / astar.checked).toBeLessThan(5);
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

  it('the square in the drawing is on A*’s path: g and the real way are what it costs, h is the straight line through a wall', () => {
    const { path, path_cost } = race.astar, { at, ...drawn } = SQUARE, k = path.findIndex(([r, c]) => r === at[0] && c === at[1]);
    expect(k).toBeGreaterThan(0);
    expect(length(path)).toBeCloseTo(path_cost, 6);   // no square of it is near a wall, so its cost is its length
    const [g, rest, straight] = [length(path.slice(0, k + 1)), length(path.slice(k)), diagonal(at, race.goal)];
    expect(drawn).toEqual({ g: Number(g.toFixed(1)), h: Number(straight.toFixed(1)), rest: Number(rest.toFixed(1)) });
    expect(said).toContain('69.3 + 68.4 = 137.7');
    const along = Array.from({ length: 200 }, (_, i) => at.map((v, d) => Math.round(v + (race.goal[d] - v) * (i / 199))));
    expect(along.some(([r, c]) => race.cost[r * race.width + c] >= 254)).toBe(true);
  });
});

describe('V9 lesson: every claim keeps its evidence', () => {
  it('the claims are the ones this lesson had, with the course’s labels', () => {
    expect(Object.keys(PROOFS).sort()).toEqual([...lesson.explain.claims!, ...lesson.ros2.claims].sort());
    for (const [id, { label, says }] of Object.entries(PROOFS)) {
      expect(label.toUpperCase()).toBe(chapter.claims.find((c) => c.id === id)!.label);
      expect(words(whole.match(new RegExp(`data-testid="claim-${id}".*?</p>`))![0])).toContain(says);
    }
  });

  it.each(Object.entries(PROOFS))('%s links to every file the course names for it, and the files are there', (id, { at }) => {
    const file = (ref: string) => ref.split('::')[0], named = chapter.claims.find((c) => c.id === id)!.resolved;
    expect(new Set(Object.values(at))).toEqual(new Set(named.map(file)));
    for (const ref of Object.values(at)) expect(existsSync(join(REPO, ref.split(' > ')[0])), ref).toBe(true);
    expect(whole.match(new RegExp(`data-testid="claim-${id}".*?</p>`))![0].match(/<a href="https:\/\/github\.com\//g)!.length).toBe(Object.keys(at).length);
  });

  it('Nav2: 50 of 50, 36 of 36, and the other 14 a square or two short, counted in the measured data', () => {
    interface Pair { goal_cell: number[]; lab: Record<string, { E: number }>; smac_raw: { E: number; end_cell: number[] } }
    const { pairs } = JSON.parse(readFileSync(join(REPO, PROOFS['smac-agrees'].at.data), 'utf-8')) as { pairs: Pair[] };
    const equal = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * b, optimum = (p: Pair) => p.lab.C1_dijkstra.E;
    expect([pairs.length, pairs.filter((p) => equal(p.lab.C1_astar.E, optimum(p))).length]).toEqual([50, 50]);
    const short = pairs.map((p) => Math.max(...p.goal_cell.map((v, i) => Math.abs(v - p.smac_raw.end_cell[i]))));
    const compared = pairs.filter((_, i) => short[i] === 0);
    expect([compared.length, compared.filter((p) => equal(p.smac_raw.E, optimum(p))).length]).toEqual([36, 36]);
    expect(short.filter((n) => n === 1 || n === 2).length).toBe(14);
  });
});

describe('V9 lesson: the exercise asks for what it needs and tells what came back', () => {
  const run = (metres: number, squares: number) => JSON.stringify([{ success: true, metrics: { path_length_m: metres, expansions: squares } }]);
  /** A finished check, from the model's own numbers for a w: each path against A*'s, and all squares against A*'s. */
  const graded = (seen: number[], seenAll: number, unseen: number[], unseenAll: number): Grade => {
    const one = (which: 'public' | 'hidden', paths: number[], all: number) => [
      ...paths.map((measured, i) => ({ check: 'ratio_max', which, scenario: `${which === 'public' ? 'p' : 'h'}${i + 1}`, measured, target: 1.1, passed: measured <= 1.1 })),
      { check: 'sum_ratio_max', which, scenario: null, measured: all, target: 0.5, passed: all <= 0.5 }];
    const results = [...one('public', seen, seenAll), ...one('hidden', unseen, unseenAll)].map((r) => ({ ...r, label: '', message: '' }));
    return { schema: 'coco.lesson.grade.v1', exercise: EXERCISE, type: 'tune', answer_sha256: '', digest: 'd', passed: results.every((r) => r.passed), checks_passed: 0, checks: results.length, results } as Grade;
  };
  const told = (g: Grade) => verdict(g).replaceAll('\u00a0', ' ');

  it('one press asks for the course’s three routes one by one with this w, then for the course’s own grade', () => {
    let bench: Bench = { w: 2.4, yours: [], grade: null };
    for (const i of ROUTES.keys()) {
      const { op, indices, spec } = request(bench) as { op: string; indices: number[]; spec: { world: string; algorithms: unknown[]; scenarios: { scenarios: unknown[] } } };
      expect([op, indices, spec.world, spec.algorithms, spec.scenarios.scenarios]).toEqual(['runs', [i], 'coco_depot_v1', [{ name: 'weighted_astar', params: { heuristic_weight: 2.4 } }], course.exercises[EXERCISE].public_scenarios]);
      bench = withAnswer(bench, run(i, 10 * i));
    }
    expect(bench.yours).toEqual([{ metres: 0, squares: 0 }, { metres: 1, squares: 10 }, { metres: 2, squares: 20 }]);
    expect(request(bench)).toEqual({ op: 'grade', exercise: EXERCISE, answer: { params: { heuristic_weight: 2.4 } } });
  });

  it('a run without a path, or an answer that is not a run or a grade, is an error and never a number', () => {
    const bench: Bench = { w: 2, yours: [], grade: null }, last = { ...bench, yours: ROUTES.map(() => ({ metres: 1, squares: 1 })) };
    for (const bad of ['[]', '[{"success":false,"metrics":{"path_length_m":3,"expansions":4}}]', '[{"success":true,"metrics":{}}]']) expect(() => withAnswer(bench, bad)).toThrow();
    expect(() => withAnswer(last, '{"passed":true}')).toThrow();
  });

  it('the result says what to change, or what the table does not show (the model’s numbers for w = 1, 1.4, 2, 3 and 5)', () => {
    expect(told(graded([1, 1, 1], 1, [1, 1, 1, 1], 1))).toBe('With w = 1 this is plain A*. Raise w and run it again.');
    expect(told(graded([1.0407, 1.022, 0.9966], 0.6891, [0.9981, 1.0165, 1.0257, 0.9954], 0.6748))).toBe('It still checks 69 % as many squares as A*. The target is half.');
    expect(told(graded([1.0634, 1.0153, 0.9931], 0.2495, [1.0126, 1.0194, 1.0187, 1.0006], 0.5321))).toBe('On the four routes you don’t see, it still checks 53 % as many squares.');
    expect(told(graded([1.082, 1.0223, 0.9897], 0.1511, [1.0266, 1.0237, 1.0164, 1.0084], 0.3692))).toBe('The four routes you don’t see are fine too, with 37 % as many squares.');
    expect(told(graded([1.1166, 1.0479, 0.9897], 0.1397, [1.0316, 1.0081, 1.0164, 1.0445], 0.2861))).toBe('From office to south side, the path is now 12 % longer. The limit is 10 %.');
    // what no w does today
    expect(told(graded([1, 1, 1], 0.4, [1, 1.2, 1, 1], 0.4))).toBe('On a route you don’t see, the path is now 20 % longer. The limit is 10 %.');
    const lost = graded([1, 1, 1], 0.4, [1, 1, 1, 1], 0.4);
    expect(told({ ...lost, passed: false, results: [{ ...lost.results[0], check: 'success_all', passed: false }, ...lost.results] })).toBe('On one route it found no path at all.');
    expect([longer(23.9, 24.1), longer(24.1, 24.1)].map((s) => s.replaceAll('\u00a0', ' '))).toEqual(['1 % shorter', 'same length']);
  });

  it('before a run the table is full: what Dijkstra and A* needed, and the most that a w may need', () => {
    const rows = [...whole.matchAll(/<tr>(.*?)<\/tr>/g)].map(([, row]) => [...row.matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/g)].map(([, cell]) => words(cell).trim()));
    expect(rows).toEqual([['', 'Dijkstra', 'A*', 'Yours target'],
      ['Path length'], ['Office to south side', '36.1 m', '36.1 m', '39.6 m at most'], ['South side to workshop', '38.8 m', '38.8 m', '42.7 m at most'], ['Shelves to east wall', '24.1 m', '24.1 m', '26.5 m at most'],
      ['Squares checked'], ['Office to south side', '44,451', '12,599', ''], ['South side to workshop', '106,463', '43,535', ''], ['Shelves to east wall', '82,317', '438', ''], ['All three', '233,231', '56,572', '28,286 at most']]);
  });
});

describe('V9 lesson: COCO’s model gives the numbers on the page', () => {
  let ask: (request: Record<string, unknown>) => string;
  beforeAll(async () => {   // as the page's worker starts it (src/studio/sandbox.worker.ts), in Node
    const file = (name: string) => new Uint8Array(readFileSync(generated(`arena/${name}`)));
    const { packs } = JSON.parse(readFileSync(generated('arena/manifest.json'), 'utf-8')) as { packs: Record<string, { file: string; requires: string[] }> };
    const needed = new Set<string>(), need = (pack: string) => { packs[pack].requires.forEach(need); needed.add(packs[pack].file); };
    need('experiments'); need('course');
    const py = await loadPyodide({ indexURL: join(LAB_WEB, 'node_modules/pyodide') + '/', stdLibURL: generated('pyodide/python_stdlib.zip') });
    for (const name of ['coco_lab.zip', ...needed]) py.unpackArchive(file(name), 'zip', { extractDir: '/home/pyodide' });
    py.FS.writeFile('/home/pyodide/sandbox_glue.py', readFileSync(join(LAB_WEB, 'src/studio/sandbox_glue.py'), 'utf-8'));
    py.runPython("import sys\nsys.path.insert(0, '/home/pyodide')");
    const glue = py.pyimport('sandbox_glue');
    glue.register_worlds(JSON.stringify({ coco_depot_v1: readFileSync(generated('arena/coco_depot_v1.json'), 'utf-8') }));
    glue.set_post(() => {});
    ask = (request) => glue.run(JSON.stringify({ id: 1, ...request })) as string;
  }, 180_000);

  it.each(['dijkstra', 'astar'] as const)('%s on the three routes, as the table has it before anyone presses the button', (name) => {
    let bench: Bench = { w: 1, yours: [], grade: null };
    while (bench.yours.length < ROUTES.length) {
      const { spec, ...rest } = request(bench) as { spec: Record<string, unknown> };
      bench = withAnswer(bench, ask({ ...rest, spec: { ...spec, algorithms: [{ name }] } }));
    }
    expect(bench.yours.map(({ metres, squares }) => ({ metres: Number(metres.toFixed(3)), squares }))).toEqual(KNOWN[name]);
  }, 60_000);

  it('the whole exercise, once, with w = 3', () => {
    let bench: Bench = { w: 3, yours: [], grade: null };
    while (!bench.grade) bench = withAnswer(bench, ask(request(bench)));
    expect(bench.yours.map((r) => r.squares)).toEqual([3810, 4498, 238]);
    expect([bench.grade.passed, verdict(bench.grade).replaceAll('\u00a0', ' ')]).toEqual([true, 'The four routes you don’t see are fine too, with 37 % as many squares.']);
    // and it is the grade the course recorded for w = 3 outside the browser
    const { cases } = JSON.parse(readFileSync(join(REPO, 'docs/v2/r4/data/r47/course_check.json'), 'utf-8')) as { cases: Record<string, { native: string }> };
    expect(bench.grade.digest).toBe(cases[`${EXERCISE}:w3`].native);
  }, 60_000);
});

it('V9 lesson: no "A*’s" on the page (Barlow draws the star and the apostrophe over each other)', () => {
  for (const text of [said, ...OPTIONS.flatMap((o) => [o.says, o.why]), ...HINTS]) expect(text).not.toMatch(/\*[’']/);
});
