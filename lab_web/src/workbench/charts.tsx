// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * R1: the experiments' charts, plain SVG. Every number drawn comes from the experiment's summary (coco_lab.exp_stats);
 * nothing is worked out here but the scales. Each method has its own colour AND its own shape, a legend, and a table
 * beside every chart (Results.tsx). V9: a chart is drawn at the width it has, so its text is never scaled; the colours
 * are the ones the answers use, first method blue, second the page's grey (tools.css, checked with the dataviz validator).
 */
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

export const SHAPES = ['circle', 'ring', 'square', 'triangle', 'diamond', 'cross', 'down', 'bar'] as const;
export type Shape = typeof SHAPES[number];
export interface Series { id: string; label: string; slot: number }

export const seriesColour = (slot: number) => `var(--s${(slot % 8) + 1})`;
export const seriesShape = (slot: number): Shape => SHAPES[slot % SHAPES.length];

/** The width a drawing has, so that its text is never scaled. */
export function useWidth<T extends HTMLElement>(first: number) {
  const box = useRef<T>(null), [width, setWidth] = useState(first);
  useLayoutEffect(() => {
    const el = box.current; if (!el) return;
    const see = () => { if (el.clientWidth) setWidth(el.clientWidth); };
    see();
    const ro = new ResizeObserver(see); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [box, width] as const;
}

export function Mark({ shape, x, y, r = 5, fill, title, onClick }: { shape: Shape; x: number; y: number; r?: number; fill: string; title?: string; onClick?: () => void }) {
  const common = { fill, stroke: 'var(--page)', strokeWidth: 1, onClick, style: onClick ? { cursor: 'pointer' } : undefined, tabIndex: onClick ? 0 : undefined,
    onKeyDown: onClick ? (e: { key: string }) => { if (e.key === 'Enter') onClick(); } : undefined };
  const t = title ? <title>{title}</title> : null;
  switch (shape) {
    case 'square': return <rect x={x - r} y={y - r} width={2 * r} height={2 * r} rx={1} {...common}>{t}</rect>;
    case 'triangle': return <polygon points={`${x},${y - r * 1.2} ${x + r * 1.1},${y + r * 0.8} ${x - r * 1.1},${y + r * 0.8}`} {...common}>{t}</polygon>;
    case 'down': return <polygon points={`${x},${y + r * 1.2} ${x + r * 1.1},${y - r * 0.8} ${x - r * 1.1},${y - r * 0.8}`} {...common}>{t}</polygon>;
    case 'diamond': return <polygon points={`${x},${y - r * 1.3} ${x + r * 1.1},${y} ${x},${y + r * 1.3} ${x - r * 1.1},${y}`} {...common}>{t}</polygon>;
    case 'cross': return <path d={`M${x - r} ${y - r}L${x + r} ${y + r}M${x + r} ${y - r}L${x - r} ${y + r}`} stroke={fill} strokeWidth={2.5} fill="none" onClick={onClick}>{t}</path>;
    case 'ring': return <circle cx={x} cy={y} r={r - .5} fill="var(--page)" stroke={fill} strokeWidth={2} onClick={onClick}>{t}</circle>;
    case 'bar': return <rect x={x - r} y={y - r / 2.5} width={2 * r} height={(2 * r) / 2.5} {...common}>{t}</rect>;
    default: return <circle cx={x} cy={y} r={r} {...common}>{t}</circle>;
  }
}
/** A method's own mark, beside its name. */
export const Key = ({ s }: { s: Series }) => <svg className="tl-key" width="14" height="14" aria-hidden="true"><Mark shape={seriesShape(s.slot)} x={7} y={7} r={5.5} fill={seriesColour(s.slot)} /></svg>;

export function Legend({ series }: { series: Series[] }) {
  return <ul className="tl-legend" aria-label="Methods">{series.map((s) => <li key={s.id}><Key s={s} />{s.label}</li>)}</ul>;
}

/** Two methods add up the same path in another order: what differs in the last digits only is one value (as in the paired tests, coco_lab.exp_stats). */
const alike = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b));

/** Round, readable ticks covering [lo, hi]. */
export function ticks(lo: number, hi: number, n = 5): number[] {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [];
  if (alike(lo, hi)) hi = lo + Math.max(1, Math.abs(lo) * 1e-6);
  const step0 = (hi - lo) / n;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0) ?? 10 * mag;
  if (!(step > 0)) return [lo, hi];
  const out: number[] = [], first = Math.ceil(lo / step);
  // counted, not added up: a step too small to change its number would never come to an end (v8.0.1)
  for (let i = 0; i <= 2 * n && (first + i) * step <= hi + step * 1e-9; i++) out.push(+((first + i) * step).toPrecision(12));
  return out;
}

