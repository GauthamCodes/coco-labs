// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: two methods on the same routes. Every column is one route: a blue disc for the first method, a grey ring for the
 * second, and a line between them. A cross is a run that did not reach its goal. The small version of the same picture
 * stands beside each question in the list. It draws stored numbers; it works nothing out but the scales.
 */
import type { KeyboardEvent, PointerEvent } from 'react';
import { ticks, useWidth } from './charts';

/** One route: its number in the set, each method's value, and whether each run succeeded. */
export type Pair = readonly [scenario: number, a: number | null, b: number | null, okA: 0 | 1, okB: 0 | 1];
export const same = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
/** From left to right: by the second method's number, then the first's; a route without a number comes first. */
export const inOrder = (pairs: readonly Pair[]) => [...pairs].sort((p, q) => (p[2] ?? -1) - (q[2] ?? -1) || (p[1] ?? -1) - (q[1] ?? -1) || p[0] - q[0]);

const N = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 2 });

export function Mark({ which, ok, x, y, r }: { which: 'a' | 'b'; ok: boolean; x: number; y: number; r: number }) {
  if (!ok) { const d = Math.max(2, r * .95); return <path className={`pc-${which} pc-cross`} d={`M${x - d} ${y - d}L${x + d} ${y + d}M${x - d} ${y + d}L${x + d} ${y - d}`} />; }
  return which === 'b' && r > 2.4 ? <circle className="pc-b pc-ring" cx={x} cy={y} r={r - .5} /> : <circle className={`pc-${which}`} cx={x} cy={y} r={r} />;
}

function Columns({ pairs, x, y, r, y0, difference }: { pairs: readonly Pair[]; x: (i: number) => number; y: (v: number) => number; r: number; y0: number; difference?: boolean }) {
  if (difference) return <>{pairs.map((p, i) => {
    if (p[1] === null || p[2] === null) return null;
    const d = p[2] - p[1], h = Math.max(1, Math.abs(y(d) - y0));
    return <rect key={p[0]} className={d >= 0 ? 'pc-a' : 'pc-b'} x={x(i) - r} y={d >= 0 ? y0 - h : y0} width={2 * r} height={h} />;
  })}</>;
  return <>
    {pairs.map((p, i) => p[1] !== null && p[2] !== null && !same(p[1], p[2]) && <line key={p[0]} className="pc-stem" x1={x(i)} x2={x(i)} y1={y(p[1])} y2={y(p[2])} />)}
    {pairs.map((p, i) => p[2] !== null && <Mark key={p[0]} which="b" ok={p[4] === 1} x={x(i)} y={y(p[2])} r={p[1] !== null && same(p[1], p[2]) ? r + 2 : r} />)}
    {pairs.map((p, i) => p[1] !== null && <Mark key={p[0]} which="a" ok={p[3] === 1} x={x(i)} y={y(p[1])} r={p[2] !== null && same(p[1], p[2]) ? Math.max(1.4, r - 1) : r} />)}
  </>;
}

const extent = (pairs: readonly Pair[], difference?: boolean) => {
  const v = pairs.flatMap((p) => difference ? (p[1] === null || p[2] === null ? [] : [p[2] - p[1]]) : [p[1], p[2]]).filter((n): n is number => n !== null);
  return [Math.min(0, ...v), Math.max(0, ...v)] as const;
};
/** `difference`: one bar for each route, what the first method saves, from the most to the least. */
const byDifference = (pairs: readonly Pair[]) => [...pairs].sort((p, q) => (p[1]! - p[2]!) - (q[1]! - q[2]!));
export const drawn = (pairs: readonly Pair[], difference?: boolean) => difference ? byDifference(pairs) : inOrder(pairs);

