// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V8 close: STOP's hold-to-release, measured by the input's own timestamps.
 *
 * A timer alone decided the hold: it fires STOP_HOLD_MS after the finger went down, if the page is free to run it.
 * When the main thread is blocked (CI's software WebGL blocked it 1.5-5 s), the timer and the finger's release wait
 * behind the same task, the browser dispatches input first, and pointerup cancelled a hold that had in fact lasted
 * 1.5 s. Pointer events carry the time the input happened (Event.timeStamp, the same clock for down and up), so on
 * release the hold is judged by how long the finger was really down.
 *
 * The timer still releases a finger that stays down, but only when it runs on time. A late timer means the page
 * was stalled, and the finger's lift may be queued behind that stall: CI released a 200 ms tap this way. So a
 * late timer does not decide; it looks again HOLD_RECHECK_MS later, by which time a queued lift has been handled
 * (and has decided, by its timestamps). Yielding one frame was not enough: Chrome ran the frame before the lift.
 */
export const STOP_HOLD_MS = 600;

/** True when a finger that went down at `downTs` and came up at `upTs` (Event.timeStamp, ms) held long enough. */
export function heldLongEnough(downTs: number | null, upTs: number, holdMs = STOP_HOLD_MS): boolean {
  return downTs !== null && Number.isFinite(downTs) && Number.isFinite(upTs) && upTs - downTs >= holdMs;
}

/** A hold timer that runs more than this late (ms) found the page stalled, with input possibly queued. */
export const HOLD_LATE_MS = 100;
/** How long a late hold timer waits before it looks again (ms). */
export const HOLD_RECHECK_MS = 150;

/** What the hold timer does when it runs at `now`, due at `dueAt`: release, or look again (the page was stalled). */
export function holdTimerDecision(dueAt: number, now: number, fingerDown: boolean): 'release' | 'recheck' | 'none' {
  if (!fingerDown) return 'none';
  return now - dueAt > HOLD_LATE_MS ? 'recheck' : 'release';
}
