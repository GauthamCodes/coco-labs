// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * STOP: an octagon, always on top. Down stops at once. Stopped, it says how to drive again: a hold of 0.6 s; the hold
 * releases when the finger lifts (game/hold.ts), never on a timer. The logic is PlayGame's: this only draws it.
 */
import type { CSSProperties, PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { STOP_HOLD_MS } from '../game/hold';

export interface StopProps {
  latched: boolean; holding: boolean; heldLongEnough: boolean; keys: boolean;
  /** a gamepad is in use: B is STOP */
  pad?: boolean;
  onDown(e: PointerEvent): void; onUp(e: PointerEvent): void; onCancel(): void;
  /** a keyboard press or an assistive click on the button itself */
  onPress(): void;
}

export function StopButton(p: StopProps) {
  const ready = p.holding && p.heldLongEnough;
  // a finger belongs to what it began on (the word in the sign), so it would never leave: given free, it slides off as a mouse does, and that ends the hold
  const down = (e: PointerEvent) => { const on = e.target as Element; if (on.hasPointerCapture?.(e.pointerId)) on.releasePointerCapture(e.pointerId); p.onDown(e); };
  return createPortal(<div className="dr-stop-layer">
    <button type="button" className="dr-stop" data-latched={p.latched || undefined} data-holding={p.holding || undefined} data-testid={p.latched ? 'hud-release' : 'hud-stop'}
      style={{ '--hold': `${STOP_HOLD_MS}ms` } as CSSProperties}
      onPointerDown={down} onPointerUp={p.onUp} onPointerCancel={p.onCancel} onPointerLeave={p.onCancel} onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => { if (e.detail === 0) p.onPress(); }}>
      <i aria-hidden="true" />
      {p.latched && <span className="cl-sr">Stopped. </span>}
      <span>{p.latched ? (ready ? 'Let go' : 'Hold') : 'STOP'}</span>{' '}
      {p.latched ? <small>{ready ? 'to drive' : p.pad && !p.holding ? 'B to drive' : p.keys && !p.holding ? 'or press R' : 'to drive'}</small> : p.pad ? <kbd>B</kbd> : p.keys && <kbd>Space</kbd>}
    </button>
  </div>, document.body);
}
