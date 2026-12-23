// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * STOP: an octagon, always on top. Down stops at once. Stopped, a hold of 0.6 s lets COCO drive again; the hold
 * releases when the finger lifts (game/hold.ts), never on a timer. The logic is PlayGame's: this only draws it.
 */
import type { CSSProperties, PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { STOP_HOLD_MS } from '../game/hold';

export interface StopProps {
  latched: boolean; holding: boolean; heldLongEnough: boolean; keys: boolean;
  onDown(e: PointerEvent): void; onUp(e: PointerEvent): void; onCancel(): void;
  /** a keyboard press or an assistive click on the button itself */
  onPress(): void;
}

export function StopButton(p: StopProps) {
  return createPortal(<div className="dr-stop-layer">
    <button type="button" className="dr-stop" data-latched={p.latched || undefined} data-holding={p.holding || undefined} data-testid={p.latched ? 'hud-release' : 'hud-stop'}
      style={{ '--hold': `${STOP_HOLD_MS}ms` } as CSSProperties}
      onPointerDown={p.onDown} onPointerUp={p.onUp} onPointerCancel={p.onCancel} onPointerLeave={p.onCancel} onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => { if (e.detail === 0) p.onPress(); }}>
      <i aria-hidden="true" />
      {p.latched && <span className="cl-sr">Stopped. </span>}
      <span>{p.latched ? (p.holding && p.heldLongEnough ? 'Let go' : 'Hold') : 'STOP'}</span>
      {p.keys && <>{' '}<kbd>{p.latched ? 'R' : 'Space'}</kbd></>}
      {p.latched && <span className="cl-sr"> to drive again</span>}
    </button>
  </div>, document.body);
}
