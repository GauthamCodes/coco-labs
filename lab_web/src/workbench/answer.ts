// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import type { Summary } from './Results';

const number = (value: number) => String(Number(value.toPrecision(5)));
export const percent = (value: number) => `${number(value * 100)}%`;

/** Describe exactly one preselected metric on two methods in a complete, paired experiment. */
export function finding(summary: Summary, metric: string, description: string, names: ReadonlyMap<string, string>) {
  if (!summary.complete || summary.groups.length !== 2 || summary.paired.length !== 1) return null;
  const [comparison] = summary.paired;
  const pair = comparison.metrics[metric];
  const groupWords = summary.groups.map(group => {
    const values = group.metrics[metric], interval = group.success;
    const who = names.get(group.algorithm) ?? group.algorithm;
    const outcome = `It succeeded in ${group.successes} of ${group.n} runs` +
      (interval ? ` (95% interval ${percent(interval.low)} to ${percent(interval.high)}).` : '.');
    if (!values || values.median === null || values.q1 === null || values.q3 === null) {
      return `${who} had no measured values for this metric. ${outcome}`;
    }
    return `${who} had a median of ${number(values.median)} ` +
      `(middle half ${number(values.q1)} to ${number(values.q3)}, ${values.n} measured runs). ${outcome}`;
  });
  const [a, b] = [comparison.a, comparison.b].map(id => names.get(id) ?? id);
  let result: string;
  if (!pair?.n_pairs) result = 'No paired measurements were available for this metric.';
  else if (!pair.n_nonzero) result = `All ${pair.n_pairs} paired differences were zero` +
    (pair.n_rounding_ties ? ` (${pair.n_rounding_ties} of them only after ignoring floating-point rounding smaller than one part in a billion)` : '') +
    '. The statistical test is undefined when all pairs tie.';
  else {
    const difference = pair.hodges_lehmann ?? pair.median_diff;
    const p = pair.p_holm ?? pair.p;
    result = `Across ${pair.n_pairs} matched routes${pair.n_excluded ? ` (${pair.n_excluded} excluded for missing values)` : ''}, ` +
      `the estimated difference (${a} minus ${b}) was ${difference === null ? 'unavailable' : number(difference)}` +
      `${pair.rank_biserial === null ? '' : `, with rank-biserial effect size ${number(pair.rank_biserial)}`}. ` +
      (p === null ? 'There was too little information to run the paired test.' :
        `${pair.verdict === 'significant difference' ? 'The paired test found a significant difference' : 'The paired test found no significant difference'} (p = ${number(p)}).`);
  }
  return `${description}. ${groupWords.join(' ')} ${result}`;
}
