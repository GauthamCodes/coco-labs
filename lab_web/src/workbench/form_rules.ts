// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * QA 2026-12-29: the few rules of the experiment form that are worth a test of their own. The planner (coco_lab.experiments.plan)
 * still decides what runs; these only keep the form from offering what it would refuse or do twice.
 */
import type { ExperimentSpec, ParamDef } from './spec';

/** The usual value, as the form writes it. */
export const usualText = (def: ParamDef) => (Array.isArray(def.default) ? def.default.join(', ') : String(def.default));

/** A setting's choices besides the usual one, which the list already offers as "… (as usual)". */
export const otherChoices = (def: ParamDef) => (def.choices ?? []).filter((c) => String(c) !== usualText(def));

/** What "Run a random 10% again" found. */
export function verifyWords(checked: number, bad: readonly number[]): string {
  return bad.length
    ? `${bad.length} of ${checked} came out different (run${bad.length === 1 ? '' : 's'} ${bad.join(', ')}). Please report this.`
    : `${checked} run${checked === 1 ? '' : 's'} chosen at random came out the same: every hash chain and count matches.`;
}

/** What to do when the experiment in a link comes out differently. A link does not say when it was made, and v8.0.1 repaired how a visitor's own file is run and measured. */
export const linkDiffers = (spec: ExperimentSpec) => (spec.algorithms.some((a) => a.name === 'user')
  ? 'A file of your own is in it. Version 8.0.1 repaired how such files are run, so a link from before can differ. If this one is newer, please report it.'
  : 'Please report this.');
