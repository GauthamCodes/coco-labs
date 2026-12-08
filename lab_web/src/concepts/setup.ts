// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { ALGOS, DEFAULTS, GRID, type Concept, type Point } from './model';

function within(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}
function cell(value: unknown): value is Point {
  return Array.isArray(value) && value.length === 2 && value.every(Number.isInteger)
    && within(value[0], 0, GRID.width - 1) && within(value[1], 0, GRID.height - 1);
}

export function readSetup(kind: Concept) {
  const setup = new URLSearchParams(window.location.search).get('setup');
  if (!setup || setup.length > 2400) return DEFAULTS[kind];
  try {
    const value = JSON.parse(setup);
    if (kind === 'motion' && within(value.left, -6, 6) && within(value.right, -6, 6) && within(value.drift, 0, 0.1))
      return { left: value.left, right: value.right, drift: value.drift };
    if (kind === 'sensing' && within(value.heading, -180, 180) && within(value.range, 1, 10)
      && within(value.noise, 0, 0.5) && within(value.dropout, 0, 0.75))
      return { heading: value.heading, range: value.range, noise: value.noise, dropout: value.dropout };
    if (kind === 'planning' && Object.hasOwn(ALGOS, value.algorithm) && cell(value.goal)
      && Array.isArray(value.walls) && value.walls.length <= GRID.width * GRID.height && value.walls.every(cell))
      return { algorithm: value.algorithm as keyof typeof ALGOS, goal: value.goal, walls: value.walls as Point[] };
    if (kind === 'exploration' && within(value.range, 1.25, 3.5)) return { range: value.range };
    if (kind === 'grasping' && ['canister', 'paint_tin', 'low_tin', 'plastic_bottle'].includes(value.item)
      && within(value.offset, -20, 20) && within(value.height, 0, .3))
      return { item: value.item as typeof DEFAULTS.grasping.item, offset: value.offset, height: value.height };
    if (kind === 'dynamic' && ['lane', 'crossing'].includes(value.scene) && ['both', 'stop', 'none'].includes(value.rule) && Number.isInteger(value.delay) && within(value.delay, 0, 100))
      return { scene: value.scene as typeof DEFAULTS.dynamic.scene, rule: value.rule as typeof DEFAULTS.dynamic.rule, delay: value.delay };
    if (kind === 'multirobot' && ['independent', 'prioritised', 'cbs'].includes(value.algorithm) && Number.isInteger(value.count)
      && within(value.count, 2, 4) && typeof value.swap === 'boolean')
      return { count: value.count, swap: value.swap, algorithm: value.algorithm as typeof DEFAULTS.multirobot.algorithm };
    if (kind === 'maps' && cell(value.obstacle) && within(value.inflation, 0.25, 2))
      return { obstacle: value.obstacle, inflation: value.inflation };
    if (kind === 'control' && ['rpp', 'dwa', 'pid'].includes(value.mode) && within(value.lookahead, .25, 1.5)
      && typeof value.obstacle === 'boolean' && within(value.kp, .2, 8) && within(value.ki, 0, 2) && within(value.kd, 0, 5))
      return { mode: value.mode as 'rpp' | 'dwa' | 'pid', lookahead: value.lookahead,
        obstacle: value.obstacle, kp: value.kp, ki: value.ki, kd: value.kd };
    if (kind === 'localisation' && (value.start === 'spread' || value.start === 'nearby') && typeof value.kidnap === 'boolean')
      return { start: value.start as 'spread' | 'nearby', kidnap: value.kidnap };
  } catch { /* Invalid settings open the same default scene as the hub. */ }
  return DEFAULTS[kind];
}
