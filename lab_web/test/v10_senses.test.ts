// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { outlines, type Grid } from '../src/game/render/senses';

/** A map from a drawing: # occupied, . free, ? unknown; its first line is the map's top. */
function map(...rows: string[]): [Grid, number[]] {
  return [{ width: rows[0].length, height: rows.length, resolution: 0.5, origin: [10, 20] }, rows.join('').split('').map((c) => '.#?'.indexOf(c))];
}
const round = (n: number) => Math.round(n * 1000) / 1000;
/** the lines on the squares' own edges (nothing added at their ends or beside them), in no order */
const edges = (...rows: string[]) => outlines(...map(...rows), 0).map(([a, b]) => [a, b].map((p) => p.map(round).join(' ')).sort().join(' to ')).sort();

describe('V9 Sensors: the outlines of COCO’s map', () => {
  it('one square has four sides, where it is on the map', () => {
    // the second row from the top of three, the second column: x 10.5 to 11, y 20.5 to 21
    expect(edges('...', '.#.', '...')).toEqual(['10.5 20.5 to 10.5 21', '10.5 20.5 to 11 20.5', '10.5 21 to 11 21', '11 20.5 to 11 21']);
  });
  it('a wall is four lines, however long it is', () => {
    expect(edges('......', '.####.', '......')).toHaveLength(4);
  });
  it('nothing is drawn towards what COCO does not know, or at the edge of the map', () => {
    expect(edges('?#?', '?#?')).toEqual([]);
    expect(edges('#.')).toEqual(['10.5 20 to 10.5 20.5']);
  });
  it('on any map they are as long as the sides between occupied and free squares, and lie on the free side', () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 30; k++) {
      const W = 12, H = 9, occ = Array.from({ length: W * H }, () => (rnd() < 0.4 ? 1 : rnd() < 0.1 ? 2 : 0)), grid: Grid = { width: W, height: H, resolution: 0.1, origin: [0, 0] };
      let sides = 0;
      for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) for (const [dr, dc] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
        const [y, x] = [r + dr, c + dc];
        if (occ[r * W + c] === 1 && y >= 0 && x >= 0 && y < H && x < W && occ[y * W + x] === 0) sides++;
      }
      expect(outlines(grid, occ, 0).reduce((s, [a, b]) => s + Math.hypot(a[0] - b[0], a[1] - b[1]), 0)).toBeCloseTo(sides * 0.1, 6);
      for (const [a, b] of outlines(grid, occ, 0.03)) {   // 3 cm off the occupied square
        const x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2;
        expect(occ[(H - 1 - Math.floor(y / 0.1)) * W + Math.floor(x / 0.1)]).toBe(0);
      }
    }
  });
});
