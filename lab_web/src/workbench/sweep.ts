// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** What the form does with a setting that is varied (v8.0.1): values it can take, another one second, and none that no method has. */
import { applies, type AlgorithmSpec, type ExperimentSpec, type ParamDef } from './spec';

type Varied = NonNullable<ExperimentSpec['sweep']>['params'][number];

/** Values to begin with: the ones there are, or the usual one with a fifth less and a fifth more, whole where only whole numbers go. */
export function firstValues(d: ParamDef): (number | string)[] {
  if (d.choices) return d.choices;
  const usual = Number(d.default), near = usual === 0 ? [0, 0.1, 0.2] : [usual * 0.8, usual, usual * 1.2];
  const can = near.map((x) => (d.type === 'int' ? Math.round(x) : +x.toPrecision(3))).filter((x) => x >= (d.min ?? -Infinity) && x <= (d.max ?? Infinity));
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
