// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1: the search, in words, for the page that looks inside COCO (InspectPage). It computes nothing: every number is
 * the search's own (coco_lab.search). What f is depends on the search: A* adds its guess h to the cost g, weighted A*
 * adds the guess weighted, greedy ranks by the guess alone, Dijkstra by the cost alone, breadth-first by the moves from
 * the start; a square of the path carries g again in f. So f is named as the search's ranking, never as "g + h in all",
 * and h is named only where the search uses it.
 */
import { PLANNER_LABEL, type PlayPlanner } from '../game/planners';
import type { CellInfo } from './render/planStore';
import type { PlanInfo } from './protocol';

/** The searches that rank by a guess of the way still to go. */
const GUESSES = ['astar', 'greedy', 'weighted_astar'];

/** What follows "The way there costs g" for a checked square: its guess, where the search makes one, and its rank. */
export function costWords(c: Pick<CellInfo, 'kind' | 'h' | 'f'>, planner: string): string {
  const guess = GUESSES.includes(planner) && c.h != null && Number.isFinite(c.h) ? `; from there it guesses ${c.h.toFixed(2)} more` : '';
  // a square of the path: its f is its g again, not a rank
  if (c.kind === 'path' || c.f == null || !Number.isFinite(c.f)) return `${guess}.`;
  if (planner === 'bfs') return `${guess}. It is ${c.f.toFixed(0)} ${c.f === 1 ? 'move' : 'moves'} from the start, and the search checks the fewest first.`;
  return `${guess}. The search ranks it at ${c.f.toFixed(2)} and checks the lowest first.`;
}

const N = (n: number) => n.toLocaleString('en');

/** What the search found, in a sentence. Lengths in metres, or in squares where the grid has no size (`metresPerSquare` null). */
export function searchedWords(p: PlanInfo | null, metresPerSquare: number | null): string | null {
  if (!p) return null;
  const name = PLANNER_LABEL[p.planner as PlayPlanner] ?? p.planner;
  const looked = N(Number(p.summary.expansions));
  if (p.status !== 'found') return `${name} checked ${looked} squares. There is no path to the goal.`;
  const length = metresPerSquare === null ? `${Number(p.summary.path_length).toFixed(1)} squares` : `${(Number(p.summary.path_length) * metresPerSquare).toFixed(1)} metres`;
  return `${name} checked ${looked} squares. Its path is ${length} long${p.summary.path_cost != null ? ` and costs ${Number(p.summary.path_cost).toFixed(1)}` : ''}.`;
}
