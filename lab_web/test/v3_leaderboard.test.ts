// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V3 (Gautham, 2026-12-01): sampled entries say so on the board, with k of n runs, and the weekly full run.
 * v8.0.1 sweep: an ordinary change re-runs nothing (tools/r2/reverify_plan.py), so the words say when it re-runs.
 */
import { describe, expect, it } from 'vitest';
import { verificationText } from '../src/workbench/Leaderboard';

const WHEN = 'whenever its routes, its floor, its file or the version of the model or the verifier changes';

describe('the verification label', () => {
  it('names a sampled entry "k of n runs" and the weekly full re-verify', () => {
    expect(verificationText({ per_change: 'sample', checked: 12, total: 65, weekly_full: true }))
      .toBe(`every run re-verified weekly, and 12 of 65 runs ${WHEN}`);
  });
  it('says "all n runs" for an entry a re-verify re-runs in full', () => {
    expect(verificationText({ per_change: 'full', checked: 65, total: 65, weekly_full: true }))
      .toBe(`every run re-verified weekly, and all 65 runs ${WHEN}`);
    expect(verificationText({ per_change: 'full', checked: null, total: null, weekly_full: true }))
      .toBe(`every run re-verified weekly, and all its runs ${WHEN}`);
  });
  it('never says "on each change"', () => {
    for (const v of [{ per_change: 'sample' as const, checked: 1, total: 2, weekly_full: true }, { per_change: 'full' as const, checked: null, total: null, weekly_full: false }]) {
      expect(verificationText(v)).not.toMatch(/each change/);
    }
  });
});
