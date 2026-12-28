// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** v8.0.1: the big test of "Test your own method" is about one file. Once another takes its place it is over. */
import { describe, expect, it, vi } from 'vitest';
import type { Ended } from '../src/studio/sandbox';

/** A sandbox whose runs end when the test says so, and which calls every run "crashed" when it is closed. */
const boxes: { runs: number; waiting: ((e: Ended) => void)[]; closed: boolean }[] = [];
vi.mock('../src/studio/sandbox', () => ({
  Sandbox: class {
    me = { runs: 0, waiting: [] as ((e: Ended) => void)[], closed: false };
    constructor() { boxes.push(this.me); }
    run(): Promise<Ended> { this.me.runs += 1; return new Promise((r) => { this.me.waiting.push(r); }); }
    terminate(): void { this.me.closed = true; for (const r of this.me.waiting.splice(0)) r({ ok: false, reason: 'crashed', message: 'closed', calls: 0 }); }
  },
}));
import { SandboxPool } from '../src/studio/sandbox_pool';
import { FIRST } from '../src/studio/words';

const good = (i: number): Ended => ({ ok: true, ms: 1, result: JSON.stringify([{ index: i, status: 'found' }]) });
const answered = new Set<number>();
const soon = () => new Promise((r) => setTimeout(r, 0));

describe('what stands first', () => {
  it('whoever drives COCO is told how near it came: a filter that is off drives it into a wall too', () => {
    for (const f of ['control', 'localisation'] as const) expect(FIRST[f]).toContainEqual(['min_clearance_m', 'Least room beside COCO’s body']);
  });
});

describe('the big test', () => {
  it('is over once it is closed: no more runs, and no failures that never happened', async () => {
    boxes.length = 0;
    const p = new SandboxPool(2), records: unknown[] = [], steps: unknown[] = [];
    const all = p.run({}, [''], 'planning', [0, 1, 2, 3, 4, 5], (r) => records.push(r), (s) => steps.push(s));
    boxes[0].waiting.shift()!(good(0));
    await soon();
    expect(records).toHaveLength(1);
    p.close();
    await all;
    expect(records).toHaveLength(1);
    expect(steps).toHaveLength(1);
    expect(boxes.map((b) => b.runs)).toEqual([2, 1]);
  });
  it('that is only stopped keeps what was running', async () => {
    boxes.length = 0;
    const p = new SandboxPool(2), records: unknown[] = [];
    const all = p.run({}, [''], 'planning', [0, 1, 2, 3], (r) => records.push(r), () => {});
    p.cancel();
    boxes[0].waiting.shift()!(good(0)); boxes[1].waiting.shift()!(good(1));
    expect(await all).toHaveLength(2);
    expect(records).toHaveLength(2);
  });
  const noStart: Ended = { ok: false, reason: 'no_start', message: 'Python did not start.', calls: 0 };
  it('goes on without a sandbox that does not start, and loses no route', async () => {
    boxes.length = 0;
    const p = new SandboxPool(3), done: number[] = [], failed: number[] = [];
    const all = p.run({}, [''], 'planning', [0, 1, 2, 3], () => {}, (s) => { done.push(s.done); failed.push(s.failed); });
    boxes[1].waiting.shift()!(noStart);                                     // route 1 goes back
    for (let k = 0; k < 6; k++) { for (const b of [boxes[0], boxes[2]]) { const i = [0, 1, 2, 3].find((x) => !answered.has(x)); if (b.waiting.length && i !== undefined) { answered.add(i); b.waiting.shift()!(good(i)); } } await soon(); }
    expect((await all).map((r) => r.index)).toEqual([0, 1, 2, 3]);
    expect(done).toEqual([1, 2, 3, 4]);
    expect(Math.max(...failed)).toBe(0);
    expect(boxes[1]).toMatchObject({ runs: 1, closed: true });
    // the sums are worked out in one that runs
    const sums = p.call('summary', {}, 'planning');
    boxes[0].waiting.shift()!({ ok: true, ms: 1, result: '{}' });
    expect(await sums).toBe('{}');
  });
  it('gives a route that came back late to one that had already finished', async () => {
    boxes.length = 0;
    const p = new SandboxPool(2), all = p.run({}, [''], 'planning', [0, 1], () => {}, () => {});
    boxes[0].waiting.shift()!(good(0));
    await soon();
    expect(boxes[0].waiting).toHaveLength(0);                               // nothing left for it
    boxes[1].waiting.shift()!(noStart);
    await soon();
    boxes[0].waiting.shift()!(good(1));
    expect(await all).toHaveLength(2);
  });
  it('says why when none starts', async () => {
    boxes.length = 0;
    const p = new SandboxPool(2), all = p.run({}, [''], 'planning', [0, 1, 2], () => {}, () => {});
    for (const b of boxes) b.waiting.shift()!(noStart);
    await expect(all).rejects.toThrow('Python did not start.');
  });
});
