// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9: turning COCO by hand. Drag sideways (up and down still scrolls the page), or use the left and right arrow keys. */
import { useRef, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import type { CocoStage } from '../design/coco_stage';

const RAD = 0.0085, KEY = 0.26;

export function useTurn(stage: RefObject<CocoStage | null>, onTurn: () => void = () => undefined) {
  const drag = useRef<{ id: number; x: number; t: number; v: number } | null>(null);
  return {
    role: 'slider', 'aria-valuemin': -180, 'aria-valuemax': 180, 'aria-valuenow': 0,
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      const s = stage.current, by = e.key === 'ArrowLeft' ? -KEY : e.key === 'ArrowRight' ? KEY : 0;
      if (!s || !by) return;
      e.preventDefault(); s.turn(by); onTurn();
      const deg = Math.round(((s.yaw * 180 / Math.PI + 180) % 360 + 360) % 360 - 180);
      e.currentTarget.setAttribute('aria-valuenow', String(deg)); e.currentTarget.setAttribute('aria-valuetext', `turned ${deg} degrees`);
    },
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (!stage.current || (e.pointerType === 'mouse' && e.button !== 0)) return;
      drag.current = { id: e.pointerId, x: e.clientX, t: e.timeStamp, v: 0 };
      stage.current.hold();
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const d = drag.current;
      if (!d || d.id !== e.pointerId || !stage.current) return;
      const dx = e.clientX - d.x, dt = Math.max(1, e.timeStamp - d.t);
      if (!dx) return;
      stage.current.turn(dx * RAD);
      d.v = 0.6 * d.v + 0.4 * (dx * RAD * 1000) / dt; d.x = e.clientX; d.t = e.timeStamp;
      onTurn();
    },
    onPointerUp: (e: PointerEvent<HTMLElement>) => { const d = drag.current; drag.current = null; if (d && e.timeStamp - d.t < 80) stage.current?.fling(d.v); },
    onPointerCancel: () => { drag.current = null; },
  } as const;
}
