// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: the exercise's work, as data: what to ask the model for a w, what its answers mean, and what a finished check
 * says in words. The model (coco_lab, in the sandbox worker) runs and grades; nothing here decides a result.
 */
import { parseGrade } from '../course/grader';
import type { Grade } from '../course/types';
import { EXERCISE, ROUTES } from './content';

export interface Run { metres: number; squares: number }
/** One press of the button: the w being tried, its runs so far on the routes the reader sees, and the course's grade. */
export interface Bench { w: number; yours: Run[]; grade: Grade | null }

/** What to ask the model next (src/studio/sandbox_glue.py): the routes one by one, then the grade. The scenarios are the course's own. */
export function request({ w, yours }: Bench): Record<string, unknown> {
  const params = { heuristic_weight: w };
  if (yours.length === ROUTES.length) return { op: 'grade', exercise: EXERCISE, answer: { params } };
  return { op: 'runs', indices: [yours.length], spec: { schema: 'coco.experiment.v1', title: 'A* against Dijkstra', world: 'coco_depot_v1', family: 'planning', seed: 1,
    algorithms: [{ name: 'weighted_astar', params }], scenarios: { kind: 'inline', scenarios: ROUTES.map(({ id, start, goal, seed }) => ({ id, start, goal, seed })) } } };
}

/** The bench with the model's answer in its place. A run without a path, or an answer that is not one, is an error. */
export function withAnswer(b: Bench, text: string): Bench {
  if (b.yours.length === ROUTES.length) return { ...b, grade: parseGrade(text, EXERCISE) };
  const run = (JSON.parse(text) as { success?: boolean; metrics?: Record<string, unknown> }[])[0];
  const metres = run?.metrics?.path_length_m, squares = run?.metrics?.expansions;
  if (!run?.success || typeof metres !== 'number' || typeof squares !== 'number') throw new Error('the model found no path');
  return { ...b, yours: [...b.yours, { metres, squares }] };
}

export const total = (runs: Run[]) => runs.reduce((n, r) => n + r.squares, 0);
export const percent = (ratio: number) => `${Math.round(100 * ratio)}\u00a0%`;
/** A path beside the one A* found: "6 % longer", "1 % shorter", or the same. */
export function longer(metres: number, astar: number): string {
  const p = Math.round(100 * (metres / astar - 1));
  return p ? `${Math.abs(p)}\u00a0% ${p > 0 ? 'longer' : 'shorter'}` : 'same length';
}

/** What the check found, in at most two lines on a phone: what to change, or what the table does not show. */
export function verdict(g: Grade): string {
  const of = (check: string, which: string) => g.results.filter((r) => r.check === check && r.which === which).sort((a, b) => Number(b.measured) - Number(a.measured));
  const [here, unseen] = ['public', 'hidden'].map((which) => ({ squares: of('sum_ratio_max', which)[0], path: of('ratio_max', which)[0] }));
  const ratio = (r: Grade['results'][number]) => Number(r.measured);
  if (g.results.some((r) => r.check === 'success_all' && !r.passed)) return 'On one route it found no path at all.';
  if ([here, unseen].every(({ squares, path }) => ratio(squares) === 1 && ratio(path) === 1)) return 'With w\u00a0=\u00a01 this is plain A*. Raise w and run it again.';
  const from = ROUTES.find((r) => r.id === here.path.scenario)?.name.replace(/^\w/, (c) => c.toLowerCase());
  if (!here.path.passed) return `From ${from}, the path is now ${longer(ratio(here.path), 1)}. The limit is 10\u00a0%.`;
  if (!unseen.path.passed) return `On a route you don’t see, the path is now ${longer(ratio(unseen.path), 1)}. The limit is 10\u00a0%.`;
  if (!here.squares.passed) return `It still checks ${percent(ratio(here.squares))} as many squares as A*. The target is half.`;
  if (!unseen.squares.passed) return `On the four routes you don’t see, it still checks ${percent(ratio(unseen.squares))} as many squares.`;
  return `The four routes you don’t see are fine too, with ${percent(ratio(unseen.squares))} as many squares.`;
}
