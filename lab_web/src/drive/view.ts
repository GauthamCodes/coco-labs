// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * How far the full plan may be zoomed and moved (Gautham, 2026-10-25: zooming out and dragging lost the level off the
 * screen): at the widest the whole world fits, its middle stays on the world, and a tap beside it chooses nothing.
 */
import type { World } from '../arena/protocol';

/** its middle (m), and metres for each CSS pixel */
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
