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
export function rampParts(look: WorldLook): Part[] {
  if (look.id !== RAMPS.world) return [];
  const { foot, run, top, rise, width } = RAMPS, part = (id: string, mat: Mat, x0: number, x1: number, y: number, yaw?: number): Part =>
    ({ id, shape: yaw === undefined ? 'box' : 'wedge', mat, cls: 'solid', footprint: id, min: [x0, y - width / 2, 0], max: [x1, y + width / 2, rise], yaw });
  return RAMPS.middles.flatMap((y, k) => [
    part(`ramp${k}_up`, 'ramp', foot, foot + run, y, 0),
    part(`ramp${k}_top`, 'mezz', foot + run, foot + run + top, y),
    part(`ramp${k}_down`, 'ramp', foot + run + top, foot + 2 * run + top, y, Math.PI)]);
}

/**
 * v8.0.1 (D1): the height of COCO's laser above the floor in that world (robot.ground_clearance + lidar.mount z of
 * coco_arena_v1; test/v801_sweep_drive.test.ts compares it with the file). The model's map holds each ramp as its
 * footprint at that height (coco_lab worldspec.ramp_rectangles): solid from where the slope is as high as the beam.
 */
export const RAMP_SCAN = 0.0135 + 0.2;
/** Whether COCO, standing at (x, y) with `radius`, touches a ramp of the Proving Ground as the model's map holds it (5 cm to spare). */
export function stoppedByRamp(x: number, y: number, radius: number): boolean {
  const { foot, run, top, rise, width, middles } = RAMPS, inset = RAMP_SCAN / (rise / run), x0 = foot + inset, x1 = foot + 2 * run + top - inset, reach = radius + 0.05;
  return middles.some((m) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(Math.abs(y - m) - width / 2, 0)) <= reach);
}
/** What COCO says when that happens: no page drew the ramps as walls (v8.0.1 D1). */
export const RAMP_WORDS = 'In this world a ramp stops COCO like a wall.';
