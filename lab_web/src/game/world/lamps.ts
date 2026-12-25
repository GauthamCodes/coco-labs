// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: the lamps of a hall at night: which of the strips under its ceiling are on, and how they shine. tools/v10/bake_light.mjs works out from
 * this what falls where, and the page draws the same lamps and their light on the polished floor.
 * Only erasable TypeScript here, so that Node runs this file as it is.
 */
import type { Fixture, WorldLook } from './describe';

/** `texel`, `voxel`: how fine the floor's and the air's light is kept (m); `low`, `top`: the air's lowest and highest layer (m); `beam`: how far from straight down a lamp shines fully, and at most (degrees); `most`: the brightest light the air's bytes hold (right under a lamp there is more). */
export const HALL = { texel: 0.05, voxel: 0.5, low: 0.15, top: 6.15, beam: [2, 39] as [number, number], power: 105, most: 4 };

export interface Lamp { x: number; y: number; z: number; len: number; along: 'x' | 'y'; power: number }
export function lampsOf(look: WorldLook): Lamp[] {
  return look.fixtures.map((f: Fixture) => ({ x: f.x, y: f.y, z: f.z - 0.06, len: f.len, along: f.along, power: f.kind === 'dock' ? HALL.power * 0.35 : HALL.power }));
}
