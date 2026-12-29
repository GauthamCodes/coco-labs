// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** The Proving Ground's ramps as they are drawn. Only erasable TypeScript here, so that Node runs this file as it is (tools/v10/bake_light.mjs). */
import type { Mat, Part, WorldLook } from './describe';

/**
 * The Proving Ground's four ramps. World Spec v1 lists them beside its boxes (`ramps`) and describe() draws boxes only,
 * so the model stopped COCO at something nobody could see. These are that field's numbers in the map frame
 * (test/v9_day_look.test.ts compares them with the file): up, along the top, down.
 */
export const RAMPS = { world: 'coco_arena_v1', foot: 3, run: 2, top: 1.2, rise: 2 * Math.tan(Math.PI / 10), width: 2.5, middles: [-6, -2, 2, 6] };
/** Is this place on one of them? The browser's Proving Ground is flat (World Spec v1): a ramp stops COCO there like a wall, half a metre up, where it is as high as the laser. */
export const onRamp = (x: number, y: number): boolean => x > RAMPS.foot && x < RAMPS.foot + 2 * RAMPS.run + RAMPS.top && RAMPS.middles.some((m) => Math.abs(y - m) < RAMPS.width / 2);
export function rampParts(look: WorldLook): Part[] {
  if (look.id !== RAMPS.world) return [];
  const { foot, run, top, rise, width } = RAMPS, part = (id: string, mat: Mat, x0: number, x1: number, y: number, yaw?: number): Part =>
    ({ id, shape: yaw === undefined ? 'box' : 'wedge', mat, cls: 'solid', footprint: id, min: [x0, y - width / 2, 0], max: [x1, y + width / 2, rise], yaw });
  return RAMPS.middles.flatMap((y, k) => [
    part(`ramp${k}_up`, 'ramp', foot, foot + run, y, 0),
    part(`ramp${k}_top`, 'mezz', foot + run, foot + run + top, y),
    part(`ramp${k}_down`, 'ramp', foot + run + top, foot + 2 * run + top, y, Math.PI)]);
}
