// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { middleOf, placeNames, type Seen } from '../src/home/names';

/** a picture 600 x 400 in squares of 5, with a block for each part: [left, top, right, bottom] in CSS pixels */
const scene = (blocks: [number, number, number, number][], other: [number, number, number, number][] = []): Seen => {
  const s: Seen = { cols: 120, rows: 80, w: 600, h: 400, id: new Uint8Array(120 * 80) };
  const fill = ([x0, y0, x1, y1]: [number, number, number, number], n: number) => { for (let r = y0 / 5; r < y1 / 5; r++) for (let c = x0 / 5; c < x1 / 5; c++) s.id[r * 120 + c] = n; };
  other.forEach((b) => fill(b, 255));
  blocks.forEach((b, i) => fill(b, i + 1));
  return s;
};
const SIZE = [90, 18] as const;

describe('V9: the names of COCO’s parts', () => {
  const blocks: [number, number, number, number][] = [[250, 160, 350, 240], [180, 200, 230, 260], [370, 200, 420, 260], [280, 100, 320, 150]];

  it('stand clear of every part, of each other and of the edges, each with a line from its own part', () => {
    const s = scene(blocks, [[200, 270, 400, 300]]), got = placeNames(s, blocks.map(() => SIZE));
    const boxes = got.map((p) => [p!.x, p!.y, p!.x + SIZE[0], p!.y + SIZE[1]]);
    boxes.forEach(([x0, y0, x1, y1], i) => {
      expect(Math.min(x0, y0, 600 - x1, 400 - y1)).toBeGreaterThanOrEqual(8);
      for (let y = y0; y <= y1; y += 2) for (let x = x0; x <= x1; x += 2) expect(s.id[Math.floor(y / 5) * 120 + Math.floor(x / 5)]).toBe(0);
      boxes.forEach((b, j) => { if (j !== i) expect(x1 <= b[0] || b[2] <= x0 || y1 <= b[1] || b[3] <= y0).toBe(true); });
      const [fx, fy] = got[i]!.from;
      expect(s.id[Math.floor(fy / 5) * 120 + Math.floor(fx / 5)]).toBe(i + 1);
    });
  });

  it('a part that is hidden, or that has no free space near it, gets no name', () => {
    const s = scene(blocks);
    expect(placeNames(s, [...blocks.map(() => SIZE), SIZE])[4]).toBeNull();
    s.id.fill(255); s.id.fill(1, 5000, 5100);
    expect(placeNames(s, [SIZE])).toEqual([null]);
  });

  it('a line starts on its part even when the part is a ring', () => {
    const s = scene([[200, 100, 300, 200]]);
    for (let r = 24; r < 36; r++) for (let c = 44; c < 56; c++) s.id[r * 120 + c] = 0;
    const [x, y] = middleOf(s, 1)!;
    expect(s.id[Math.floor(y / 5) * 120 + Math.floor(x / 5)]).toBe(1);
  });
});
