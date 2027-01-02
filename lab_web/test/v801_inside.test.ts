// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1, Compare, "Look inside COCO" and the recordings: what a checker without history found with readers and geometry of its own (docs/v8.0.1/STUDENTS.md).
 * Paths, costs, poses and scans were right everywhere; these four things around them were not.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { create } from '@bufbuild/protobuf';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { parseConverted } from '../src/arena/replay';
import { PlanStore } from '../src/arena/render/planStore';
import { ArenaSession } from '../src/arena/session';
import { AttractPlayer } from '../src/arena/attract';
import { Key, noRoom } from '../src/compare/CompareWorkspace';
import { movedBy } from '../src/arena/InspectPage';
import { inWords, type CaseEntry } from '../src/research/recordings';
import { WorldGridSchema } from '../src/schemas/gen/coco/world/v1/world_pb';

const grid = create(WorldGridSchema, { mapId: 'test', width: 4, height: 4, resolution: 1, originX: 0, originY: 0, occupancy: new Uint8Array(16), blocked: new Uint8Array(16) });
const recording = (id: string) => parseConverted(new Uint8Array(readFileSync(`casefiles/${id}.mcap`)), grid);
const text = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const apart = (t: { pose: readonly number[]; truth?: readonly number[] }) => Math.hypot(t.pose[0] - t.truth![0], t.pose[1] - t.truth![1]);

describe('“A long drive”', () => {
  it('says which of the two is COCO, and why the distances of its test cannot be seen in it', async () => {
    const rec = await recording('lab2_rl_fidelity_1_tour'), off = rec.ticks.map(apart), sorted = [...off].sort((a, b) => a - b), says = inWords('lab2-rl-tour', { id: 'lab2_rl_fidelity_1_tour' } as CaseEntry).says;
    // the solid COCO is the truth, the outline is AMCL's belief: 7 m off with its first message (0.3 s after the start), 14.8 m in the middle of all moments, 11.7 m at the end (the outline goes along with COCO's own motion after AMCL's last message, which was 11.6 m off)
    expect([off.findIndex((d) => d > 5), Math.round(10 * sorted[sorted.length >> 1]) / 10, Math.round(10 * off.at(-1)!) / 10]).toEqual([3, 14.8, 11.7]);
    expect(says).toMatch(/^The solid COCO is where it really was\. The outline is where it believed it was, and that was wrong from the start\./); expect(says).not.toMatch(/outline is where COCO really was/);
    expect(says).toMatch(/Both estimates are drawn from there, so the distances below cannot be read from the picture/);
  });
});

describe('a recording begins where it was recorded', () => {
  // AMCL's last message from second 2 of the simulation was sent again when the recorder began, 45 to 50 s later: 26 drives began with a COCO that nobody had recorded
  const all = readdirSync('casefiles').filter((f) => /^(lab1_run|lab2_kidnap).*\.mcap$/.test(f)).map((f) => f.replace('.mcap', ''));
  it.each(all)('%s', async (id) => {
    const rec = await recording(id), truth = rec.casePoses!.truth, first = rec.ticks[0], last = rec.ticks.at(-1)!;
    expect([first.t_world >= truth.t[0] - 1e-9, first.t_world - truth.t[0] < 0.11, truth.t[0] - rec.caseT0! > 40]).toEqual([true, true, true]);
    // the steps keep their numbers: links and the book's detective name moments by them
    expect(first.tick).toBe(Math.round((first.t_world - rec.caseT0!) / 0.1) + 1); expect(last.tick - first.tick).toBe(rec.ticks.length - 1);
    // what was known before is known at the first step: where COCO believed it was
    const s = new ArenaSession(4, 4, 0.1), p = new AttractPlayer(rec, s); p.step();
    expect(first.pose).not.toEqual(first.truth); expect(rec.families!.get(first.tick)?.some((f) => f.channel === 'coco.estimate.pose.v1')).toBe(true);
    expect(Math.min(...rec.families!.keys())).toBe(first.tick);
  });
  it('all 26 of them, and the others begin as they did', async () => {
    expect(all.length).toBe(26);
    for (const id of ['lab5_crossing_dwb_1', 'lab4_a1_fixed_red', 'lab2_rl_fidelity_1_tour']) expect([id, (await recording(id)).ticks[0].tick]).toEqual([id, 1]);
  });
});

/** A search on a small map: events are kind (1 next, 2 checked, 4 path), row, column and what it cost. */
function searched(events: [number, number, number, number][]) {
  const s = new PlanStore(10, 10), n = events.length, ints = (f: (e: (typeof events)[number]) => number) => Int32Array.from(events.map(f)), zeros = new Float64Array(n);
  s.begin(-101, 'test');
  s.append({ seq: BigUint64Array.from(events.map((_, i) => BigInt(i))), tick: new BigUint64Array(n), t_world: zeros, kind: ints((e) => e[0]), row: ints((e) => e[1]), col: ints((e) => e[2]), sub: new Int32Array(n),
    g: Float64Array.from(events.map((e) => e[3])), h: zeros, f: zeros, parent_row: new Int32Array(n).fill(-1), parent_col: new Int32Array(n).fill(-1), parent_sub: new Int32Array(n) }, true);
  s.seek(s.received); return s;
}
describe('Compare', () => {
  it('a cost that D* Lite does not know is no cost of nothing', () => {
    const lite = searched([[2, 1, 1, -1], [2, 1, 2, -1]]), star = searched([[2, 1, 1, 0], [2, 1, 2, 40]]);
    expect([lite.cost(11, 40), lite.cost(12, 40)]).toEqual([NaN, NaN]); expect([star.cost(11, 40), star.cost(12, 40), star.cost(99, 40)]).toEqual([0, 1, 0]);
    expect(text(h(Key, { family: 'global', alone: false, costs: false, lite: true }))).toContain('D* Lite checked it. It counts from the goal, so what it cost from COCO is not known');
    expect(text(h(Key, { family: 'global', alone: false, costs: false, lite: false }))).not.toContain('D* Lite');
    expect(readFileSync('src/compare/pane.ts', 'utf-8')).toContain('if (Number.isNaN(cost)) put(i, DARK.checked, .4);');
  });
  it('a goal where COCO has no room: how far away the paths end', () => {
    // squares of 1 m, the path ends in the middle of row 2, column 4: x 4.5, y 7.5
    const s = searched([[4, 2, 1, 0], [4, 2, 2, 1], [4, 2, 3, 2], [4, 2, 4, 3]]), world = { resolution: 1, origin: [0, 0] as [number, number] };
    expect(s.pathTo([4.5, 6], world)).toBeCloseTo(1.5); expect(s.pathTo([4.6, 7.4], world)).toBeLessThan(0.2); expect(searched([[2, 1, 1, 0]]).pathTo([1, 1], world)).toBeNull();
    expect(noRoom(1.25)).toBe('COCO has no room at that goal. The paths end at the nearest place that has, 1.3 metres away.'); expect(noRoom(0.1)).toBe(''); expect(noRoom(null)).toBe('');
  });
});
describe('Look inside COCO', () => {
  it('says so too', () => {
    expect(movedBy(0.75)).toBe(' COCO has no room where you wanted it, so it goes to the nearest place that has, 0.8 metres away.'); expect(movedBy(0.12)).toBe(''); expect(movedBy(0)).toBe('');
  });
});
