// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { Backlog } from '../src/game/render/backlog';

/** A graphics chip that takes `ms` for a picture, one after the other. */
function chip(ms: number) {
  let free = 0, now = 0, deleted = 0;
  const gl = {
    SYNC_GPU_COMMANDS_COMPLETE: 1, SYNC_STATUS: 2, SIGNALED: 3,
    fenceSync: () => ({ done: (free = Math.max(free, now) + ms) }),
    getSyncParameter: (f: { done: number }) => (f.done <= now ? 3 : 4),
    deleteSync: () => { deleted++; },
  };
  const b = new Backlog(gl as unknown as WebGL2RenderingContext);
  /** a loop of 60 pictures a second: how many it drew, and how old the oldest unfinished one ever was (ms) */
  const play = (seconds: number) => {
    let drawn = 0, late = 0;
    for (const end = now + seconds * 1000; now < end; now += 1000 / 60) if (!b.full(now)) { b.drew(now); drawn++; late = Math.max(late, free - now); }
    return { drawn, late };
  };
  return { play, gone: () => deleted, b };
}

describe('V9: the pictures waiting for the graphics chip', () => {
  it('a chip that keeps up draws every one', () => {
    for (const ms of [2, 10, 16]) expect(chip(ms).play(10).drawn).toBeGreaterThanOrEqual(599);
  });
  it('a slow one draws what it can, and none of them is more than two pictures late', () => {
    for (const ms of [40, 150, 700]) {
      const { drawn, late } = chip(ms).play(20);
      expect(drawn).toBeGreaterThan(0.85 * (20000 / ms));
      expect(late).toBeLessThanOrEqual(2 * ms + 1);
    }
  });
  it('a chip that never answers does not stop the game', () => {
    expect(chip(Infinity).play(20).drawn).toBeGreaterThan(4);
  });
  it('a lost chip gives no fence, and nothing waits', () => {
    const b = new Backlog({ SYNC_GPU_COMMANDS_COMPLETE: 1, SYNC_STATUS: 2, SIGNALED: 3, fenceSync: () => null, getSyncParameter: () => null, deleteSync: () => {} } as unknown as WebGL2RenderingContext);
    for (let k = 0; k < 10; k++) { expect(b.full(k)).toBe(false); b.drew(k); }
  });
});
