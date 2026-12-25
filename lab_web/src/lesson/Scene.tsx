// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: a plan in metres, for the chapters whose robot is not on a grid: a room, a stretch of the warehouse, or a table
 * seen from the side. It is drawn with the brush every other plan uses, and drawn again when its size or its contents
 * change. It draws what it is given; nothing here decides what COCO does.
 */
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { Brush, css, DARK, PAPER, sized, type Colours } from '../design/brush';

export type XY = readonly [x: number, y: number];
export type Pose = readonly [x: number, y: number, heading: number];
/** left, bottom, width, height */
export type Box = readonly [x: number, y: number, w: number, h: number];
/** The stretch a scene shows, in metres; y goes up. */
export interface View { x: number; y: number; w: number; h: number }

export class Sight extends Brush<XY> {
  constructor(g: CanvasRenderingContext2D, px: number, colours: Colours, readonly view: View, /** the canvas's pixels for a metre */ readonly k: number) {
    super(g, px, colours, ([x, y]) => [(x - view.x) * k, (view.y + view.h - y) * k]);
  }
  /** the page's pixels for a metre */
  get metre() { return this.k / this.px; }
  box([x, y, w, h]: Box, fill: string | null, edge?: string) {
    const { g, k } = this, [left, top] = this.xy([x, y + h]);
    if (fill) { g.fillStyle = fill; g.fillRect(left, top, w * k, h * k); }
    if (edge) { g.lineWidth = 1.5 * this.px; g.strokeStyle = edge; g.strokeRect(left, top, w * k, h * k); }
  }
  /** What stands on the floor: shelves, walls, crates. Where two touch there is no line between them. */
  walls(boxes: readonly Box[]) {
    const { g, px } = this;
    g.lineWidth = 3 * px; g.strokeStyle = css(this.colours.wall);
    for (const [x, y, w, h] of boxes) { const [left, top] = this.xy([x, y + h]); g.strokeRect(left, top, w * this.k, h * this.k); }
    for (const b of boxes) this.box(b, css(this.colours.blocked));
  }
  area(points: readonly XY[], fill: string) {
    const { g } = this;
    g.beginPath(); points.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...this.xy(p))); g.closePath(); g.fillStyle = fill; g.fill();
  }
  /** COCO as large as it is on this plan, but never smaller than `least` pixels. `believed`: where it thinks it is. */
  robot([x, y, heading]: Pose, { least = 22, believed }: { least?: number; believed?: boolean } = {}) {
    this.coco([x, y], Math.max(least, 0.35 * this.metre), { heading, ...(believed ? { colour: this.colours.known, outline: true } : {}) });
  }
}

export interface SceneProps {
  view: View;
  /** light, on the page; otherwise dark, in the band */
  page?: boolean;
  says: string;
  draw: (s: Sight) => void;
  /** a place on it that was pressed or dragged to */
  onPoint?: (at: XY, first: boolean) => void;
  /** the same with the arrow keys: a step to the right, up; `hand` says what they move */
  onStep?: (dx: number, dy: number) => void; hand?: string;
  className?: string; style?: CSSProperties; children?: ReactNode;
}

export function Scene({ view, page, says, draw, onPoint, onStep, hand, className, style, children }: SceneProps) {
  const canvas = useRef<HTMLCanvasElement>(null), held = useRef(false), latest = useRef(draw);
  latest.current = draw;
  const paint = () => {
    const c = canvas.current, size = c && sized(c);
    if (!c || !size) return;
    const g = c.getContext('2d')!, colours = page ? PAPER : DARK, s = new Sight(g, size.px, colours, view, size.w / view.w);
    g.fillStyle = css(colours.free); g.fillRect(0, 0, size.w, size.h);
    latest.current(s);
    s.frame();
  };
  const again = useRef(paint);   // a resize later on draws what the scene shows then, from where it looks then
  again.current = paint;
  useEffect(paint);
  useEffect(() => {
    void document.fonts.load('500 14px Barlow').then(() => again.current());
    const size = new ResizeObserver(() => again.current());
    size.observe(canvas.current!);
    return () => size.disconnect();
  }, []);
  const point = (e: React.PointerEvent, first: boolean) => {
    const r = canvas.current!.getBoundingClientRect(), k = r.width / view.w;
    onPoint!([view.x + (e.clientX - r.left) / k, view.y + view.h - (e.clientY - r.top) / k], first);
  };
  const touch = onPoint && {
    onPointerDown: (e: React.PointerEvent) => { if (e.button) return; held.current = true; e.currentTarget.setPointerCapture(e.pointerId); point(e, true); },
    onPointerMove: (e: React.PointerEvent) => { if (held.current) point(e, false); },
    onLostPointerCapture: () => { held.current = false; },
  };
  const keys = onStep && {
    tabIndex: 0, role: 'group', 'aria-label': hand,
    onKeyDown: (e: React.KeyboardEvent) => {
      const by = ({ ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] } as Record<string, [number, number]>)[e.key];
      if (!by) return;
      e.preventDefault(); onStep(...by);
    },
  };
  return <div className={`scene${onPoint ? ' scene-touch' : ''}${className ? ` ${className}` : ''}`} style={style} {...touch} {...keys}>
    <canvas ref={canvas} role="img" aria-label={says} style={{ aspectRatio: `${view.w} / ${view.h}` }} />
    {children}
  </div>;
}
