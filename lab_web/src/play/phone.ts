// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { isBool, readPref } from '../prefs';

/** A touch screen and no mouse: a phone or a tablet. */
export const isPhone = () => navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches;
/** A phone and not a tablet: its shorter side is under 600 px. V10: COCO is driven there with the phone held sideways. */
export const isHandset = () => isPhone() && Math.min(screen.width, screen.height) < 600;
export const phoneFrameCap = () => readPref('phone120', false, isBool) ? 120 : 60;

type Turnable = ScreenOrientation & { lock?: (to: string) => Promise<void> };
export const UPRIGHT = '(orientation: portrait)';
const sideways = () => !matchMedia(UPRIGHT).matches;

/** Somebody would rather drive with the phone upright: for this visit nobody asks again. */
let upright = false;
export const drivesUpright = () => upright;
export const driveUpright = () => { upright = true; };

/** The last start or end of a drive: what is still on its way for an earlier one has to give way. */
let now = 0, turning: Promise<boolean> | null = null;
/** While the screen is on its way, after a tap: whether it will stand sideways. */
export const isTurning = () => turning;

/** Until the screen has turned; a browser says it is locked a few pictures before the page is as wide as it will be. */
const turned = () => sideways() ? Promise.resolve(true) : new Promise<boolean>((ok) => {
  const m = matchMedia(UPRIGHT), end = () => { m.removeEventListener('change', end); ok(sideways()); };
  m.addEventListener('change', end); setTimeout(end, 900);
});

/**
 * Somebody starts to drive, in this very tap: only in a tap does a phone give a page its whole screen, and only then can the page turn it sideways.
 * What comes back: whether it stands as it should. A browser may refuse (an iPhone does): then the drive asks for the phone to be turned (drive/Turn.tsx).
 */
export function enterPhonePlay(): Promise<boolean> {
  if (!isPhone()) return Promise.resolve(true);
  const mine = ++now, turn = isHandset() && !upright;
  const on = (async () => {
    let locked = false;
    try { if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch { /* the browser refuses */ }
    if (mine === now && turn) try { const o = screen.orientation as Turnable | undefined; if (o?.lock) { await o.lock('landscape'); locked = true; } } catch { /* it refuses this too */ }
    if (mine !== now) { if (!wanted) await release(); return false; }   // (somebody has left the drive meanwhile, or begun another)
    return !turn || (locked ? turned() : sideways());
  })();
  wanted = been = true;
  turning = on;
  void on.finally(() => { if (turning === on) turning = null; });
  return on;
}

/** Whether the page that is open is a drive; whether there has been one. */
let wanted = false, been = false;
/**
 * A page to read is held as one likes, in the browser's own window. main.tsx calls this for every page that is not a drive, whichever way it was
 * reached: so no way back leaves the phone stuck sideways, not even one that comes while the screen is still turning.
 */
export async function leavePhonePlay() {
  if (!been && !(typeof document !== 'undefined' && document.fullscreenElement)) return;
  now++; wanted = false;
  await release();
}
async function release() {
  if (typeof document !== 'undefined' && document.fullscreenElement) try { await document.exitFullscreen(); } catch { /* already out */ }
  const o = screen.orientation as Turnable | undefined;
  // (the app on a home screen turns without full screen, and keeps its lock until another takes its place)
  try { if (o?.lock) await o.lock('any'); else o?.unlock(); } catch { try { o?.unlock(); } catch { /* it cannot */ } }
}

/** Rendering only: the model's dt and hash clock are never rescaled. */
export class FrameGate {
  private next = 0;
  reset() { this.next = 0; }
  due(now: number, cap: number) {
    const interval = 1000 / cap;
    if (this.next && now + 0.1 < this.next) return false;
    // Preserve the phase on high-refresh displays, avoiding 60→40 fps quantisation.
    this.next = this.next && now - this.next < interval ? this.next + interval : now + interval;
    return true;
  }
}
