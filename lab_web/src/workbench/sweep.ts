// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** What the form does with a setting that is varied (v8.0.1): values it can take, another one second, and none that no method has. */
import { applies, COMMON_PARAMS, META, type AlgorithmSpec, type ExperimentSpec, type ParamDef } from './spec';

type Varied = NonNullable<ExperimentSpec['sweep']>['params'][number];

/** The settings that can be varied: numbers that do something for one of the methods, the common ones first. */
export function sweepable(spec: ExperimentSpec): string[] {
  const table = META.params[spec.family], common = COMMON_PARAMS[spec.family];
  const keys = Object.keys(table).filter((k) => (table[k].type === 'float' || table[k].type === 'int') && spec.algorithms.some((a) => applies(spec.family, a.name, k)));
  return [...keys.filter((k) => common.includes(k)), ...keys.filter((k) => !common.includes(k))];
}

/** Values to begin with: the ones there are, or the usual one with a fifth less and a fifth more, whole (one less, one more) where only whole numbers go. */
export function firstValues(d: ParamDef): (number | string)[] {
  if (d.choices) return d.choices;
  const usual = Number(d.default), near = usual === 0 ? [0, 0.1, 0.2] : [usual * 0.8, usual, usual * 1.2];
  let can = near.map((x) => (d.type === 'int' ? Math.round(x) : +x.toPrecision(3)));
  if (d.type === 'int' && new Set(can).size < 3) can = [usual - 1, usual, usual + 1];
  can = can.filter((x) => x >= (d.min ?? -Infinity) && x <= (d.max ?? Infinity));
  return [...new Set(can)].sort((a, b) => a - b);
}

/** The first setting that is not varied yet. */
export const oneOf = (keys: string[], varied: Varied[]): string | undefined => keys.find((k) => !varied.some((p) => p.name === k));

/** The experiment with these methods: a setting that none of them has is not varied any more. */
export function withMethods(spec: ExperimentSpec, algorithms: AlgorithmSpec[]): ExperimentSpec {
  const next = { ...spec, algorithms }, params = (spec.sweep?.params ?? []).filter((p) => algorithms.some((a) => applies(spec.family, a.name, p.name)));
  if (params.length) next.sweep = { params }; else delete next.sweep;
  return next;
}
