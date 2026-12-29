// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: what stays on the world while driving: the map with the speed under it, the label with Pause, the stick, one action
 * button, and STOP. Everything else is behind Pause or comes only when it is needed.
 * A button is called what is written on it, for voice control and screen readers too.
 */
import type { ReactNode } from 'react';
import type { Evidence } from '../design/evidence';
import { EvidenceLabel } from '../design/EvidenceLabel';
import type { Action } from './action';

export function Speed({ v, live }: { v: number; live: string }) {
  return <p className="dr-speed" data-testid="speed"><b className="v">{Math.abs(v).toFixed(2)}</b> <span><span className="dr-unit">metres a second{v < -0.002 && ', back'}</span><abbr title="metres a second">m/s</abbr></span>
    {live && <span className="dr-sim" data-testid="v8-sim-speed">{live}</span>}</p>;
}

/** ROS's yaw, in whole degrees from 0 to 359: 0° along the map's x axis, counter-clockwise positive (REP 103). */
export function yawDegrees(yaw: number): number {
  const d = Math.round((yaw * 180) / Math.PI) % 360;
  return (d + 360) % 360;
}

/** How far the goal is, and how far to turn to face it: up is straight ahead, positive to the left (as ROS turns). */
export function goalReadout(pose: readonly number[] | null, goal: readonly number[] | null): { metres: number; turn: number } | null {
  if (!pose || !goal) return null;
  const dx = goal[0] - pose[0], dy = goal[1] - pose[1];
  let turn = (Math.atan2(dy, dx) - (pose[2] ?? 0)) * 180 / Math.PI;
  turn = ((turn % 360) + 540) % 360 - 180;
  return { metres: Math.hypot(dx, dy), turn: turn + 0 };
}

/** The speed bar for a screen reader, in words a person would say (the number itself is read just before it). */
export function shareWords(share: number): string {
  const n = Math.round(100 * share);
  return n >= 100 ? 'COCO’s top speed' : n <= 0 ? 'standing still' : n === 50 ? 'half of COCO’s top speed' : `${n} percent of COCO’s top speed`;
}

export type Mode = 'stopped' | 'manual' | 'auto' | 'idle';
const MODE_WORDS: Record<Mode, string> = { stopped: 'Stopped', manual: 'You drive', auto: 'COCO drives', idle: 'Standing' };

/**
 * 2026-12-28: COCO's instruments under the map, as in a driving game, and every one of them the model's own: the speed against
 * the robot's real teleop limit, who drives, ROS's yaw, and how far the goal is and which way. The model has no battery, so
 * there is none.
 */
export function Instruments({ v, max, pose, goal, mode, live = '' }: { v: number; max: number; pose: readonly number[] | null; goal: readonly number[] | null; mode: Mode; live?: string }) {
  const share = Math.max(0, Math.min(1, Math.abs(v) / Math.max(1e-6, max))), g = goalReadout(pose, goal);
  return <div className="dr-inst">
    <Speed v={v} live={live} />
    <div className="dr-bar" role="meter" aria-label="Speed against COCO’s top speed" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(100 * share)} aria-valuetext={shareWords(share)}>
      <i style={{ transform: `scaleX(${share})` }} />
    </div>
    <ul className="dr-read">
      <li className="dr-mode" data-testid="mode-chip" data-mode={mode}><i aria-hidden="true" />{MODE_WORDS[mode]}</li>
      {pose && <li className="dr-yaw" title="Yaw: which way COCO faces. 0° is along the map’s x axis, and it grows counter-clockwise, as in ROS.">Yaw <b>{yawDegrees(pose[2] ?? 0)}°</b></li>}
      {g && <li className="dr-goal" data-testid="goal-readout"><i aria-hidden="true" style={{ transform: `rotate(${(-g.turn).toFixed(1)}deg)` }} />Goal <b>{g.metres.toFixed(1)}{'\u00a0'}m</b>
        <span className="cl-sr">, {Math.abs(g.turn) < 15 ? 'ahead' : Math.abs(g.turn) > 150 ? 'behind' : g.turn > 0 ? 'to the left' : 'to the right'}</span></li>}
    </ul>
  </div>;
}

/** The one line while the model is not there yet: how much of it is, truly. The world is already there. */
export function Getting({ share, slow, words, testId, onAgain }: { share: number; slow: boolean; words: string | null; testId?: string; onAgain(): void }) {
  const n = Math.round(100 * share);
  return <section className="dr-get" data-testid="g1-loading">
    <p role="status" data-testid={testId ?? 'dr-load-message'}>{words ?? (slow ? 'This is taking longer than usual.' : 'COCO is getting ready')}</p>
    <div role="progressbar" aria-label="How much of COCO’s model is there" aria-valuemin={0} aria-valuemax={100} aria-valuenow={n}><i style={{ transform: `scaleX(${share})` }} /></div>
    <span aria-hidden="true">{n} %</span>
    {slow && <button type="button" onClick={onAgain}>Start again</button>}
  </section>;
}

/** `pad`: a gamepad is in use, so the buttons name its buttons (2026-12-28) */
export function Corner({ evidence, keys, pad = false, onPause, children }: { evidence: Evidence | readonly Evidence[]; keys: boolean; pad?: boolean; onPause(): void; children?: ReactNode }) {
  return <div className="dr-corner">
    <EvidenceLabel evidence={evidence}>{children}</EvidenceLabel>
    <button type="button" className="dr-pause" data-testid="g1-pause" onClick={onPause}><i aria-hidden="true" /><span className="cl-sr">Pause </span>{pad ? <kbd>Start</kbd> : keys && <kbd>Esc</kbd>}</button>
  </div>;
}

export function ActionButton({ a, keys, quiet, pad = false, onPress }: { a: Action; keys: boolean; /** a page is open over the world, and has the main action */ quiet: boolean; /** a gamepad is in use */ pad?: boolean; onPress(): void }) {
  const now = a.can && a.kind !== 'set' && !quiet;   // orange only when COCO can do something here and now
  return <button type="button" className="dr-act" data-now={now || undefined} data-kind={a.kind} data-testid="hud-primary" aria-disabled={!a.can} onClick={onPress}>
    <span>{a.label}</span>
    {a.why && <>{' '}<small>{a.why}</small></>}
    {(keys || pad) && !a.why && <>{' '}<kbd>{pad ? 'A' : 'G'}</kbd></>}
    {a.progress !== undefined && <i aria-hidden="true" style={{ transform: `scaleX(${a.progress})` }} />}
  </button>;
}

/** One line (or a few) at the top: a running challenge, a Codespace starting, the view that shows what COCO senses. */
export function Note({ children, testId, label, wide = false }: { children: ReactNode; testId?: string; label?: string; wide?: boolean }) {
  return <section className="dr-note" data-testid={testId} aria-label={label} data-wide={wide || undefined}>{children}</section>;
}
