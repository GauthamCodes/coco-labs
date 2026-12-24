// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: the world as a floor plan, in the same colours as a recorded search (design/SearchRace): the small one in the
 * corner shows the whole world, and the full one is where a goal is set. Both draw the model's own map (the World
 * message's grid) and compute nothing.
 */
import { useEffect, useRef, useState } from 'react';
import type { World } from '../arena/protocol';
import { css, DARK, EDGE, LIVE } from '../design/brush';
import type { GameZone } from '../game/session';
import { clampView, levelBounds, onLevel, type MapView } from './view';

const FLOOR = DARK.free, WALL = [116, 129, 138], UNKNOWN = [18, 23, 27];   // a wall stands back here: the map is small
const INK = DARK.ink, ORANGE = DARK.path, TRAFFIC = css(DARK.now);

/** What is drawn on the plan, in metres. */
export interface PlanMarks {
  /** COCO; null while the question is where it is */
  pose: [number, number, number] | null;
  /** its way */
  plan: [number, number][];
  goal: [number, number] | null;
  /** forklifts and people */
  actors: [number, number][];
  /** places to go to: what an order asks for, or a challenge's */
  targets?: { xy: [number, number]; state: 'next' | 'later' | 'done' }[];
  /** floor the laser has not seen yet stays dark (`version` changes when it sees more) */
  fog?: { mask: Uint8Array; seen: Uint8Array; version: number };
  /** the bays where COCO can put things down */
  bays?: GameZone[];
}

/** One pixel per grid cell; row 0 is the map's top (coco_lab.maps: FREE 0, OCCUPIED 1, UNKNOWN 2). */
function planImage(world: World, occ: Uint8Array, unseen?: PlanMarks['fog']): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = world.width; c.height = world.height;
  const g = c.getContext('2d')!, img = g.createImageData(world.width, world.height);
  for (let k = 0; k < occ.length; k++) {
    const dark = unseen && unseen.mask[k] && !unseen.seen[k];
    img.data.set([...(dark ? UNKNOWN : occ[k] === 0 ? FLOOR : occ[k] === 1 ? WALL : UNKNOWN), 255], k * 4);
  }
  g.putImageData(img, 0, 0);
  return c;
}
/** The picture is redrawn only when the map or what has been seen of it changes. */
function usePlanImage(world: World, occ: Uint8Array, fog: PlanMarks['fog']) {
  const cache = useRef<{ world: World; v: number; im: HTMLCanvasElement } | null>(null);
  const v = fog?.version ?? -1;
  if (!cache.current || cache.current.v !== v || cache.current.world !== world) cache.current = { world, v, im: planImage(world, occ, fog) };
  return cache.current.im;
}

const cell = (world: World, x: number, y: number): [number, number] =>
  [(x - world.origin[0]) / world.resolution, world.height - (y - world.origin[1]) / world.resolution];

