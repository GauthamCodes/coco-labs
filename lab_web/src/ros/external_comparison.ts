// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

import { modelSide, modelSpec, type Side } from '../live/model_vs_live';
import { toSpec, type Solid } from '../editor/model';
import { ArenaClient } from '../arena/client';
import type { ReplayFrame } from '../arena/protocol';
import type { OccupancyGridIn } from './cdr_read';
import { fromPose, type Planar } from './external_read';
import type { Odometry } from './shapes';

const base = import.meta.env.BASE_URL;
export type GroundPoint = [number, number];

export function modelWorld(grid: OccupancyGridIn, start: Planar, robot: unknown, arena: Record<string, unknown>) {
  const { width, height, resolution: size } = grid.info;
  const w = width * size;
  const h = height * size;
  if (grid.data.length > 1_000_000 || w > 60 || h > 60)
    throw new Error('This map is larger than the browser model can compare. Use an occupancy map of the route area.');
  const pieces: Solid[] = [];
  // Keep unknown cells blocked. Merge identical horizontal runs across adjacent rows.
  const waiting = new Map<string, [number, number, number, number]>();
  const box = ([x0, x1, y0, y1]: [number, number, number, number]) => {
    if (pieces.length >= 400) throw new Error('This map has too many separate obstacles for a model comparison.');
    pieces.push({ kind: 'box', id: `wall_${pieces.length + 1}`, height: 1,
      center: [(x0 + x1) * size / 2, (y0 + y1) * size / 2], size: [(x1 - x0) * size, (y1 - y0) * size] });
  };
  for (let row = 0; row < height; row += 1) {
    const active = new Set<string>();
    const wall = (col: number) => {
      const o = grid.data[row * width + col];
      return o < 0 || o >= 50;
    };
    for (let col = 0; col < width;) {
      if (!wall(col)) { col += 1; continue; }
      const from = col;
      while (col < width && wall(col)) col += 1;
      const key = `${from}-${col}`;
      active.add(key);
      const rect = waiting.get(key);
      if (rect) rect[3] = row + 1;
      else waiting.set(key, [from, col, row, row + 1]);
    }
    for (const [key, rect] of waiting) {
      if (!active.has(key)) { box(rect); waiting.delete(key); }
    }
  }
  for (const rect of waiting.values()) box(rect);
  return toSpec({ title: 'ROS 2 comparison', w, h, start: { x: start[0], y: start[1], theta: start[2] },
    pieces, goals: [], seq: pieces.length + 1 }, { robot, arena: { ...arena, resolution: Math.max(0.05, size) } }, { trim: true });   // (each obstacle on its own squares)
}

export async function compareModel(grid: OccupancyGridIn, start: Planar, goal: GroundPoint): Promise<Side | null> {
  const response = await fetch(`${base}generated/arena/coco_depot_v1.json`);
  if (!response.ok) throw new Error('COCO’s model could not be loaded.');
  const config = await response.json() as { robot: unknown; arena: Record<string, unknown> };
  const world = modelWorld(grid, start, config.robot, config.arena);
  const id = world.id as string;
  const frames: ReplayFrame[] = [];
  const client = new ArenaClient({ onExperimentFrames: (_side, batch) => frames.push(...batch) });
  try {
    await client.whenReady();
    const result = await client.experiment<{ status: string; metrics: Record<string, number | null> }[]>(
      'replay', JSON.stringify(modelSpec(id, start, goal)), id, [0], JSON.stringify(world));
    return modelSide(result[0] ?? null, frames);
  } finally {
    client.close();
  }
}

/** One drive, from the robot's own odometry: how far, and how long from the moment it set off until it stood. */
export class OdomLeg {
  private began: number | null = null;
  private ended = 0;
  private stood: Planar | null = null;   // where it last was still, or passed
  private end = -Infinity;
  private frame = '';
  private distance = 0;
  private last: Planar | null = null;
  invalid = false;

  sample(odom: Odometry) {
    const { sec, nanosec } = odom.header.stamp;
    const time = sec + nanosec / 1e9;
    if (!this.last) this.frame = odom.header.frame_id;
    if (this.frame !== odom.header.frame_id || time < this.end) { this.invalid = true; return; }
    if (this.last && time === this.end) return;
    const current = fromPose(odom.pose.pose);
    if (this.last) this.distance += Math.hypot(current[0] - this.last[0], current[1] - this.last[1]);
    this.stood ??= current;
    if (Math.hypot(current[0] - this.stood[0], current[1] - this.stood[1]) > 0.005 || Math.abs(Math.atan2(Math.sin(current[2] - this.stood[2]), Math.cos(current[2] - this.stood[2]))) > 0.01) {
      this.began ??= this.end; this.ended = time; this.stood = current;   // 5 mm or half a degree on: it moves
    }
    this.last = current;
    this.end = time;
  }

  values() {
    return !this.last || this.invalid ? null : { metres: this.distance, seconds: this.began === null ? 0 : this.ended - this.began };
  }
}
