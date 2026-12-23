// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: the exercise's work, as data: which run the page still needs, what to ask the model for it, and what a finished
 * check says in words. The model (coco_lab, in the sandbox worker) runs and grades; nothing here decides a result.
 */
import { parseGrade } from '../course/grader';
import type { Grade } from '../course/types';
import { EXERCISE, ROUTES } from './content';

export interface Run { metres: number; squares: number }
export type Planner = 'dijkstra' | 'astar' | 'yours';
export interface Bench { dijkstra: Run[]; astar: Run[]; yours: Run[]; /** the w being tried; null until the button is pressed */ w: number | null; grade: Grade | null }
export const EMPTY: Bench = { dijkstra: [], astar: [], yours: [], w: null, grade: null };
type Job = Planner | 'grade';

/** The most useful thing to run next: the reader's own w first, then what it is compared with. Null when all is done. */
export function nextJob(b: Bench): Job | null {
  if (b.w !== null && b.yours.length < ROUTES.length) return 'yours';
  if (b.astar.length < ROUTES.length) return 'astar';
  if (b.w !== null && !b.grade) return 'grade';
  return b.dijkstra.length < ROUTES.length ? 'dijkstra' : null;
}

/** What to ask the model for a job (src/studio/sandbox_glue.py). The scenarios are the course's own. */
export function request(job: Job, b: Bench): Record<string, unknown> {
  if (job === 'grade') return { op: 'grade', exercise: EXERCISE, answer: { params: { heuristic_weight: b.w } } };
  const algorithm = job === 'yours' ? { name: 'weighted_astar', params: { heuristic_weight: b.w } } : { name: job };
  return { op: 'runs', indices: [b[job].length], spec: { schema: 'coco.experiment.v1', title: 'A* against Dijkstra', world: 'coco_depot_v1', family: 'planning', seed: 1,
    algorithms: [algorithm], scenarios: { kind: 'inline', scenarios: ROUTES.map(({ id, start, goal, seed }) => ({ id, start, goal, seed })) } } };
}

/** The bench with a job's answer in its place. A run without a path, or an answer that is not one, is an error. */
export function withAnswer(b: Bench, job: Job, text: string): Bench {
  if (job === 'grade') return { ...b, grade: parseGrade(text, EXERCISE) };
  const run = (JSON.parse(text) as { success?: boolean; metrics?: Record<string, unknown> }[])[0];
  const metres = run?.metrics?.path_length_m, squares = run?.metrics?.expansions;
  if (!run?.success || typeof metres !== 'number' || typeof squares !== 'number') throw new Error('the model found no path');
  return { ...b, [job]: [...b[job], { metres, squares }] };
}

export const total = (runs: Run[]) => runs.reduce((n, r) => n + r.squares, 0);
export const percent = (ratio: number) => `${Math.round(100 * ratio)}\u00a0%`;
/** A path beside A*'s: "6 % longer", "1 % shorter", or the same. */
export function longer(metres: number, astar: number): string {
  const p = Math.round(100 * (metres / astar - 1));
  return p ? `${Math.abs(p)}\u00a0% ${p > 0 ? 'longer' : 'shorter'}` : 'same length';
}

/** What the check found, in sentences: how much of A*'s work is left, the longest path, and what missed the target. */
export function verdict(g: Grade): string[] {
  const of = (check: string) => g.results.filter((r) => r.check === check), value = (r: Grade['results'][number]) => Number(r.measured);
  const paths = of('ratio_max').sort((a, b) => value(b) - value(a)), [here, unseen] = ['public', 'hidden'].map((which) => of('sum_ratio_max').find((r) => r.which === which)!);
  if ([here, unseen, ...paths].every((r) => value(r) === 1)) return ['This is plain A*: the same paths, and just as many squares. Raise w and run it again.'];
  const enough = here.passed && unseen.passed, worst = paths[0], from = ROUTES.find((r) => r.id === worst.scenario)?.name.replace(/^\w/, (c) => c.toLowerCase());
  const out = [`It checks ${percent(value(here))} as many squares as A* on the three routes here, ${here.passed && !unseen.passed ? 'but' : 'and'} ${percent(value(unseen))} on the four you don’t see.`];
  if (!enough) out.push('The target is at most half.');
  if (of('success_all').some((r) => !r.passed)) out.push('On one route it found no path at all.');
  if (!worst.passed) out.push(`${enough ? 'But' : 'And'} ${from ? `from ${from}` : 'on a route you don’t see'} its path is ${longer(value(worst), 1)}, and the target is at most 10\u00a0%.`);
  else out.push(`${enough ? 'The' : 'The lengths are fine: the'} worst path is ${longer(value(worst), 1)}.`);
  return out;
}
