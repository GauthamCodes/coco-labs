// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
export type Point = [number, number];
export type Pose = [number, number, number];
export type Rect = [number, number, number, number];

export const ALGOS = { bfs: 'Breadth-first search', dijkstra: 'Dijkstra', astar: 'A*', theta: 'Theta*', rrt: 'RRT' } as const;
export const GRID = { width: 16, height: 10, start: [1, 1] as Point };
export const PLAN_DEFAULT = {
  algorithm: 'astar' as keyof typeof ALGOS, goal: [14, 8] as Point,
  walls: [[6, 0], [6, 1], [6, 2], [6, 3], [6, 4], [6, 5], [6, 6], [7, 6], [8, 6], [10, 3], [11, 3]] as Point[],
};
export const DEFAULTS = {
  motion: { left: 4, right: 4, drift: 0.02 },
  sensing: { heading: 0, range: 6, noise: 0, dropout: 0 },
  planning: PLAN_DEFAULT,
  exploration: { range: 1.75 },
  grasping: { item: 'canister' as 'canister' | 'paint_tin' | 'low_tin' | 'plastic_bottle', offset: 0, height: 0 },
  dynamic: { scene: 'lane' as 'lane' | 'crossing', rule: 'both' as 'both' | 'stop' | 'none', delay: 0 },
  multirobot: { count: 2, swap: true, algorithm: 'independent' as 'independent' | 'prioritised' | 'cbs' },
  maps: { obstacle: [7, 4] as Point, inflation: 1 },
  control: { mode: 'rpp' as 'rpp' | 'dwa' | 'pid', lookahead: 0.65, obstacle: false, kp: 3, ki: 0, kd: 0 },
  localisation: { start: 'spread' as 'spread' | 'nearby', kidnap: false },
};
export type Concept = keyof typeof DEFAULTS;
export type Inputs<K extends Concept> = (typeof DEFAULTS)[K];
export interface PositionFrame {
  truth: Pose; particles: Point[]; mcl: Pose | null; ekf: Pose;
  mclError: number | null; ekfError: number;
}
export type ControlFrame = {
  mode: 'rpp' | 'dwa'; pose: Pose; path: Point[]; chosen: Point[];
  target: Point | null; all: Point[][]; rejected: Point[][]; valid: number; total: number; walls: Point[];
} | { mode: 'pid'; samples: Point[]; overshoot: number };
export interface Frames {
  exploration: { frames: { pose: Pose; cells: number[]; path: Point[]; blocked: boolean; frontiers: number }[] };
  grasping: { ahead: number; width: number; band: number; near: number; far: number; reasons: string[]; path: Point[] };
  dynamic: { frames: { time: number; pose: Pose; forklifts: { pose: Pose; held: boolean; size: Point }[];
    waiting: boolean; replans: number; route: Point[]; contacts: number; holds: number; waits: number }[];
    goal: Point; walls: Rect[] };
  multirobot: { frames: Pose[][]; goals: Point[]; walls: Rect[]; status: string; deadlocked: number; conflicts: number | null };
  maps: { viewpoints: Pose[]; scans: number[][]; layers: Record<'static' | 'obstacle' | 'inflation' | 'combined', number[]> };
  control: ControlFrame;

  motion: { truth: Pose[]; estimate: Pose[]; speed: number; turn: number; error: number };
  sensing: { angles: number[]; origin: Point; pose: Pose; walls: Rect[]; range: number; ideal: (number | null)[]; measured: (number | null)[] };
  planning: { visited: Point[]; path: Point[]; length: number | null; limited: boolean };
  localisation: { frames: PositionFrame[]; jump: number | null; walls: Point[] };
}
