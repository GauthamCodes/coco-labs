// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9: COCO's arena in Gazebo from above, for the chapters whose recordings were made in it (tools/v9/make_chapters.py). */
import arena from './data/arena.json';
import type { Box } from './Scene';

export const ARENA = arena as unknown as { boxes: Box[]; ramps: Box[] };
export const STANDING: readonly Box[] = [...ARENA.ramps, ...ARENA.boxes];
