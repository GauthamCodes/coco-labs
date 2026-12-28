// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * A gamepad, read once a picture: the left stick drives, the right trigger is throttle and the left one brake.
 *
 * 2026-12-28: the dead zone is radial and scaled (gamedeveloper.com, "Doing thumbstick dead zones right"). Axis by axis, as
 * before, a slight diagonal push snapped to driving straight or to turning only, and the speed jumped from 0 to 0.12 at the
 * zone's edge. And the pad that drives is the one used last: the first in the browser's list may be an idle one.
 * The result is (forward, turn) in [-1, 1], as the touch stick's; the session scales it to COCO's real limits.
 */

import { heldLongEnough, STOP_HOLD_MS } from '../game/hold';

export const PAD_DEAD = 0.15;
/** A trigger counts once it is pressed this far. */
export const TRIGGER = 0.05;

type PadLike = Pick<Gamepad, 'axes' | 'buttons' | 'timestamp' | 'connected' | 'mapping'>;

/** Inside the dead zone nothing; outside it the rest of the way, from 0 at its edge to 1 at the rim. Never more than 1. */
export function scaledRadial(x: number, y: number, dead: number = PAD_DEAD): [number, number] {
  const m = Math.hypot(x, y);
  if (!(m > dead)) return [0, 0];
  const k = Math.min(1, (m - dead) / (1 - dead)) / m;
  return [x * k + 0, y * k + 0];
}

/** The pad that was used last (its timestamp is its newest input), connected. */
export function pickPad<T extends Pick<Gamepad, 'timestamp' | 'connected'>>(pads: readonly (T | null | undefined)[] | null | undefined): T | null {
  let best: T | null = null;
  for (const g of pads ?? []) if (g && g.connected !== false && (!best || g.timestamp > best.timestamp)) best = g;
  return best;
}

export function padDrive(gp: PadLike): { forward: number; turn: number; pressed: boolean[] } {
  const [x, y] = scaledRadial(gp.axes[0] ?? 0, gp.axes[1] ?? 0);
  const rt = gp.buttons[7]?.value ?? 0, lt = gp.buttons[6]?.value ?? 0;
  const forward = rt > TRIGGER || lt > TRIGGER ? Math.max(-1, Math.min(1, rt - lt)) : -y;
  return { forward: forward + 0, turn: -x + 0, pressed: gp.buttons.map((b) => b.pressed) };
}

/**
 * 2026-12-28: the B button is STOP, as the red sign is. Pressed, it stops at once. Stopped, it lets COCO drive again only when
 * it has been held for STOP_HOLD_MS and is let go (game/hold.ts), never on a press: B pressed twice in a hurry used to stop
 * and let go again. Times are the pad's own (Gamepad.timestamp) or the page's clock, in ms.
 */
export class PadStop {
  private down: number | null = null;
  constructor(private holdMs = STOP_HOLD_MS) {}
  /** B went down; `stopped`: whether COCO is stopped now. */
  press(now: number, stopped: boolean): 'stop' | null {
    if (!stopped) { this.down = null; return 'stop'; }
    this.down = now;
    return null;
  }
  /** B came up; `stopped`: whether COCO is still stopped. */
  lift(now: number, stopped: boolean): 'release' | null {
    const from = this.down;
    this.down = null;
    return stopped && heldLongEnough(from, now, this.holdMs) ? 'release' : null;
  }
  /** whether a hold now under way is long enough, to say "Let go" */
  held(now: number): boolean { return this.down !== null && now - this.down >= this.holdMs; }
  get holding() { return this.down !== null; }
}
