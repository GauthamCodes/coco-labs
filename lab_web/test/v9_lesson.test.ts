// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: the lesson "A* against Dijkstra", drawn to HTML as a reader gets it. What could go wrong without anyone noticing:
 * an old link that lands nowhere, an answer or an exercise that is no longer the course's, a number the recording does
 * not have, a claim whose evidence has moved, and a check that is told wrongly.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { boundedGunzip } from '../src/bundle/gzip';
import { STEPS, type Course, type Grade, type Step } from '../src/course/types';
import { decodeRace, type Race } from '../src/design/search_race';
import { AstarLesson } from '../src/lesson/AstarLesson';
import { EMPTY, longer, nextJob, request, verdict, withAnswer, type Bench } from '../src/lesson/bench';
import { ANSWER, EXERCISE, HINTS, LESSON, OPTIONS, PARTS, partAsked, PROOFS, RACE, ROUTES, SQUARE, WEIGHT, type Part } from '../src/lesson/content';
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
    expect(e.checks!.map((c) => [c.kind, c.metric, c.vs, c.value])).toEqual([['success_all', undefined, undefined, undefined], ['ratio_max', 'path_length_m', 'astar', 1.1], ['sum_ratio_max', 'expansions', 'astar', 0.5]]);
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
  const told = (g: Grade) => verdict(g).join(' ').replaceAll('\u00a0', ' ');

  it('a press goes before the comparisons, and each run is asked for once', () => {
    const jobs = (b: Bench) => { const done: string[] = []; for (let j = nextJob(b); j; j = nextJob(b)) { done.push(j); b = j === 'grade' ? { ...b, grade: graded([1], 1, [1], 1) } : withAnswer(b, j, run(1, 1)); } return done; };
    const three = (j: string) => [j, j, j];
    expect(jobs(EMPTY)).toEqual([...three('astar'), ...three('dijkstra')]);
    expect(jobs({ ...EMPTY, w: 2 })).toEqual([...three('yours'), ...three('astar'), 'grade', ...three('dijkstra')]);
  });

  it('it asks the model for the course’s scenarios with this w, and for the course’s own grade', () => {
    const second = withAnswer({ ...EMPTY, w: 2.4 }, 'yours', run(1, 1));
    const { indices, spec } = request('yours', second) as { indices: number[]; spec: { world: string; algorithms: unknown[]; scenarios: { scenarios: unknown[] } } };
    expect([indices, spec.world, spec.algorithms, spec.scenarios.scenarios]).toEqual([[1], 'coco_depot_v1', [{ name: 'weighted_astar', params: { heuristic_weight: 2.4 } }], course.exercises[EXERCISE].public_scenarios]);
    expect(request('grade', second)).toEqual({ op: 'grade', exercise: EXERCISE, answer: { params: { heuristic_weight: 2.4 } } });
  });

  it('a run without a path, or an answer that is not a run, is an error and never a number', () => {
    for (const bad of ['[]', '[{"success":false,"metrics":{"path_length_m":3,"expansions":4}}]', '[{"success":true,"metrics":{}}]']) expect(() => withAnswer(EMPTY, 'astar', bad)).toThrow();
    expect(() => withAnswer({ ...EMPTY, w: 2 }, 'grade', '{"passed":true}')).toThrow();
  });

  it('the result says which part of the target was missed (the model’s numbers for w = 1, 2, 3 and 5)', () => {
    expect(told(graded([1, 1, 1], 1, [1, 1, 1, 1], 1))).toBe('This is plain A*: the same paths, and just as many squares. Raise w and run it again.');
    expect(told(graded([1.063367, 1.015345, 0.993131], 0.24954, [1.012553, 1.019428, 1.018702, 1.000559], 0.532108)))
      .toBe('It checks 25 % as many squares as A* on the three routes here, but 53 % on the four you don’t see. The target is at most half. The lengths are fine: the worst path is 6 % longer.');
    expect(told(graded([1.082023, 1.022263, 0.989697], 0.151064, [1.026649, 1.023701, 1.016364, 1.008423], 0.369172)))
      .toBe('It checks 15 % as many squares as A* on the three routes here, and 37 % on the four you don’t see. The worst path is 8 % longer.');
    expect(told(graded([1.116643, 1.047908, 0.989697], 0.13968, [1.031633, 1.008145, 1.016364, 1.044484], 0.286079)))
      .toBe('It checks 14 % as many squares as A* on the three routes here, and 29 % on the four you don’t see. But from office to south side its path is 12 % longer, and the target is at most 10 %.');
    expect([longer(23.9, 24.1), longer(24.1, 24.1)].map((s) => s.replaceAll('\u00a0', ' '))).toEqual(['1 % shorter', 'same length']);
  });
});

it('V9 lesson: no "A*’s" on the page (Barlow draws the star and the apostrophe over each other)', () => {
  for (const text of [said, ...OPTIONS.flatMap((o) => [o.says, o.why]), ...HINTS]) expect(text).not.toMatch(/\*[’']/);
});
