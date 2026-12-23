// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

// V9: the drawing of the model's ROS 2 graph shows every node, topic and connection the model has and no other; no box
// covers another, no line runs through a box that is not at one of its ends, and each arrow lands on its box.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { arrow, boxSize, PLACE, SHEET, wire, WIRES, type XY } from '../src/game/panels/graph_plan';
import { REPO } from './helpers';

interface Topic { name: string; publisher: string; subscribers: string[] }
const graph = JSON.parse(readFileSync(join(REPO, 'docs/v2/m6/data/ros_graph.json'), 'utf-8')) as { nodes: string[]; topics: Topic[] };
const names = [...graph.nodes, ...graph.topics.map((t) => t.name)];
const links = graph.topics.flatMap((t) => [[t.publisher, t.name], ...t.subscribers.map((s) => [t.name, s])]) as [string, string][];
const box = (n: string) => { const [x, y] = PLACE[n], [w, h] = boxSize(n); return { l: x - w / 2, r: x + w / 2, t: y - h / 2, b: y + h / 2 }; };
/** on a box's edge, not inside it and not away from it */
const touches = ([x, y]: XY, n: string) => {
  const b = box(n), on = (v: number, a: number) => Math.abs(v - a) <= 0.5;
  return ((on(x, b.l) || on(x, b.r)) && y >= b.t && y <= b.b) || ((on(y, b.t) || on(y, b.b)) && x >= b.l && x <= b.r);
};

describe('V9: the plan of the model’s ROS 2 graph', () => {
  it('has a place for every node and topic, and a line for every connection, and nothing else', () => {
    expect(Object.keys(PLACE).sort()).toEqual([...names].sort());
    expect(Object.keys(WIRES).sort()).toEqual(links.map(([a, b]) => `${a} > ${b}`).sort());
  });

  it('keeps every box on the sheet and clear of the others', () => {
    for (const n of names) {
      const b = box(n);
      expect(b.l >= 0 && b.t >= 0 && b.r <= SHEET.w && b.b <= SHEET.h, `${n} is on the sheet`).toBe(true);
      for (const m of names) if (m !== n) {
        const c = box(m);
        expect(b.l < c.r + 6 && c.l < b.r + 6 && b.t < c.b + 6 && c.t < b.b + 6, `${n} and ${m} are at least 6 apart`).toBe(false);
      }
    }
  });

  it('draws each line in right angles, from one box’s edge to the other’s, and through no box', () => {
    for (const [a, b] of links) {
      const line = wire(a, b);
      expect(touches(line[0], a), `${a} > ${b} starts at ${a}`).toBe(true);
      expect(touches(line[line.length - 1], b), `${a} > ${b} ends at ${b}`).toBe(true);
      for (let k = 1; k < line.length; k++) {
        const [p, q] = [line[k - 1], line[k]];
        expect(p[0] === q[0] || p[1] === q[1], `${a} > ${b} is square`).toBe(true);
        for (const n of names) {
          const c = box(n), hit = Math.min(p[0], q[0]) < c.r - 0.5 && Math.max(p[0], q[0]) > c.l + 0.5 && Math.min(p[1], q[1]) < c.b - 0.5 && Math.max(p[1], q[1]) > c.t + 0.5;
          expect(hit, `${a} > ${b} runs through ${n}`).toBe(false);
        }
      }
    }
  });

  it('points each arrow at the box that receives', () => {
    expect(arrow([[0, 0], [10, 0]])).toBe('M10 0L2 -4L2 4Z');
    expect(arrow([[5, 20], [5, 0]])).toMatch(/^M5 0L1 8L9 8Z$/);
  });
});
