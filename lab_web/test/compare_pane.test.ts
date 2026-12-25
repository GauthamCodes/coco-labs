// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9: what the comparison draws from what the model sent. */
import { describe, expect, it } from 'vitest';
import type { World } from '../src/arena/protocol';
import { closeUp, floorPixels, wholeFloor } from '../src/compare/pane';
import { METHOD, ended } from '../src/compare/CompareWorkspace';
import { METHODS, methodsFor } from '../src/compare/useCompare';
import { META } from '../src/workbench/spec';

const world = { width: 500, height: 380, resolution: .05, origin: [-6.5, -9.5] } as unknown as World;   // the Proving Ground's
const at = (p: Uint8ClampedArray, i: number) => [...p.slice(4 * i, 4 * i + 3)];

describe('the floor under every plan', () => {
  it('the dearer a square, the lighter; too close to a wall, and a wall, are lighter still', () => {
    const w = { width: 5, height: 1 } as World, p = floorPixels(w, Uint8Array.of(0, 0, 0, 0, 1), Uint8Array.of(0, 40, 200, 253, 254)), light = [0, 1, 2, 3, 4].map((i) => at(p, i).reduce((a, b) => a + b));
    expect(light).toEqual([...light].sort((a, b) => a - b));
    expect(new Set(light).size).toBe(5);
    expect([0, 1, 2, 3, 4].every((i) => p[4 * i + 3] === 255)).toBe(true);
  });
  it('without costs (a replayed experiment) the walls are still there', () => {
    const p = floorPixels({ width: 2, height: 1 } as World, Uint8Array.of(0, 1));
    expect(at(p, 0)).not.toEqual(at(p, 1));
  });
});

describe('a drive from closer', () => {
  const inside = (v: ReturnType<typeof closeUp>, [x, y]: readonly [number, number]) => x > v.x && x < v.x + v.w && y > v.y && y < v.y + v.h;
  it('shows every place it touches with room around, in the floor’s own shape, and never leaves the floor', () => {
    const all = wholeFloor(world);
    for (const places of [[[0, 0], [.5, 3]], [[-6, -9], [-5, -8]], [[18, 9], [17.9, 9.2]], [[-6, -9], [18, 9]], [[3, 3], [3, 3]]] as [number, number][][]) {
      const v = closeUp(world, places);
      for (const p of places) expect(inside(v, p), JSON.stringify(places)).toBe(true);
      expect(v.w / v.h).toBeCloseTo(all.w / all.h, 6);
      expect([v.x >= all.x - 1e-9, v.y >= all.y - 1e-9, v.x + v.w <= all.x + all.w + 1e-9, v.y + v.h <= all.y + all.h + 1e-9]).toEqual([true, true, true, true]);
      expect(v.w).toBeGreaterThanOrEqual(9 - 1e-9);
    }
  });
});

describe('the words', () => {
  it('every method it offers has a name, and every way to end is said in words', () => {
    for (const id of Object.values(METHODS).flat()) expect(METHOD[id], id).toBeTruthy();
    for (const family of ['planning', 'control', 'localisation'] as const) for (const s of META.statuses[family]) if (!['error', 'collision', 'invalid_output'].includes(s)) expect(ended(s), s).not.toBe(s.replace(/_/g, ' '));
    for (const s of ['window_incomplete', 'localized', 'not_localized', 'succeeded']) expect(ended(s)).toMatch(/^[A-Z]/);
  });
});

describe('another kind of question', () => {
  it('asks for two methods or for all there are, never for three planners (the worker takes two or four)', () => {
    for (const before of [1, 2, 3, 4]) expect([2, 4], `${before} before`).toContain(methodsFor('global', before).length);
    expect(methodsFor('global', 3)).toEqual(['astar', 'dijkstra', 'greedy', 'weighted_astar']);
    expect([methodsFor('control', 4).length, methodsFor('localise', 2).length]).toEqual([3, 2]);
  });
});
