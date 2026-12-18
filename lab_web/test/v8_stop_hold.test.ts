// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { HOLD_LATE_MS, heldLongEnough, holdTimerDecision, STOP_HOLD_MS } from '../src/game/hold';

describe('STOP hold-to-release by input timestamps (V8 close)', () => {
  it('a hold of at least STOP_HOLD_MS releases, even if the page only sees the release late', () => {
    expect(heldLongEnough(1000, 1000 + STOP_HOLD_MS)).toBe(true);
    expect(heldLongEnough(1000, 2500)).toBe(true);
  });
  it('a tap or a short hold does not release', () => {
    expect(heldLongEnough(1000, 1000 + STOP_HOLD_MS - 1)).toBe(false);
    expect(heldLongEnough(1000, 1100)).toBe(false);
  });
  it('no hold in progress (already released by the timer, or never started) does not release again', () => {
    expect(heldLongEnough(null, 5000)).toBe(false);
  });
  it('rejects non-finite timestamps', () => {
    expect(heldLongEnough(Number.NaN, 5000)).toBe(false);
    expect(heldLongEnough(1000, Number.POSITIVE_INFINITY)).toBe(false);
  });
});

describe('the hold timer releases only when it ran on time (V8 close)', () => {
  it('on time, with the finger down: release', () => {
    expect(holdTimerDecision(600, 600, true)).toBe('release');
    expect(holdTimerDecision(600, 600 + HOLD_LATE_MS, true)).toBe('release');
  });
  it('late (the page was stalled; a lift may be queued): look again, never release', () => {
    expect(holdTimerDecision(600, 600 + HOLD_LATE_MS + 1, true)).toBe('recheck');
    expect(holdTimerDecision(600, 3000, true)).toBe('recheck');
  });
  it('the finger is already up: nothing', () => {
    expect(holdTimerDecision(600, 600, false)).toBe('none');
    expect(holdTimerDecision(600, 3000, false)).toBe('none');
  });
});
