// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V10: whether a device draws fast enough for a camera that flies and a Home that lives. It was judged by the first picture of a browser that had just been started (2026-12-27). */
import { describe, expect, it } from 'vitest';
import { pictureCost, SLOW } from '../src/game/stage';

const device = (...ms: number[]) => { const d = { all: 0, asked: 0, drawAll: () => { d.all += 1; }, costs: async () => ms[Math.min(d.asked++, ms.length - 1)] }; return d; };

describe('how long a picture takes', () => {
  it('a fast laptop is not taken for a slow device because its first picture took 250 ms', async () => {
    const laptop = device(26);
    expect(await pictureCost(laptop, 254, true)).toBe(26);
    expect([laptop.all, laptop.asked]).toEqual([1, 1]);   // everything is made before one drives, and one look was enough
    const busy = device(110, 71, 24, 24);   // the textures are still on their way to the chip
    expect(await pictureCost(busy, 254, true)).toBe(24);
    expect(busy.asked).toBe(3);
  });
  it('a chip that is slow each time stays slow, and is not asked for ever', async () => {
    const old = device(140, 150, 130, 145);
    expect(await pictureCost(old, 300, true)).toBeGreaterThan(SLOW);
    expect(old.asked).toBe(4);
    expect(await pictureCost(device(990), 1000, true, 0)).toBe(990);   // in a tab that nobody sees: once
  });
  it('without a chip nothing is drawn that is not needed: the processor belongs to the model', async () => {
    const soft = device(300);
    expect(await pictureCost(soft, 420, false)).toBe(420);
    expect([soft.all, soft.asked]).toEqual([0, 0]);
    const small = device(90, 10);
    expect(await pictureCost(small, 200, false)).toBe(90);
    expect(small.asked).toBe(1);
  });
});
