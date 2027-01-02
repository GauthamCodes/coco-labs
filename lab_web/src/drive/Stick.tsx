// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * G1.3: the stick. It appears where the left thumb lands anywhere in the left
 * half below the top quarter, rests as an outline at the bottom left, and
 * travels 60 px with an 8 % dead zone.
 * QA 2026-12-12: the base stays where the thumb landed. Dragging past the ring
 * clamps the knob at the ring's edge (full deflection) instead of sliding the
 * whole stick along after the thumb, which made it wander across the screen.
 * Losing the pointer or the window always stops the robot.
 *
 * It reports (forward, turn) in [-1, 1]; the session scales them to the
 * robot's real limits (it turns in place, never strafes).
 */

import { useEffect, useRef, useState } from 'react';

export const JOY = { size: 130, travel: 60, dead: 0.08 };

/**
 * QA 2026-12-12: the thumb's offset from the base -> the knob's offset (clamped to the ring; the base never moves)
 * and the command (forward up, turn left positive), with the dead zone rescaled so full deflection is exactly 1.
 */
export function stickVector(dx: number, dy: number, travel: number = JOY.travel, dead: number = JOY.dead) {
  const d = Math.hypot(dx, dy);
  const knob: [number, number] = d > travel ? [(dx * travel) / d, (dy * travel) / d] : [dx, dy];
  const m = Math.min(d, travel) / travel;
  if (m < dead) return { knob, forward: 0, turn: 0 };
  const k = Math.min(1, (m - dead) / (1 - dead)) / m;
  const c = (v: number) => Math.max(-1, Math.min(1, v));
  return { knob, forward: c((-knob[1] / travel) * k) + 0, turn: c((-knob[0] / travel) * k) + 0 };
}

/**
 * `keys`: the keys that do the same, on the ring; `pressed`: those that are down now (W, A, S, D), lit.
 * `onEngage`: the thumb has just left the dead zone, so COCO starts to move (2026-12-28: a tick under the thumb, where vibration is on).
 */
export function Stick({ onChange, enabled, hint, keys = false, pressed = [], onEngage }: { onChange: (forward: number, turn: number) => void; enabled: boolean; hint?: string; keys?: boolean; pressed?: readonly string[]; onEngage?(): void }) {
  const zone = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<{ id: number; bx: number; by: number; kx: number; ky: number } | null>(null);
  const s = useRef(state);
  s.current = state;
  const travel = useRef(JOY.travel);
  // V10: the stick stands there before COCO can be driven, and the listeners below are made once: they have to reach what the page does now, not what it did then
  const change = useRef(onChange);
  change.current = onChange;
  const release = () => { if (!s.current) return; setState(null); change.current(0, 0); };
  useEffect(() => {   // a blurred tab or window never keeps driving
    const stop = () => release();
    window.addEventListener('blur', stop);
    document.addEventListener('visibilitychange', stop);
    return () => { window.removeEventListener('blur', stop); document.removeEventListener('visibilitychange', stop); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!enabled && s.current) { setState(null); onChange(0, 0); } }, [enabled]); // eslint-disable-line react-hooks/exhaustive-deps
  const down = (e: React.PointerEvent) => {
    if (!enabled || s.current) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const r = zone.current!.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    travel.current = JOY.travel * (parseFloat(getComputedStyle(zone.current!).getPropertyValue('--stick')) || 1);   // the knob's reach matches the ring as drawn
    zone.current!.setPointerCapture(e.pointerId);
    setState({ id: e.pointerId, bx: x, by: y, kx: x, ky: y });
    e.preventDefault();
  };
  const move = (e: React.PointerEvent) => {
    const st = s.current;
    if (!st || e.pointerId !== st.id) return;
    const r = zone.current!.getBoundingClientRect();
    const v = stickVector(e.clientX - r.left - st.bx, e.clientY - r.top - st.by, travel.current);   // the base stays put; the knob stops at the ring
    const was = st.kx !== st.bx || st.ky !== st.by ? stickVector(st.kx - st.bx, st.ky - st.by, travel.current) : null;
    if ((v.forward || v.turn) && !(was && (was.forward || was.turn))) onEngage?.();
    setState({ ...st, kx: st.bx + v.knob[0], ky: st.by + v.knob[1] });
    onChange(v.forward, v.turn);
  };
  const up = (e: React.PointerEvent) => {
    const st = s.current;
    if (!st || e.pointerId !== st.id) return;
    release();
  };
  return <div ref={zone} className="dr-joyzone" data-testid="joystick-zone" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
    onLostPointerCapture={up}
    role="application" aria-label="Drive: drag the stick (on a touch screen, anywhere on the left half; with a keyboard, WASD or the arrows)">
    {state
      ? (() => {
        const dx = state.kx - state.bx, dy = state.ky - state.by, d = Math.hypot(dx, dy), on = d / travel.current > JOY.dead;
        return <div className="dr-joy is-active" data-on={on || undefined} style={{ left: state.bx, top: state.by }}>
          <b className="dr-throw" aria-hidden="true" style={{ width: d, transform: `rotate(${Math.atan2(dy, dx)}rad)` }} />
          <i style={{ transform: `translate(${dx}px, ${dy}px)` }} />
        </div>;
      })()
      : <div className="dr-joy is-ghost" data-held={pressed.length ? true : undefined}>{hint && <span className="dr-joy-hint">{hint}</span>}
        {keys && ['W', 'A', 'S', 'D'].map((k) => <kbd key={k} aria-hidden="true" data-down={pressed.includes(k) || undefined}>{k}</kbd>)}
        <i style={pressed.length ? { transform: `translate(${13 * ((pressed.includes('D') ? 1 : 0) - (pressed.includes('A') ? 1 : 0))}px, ${13 * ((pressed.includes('S') ? 1 : 0) - (pressed.includes('W') ? 1 : 0))}px)` } : undefined} /></div>}
  </div>;
}
