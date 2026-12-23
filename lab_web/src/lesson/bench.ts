// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: the exercise's work, as data. For every w of the slider, what COCO's model found on the three trips the reader
 * sees was worked out beforehand (tools/v9/make_lesson_runs.py), so the picture and the table follow the slider at once. The test on
 * four more trips runs the model in this page, and the course's own grader decides. Nothing here decides a result.
 */
import { boundedGunzip } from '../bundle/gzip';
import { parseGrade } from '../course/grader';
import type { Grade } from '../course/types';
import type { Floor } from '../design/search_race';
import { EXERCISE, LIMIT, WEIGHT } from './content';
import runsUrl from './runs.json?url';

/** One trip at one w: how long its path is, how many squares were checked, and the squares of its path, [row, column]. */
export interface Trip { metres: number; squares: number; path: [number, number][] }
export interface Runs {
  /** the Depot */
  floor: Floor;
  /** by step of the slider: the three trips, and the squares checked on them, one bit each */
  steps: { trips: Trip[]; checked: Uint8Array }[];
  /** the race's trip with a better guess than the straight line, on the race's floor */
  better: { squares: number; cost: number; checked: Uint8Array };
}
/** The file as make_lesson_runs.py writes it. A run is [metres, squares, the path's first square, its steps, one digit each]. */
export interface Packed {
  depot: { width: number; height: number; kinds: string; checked: string; runs: [number, number, number, string][][] };
  octile: { squares: number; cost: number; checked: string };
}
/** The way each digit goes, [rows, columns]: clockwise from north. */
const STEPS = [[-1, 0], [-1, 1], [0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1]];

export async function unpack({ depot, octile }: Packed): Promise<Runs> {
  const { width, height, runs } = depot, n = (width * height + 7) >> 3;
  const bytes = (text: string, most: number) => boundedGunzip(Uint8Array.from(atob(text), (c) => c.charCodeAt(0)), most);
  const [kinds, bits, better] = await Promise.all([bytes(depot.kinds, width * height), bytes(depot.checked, n * runs.length), bytes(octile.checked, 1e6)]);
  for (let i = n; i < bits.length; i++) bits[i] ^= bits[i - n];   // the file has what changed from one w to the next
  const trip = ([metres, squares, first, steps]: [number, number, number, string]): Trip => {
    let r = Math.floor(first / width), c = first % width;
    return { metres, squares, path: [[r, c], ...[...steps].map((d): [number, number] => [r += STEPS[+d][0], c += STEPS[+d][1]])] };
  };
  return { floor: { width, height, kinds }, steps: runs.map((trips, k) => ({ trips: trips.map(trip), checked: bits.subarray(n * k, n * (k + 1)) })), better: { ...octile, checked: better } };
}

let runs: Promise<Runs> | null = null;
export function loadRuns(): Promise<Runs> {
  runs ??= fetch(runsUrl).then(async (r) => {
    if (!r.ok) throw new Error('The three trips did not load.');
    return unpack(await r.json() as Packed);
  }).catch((e) => { runs = null; throw e; });
  return runs;
}

/** Which step of the slider a w is. */
export const stepOf = (w: number) => Math.round((w - WEIGHT.min) / WEIGHT.step);
export const total = (trips: Trip[]) => trips.reduce((n, t) => n + t.squares, 0);
/** What each path and all squares together may be, given what plain A* needs. */
export const limits = (plain: Trip[]) => ({ metres: plain.map((t) => LIMIT.longer * t.metres), squares: LIMIT.squares * total(plain) });
const percent = (ratio: number) => `${Math.round(100 * ratio)}%`;

/** What to do next, from the numbers in the table. */
export function advice(w: number, now: Trip[], plain: Trip[]): string {
  const { metres, squares } = limits(plain), long = now.findIndex((t, i) => t.metres > metres[i]);
  if (long >= 0) return `Trip ${long + 1} is now ${percent(now[long].metres / plain[long].metres - 1)} longer. Lower w.`;
  if (total(now) > squares) return w === WEIGHT.min ? 'This is plain A*. Drag w to the right.' : `Still ${percent(total(now) / total(plain))} of the squares. Raise w.`;
  return 'All three trips are within the limits. Does this w also work on trips you can’t see?';
}

/** One press of the button: the course's own check of a w (coco_lab.course.grade), on these three trips and four more. */
export const request = (w: number) => ({ op: 'grade', exercise: EXERCISE, answer: { params: { heuristic_weight: w } } });
/** The model's answer, or an error: a stopped run or anything that is not a grade never becomes a result. */
export const graded = (text: string): Grade => parseGrade(text, EXERCISE);

/** What the check found: that it passed, or what to change. */
export function verdict(g: Grade): string {
  const most = (check: string, which: string) => Math.max(...g.results.filter((r) => r.check === check && r.which === which).map((r) => Number(r.measured)));
  const failed = (check: string, which?: string) => g.results.some((r) => r.check === check && !r.passed && (!which || r.which === which));
  if (failed('success_all')) return 'On one trip it found no path at all.';
  if (failed('ratio_max')) return `One path is ${percent(Math.max(most('ratio_max', 'public'), most('ratio_max', 'hidden')) - 1)} longer. The limit is 10%. Lower w.`;
  if (failed('sum_ratio_max', 'public')) return `It still checks ${percent(most('sum_ratio_max', 'public'))} of the squares A* checks. The limit is half. Raise w.`;
  if (failed('sum_ratio_max', 'hidden')) return `On the four trips you can’t see, it still checks ${percent(most('sum_ratio_max', 'hidden'))} of the squares A* checks. Raise w.`;
  return `On the four trips you can’t see, it checks only ${percent(most('sum_ratio_max', 'hidden'))} of the squares A* checks. What is the smallest w that passes?`;
}
