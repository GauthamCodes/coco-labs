// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** The best of each challenge, kept in this browser under the keys they always had. */
import type { ActivityId, ActivityState } from '../game/activities';
import { colourBestKey } from '../game/fetch_colour';
import type { PlayPlanner } from '../game/planners';
import { FETCH_RUSH_RULES, type FetchRushMode } from '../game/rules_view';
import type { FetchColourId, GameKind } from '../game/session';
import { readRaw, writeRaw } from '../prefs';

const read = <T,>(key: string): T | null => { try { const raw = readRaw(key); return raw ? JSON.parse(raw) as T : null; } catch { return null; } };

// -- the challenges that begin in place: seconds of the model's own time (V6.2's keys; a race has one for each level) ----
const key = (world: string, id: ActivityId, level?: string) => `coco.play.best.v1.v6-activity.${world}.${id}${level ? `.${level}` : ''}`;
/** For "Where is COCO?" the best is how close it was, not how fast. */
const measure = (id: ActivityId) => (id === 'lost' ? 'off_m' : 'time_s');

/**
 * v8.0.0 kept a Park of a second or two that was begun in the bay or right beside it: that was no drive, and no drive can beat it (v8.0.1).
 * The nearest bay is 1.5 m from the start (setupActivity), and 15 cm off is allowed, so no drive like the first one is shorter than this.
 */
export const LEAST_PARK_M = 1.3;
const noDrive = (id: ActivityId, r: Record<string, number>) => id === 'park' && r.driven_m < LEAST_PARK_M;
export function readActivityBest(world: string | null, id: ActivityId, level?: string): number | null {
  const r = world ? read<Record<string, number>>(key(world, id, level)) : null, v = r && !noDrive(id, r) ? r[measure(id)] : null;
  return typeof v === 'number' ? v : null;
}
/** Keep a finished challenge when it beats the best (worlds from the editor keep none). True: a new best. */
export function keepActivityBest(world: string | null, a: ActivityState): boolean {
  const level = a.setup.race?.id, now = a.result?.[measure(a.id)];
  if (!world || typeof now !== 'number') return false;
  const old = readActivityBest(world, a.id, level);
  if (old !== null && old <= now) return false;
  return writeRaw(key(world, a.id, level), JSON.stringify(a.result));
}

// -- the rounds: one for each round, number of orders and planner, because only like can be compared with like ------------
export interface RoundBest { stars: number; net: number; time: number }
export interface RoundId { game: GameKind; seed: number; mode: FetchRushMode; planner: PlayPlanner; colour?: FetchColourId }
export const roundKey = (r: RoundId) => (r.game === 'fetch_colour' ? colourBestKey(r.colour ?? 'red', r.planner)
  : `coco.play.best.v1.g1-fetch-rush.r${FETCH_RUSH_RULES}-${r.mode}.seed-${r.seed}${r.planner === 'astar' ? '' : `.planner-${r.planner}`}`);
export const readRoundBest = (r: RoundId): RoundBest | null => (r.game === 'rush_hour' ? null : read<RoundBest>(roundKey(r)));
/** Better: more stars (coco_lab.games.stars), and with as many, more delivered or less time. */
export function keepRoundBest(r: RoundId, now: RoundBest): boolean {
  if (r.game === 'rush_hour') return false;
  const old = readRoundBest(r);
  if (old && (old.stars > now.stars || (old.stars === now.stars && (old.net > now.net || (old.net === now.net && old.time <= now.time))))) return false;
  return writeRaw(roundKey(r), JSON.stringify(now));
}
