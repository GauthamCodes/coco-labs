// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V3 (Gautham, 2026-12-01): sampled entries say so on the board, with k of n runs, and the weekly full run.
 * v8.0.1 sweep: an ordinary change re-runs nothing (tools/r2/reverify_plan.py), so the words say when it re-runs.
 */
import { describe, expect, it } from 'vitest';
import { verificationText } from '../src/workbench/Leaderboard';

const WHEN = 'whenever its routes, its floor, its file or the version of the model or the verifier changes';

describe('how an entry is checked', () => {
  // v8.0.1: it said "on each change", and most changes re-run nothing (tools/r2/reverify_plan.py)
  it('a sample of a large one, and all of it once a week', () => {
    expect(verificationText({ per_change: 'sample', checked: 12, total: 65, weekly_full: true })).toBe(`12 of its 65 runs are done again ${WHEN}, and all of them once a week.`);
  });
  it('every run of a small one', () => {
    expect(verificationText({ per_change: 'full', checked: 65, total: 65, weekly_full: true })).toBe(`All 65 runs are done again ${WHEN}, and all once a week.`);
    expect(verificationText({ per_change: 'full', checked: null, total: null, weekly_full: false })).toBe(`All its runs are done again ${WHEN}.`);
  });
  it('never says "on each change"', () => {
    for (const v of [{ per_change: 'sample' as const, checked: 1, total: 2, weekly_full: true }, { per_change: 'full' as const, checked: null, total: null, weekly_full: false }]) {
      expect(verificationText(v)).not.toMatch(/each change/);
    }
  });
});