/** `px`: one CSS pixel in grid cells, so every mark keeps its size at any zoom. */
function drawMarks(g: CanvasRenderingContext2D, world: World, m: PlanMarks, px: number, names: boolean) {
  const at = (x: number, y: number) => cell(world, x, y);
  const dot = (x: number, y: number, r: number, fill: string | null, line?: string) => {
    const [cx, cy] = at(x, y);
    g.beginPath(); g.arc(cx, cy, r * px, 0, Math.PI * 2);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (line) { g.strokeStyle = line; g.lineWidth = 2 * px; g.stroke(); }
  };
  for (const z of m.bays ?? []) {
    const [x0, y0] = at(z.center[0] - z.size[0] / 2, z.center[1] + z.size[1] / 2), w = z.size[0] / world.resolution, h = z.size[1] / world.resolution;
    g.strokeStyle = INK; g.lineWidth = 1.5 * px; g.strokeRect(x0, y0, w, h);
    if (names) {
      g.font = `500 ${14 * px}px Barlow, Arial, sans-serif`; g.textAlign = 'center'; g.fillStyle = INK;
      // three docks side by side: "Dock 2" above each when there is room, else its number inside
      const name = z.label ?? z.id, near = Math.min(...(m.bays ?? []).filter((o) => o !== z && Math.abs(o.center[1] - z.center[1]) < 2).map((o) => Math.abs(o.center[0] - z.center[0]) / world.resolution));
      const whole = g.measureText(name).width + 10 * px < near;
      g.textBaseline = whole ? 'bottom' : 'middle';
      g.fillText(whole ? name : name.split(' ').at(-1)!, x0 + w / 2, whole ? y0 - 3 * px : y0 + h / 2 + px);
    }
  }
  if (m.plan.length > 1) {
    g.strokeStyle = ORANGE; g.lineWidth = 3 * px; g.lineJoin = g.lineCap = 'round'; g.beginPath();
    m.plan.forEach(([x, y], k) => { const [cx, cy] = at(x, y); if (k) g.lineTo(cx, cy); else g.moveTo(cx, cy); });
    g.stroke();
  }
  for (const [x, y] of m.actors) { const [cx, cy] = at(x, y), r = 3 * px; g.fillStyle = TRAFFIC; g.fillRect(cx - r, cy - r, 2 * r, 2 * r); }
  for (const t of m.targets ?? []) dot(t.xy[0], t.xy[1], t.state === 'next' ? 5 : 3, t.state === 'later' ? null : t.state === 'next' ? INK : EDGE, t.state === 'later' ? INK : undefined);
  if (m.goal) { dot(m.goal[0], m.goal[1], 6, LIVE, INK); dot(m.goal[0], m.goal[1], 2, INK); }
  if (m.pose) {
    const [cx, cy] = at(m.pose[0], m.pose[1]), r = 8 * px;
    g.save(); g.translate(cx, cy); g.rotate(-m.pose[2]);
    g.beginPath(); g.moveTo(r, 0); g.lineTo(-r * 0.75, r * 0.7); g.lineTo(-r * 0.35, 0); g.lineTo(-r * 0.75, -r * 0.7); g.closePath();
    g.strokeStyle = LIVE; g.lineWidth = 3 * px; g.lineJoin = 'round'; g.stroke(); g.fillStyle = INK; g.fill();
    g.restore();
  }
}

/** The whole world in the corner. A tap opens the full plan. */
export function MiniPlan({ world, occupancy, marks, keys, onOpen }: { world: World; occupancy: Uint8Array; marks: PlanMarks; keys: boolean; onOpen(): void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const im = usePlanImage(world, occupancy, marks.fog);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const W = c.clientWidth, H = c.clientHeight, dpr = Math.min(3, window.devicePixelRatio || 1);
    if (!W || !H) return;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    const g = c.getContext('2d')!, k = c.width / world.width;
    g.setTransform(k, 0, 0, k, 0, 0);
    g.imageSmoothingEnabled = k < 1; g.imageSmoothingQuality = 'high';
    g.drawImage(im, 0, 0);
    drawMarks(g, world, marks, dpr / k, false);
  });
  return <button type="button" className="dr-map" data-testid="minimap" aria-label={`Map${keys ? ' (M)' : ''}: open it to choose where COCO goes`} onClick={onOpen}>
    <canvas ref={ref} style={{ aspectRatio: `${world.width} / ${world.height}` }} />
  </button>;
}