/** Round ticks that reach past both ends, so that no mark stands outside the scale. */
export function cover(lo: number, hi: number, n = 5): number[] {
  const t = ticks(lo, hi, n), step = t.length > 1 ? t[1] - t[0] : 1, r = (v: number) => +v.toPrecision(12);
  return [...(t[0] > lo ? [r(t[0] - step)] : []), ...t, ...(t[t.length - 1] < hi ? [r(t[t.length - 1] + step)] : [])];
}

export const fmt = (v: number | null | undefined, digits = 3): string => {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  // V3 (audit A-P1-6) dropped the thousands commas, because '43,186' inside a '[q1, q3]' read as two numbers; a range now
  // says "2,482 to 14,740", so they are back, as on the answer pages
  if (Number.isInteger(v) && Math.abs(v) < 1e15) return v.toLocaleString('en-US');
  const a = Math.abs(v);
  if (a >= 1000 && a < 1e6) return Math.round(v).toLocaleString('en-US');
  return a !== 0 && (a < 1e-3 || a >= 1e6) ? v.toExponential(2) : (+v.toPrecision(digits + 1)).toLocaleString('en-US', { maximumFractionDigits: 12 });
};
/** A median with its middle half, one way everywhere: `68520 (43186 to 85830)`. */
export const iqr = (median: number | null | undefined, q1: number | null | undefined, q3: number | null | undefined): string =>
  `${fmt(median)} (${fmt(q1)} to ${fmt(q3)})`;

function Frame({ first = 560, height, title, children }: { first?: number; height: number; title: string; children: (width: number) => ReactNode }) {
  const [box, W] = useWidth<HTMLDivElement>(first);
  return <div ref={box} className="tl-chart"><svg width={W} height={height} viewBox={`0 0 ${W} ${height}`} role="img" aria-label={title}>{children(W)}</svg></div>;
}

const ROW = 54;
/** One method on each row: its name and what it did on one line, its mark on the scale under it. */
function Rows({ rows, title, scale, at }: { rows: { series: Series; says: string; draw: (x: (v: number) => number, y: number) => ReactNode }[]; title: string; scale: number[]; at: (v: number) => string }) {
  const H = rows.length * ROW + 26, lo = scale[0], hi = scale[scale.length - 1];
  return <Frame height={H} title={title}>{(W) => {
    const x = (v: number) => 1 + ((v - lo) / (hi - lo)) * (W - 2), every = Math.max(1, Math.ceil(scale.length / Math.max(2, Math.floor(W / 76))));
    const words = scale.filter((_, i) => i % every === 0);
    return <>
      {scale.map((t) => <line key={t} className="tl-grid" x1={x(t)} x2={x(t)} y1={24} y2={H - 22} />)}
      {words.map((t) => <text key={t} x={x(t)} y={H - 5} textAnchor={x(t) < 20 ? 'start' : x(t) > W - 20 ? 'end' : 'middle'}>{at(t)}</text>)}
      {rows.map((r, i) => <g key={r.series.id}>
        <rect className="tl-behind" x={0} y={i * ROW} width={W} height={23} />
        <text className="tl-name" x={20} y={i * ROW + 16}>{r.series.label}</text>
        <Mark shape={seriesShape(r.series.slot)} x={7} y={i * ROW + 11} r={5.5} fill={seriesColour(r.series.slot)} />
        <text x={W} y={i * ROW + 16} textAnchor="end">{r.says}</text>
        {r.draw(x, i * ROW + 36)}
      </g>)}
    </>;
  }}</Frame>;
}

export interface BoxStats { n: number; median: number | null; q1: number | null; q3: number | null; min: number | null; max: number | null }

/** Each method's runs: a line from the lowest to the highest, a bar for the middle half, and the median. */
export function BoxPlot({ rows, unit, title }: { rows: { series: Series; stats: BoxStats }[]; unit: string; title: string }) {
  const vals = rows.flatMap((r) => [r.stats.min, r.stats.max]).filter((v): v is number => v !== null);
  if (!vals.length) return <p className="rs-note">No run has a value for this.</p>;
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (alike(lo, hi)) { lo -= 1; hi += 1; }
  return <Rows title={title} scale={cover(lo, hi)} at={(t) => fmt(t)} rows={rows.map(({ series, stats: s }) => ({ series, says: s.median === null ? 'no value' : `${fmt(s.median)}${unit && unit !== '-' ? ` ${unit}` : ''}`,
    draw: (x, y) => s.median !== null && s.q1 !== null && s.q3 !== null && s.min !== null && s.max !== null && <g>
      <line x1={x(s.min)} x2={x(s.max)} y1={y} y2={y} stroke={seriesColour(series.slot)} strokeWidth={2} />
      <rect x={x(s.q1)} y={y - 7} width={Math.max(3, x(s.q3) - x(s.q1))} height={14} fill={seriesColour(series.slot)}>
        <title>{`${series.label}: median ${fmt(s.median)} ${unit}, middle half ${fmt(s.q1)} to ${fmt(s.q3)}, lowest ${fmt(s.min)}, highest ${fmt(s.max)}, ${s.n} runs`}</title></rect>
      <rect className="tl-median" x={x(s.median) - 2.5} y={y - 10} width={5} height={20} /></g> }))} />;
}

