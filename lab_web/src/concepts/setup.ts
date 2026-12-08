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
    if (kind === 'localisation' && (value.start === 'spread' || value.start === 'nearby') && typeof value.kidnap === 'boolean')
      return { start: value.start as 'spread' | 'nearby', kidnap: value.kidnap };
  } catch { /* Invalid settings open the same default scene as the hub. */ }
  return DEFAULTS[kind];
}
