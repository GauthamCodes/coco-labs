// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** The best time for each in-world challenge, kept in this browser (V6.2's keys, unchanged). */
import type { ActivityId, ActivityState } from '../game/activities';
import { readRaw, writeRaw } from '../prefs';

const key = (world: string, id: ActivityId) => `coco.play.best.v1.v6-activity.${world}.${id}`;

/** Seconds of the model's own time, or null. */
export function readActivityBest(world: string | null, id: ActivityId): number | null {
  if (!world) return null;
  try { const raw = readRaw(key(world, id)); const v = raw ? (JSON.parse(raw) as { time_s: number }).time_s : null; return typeof v === 'number' ? v : null; } catch { return null; }
}

/** Keep a finished challenge's time when it beats the best (levels from the editor keep none). True: a new best. */
export function keepActivityBest(world: string | null, a: ActivityState): boolean {
  if (!world || !a.result || typeof a.result.time_s !== 'number') return false;
  const old = readActivityBest(world, a.id);
  if (old !== null && old <= a.result.time_s) return false;
  return writeRaw(key(world, a.id), JSON.stringify(a.result));
}
