// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** "Your own robot": how far and how long a robot drove, from its own odometry (src/ros/external_comparison.ts). */
import { describe, expect, it } from 'vitest';
import { TRIM } from '../src/editor/model';
import { modelWorld, OdomLeg } from '../src/ros/external_comparison';

const odom = (t: number, x: number, yaw = 0, frame = 'odom') => ({
  header: { stamp: { sec: Math.floor(t), nanosec: Math.round((t % 1) * 1e9) }, frame_id: frame }, child_frame_id: 'base',
  pose: { pose: { position: { x, y: 0, z: 0 }, orientation: { x: 0, y: 0, z: Math.sin(yaw / 2), w: Math.cos(yaw / 2) } } },
} as unknown as Parameters<OdomLeg['sample']>[0]);

describe('the visitor’s map, for the browser model', () => {
  // the reader fills a square that a piece only touches, as rounding has it: a millionth of a metre keeps each obstacle on its own squares (tools/test_editor_gaps.py shows what it does)
  it.each([0.05, 0.1])('each obstacle stays on its own squares (%s m)', (size) => {
    const data = Array(100 * 80).fill(0), fill = (x0: number, x1: number, y0: number, y1: number) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) data[y * 100 + x] = 100; };
    fill(10, 13, 0, 33); fill(10, 13, 43, 80); fill(40, 41, 7, 8);
    const spec = modelWorld({ info: { width: 100, height: 80, resolution: size }, data } as unknown as Parameters<typeof modelWorld>[0], [1, 1, 0], {}, {});
    const boxes = (spec.kit as { kind: string; center: [number, number]; size: [number, number] }[]).filter((k) => k.kind === 'box');
    const edges = boxes.sort((a, b) => a.center[1] + a.size[1] / 2 - b.center[1] - b.size[1] / 2).map(({ center: [x, y], size: [w, h] }) => [x - w / 2, x + w / 2, y - h / 2, y + h / 2].map((v) => v / size));
    const want = [[40, 41, 7, 8], [10, 13, 0, 33], [10, 13, 43, 80]], t = TRIM / size;
    expect(edges.length).toBe(3);
    for (const [k, [x0, x1, y0, y1]] of want.entries()) [x0 + t, x1 - t, y0 + t, y1 - t].forEach((v, i) => expect(edges[k][i]).toBeCloseTo(v, 8));
  });
});

describe('a drive as the robot’s wheels tell it', () => {
  it('counts neither the wait before it sets off nor the rest after it stands', () => {
    const leg = new OdomLeg();
    for (let i = 0; i <= 200; i++) leg.sample(odom(100 + i / 20, 0));                          // 10 s until somebody sends it
    for (let i = 1; i <= 80; i++) leg.sample(odom(110 + i / 20, i * 0.025));                   // 4 s at half a metre a second
    for (let i = 1; i <= 300; i++) leg.sample(odom(114 + i / 20, 2 + 1e-6 * (i % 2)));         // and 15 s of standing
    expect(leg.values()!.metres).toBeCloseTo(2, 2);
    expect(leg.values()!.seconds).toBeCloseTo(4, 1);
  });

  it('counts turning on the spot as moving', () => {
    const leg = new OdomLeg();
    for (let i = 0; i <= 40; i++) leg.sample(odom(5 + i / 20, 1, i * 0.05));
    expect(leg.values()).toMatchObject({ metres: 0 });
    expect(leg.values()!.seconds).toBeCloseTo(2, 1);
  });

  it('says nothing when its clock or its frame changed', () => {
    const back = new OdomLeg(); back.sample(odom(10, 0)); back.sample(odom(9, 1));
    const other = new OdomLeg(); other.sample(odom(10, 0)); other.sample(odom(11, 1, 0, 'odom_2'));
    expect([new OdomLeg().values(), back.values(), other.values()]).toEqual([null, null, null]);
  });
});
