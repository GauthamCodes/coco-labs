// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * QA 2026-12-29: the few rules of the experiment form that are worth a test of their own. The planner (coco_lab.experiments.plan)
 * still decides what runs; these only keep the form from offering what it would refuse or do twice.
 */
import { applies, COMMON_PARAMS, META, type ExperimentSpec, type ParamDef } from './spec';

/** The usual value, as the form writes it. */
export const usualText = (def: ParamDef) => (Array.isArray(def.default) ? def.default.join(', ') : String(def.default));

/** A setting's choices besides the usual one, which the list already offers as "… (as usual)". */
export const otherChoices = (def: ParamDef) => (def.choices ?? []).filter((c) => String(c) !== usualText(def));

/** The settings a sweep can vary: numbers that do something for one of the methods, the common ones first. */
export function sweepable(spec: ExperimentSpec): string[] {
  const table = META.params[spec.family], common = COMMON_PARAMS[spec.family];
  const keys = Object.keys(table).filter((k) => (table[k].type === 'float' || table[k].type === 'int') && spec.algorithms.some((a) => applies(spec.family, a.name, k)));
  return [...keys.filter((k) => common.includes(k)), ...keys.filter((k) => !common.includes(k))];
}

/** Three values around the usual one that the planner accepts: an int stays whole, every value within its limits, none twice. */
function around(def: ParamDef): number[] {
  if (def.choices) return def.choices.filter((c): c is number => typeof c === 'number');
  const d = Number(def.default), lo = def.min ?? -Infinity, hi = def.max ?? Infinity;
  const raw = d === 0 ? [0, 0.5, 1] : [d * 0.8, d, d * 1.2];
  const fit = raw.map((x) => Math.min(hi, Math.max(lo, def.type === 'int' ? Math.round(x) : +x.toPrecision(3))));
  if (def.type === 'int' && new Set(fit).size < 3) fit.splice(0, 3, ...[d - 1, d, d + 1].map((x) => Math.min(hi, Math.max(lo, x))));
  return [...new Set(fit)];
}

/** What "Choose a setting to vary" (or "Vary a second one") starts with: a setting not varied yet, or null when none is left. */
export function sweepStart(spec: ExperimentSpec, used: readonly string[]): { name: string; values: number[] } | null {
  const name = sweepable(spec).find((k) => !used.includes(k));
  return name === undefined ? null : { name, values: around(META.params[spec.family][name]) };
}

/** What "Run a random 10% again" found. */
export function verifyWords(checked: number, bad: readonly number[]): string {
  return bad.length
    ? `${bad.length} of ${checked} came out different (run${bad.length === 1 ? '' : 's'} ${bad.join(', ')}). Please report this.`
    : `${checked} run${checked === 1 ? '' : 's'} chosen at random came out the same: every hash chain and count matches.`;
}
