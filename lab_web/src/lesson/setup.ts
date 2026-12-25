// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: "Share this setup" of the playgrounds before this book (&setup=, V6 to V8), in the units of the part that shows it
 * now. A setting that the part no longer has is left out; a link that is broken opens the part as it always opens. The
 * rooms of the planning playground are read in DrawWalls.tsx, which still makes such links.
 */
export interface Setups {
  /** cm/s, and percent */
  motion: { left: number; right: number; noise: number };
  /** degrees, metres, centimetres, percent */
  sensing: { heading: number; range: number; noise: number; dropout: number };
  /** millimetres, centimetres */
  grasping: { item: 'canister' | 'paint_tin' | 'low_tin' | 'plastic_bottle'; offset: number; height: number };
  /** `lookahead` in metres */
  control: { mode: 'rpp' | 'dwa' | 'pid'; lookahead: number; crate: boolean; kp: number; ki: number; kd: number };
  dynamic: { left: 'nobody' | 'forklift'; place: 'head on' | 'crossing' };
  multirobot: { robots: '2' | '4'; right: 'prioritised' | 'cbs' };
}
type Old = Record<string, unknown>;
const within = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const oneOf = <T extends string>(v: unknown, of: readonly T[]): v is T => of.includes(v as T);
/** The old wheel speeds were in radians per second: 0.0585 metres of wheel for each. */
const speed = (radians: number) => Math.max(-10, Math.min(35, Math.round(5.85 * radians)));

const READ: { [K in keyof Setups]: (v: Old) => Setups[K] | null } = {
  motion: ({ left, right, drift }) => (within(left, -6, 6) && within(right, -6, 6) && within(drift, 0, .1) ? { left: speed(left), right: speed(right), noise: Math.round(100 * drift) } : null),
  sensing: ({ heading, range, noise, dropout }) => (within(heading, -180, 180) && within(range, 1, 10) && within(noise, 0, .5) && within(dropout, 0, .75) ? { heading, range, noise: Math.min(30, Math.round(100 * noise)), dropout: Math.round(100 * dropout) } : null),
  grasping: ({ item, offset, height }) => (oneOf(item, ['canister', 'paint_tin', 'low_tin', 'plastic_bottle']) && within(offset, -20, 20) && within(height, 0, .3) ? { item, offset, height: Math.round(100 * height) } : null),
  control: ({ mode, lookahead, obstacle, kp, ki, kd }) => (oneOf(mode, ['rpp', 'dwa', 'pid']) && within(lookahead, .25, 1.5) && typeof obstacle === 'boolean' && within(kp, .2, 8) && within(ki, 0, 2) && within(kd, 0, 5) ? { mode, lookahead, crate: obstacle, kp, ki, kd } : null),
  dynamic: ({ scene, rule }) => (oneOf(scene, ['lane', 'crossing']) && oneOf(rule, ['both', 'stop', 'none']) ? { left: rule === 'stop' ? 'forklift' : 'nobody', place: scene === 'lane' ? 'head on' : 'crossing' } : null),
  multirobot: ({ count, algorithm }) => (within(count, 2, 4) && oneOf(algorithm, ['independent', 'prioritised', 'cbs']) ? { robots: count === 4 ? '4' : '2', right: algorithm === 'prioritised' ? 'prioritised' : 'cbs' } : null),
};
/** What the link in `search` set for this playground; null: it is not one, or it is broken. */
export function setupOf<K extends keyof Setups>(kind: K, search = window.location.search): Setups[K] | null {
  const setup = new URLSearchParams(search).get('setup');
  if (!setup || setup.length > 2400) return null;
  try { const v = JSON.parse(setup) as unknown; return v && typeof v === 'object' ? READ[kind](v as Old) : null; } catch { return null; }
}