/** How often each method succeeded, with its 95% interval. */
export function SuccessBars({ rows, title }: { rows: { series: Series; k: number; n: number; low: number | null; high: number | null }[]; title: string }) {
  return <Rows title={title} scale={[0, .25, .5, .75, 1]} at={(t) => `${t * 100}%`} rows={rows.map((r) => ({ series: r.series, says: `${r.k} of ${r.n}`,
    draw: (x, y) => <g>
      <rect x={x(0)} y={y - 7} width={Math.max(0, x(r.n ? r.k / r.n : 0) - x(0))} height={14} fill={seriesColour(r.series.slot)}>
        <title>{`${r.series.label}: ${r.k} of ${r.n}${r.low === null || r.high === null ? '' : `, 95% interval ${(r.low * 100).toFixed(1)}% to ${(r.high * 100).toFixed(1)}%`}`}</title></rect>
      {r.low !== null && r.high !== null && ['tl-halo', 'tl-interval'].map((c) => <path key={c} className={c} d={`M${x(r.low!)} ${y}H${x(r.high!)}M${x(r.low!)} ${y - 5}v10M${x(r.high!)} ${y - 5}v10`} />)}
    </g> }))} />;
}

/** Two scales, their lines and their names: the name of the upright one stands above it, level. */
function Plane({ xs, ys, xLabel, yLabel, title, children }: { xs: number[]; ys: number[]; xLabel: string; yLabel: string; title: string; children: (sx: (v: number) => number, sy: (v: number) => number) => ReactNode }) {
  const H = 330, top = 30, bottom = 50;
  const tx = cover(Math.min(...xs), Math.max(...xs)), ty = cover(Math.min(...ys), Math.max(...ys));
  const [x0, x1, y0, y1] = [tx[0], tx[tx.length - 1], ty[0], ty[ty.length - 1]];
  const left = 12 + 7.6 * Math.max(...ty.map((t) => fmt(t).length)), right = 10;
  return <Frame height={H} title={title}>{(W) => {
    const sx = (v: number) => left + ((v - x0) / (x1 - x0 || 1)) * (W - left - right), sy = (v: number) => H - bottom - ((v - y0) / (y1 - y0 || 1)) * (H - top - bottom);
    const every = Math.max(1, Math.ceil(tx.length / Math.max(2, Math.floor((W - left) / 70))));
    return <>
      <text className="tl-name" x={0} y={13}>{yLabel}</text>
      {ty.map((t) => <g key={'y' + t}><line x1={left} x2={W - right} y1={sy(t)} y2={sy(t)} className="tl-grid" /><text x={left - 8} y={sy(t) + 5} textAnchor="end">{fmt(t)}</text></g>)}
      {tx.map((t, i) => <g key={'x' + t}><line x1={sx(t)} x2={sx(t)} y1={H - bottom} y2={H - bottom + 5} className="tl-tick" />{i % every === 0 && <text x={sx(t)} y={H - bottom + 20} textAnchor="middle">{fmt(t)}</text>}</g>)}
      <text className="tl-name" x={W - right} y={H - 6} textAnchor="end">{xLabel}</text>
      {children(sx, sy)}
    </>;
  }}</Frame>;
}

/** One point for each run; press one to open it in Compare. */
export function Scatter({ points, xLabel, yLabel, title, onPick }: { points: { x: number; y: number; slot: number; tip: string; run: number }[]; xLabel: string; yLabel: string; title: string; onPick?: (run: number) => void }) {
  if (!points.length) return <p className="rs-note">No run has both values.</p>;
  return <Plane xs={points.map((p) => p.x)} ys={points.map((p) => p.y)} xLabel={xLabel} yLabel={yLabel} title={title}>{(sx, sy) =>
    points.map((p, i) => <Mark key={i} shape={seriesShape(p.slot)} x={sx(p.x)} y={sy(p.y)} r={4.5} fill={seriesColour(p.slot)} title={p.tip} onClick={onPick ? () => onPick(p.run) : undefined} />)}</Plane>;
}

