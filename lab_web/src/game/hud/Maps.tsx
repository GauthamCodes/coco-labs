// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * G1.3: the minimap (a 112 px circle, north-up or heading-up) and the full
 * tactical map it opens (pinch and drag, tap to set a goal). Both draw the
 * model's own planning occupancy (the World message's grid), the robot, its
 * plan in magenta and the order's targets as icons. They compute nothing.
 */

import { useEffect, useRef, useState } from 'react';
import type { World } from '../../arena/protocol';

export interface MapMarks {
  pose: [number, number, number] | null;
  plan: [number, number][];
  target: [number, number] | null;
  drop: { min: [number, number]; max: [number, number] } | null;
  goal: [number, number] | null;
  actors: [number, number][];
  /** G1.11: the round's ghost route for this order (cyan) */
  ghost?: [number, number][];
  /** V6.2: an activity's targets (orange: the next one; grey: later; green: done) */
  targets?: { xy: [number, number]; state: 'next' | 'later' | 'done' }[];
  /** V6.2 Map the room: the floor still unseen by the LiDAR is drawn as fog (`version` changes when it does) */
  fog?: { mask: Uint8Array; seen: Uint8Array; version: number };
}

/** The unseen part of `mask` as a dark layer the size of the map (one pixel per cell, row 0 at the top). */
function fogImage(world: World, fog: NonNullable<MapMarks['fog']>): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = world.width; c.height = world.height;
  const g = c.getContext('2d')!, img = g.createImageData(world.width, world.height);
  for (let k = 0; k < fog.mask.length; k++) if (fog.mask[k] && !fog.seen[k]) img.data.set([4, 6, 10, 215], k * 4);
  g.putImageData(img, 0, 0);
  return c;
}
/** Keep one fog image per version (a few per second at most while mapping). */
function useFog(world: World, fog: MapMarks['fog']) {
  const cache = useRef<{ v: number; im: HTMLCanvasElement } | null>(null);
  if (!fog) { cache.current = null; return null; }
  if (!cache.current || cache.current.v !== fog.version) cache.current = { v: fog.version, im: fogImage(world, fog) };
  return cache.current.im;
}

/** The occupancy as an image, once per world (row 0 is the map's top, +y). */
function occupancyImage(world: World, occ: Uint8Array): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = world.width; c.height = world.height;
  const g = c.getContext('2d')!, img = g.createImageData(world.width, world.height);
  for (let k = 0; k < occ.length; k++) {
    const v = occ[k];
    // coco_lab.maps: FREE 0, OCCUPIED 1, UNKNOWN 2 (G1.11: stronger contrast)
    const rgb = v === 0 ? [38, 50, 70] : v === 1 ? [226, 234, 245] : [5, 7, 10];
    img.data.set([...rgb, 255], k * 4);
  }
  g.putImageData(img, 0, 0);
  return c;
}

const toPx = (world: World, x: number, y: number): [number, number] =>
  [(x - world.origin[0]) / world.resolution, world.height - (y - world.origin[1]) / world.resolution];

