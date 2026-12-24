// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: a floor of squares the reader can work on: press one, or drag over several. Over the drawing lie as many buttons
 * as it has squares, so that it can be used from a keyboard too (arrow keys, then Space) and read aloud.
 */
import { useRef, useState, type ReactNode } from 'react';
import type { Cell } from './model';

export function GridTouch({ columns, rows, name, says, onCell, inside, still, children }: {
  columns: number; rows: number; name: string;
  /** what a square is, in words */
  says: (cell: Cell) => string;
  /** a square that was pressed (`first`) or dragged to; rows count from the bottom */
  onCell: (cell: Cell, first: boolean) => void;
  /** what is written in a square */
  inside?: (cell: Cell) => ReactNode;
  /** only to press: a finger that drags over it scrolls the page */
  still?: boolean;
  /** the drawing */
  children: ReactNode;
}) {
  const [at, setAt] = useState(0), box = useRef<HTMLDivElement>(null), held = useRef(-1);
  const cellOf = (i: number): Cell => [i % columns, rows - 1 - Math.floor(i / columns)];
  const under = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect(), c = Math.floor(((e.clientX - r.left) / r.width) * columns), row = Math.floor(((e.clientY - r.top) / r.height) * rows);
    return c >= 0 && c < columns && row >= 0 && row < rows ? row * columns + c : -1;
  };
  const drag = !still && {
    onPointerDown: (e: React.PointerEvent) => { const i = under(e); if (e.button || i < 0) return; held.current = i; e.currentTarget.setPointerCapture(e.pointerId); onCell(cellOf(i), true); },
    onPointerMove: (e: React.PointerEvent) => { if (held.current < 0) return; const i = under(e); if (i >= 0 && i !== held.current) { held.current = i; onCell(cellOf(i), false); } },
    onLostPointerCapture: () => { held.current = -1; },
  };
  return <div className="grid-touch" data-still={still || undefined}>
    {children}
    <div ref={box} role="group" aria-label={name} style={{ gridTemplate: `repeat(${rows}, minmax(0, 1fr)) / repeat(${columns}, minmax(0, 1fr))` }} {...drag}>
      {Array.from({ length: columns * rows }, (_, i) => <button key={i} type="button" tabIndex={i === at ? 0 : -1} aria-label={says(cellOf(i))} onFocus={() => setAt(i)}
        onClick={(e) => { if (still || e.detail === 0) onCell(cellOf(i), true); }} onKeyDown={(e) => {
          const c = i % columns, by = { ArrowLeft: c > 0 ? -1 : 0, ArrowRight: c < columns - 1 ? 1 : 0, ArrowUp: i >= columns ? -columns : 0, ArrowDown: i < columns * (rows - 1) ? columns : 0 }[e.key];
          if (by === undefined) return;
          e.preventDefault();
          (box.current!.children[i + by] as HTMLElement).focus();
        }}>{inside?.(cellOf(i))}</button>)}
    </div>
  </div>;
}
