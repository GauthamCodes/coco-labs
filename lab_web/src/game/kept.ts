// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: the one drive that is ready, or getting ready, while nobody drives it yet: Home makes it, the driving page takes it. Nothing heavy is
 * imported here, so that every page can ask.
 */
import type { Stage } from './stage';

let kept: Stage | null = null;
/** Keep it for whoever drives next. One that nobody takes before the next page is there is given up. */
export function keep(stage: Stage) { if (kept !== stage) kept?.dispose(); kept = stage; }
export function giveUp(stage: Stage) { setTimeout(() => { if (kept === stage) { kept = null; stage.dispose(); } }, 0); }
export const isKept = (stage?: Stage) => (stage ? kept === stage : kept !== null);
/** The one that is ready for this drive, if there is one; any other is given up. */
export function take(name: string): Stage | null {
  const s = kept;
  kept = null;
  if (s && s.name !== name) { s.dispose(); return null; }
  return s;
}