/** A setting varied: the median at each value with a band for the middle half, one line for each method. */
export function SweepLine({ lines, xLabel, yLabel, title }: { lines: { series: Series; pts: { x: number; median: number | null; q1: number | null; q3: number | null; n: number }[] }[]; xLabel: string; yLabel: string; title: string }) {
  const all = lines.flatMap((l) => l.pts.flatMap((p) => [p.q1, p.q3, p.median])).filter((v): v is number => v !== null);
  const xs = lines.flatMap((l) => l.pts.map((p) => p.x));
  if (!all.length || !xs.length) return <p className="rs-note">No run has a value for this.</p>;
  return <Plane xs={xs} ys={all} xLabel={xLabel} yLabel={yLabel} title={title}>{(sx, sy) => lines.map((l) => {
    // in the order of the scale, however the values were typed
    const pts = l.pts.filter((p) => p.median !== null && p.q1 !== null && p.q3 !== null).sort((a, b) => a.x - b.x), c = seriesColour(l.series.slot);
    const band = pts.map((p) => `${sx(p.x)},${sy(p.q3!)}`).concat([...pts].reverse().map((p) => `${sx(p.x)},${sy(p.q1!)}`)).join(' ');
    return <g key={l.series.id}>
      {pts.length > 1 && <polygon points={band} fill={c} fillOpacity={0.16} />}
      <polyline points={pts.map((p) => `${sx(p.x)},${sy(p.median!)}`).join(' ')} fill="none" stroke={c} strokeWidth={2} />
      {pts.map((p) => <Mark key={p.x} shape={seriesShape(l.series.slot)} x={sx(p.x)} y={sy(p.median!)} r={4.5} fill={c} title={`${l.series.label} at ${fmt(p.x)}: median ${fmt(p.median)}, middle half ${fmt(p.q1)} to ${fmt(p.q3)}, ${p.n} runs`} />)}
    </g>;
  })}</Plane>;
}

/** Two settings varied, one method: one hue from pale to deep, the value written in each square. */
export function Heatmap({ xs, ys, cell, xLabel, yLabel, title, better }: { xs: (number | string)[]; ys: (number | string)[]; cell: (xi: number, yi: number) => { v: number | null; n: number }; xLabel: string; yLabel: string; title: string; better: 'lower' | 'higher' }) {
  const ch = 40, left = 60, top = 24, H = top + ys.length * ch + 46;
  const vals: number[] = [];
  xs.forEach((_, i) => ys.forEach((__, j) => { const c = cell(i, j); if (c.v !== null) vals.push(c.v); }));
  const lo = Math.min(...vals), hi = Math.max(...vals);
  const t = (v: number) => (alike(lo, hi) ? 0.5 : (v - lo) / (hi - lo));
  return <Frame height={H} title={title}>{(W) => {
    const cw = Math.min(96, (W - left) / xs.length);
    return <>
      <text className="tl-name" x={0} y={13}>{yLabel}</text>
      {ys.map((y, j) => <text key={'y' + j} x={left - 8} y={top + j * ch + ch / 2 + 5} textAnchor="end">{String(y)}</text>)}
      {xs.map((x, i) => <text key={'x' + i} x={left + i * cw + cw / 2} y={top + ys.length * ch + 18} textAnchor="middle">{String(x)}</text>)}
      {xs.map((x, i) => ys.map((y, j) => {
        const c = cell(i, j), k = c.v === null ? 0 : t(c.v);
        return <g key={`${i}-${j}`}>
          <rect x={left + i * cw + 1} y={top + j * ch + 1} width={cw - 2} height={ch - 2} fill={c.v === null ? 'var(--rule)' : `color-mix(in oklab, var(--blue) ${Math.round(100 * k)}%, var(--marked))`}>
            <title>{`${xLabel} ${x}, ${yLabel} ${y}: ${c.v === null ? 'no value' : fmt(c.v)} (${c.n} runs)`}</title></rect>
          <text x={left + i * cw + cw / 2} y={top + j * ch + ch / 2 + 5} textAnchor="middle" className={k > 0.55 ? 'tl-on-deep' : 'tl-on-pale'}>{c.v === null ? '—' : fmt(c.v, 2)}</text>
        </g>;
      }))}
      <text className="tl-name" x={left} y={H - 6}>{xLabel} (deeper is more; {better === 'lower' ? 'less' : 'more'} is better)</text>
    </>;
  }}</Frame>;
}