function drawMarks(g: CanvasRenderingContext2D, world: World, m: MapMarks, ppc: number) {
  const P = (x: number, y: number) => toPx(world, x, y);
  if (m.ghost && m.ghost.length > 1) {
    g.strokeStyle = 'rgba(103,232,249,0.85)'; g.lineWidth = 2 / ppc; g.setLineDash([5 / ppc, 4 / ppc]); g.beginPath();
    m.ghost.forEach(([x, y], k) => { const [px, py] = P(x, y); if (k) g.lineTo(px, py); else g.moveTo(px, py); });
    g.stroke(); g.setLineDash([]);
  }
  if (m.drop) {
    const [x0, y0] = P(m.drop.min[0], m.drop.max[1]), [x1, y1] = P(m.drop.max[0], m.drop.min[1]);
    g.fillStyle = 'rgba(52,211,153,0.5)'; g.fillRect(x0, y0, x1 - x0, y1 - y0);
    g.strokeStyle = '#6EE7B7'; g.lineWidth = 3 / ppc; g.strokeRect(x0, y0, x1 - x0, y1 - y0);
    g.fillStyle = '#ECFDF5'; g.font = `700 ${11 / ppc}px "Chakra Petch", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('DROP', (x0 + x1) / 2, (y0 + y1) / 2);
  }
  if (m.plan.length > 1) {
    g.strokeStyle = '#F43F8E'; g.lineWidth = 3 / ppc; g.lineJoin = 'round'; g.beginPath();
    m.plan.forEach(([x, y], k) => { const [px, py] = P(x, y); if (k) g.lineTo(px, py); else g.moveTo(px, py); });
    g.stroke();
  }
  for (const [x, y] of m.actors) { const [px, py] = P(x, y); g.fillStyle = '#FACC15'; g.fillRect(px - 4 / ppc, py - 4 / ppc, 8 / ppc, 8 / ppc); }
  if (m.target) {
    const [px, py] = P(m.target[0], m.target[1]), r = 8 / ppc;
    g.fillStyle = 'rgba(52,211,153,0.25)'; g.beginPath(); g.arc(px, py, r * 1.6, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#34D399'; g.strokeStyle = '#fff'; g.lineWidth = 1.5 / ppc;
    g.beginPath(); g.moveTo(px, py - r); g.lineTo(px + r, py); g.lineTo(px, py + r); g.lineTo(px - r, py); g.closePath(); g.fill(); g.stroke();
  }
  for (const t of m.targets ?? []) {
    const [px, py] = P(t.xy[0], t.xy[1]);
    g.fillStyle = t.state === 'next' ? '#FF7A1A' : t.state === 'done' ? '#34D399' : 'rgba(226,232,240,.7)';
    g.beginPath(); g.arc(px, py, (t.state === 'next' ? 5 : 3.5) / ppc, 0, Math.PI * 2); g.fill();
  }
  if (m.goal) { const [px, py] = P(m.goal[0], m.goal[1]); g.strokeStyle = '#F43F8E'; g.lineWidth = 2 / ppc; g.beginPath(); g.arc(px, py, 5 / ppc, 0, Math.PI * 2); g.stroke(); }
  if (m.pose) {
    const [px, py] = P(m.pose[0], m.pose[1]), th = m.pose[2], r = 7 / ppc;
    g.save(); g.translate(px, py); g.rotate(-th);
    g.fillStyle = '#FF7A1A'; g.strokeStyle = '#fff'; g.lineWidth = 1.2 / ppc;
    g.beginPath(); g.moveTo(r, 0); g.lineTo(-r * 0.7, r * 0.65); g.lineTo(-r * 0.35, 0); g.lineTo(-r * 0.7, -r * 0.65); g.closePath(); g.fill(); g.stroke();
    g.restore();
  }
}

export function Minimap({ world, occupancy, marks, headingUp, onOpen }: { world: World; occupancy: Uint8Array; marks: MapMarks; headingUp: boolean; onOpen: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const img = useRef<HTMLCanvasElement | null>(null);
  const fogIm = useFog(world, marks.fog);
  useEffect(() => { img.current = occupancyImage(world, occupancy); }, [world, occupancy]);
  useEffect(() => {
    const c = ref.current, im = img.current;
    if (!c || !im) return;
    const g = c.getContext('2d')!, S = c.width, metres = 18, ppc = S / (metres / world.resolution);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#0b0f15'; g.fillRect(0, 0, S, S);
    const pose = marks.pose ?? [world.start[0], world.start[1], world.start[2]];
    const [px, py] = toPx(world, pose[0], pose[1]);
    g.translate(S / 2, S / 2);
    if (headingUp) g.rotate(pose[2] - Math.PI / 2);
    g.scale(ppc, ppc);
    g.translate(-px, -py);
    g.imageSmoothingEnabled = false;
    g.drawImage(im, 0, 0);
    if (fogIm) g.drawImage(fogIm, 0, 0);
    drawMarks(g, world, marks, ppc);
    // G1.11: an order target beyond the minimap's range is an arrow on its rim
    const m = g.getTransform();
    g.setTransform(1, 0, 0, 1, 0, 0);
    const edge = (x: number, y: number, colour: string) => {
      const p = m.transformPoint(new DOMPoint(...toPx(world, x, y)));
      const dx = p.x - S / 2, dy = p.y - S / 2, d = Math.hypot(dx, dy), R = S / 2 - 14;
      if (d <= R) return;
      const ux = dx / d, uy = dy / d, ex = S / 2 + ux * R, ey = S / 2 + uy * R, a = Math.atan2(uy, ux);
      g.save(); g.translate(ex, ey); g.rotate(a);
      g.fillStyle = colour; g.strokeStyle = '#0b0f15'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(12, 0); g.lineTo(-7, 9); g.lineTo(-3, 0); g.lineTo(-7, -9); g.closePath(); g.fill(); g.stroke();
      g.restore();
    };
    if (marks.target) edge(marks.target[0], marks.target[1], '#34D399');
    if (marks.drop) edge((marks.drop.min[0] + marks.drop.max[0]) / 2, (marks.drop.min[1] + marks.drop.max[1]) / 2, '#6EE7B7');
  });
  return <button className="g1-minimap" data-testid="minimap" aria-label="Map: tap to open the tactical map" onClick={onOpen}>
    <canvas ref={ref} width={224} height={224} />
    <span className="g1-minimap-n" style={headingUp && marks.pose ? { transform: `rotate(${(marks.pose[2] - Math.PI / 2) * -180 / Math.PI}deg)` } : undefined}>N</span>
  </button>;
}

/** The full tactical map: drag to pan, pinch or wheel to zoom, tap to send COCO there. */
/**
 * The map's view limits (Gautham, 2026-10-25: zooming out and dragging turned the whole screen black,
 * the level lost off-screen): zoom out stops where the whole level fits, the view's centre stays on
 * the level, and a tap off the level sends no goal. Pure, tested (test/g2_tactical_view.test.ts).
 */
export interface MapView { cx: number; cy: number; mpp: number }
export const MIN_MPP = 0.01;
export function levelBounds(world: World) {
  return { x0: world.origin[0], y0: world.origin[1], x1: world.origin[0] + world.width * world.resolution, y1: world.origin[1] + world.height * world.resolution };
}
/** metres per CSS pixel at which the whole level fits a w x h (CSS px) screen, with a 5 % margin */
export const fitMpp = (world: World, w: number, h: number) => {
  const b = levelBounds(world);
  return Math.max(MIN_MPP, 1.05 * Math.max((b.x1 - b.x0) / Math.max(1, w), (b.y1 - b.y0) / Math.max(1, h)));
};
export function clampView(v: MapView, world: World, w: number, h: number): MapView {
  const b = levelBounds(world), mpp = Math.min(fitMpp(world, w, h), Math.max(MIN_MPP, v.mpp));
  return { mpp, cx: Math.min(b.x1, Math.max(b.x0, v.cx)), cy: Math.min(b.y1, Math.max(b.y0, v.cy)) };
}
export const onLevel = (world: World, x: number, y: number) => { const b = levelBounds(world); return x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1; };

export function TacticalMap({ world, occupancy, marks, onGoal, onClose }: { world: World; occupancy: Uint8Array; marks: MapMarks; onGoal: (x: number, y: number) => void; onClose: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const img = useRef<HTMLCanvasElement | null>(null);
  const home = (): MapView => ({ cx: marks.pose?.[0] ?? world.start[0], cy: marks.pose?.[1] ?? world.start[1], mpp: 0.06 });
  const [view, setRaw] = useState<MapView>(() => clampView(home(), world, window.innerWidth, window.innerHeight));
  const size = () => { const r = ref.current?.getBoundingClientRect(); return [r?.width || window.innerWidth, r?.height || window.innerHeight] as const; };
  const setView = (f: (v: MapView) => MapView) => setRaw((v) => { const [w, h] = size(); return clampView(f(v), world, w, h); });
  const pointers = useRef(new Map<number, { x: number; y: number; x0: number; y0: number }>());
  const pinch = useRef<{ d: number; mpp: number } | null>(null);
  const fogIm = useFog(world, marks.fog);
  useEffect(() => { img.current = occupancyImage(world, occupancy); }, [world, occupancy]);
  useEffect(() => {
    const c = ref.current, im = img.current;
    if (!c || !im) return;
    const r = c.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr);
    const g = c.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#0b0f15'; g.fillRect(0, 0, c.width, c.height);
    const ppc = (world.resolution / view.mpp) * dpr;
    const [px, py] = toPx(world, view.cx, view.cy);
    g.translate(c.width / 2, c.height / 2); g.scale(ppc, ppc); g.translate(-px, -py);
    g.imageSmoothingEnabled = false;
    g.drawImage(im, 0, 0);
    if (fogIm) g.drawImage(fogIm, 0, 0);
    drawMarks(g, world, marks, ppc / dpr);
  });
  // the wheel (and a touchpad pinch, which arrives as ctrl + wheel) zooms the MAP, never the page:
  // a native listener, not passive, so the browser's own page zoom/scroll is prevented
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const wheel = (e: WheelEvent) => { e.preventDefault(); const k = e.ctrlKey ? Math.exp(e.deltaY * 0.01) : e.deltaY > 0 ? 1.15 : 1 / 1.15; setView((v) => ({ ...v, mpp: v.mpp * k })); };
    c.addEventListener('wheel', wheel, { passive: false });
    return () => c.removeEventListener('wheel', wheel);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const toWorld = (clientX: number, clientY: number): [number, number] => {
    const r = ref.current!.getBoundingClientRect();
    return [view.cx + (clientX - r.left - r.width / 2) * view.mpp, view.cy - (clientY - r.top - r.height / 2) * view.mpp];
  };
  const down = (e: React.PointerEvent) => { ref.current!.setPointerCapture(e.pointerId); pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }); if (pointers.current.size === 2) { const [a, b] = [...pointers.current.values()]; pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), mpp: view.mpp }; } };
  const move = (e: React.PointerEvent) => {
    const p = pointers.current.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (pointers.current.size === 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      setView((v) => ({ ...v, mpp: pinch.current!.mpp * pinch.current!.d / Math.max(10, d) }));
    } else if (pointers.current.size === 1) setView((v) => ({ ...v, cx: v.cx - dx * v.mpp, cy: v.cy + dy * v.mpp }));
  };
  const up = (e: React.PointerEvent) => {
    const p = pointers.current.get(e.pointerId);
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (p && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) < 8 && pointers.current.size === 0) { const [x, y] = toWorld(e.clientX, e.clientY); if (onLevel(world, x, y)) onGoal(x, y); }
  };
  return <section className="g1-tactical" data-testid="tactical-map" role="dialog" aria-label="Tactical map">
    <canvas ref={ref} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-label="Tap to send COCO there; drag to pan; pinch to zoom" />
    <p className="g1-tactical-hint">Tap to send COCO · drag to pan · pinch to zoom · Esc or ✕ closes</p>
    <button className="g1-tactical-close" data-testid="tactical-close" onClick={onClose} aria-label="Close the map (Esc)">✕</button>
    <div className="g1-tactical-tools">
      <button data-testid="tactical-coco" onClick={() => setView(() => home())} aria-label="Centre the map on COCO">⌖ COCO</button>
      <button data-testid="tactical-fit" onClick={() => setView(() => { const b = levelBounds(world); return { cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2, mpp: Infinity }; })} aria-label="Show the whole level">⤢ WHOLE LEVEL</button>
    </div>
  </section>;
}
