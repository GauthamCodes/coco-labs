// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V3 (Gautham, 2026-12-01): sampled entries say so on the board, with k of n runs, and the weekly full run. */
import { describe, expect, it } from 'vitest';
import { verificationText } from '../src/workbench/Leaderboard';

describe('the verification label', () => {
  it('names a sampled entry "sample-verified (k of n runs)" and the weekly full re-verify', () => {
    expect(verificationText({ per_change: 'sample', checked: 12, total: 65, weekly_full: true }))
      .toBe('sample-verified (12 of 65 runs) on each change; every run re-verified weekly');
  });
  it('says "fully re-verified" for an entry each change re-runs in full', () => {
    expect(verificationText({ per_change: 'full', checked: 65, total: 65, weekly_full: true }))
      .toBe('fully re-verified (65 runs) on each change; every run re-verified weekly');
    expect(verificationText({ per_change: 'full', checked: null, total: null, weekly_full: true }))
      .toBe('fully re-verified on each change; every run re-verified weekly');
  });
});
