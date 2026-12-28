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
