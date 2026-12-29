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

/** Whether somebody is using this pad: a button down, or the stick or a trigger pushed out of its rest. */
const used = (gp: PadLike) => gp.buttons.some((b) => b.pressed) || scaledRadial(gp.axes[0] ?? 0, gp.axes[1] ?? 0).some(Boolean) || [6, 7].some((k) => (gp.buttons[k]?.value ?? 0) > TRIGGER);
/**
 * Which pad drives (v8.0.1): the one used last, and it keeps the wheel until it is at rest and another one is really used. By its time alone, a stick held
 * still lost to any tremble of a second pad, and COCO stopped. `other`: this is not the pad of the picture before (another one, or it is gone), so what was held
 * on that one counts no more.
 */
export class PadInUse<T extends PadLike & Pick<Gamepad, 'index'> = Gamepad> {
  private index: number | null = null;
  pick(pads: readonly (T | null | undefined)[] | null | undefined): { pad: T | null; other: boolean } {
    const now = (pads ?? []).find((g) => g && g.connected !== false && g.index === this.index) ?? null;
    let pad = now;
    if (!pad) pad = pickPad(pads);
    else if (!used(pad)) pad = pickPad((pads ?? []).filter((g) => g && g.index !== this.index && used(g))) ?? pad;
    const other = pad !== now || (!pad && this.index !== null);
    this.index = pad?.index ?? null;
    return { pad, other };
  }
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

/**
 * 2026-12-29: what the gamepad's stick sends, once a picture. It drives only what it started: a pad lying idle used to send
 * (0, 0) at every picture and so stopped a drive by the touch stick or the keys; a pad that was lost while it drove (unplugged,
 * its battery flat) left its last command running. A page or the map stops its drive, and the stick has to come back to the
 * middle before it drives again (as a held key has to be lifted, drive/held.ts).
 */
export class PadDrive {
  driving = false;
  private neutral = false;
  /** `d`: the pad's (forward, turn), or null when there is no pad; `allowed`: nothing is open over the world. A command to send, or null. */
  step(d: { forward: number; turn: number } | null, allowed: boolean): [number, number] | null {
    const moving = !!d && !!(d.forward || d.turn);
    if (!d || !allowed) {
      if (d && moving) this.neutral = true;
      return this.stop();
    }
    if (!moving) { this.neutral = false; return this.stop(); }
    if (this.neutral) return null;
    this.driving = true;
    return [d.forward, d.turn];
  }
  /** the window lost the focus, or a page let go of everything: forget the drive without sending */
  letGo(needsCentre = false) { this.driving = false; if (needsCentre) this.neutral = true; }
  private stop(): [number, number] | null {
    if (!this.driving) return null;
    this.driving = false;
    return [0, 0];
  }
}
