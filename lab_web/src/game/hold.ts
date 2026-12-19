// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V8 close: STOP's hold-to-release, measured by the input's own timestamps.
 *
 * A timer alone decided the hold: it fires STOP_HOLD_MS after the finger went down, if the page is free to run it.
 * When the main thread is blocked (CI's software WebGL blocked it 1.5-5 s), the finger's down and up can reach the
 * page together: the timer started on the down and the up cancelled it, refusing a hold that had lasted 1.5 s. Pointer events carry the time the input happened (Event.timeStamp, the same clock for down and up), so on
 * release the hold is judged by how long the finger was really down.
 *
 * The hold releases on the lift ONLY. A second attempt kept a timer that released a finger still down, when the
 * timer ran on time, and looked again when it ran late. CI still released a 200 ms tap 4 times in 20: there the
 * lift can wait in the browser's input path after the page is free again, and a page cannot know of input it has
 * not been given. So a timer only tells the person the hold is long enough ("LET GO"); letting go releases.
 */
export const STOP_HOLD_MS = 600;

/** True when a finger that went down at `downTs` and came up at `upTs` (Event.timeStamp, ms) held long enough. */
export function heldLongEnough(downTs: number | null, upTs: number, holdMs = STOP_HOLD_MS): boolean {
  return downTs !== null && Number.isFinite(downTs) && Number.isFinite(upTs) && upTs - downTs >= holdMs;
}

