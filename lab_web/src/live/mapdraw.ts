// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * What ROS 2 sends, as a floor plan: its map, its plan, where the robot believes it is. V9: in the colours of every other
 * plan (design/brush.ts). The map's x goes right and its y goes UP; the canvas's y goes down. `fit` is the one place where
 * that is turned round, and a press on the plan uses its inverse.
 */

import { Brush, css, DARK, faint } from '../design/brush';
import type { Belief, Goal, MapFrame, Pose2D, World } from './protocol';

export interface View { scale: number; ox: number; oy: number }

/** Fit the grid's extent to a canvas, keeping aspect. */
export function fit(m: Pick<MapFrame, 'width' | 'height' | 'resolution' | 'origin'>, cw: number, ch: number): View {
  const wm = m.width * m.resolution;
  const hm = m.height * m.resolution;
  const scale = Math.min(cw / wm, ch / hm);
  const ox = (cw - wm * scale) / 2 - m.origin.x * scale;
  const oy = (ch + hm * scale) / 2 + m.origin.y * scale;
  return { scale, ox, oy };
}

export const toCanvas = (v: View, x: number, y: number): [number, number] => [v.ox + x * v.scale, v.oy - y * v.scale];
export const toMap = (v: View, px: number, py: number): [number, number] => [(px - v.ox) / v.scale, (v.oy - py) / v.scale];

/** Floor the robot has not seen: between the page's dark and the floor. */
const UNSEEN = [22, 28, 32] as const;
/** The base64 int8 grid as a picture, one pixel a square, once for each map that arrives. */
export function gridImage(m: MapFrame): HTMLCanvasElement {
  const raw = atob(m.data), c = Object.assign(document.createElement('canvas'), { width: m.width, height: m.height }), g = c.getContext('2d', { willReadFrequently: true })!, img = g.createImageData(m.width, m.height);
  for (let j = 0; j < m.height; j++) for (let i = 0; i < m.width; i++) {
    const v = raw.charCodeAt(j * m.width + i), occ = v === 255 ? -1 : v;   // -1, unknown, arrives as byte 255
    img.data.set([...(occ < 0 ? UNSEEN : occ >= 50 ? DARK.wall : DARK.free), 255], ((m.height - 1 - j) * m.width + i) * 4);   // row 0 is the BOTTOM
  }
  g.putImageData(img, 0, 0);
  return c;
}

/** The colours of the things COCO fetches. */
const THINGS: Record<string, string> = { red: '#E2483D', green: '#4FA763', blue: '#5B8DEF', yellow: css(DARK.now) };

export interface Scene {
  map: MapFrame | null; grid: HTMLCanvasElement | null;
  world: World | null | undefined;
  path: [number, number][]; local: [number, number][];
  /** where the robot says it is; `solid`: nothing else is known, so it is drawn as the robot itself */
  pose: Pose2D | null; solid?: boolean; belief: Belief | null | undefined;
  truth: Pose2D | null | undefined; showTruth: boolean;
  goal: Pick<Goal, 'x' | 'y'> | null | undefined;
}

/** `px`: how many of the canvas's pixels are one of the page's. */
export function draw(g: CanvasRenderingContext2D, s: Scene, cw: number, ch: number, px = 1): View | null {
  g.clearRect(0, 0, cw, ch);
  if (!s.map) return null;
  const v = fit(s.map, cw, ch), res = s.map.resolution, pen = new Brush<readonly [number, number]>(g, px, DARK, ([x, y]) => toCanvas(v, x, y));
  if (s.grid) {
    const [x0, y1] = toCanvas(v, s.map.origin.x, s.map.origin.y + s.map.height * res);
    g.imageSmoothingEnabled = res * v.scale < 2;
    g.drawImage(s.grid, x0, y1, s.map.width * res * v.scale, s.map.height * res * v.scale);
  }
  const w = s.world;
  if (w) {
    for (const bay of w.bays ?? []) for (const [span, fill] of [[bay.ramp, DARK.near], [bay.platform, DARK.blocked], [bay.descent, DARK.near]] as const) {
      const [a, b] = toCanvas(v, span.x0, bay.y + bay.width / 2);
      g.fillStyle = css(fill, .75); g.fillRect(a, b, (span.x1 - span.x0) * v.scale, bay.width * v.scale);
    }
    for (const t of w.targets) pen.dot([t.x, t.y], Math.max(4, (t.diameter * v.scale) / px), THINGS[t.colour] ?? DARK.ink);
    const [hx, hy] = toCanvas(v, w.home.x, w.home.y);
    g.strokeStyle = DARK.quiet; g.lineWidth = 1.5 * px; g.strokeRect(hx - 10 * px, hy - 10 * px, 20 * px, 20 * px);
  }
  if (s.path.length > 1) pen.line(s.path, [[3, DARK.path]]);
  if (s.local.length > 1) pen.line(s.local, [[3, DARK.ink]]);
  if (s.goal) pen.ring([s.goal.x, s.goal.y]);
  const size = Math.max(20, (.35 * v.scale) / px);
  if (s.belief && s.belief.cov_xx !== null && s.belief.cov_yy !== null) {
    const [bx, by] = toCanvas(v, s.belief.x, s.belief.y), r = (c: number) => Math.max(2 * px, 2 * Math.sqrt(Math.max(0, c)) * v.scale);
    g.beginPath(); g.ellipse(bx, by, r(s.belief.cov_xx), r(s.belief.cov_yy), 0, 0, 2 * Math.PI);
    g.fillStyle = faint(DARK.known, .22); g.fill(); g.lineWidth = px; g.strokeStyle = DARK.known; g.stroke();
  }
  if (s.showTruth && s.truth) pen.coco([s.truth.x, s.truth.y], size, { heading: s.truth.yaw });
  if (s.pose) pen.coco([s.pose.x, s.pose.y], s.solid ? size : size + 4, { heading: s.pose.yaw, ...(s.solid ? {} : { colour: DARK.known, outline: true }) });
  return v;
}
