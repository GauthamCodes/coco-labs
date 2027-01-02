// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * A sentence about what just happened (M2.2), read off what the model or the recording put out. It computes nothing:
 * the numbers are the batch's.
 */

import type { LensId } from './registry';
import type { FamilyBatch, FamilyStore } from './store';

const num = (b: FamilyBatch | null, k: string, i = 0): number | null => {
  const c = b?.columns[k] as ArrayLike<number> | undefined;
  return c && c.length > i ? Number(c[i]) : null;
};
const str = (b: FamilyBatch | null, k: string, i = 0): string | null => {
  const c = b?.columns[k] as string[] | undefined;
  return c && c.length > i ? c[i] : null;
};

/** How long a sentence stays, in ticks (three seconds). */
const STAYS = 30;
/** The last thing worth saying about `lens` up to `tick`, or null when nothing happened lately. */
export function lately(lens: LensId, store: FamilyStore, tick: number): string | null {
  for (let t = tick; t > tick - STAYS; t--) { const said = caption(lens, store, t); if (said) return said; }
  return null;
}

/** The sentence for `lens` at `tick`, or null when nothing worth one happened then. */
export function caption(lens: LensId, store: FamilyStore, tick: number): string | null {
  const at = (ch: string) => store.at(ch, tick).at(-1) ?? null;
  if (lens === 'localise') {
    const u = at('coco.localise.particles.update.v1');
    const inj = num(u, 'injected');
    // fixed injection (coco_lab.localise) keeps no averages: both stay 0, and it adds guesses whatever the fit
    if (inj && inj > 0) return num(u, 'w_slow') === 0 && num(u, 'w_fast') === 0 ? `It adds ${inj} random guesses, as it always does.`
      : `Nothing fits as well as it did, so COCO adds ${inj} random guesses in case it is lost.`;
    const e = at('coco.localise.ekf.update.v1');
    const gated = num(e, 'beams_gated');
    if (gated && gated > 0) return `It ignores ${gated} laser beams that do not agree with where it thinks it is.`;
    return null;
  }
  if (lens === 'map') {
    const n = at('coco.map.slam.nodes.v1');
    if (n && n.scalars.stage === 'optimised') return 'COCO recognised a place, and moves its whole drive so that the two fit.';
    return null;
  }
  if (lens === 'move') {
    const c = at('coco.control.local.command.v1');
    const st = str(c, 'status');
    // a recorded Lab 5 cycle (M2.7): 'eval' carries Nav2's own counts, 'rollout*' only a drawing
    if (st === 'eval') {
      const nv = num(c, 'n_valid'); const nc = num(c, 'n_candidates');
      return nv === null || nv < 0 ? `Nav2 tried ${nc} moves here.` : `Nav2 tried ${nc} moves here, and could use ${nv}.`;
    }
    if (st?.startsWith('rollout')) return null;
    if (st && st !== 'ok') {
      const nc = num(c, 'n_candidates');
      return st === 'no_valid_candidate' ? `None of its ${nc} moves is safe, so COCO stops.`
        : st === 'path_outside_window' ? 'From where COCO believes it is, there is no path to follow.'
          : null;   // a recording's own notes are not for a reader; they are among the numbers
    }
    return null;
  }
  if (lens === 'decide') {
    const o = at('coco.decide.search.observation.v1');
    if (o) {
      const found = (o.columns.found as boolean[])[0];
      return found ? 'Found: it is in this bay.' : 'It is not to be seen here. That bay becomes less likely, and the others more.';
    }
    return null;
  }
  return null;
}