/** The same picture, small and still, beside a question. */
export function SmallPairs({ pairs, difference }: { pairs: readonly Pair[]; difference?: boolean }) {
  const W = 220, H = 48, edge = difference ? 0 : 3, [lo, hi] = extent(pairs, difference), all = drawn(pairs, difference), col = (W - 2 * edge) / all.length;
  const y = (v: number) => 4 + (1 - (v - lo) / (hi - lo || 1)) * (H - 8);
  return <svg className="pc pc-small" viewBox={`0 0 ${W} ${H}`} width={W} height={H} preserveAspectRatio="xMaxYMid" aria-hidden="true">
    {difference && <line className="pc-zero" x1={0} x2={W} y1={y(0)} y2={y(0)} />}
    <Columns pairs={all} x={(i) => edge + (i + .5) * col} y={y} r={difference ? col * .32 : Math.min(2.6, Math.max(1.1, col * .4))} y0={y(0)} difference={difference} />
  </svg>;
}

export function PairChart({ pairs, says, axis, at, onAt, difference, checked, height = 340 }: {
  pairs: readonly Pair[]; axis: string; at: number; onAt: (i: number) => void; difference?: boolean; height?: number;
  /** what a screen reader hears for the chosen column */
  says: (p: Pair) => string;
  /** the routes this browser has run again and found the same */
  checked?: ReadonlySet<number>;
}) {
  const [box, W] = useWidth<HTMLDivElement>(960);
  const [lo0, hi0] = extent(pairs, difference), tk = ticks(lo0, hi0, height > 280 ? 5 : 4);
  const lo = Math.min(lo0, tk[0] ?? 0), hi = Math.max(hi0, tk[tk.length - 1] ?? 1);
  const left = 14 + 8 * Math.max(...tk.map((t) => N(t).length)), right = 10, top = 34, bottom = 16, H = W < 560 ? Math.min(height, 280) : height;
  const col = (W - left - right) / pairs.length, x = (i: number) => left + (i + .5) * col;
  const y = (v: number) => top + (1 - (v - lo) / (hi - lo || 1)) * (H - top - bottom);
  const r = difference ? Math.min(12, col * .36) : Math.min(5, Math.max(1.5, col * .38));
  const go = (i: number) => onAt(Math.max(0, Math.min(pairs.length - 1, i)));
  const point = (e: PointerEvent) => { const b = box.current!.getBoundingClientRect(); go(Math.floor((e.clientX - b.left - left) / col)); };
  const key = (e: KeyboardEvent) => {
    const to = ({ ArrowRight: at + 1, ArrowUp: at + 1, ArrowLeft: at - 1, ArrowDown: at - 1, PageUp: at + 10, PageDown: at - 10, Home: 0, End: pairs.length - 1 } as Record<string, number>)[e.key];
    if (to === undefined) return;
    e.preventDefault(); go(to);
  };
  const p = pairs[at];
  return <div ref={box} className="pc-box" role="slider" tabIndex={0} aria-label={`${axis}, route by route`} aria-valuemin={1} aria-valuemax={pairs.length} aria-valuenow={at + 1} aria-valuetext={says(p)}
    data-testid="pair-chart" onKeyDown={key} onPointerDown={(e) => { if (e.pointerType !== 'mouse') return; point(e); }} onPointerMove={(e) => { if (e.pointerType === 'mouse' ? e.buttons === 1 : true) point(e); }} onClick={(e) => point(e as unknown as PointerEvent)}>
    <svg className="pc" width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <text className="pc-axis" x={0} y={14}>{axis}</text>
      {tk.map((t) => <g key={t}><line className={t === 0 ? 'pc-zero' : 'pc-grid'} x1={left} x2={W - right} y1={y(t)} y2={y(t)} /><text className="pc-tick" x={left - 10} y={y(t) + 5} textAnchor="end">{N(t)}</text></g>)}
      <rect className="pc-at" x={x(at) - Math.max(col, 6) / 2} y={top - 8} width={Math.max(col, 6)} height={H - top - bottom + 16} />
      <Columns pairs={pairs} x={x} y={y} r={r} y0={y(0)} difference={difference} />
      {checked && pairs.map((q, i) => <rect key={q[0]} className={checked.has(q[0]) ? 'pc-done' : 'pc-todo'} x={x(i) - Math.max(1, col - 1.5) / 2} y={H - 7} width={Math.max(1, col - 1.5)} height={5} />)}
    </svg>
  </div>;
}