/** The full plan: tap to set a goal, drag to move it, pinch or scroll to zoom. COCO keeps going meanwhile. */
export function FullPlan({ world, occupancy, marks, touch, asks, onGoal, onClose }: { world: World; occupancy: Uint8Array; marks: PlanMarks; touch: boolean; /** what a tap on it chooses */ asks: string; onGoal(x: number, y: number): void; onClose(): void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const whole = (): MapView => { const b = levelBounds(world); return { cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2, mpp: Infinity }; };
  const size = () => { const r = ref.current?.getBoundingClientRect(); return [r?.width || window.innerWidth, r?.height || window.innerHeight] as const; };
  const [view, setRaw] = useState<MapView | null>(null);
  const setView = (f: (v: MapView) => MapView) => setRaw((v) => { const [w, h] = size(); return clampView(f(v ?? whole()), world, w, h); });
  const im = usePlanImage(world, occupancy, marks.fog);
  const fingers = useRef(new Map<number, { x: number; y: number; x0: number; y0: number }>());
  const pinch = useRef<{ d: number; mpp: number } | null>(null);
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => { close.current?.focus({ preventScroll: true }); setView(whole); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const again = () => setView((v) => v); window.addEventListener('resize', again); return () => window.removeEventListener('resize', again); });
  useEffect(() => {
    const c = ref.current;
    if (!c || !view) return;
    const [W, H] = size(), dpr = Math.min(3, window.devicePixelRatio || 1);
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    const g = c.getContext('2d')!; g.setTransform(1, 0, 0, 1, 0, 0);
    const k = (world.resolution / view.mpp) * dpr, [cx, cy] = cell(world, view.cx, view.cy);
    g.fillStyle = LIVE; g.fillRect(0, 0, c.width, c.height);
    g.setTransform(k, 0, 0, k, c.width / 2 - cx * k, c.height / 2 - cy * k);
    g.imageSmoothingEnabled = k < 1; g.imageSmoothingQuality = 'high';
    g.drawImage(im, 0, 0);
    drawMarks(g, world, marks, dpr / k, true);
  });
  // a native listener that may prevent it: the wheel and a touchpad pinch zoom the plan, never the page
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const wheel = (e: WheelEvent) => { e.preventDefault(); const k = e.ctrlKey ? Math.exp(e.deltaY * 0.01) : e.deltaY > 0 ? 1.15 : 1 / 1.15; setView((v) => ({ ...v, mpp: v.mpp * k })); };
    c.addEventListener('wheel', wheel, { passive: false });
    return () => c.removeEventListener('wheel', wheel);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const down = (e: React.PointerEvent) => {
    ref.current!.setPointerCapture(e.pointerId);
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY });
    if (fingers.current.size === 2 && view) { const [a, b] = [...fingers.current.values()]; pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), mpp: view.mpp }; }
  };
  const move = (e: React.PointerEvent) => {
    const f = fingers.current.get(e.pointerId);
    if (!f) return;
    const dx = e.clientX - f.x, dy = e.clientY - f.y;
    f.x = e.clientX; f.y = e.clientY;
    if (fingers.current.size === 2 && pinch.current) {
      const [a, b] = [...fingers.current.values()], p = pinch.current;
      setView((v) => ({ ...v, mpp: p.mpp * p.d / Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)) }));
    } else if (fingers.current.size === 1) setView((v) => ({ ...v, cx: v.cx - dx * v.mpp, cy: v.cy + dy * v.mpp }));
  };
  const up = (e: React.PointerEvent) => {
    const f = fingers.current.get(e.pointerId);
    fingers.current.delete(e.pointerId);
    const pinched = pinch.current !== null;
    if (fingers.current.size === 0) pinch.current = null;
    if (!f || pinched || e.type === 'pointercancel' || Math.hypot(e.clientX - f.x0, e.clientY - f.y0) >= 8) return;
    const r = ref.current!.getBoundingClientRect();
    const { cx, cy, mpp } = view ?? clampView(whole(), world, r.width, r.height);   // (pressed before it is drawn for the first time)
    const x = cx + (e.clientX - r.left - r.width / 2) * mpp, y = cy - (e.clientY - r.top - r.height / 2) * mpp;
    if (onLevel(world, x, y)) onGoal(x, y);
  };
  return <section className="dr-plan" data-testid="tactical-map" role="dialog" aria-label={`Map: ${touch ? 'tap' : 'click'} ${asks}`}>
    <header><h2>{touch ? 'Tap' : 'Click'} {asks}</h2><button ref={close} type="button" className="cl-btn cl-btn--line" data-testid="tactical-close" onClick={onClose}>Close</button></header>
    <ul className="dr-legend">
      {marks.actors.length > 0 && <li><i data-k="traffic" />Forklifts and people</li>}
      {!!marks.bays?.length && <li><i data-k="bay" />Where COCO puts things down</li>}
    </ul>
    <canvas ref={ref} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-label="Floor plan. Tap to choose a place, drag to move the plan, pinch to zoom" />
  </section>;
}
