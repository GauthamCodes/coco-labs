// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V8 close: STOP's hold-to-release, measured by the input's own timestamps.
 *
 * A timer alone decided the hold: it fires STOP_HOLD_MS after the finger went down, if the page is free to run it.
 * When the main thread is blocked (CI's software WebGL blocked it 1.5-5 s), the timer and the finger's release wait
 * behind the same task, the browser dispatches input first, and pointerup cancelled a hold that had in fact lasted
 * 1.5 s. Pointer events carry the time the input happened (Event.timeStamp, the same clock for down and up), so on
 * release the hold is judged by how long the finger was really down. The timer still releases a finger that stays.
 */
export const STOP_HOLD_MS = 600;

/** True when a finger that went down at `downTs` and came up at `upTs` (Event.timeStamp, ms) held long enough. */
export function heldLongEnough(downTs: number | null, upTs: number, holdMs = STOP_HOLD_MS): boolean {
  return downTs !== null && Number.isFinite(downTs) && Number.isFinite(upTs) && upTs - downTs >= holdMs;
}
