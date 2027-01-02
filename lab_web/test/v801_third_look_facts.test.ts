// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1, the third look: six sentences whose words said more, or other, than their data. Each test reads the data the
 * sentence stands on, so the words and the numbers can only change together.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const LAB_WEB = join(__dirname, '..'), REPO = join(LAB_WEB, '..');
const read = (...p: string[]) => readFileSync(join(...p), 'utf-8');
/** the text with its markup and its line breaks gone, as a reader meets it */
const plain = (s: string) => s.replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
const lesson = (name: string) => plain(read(LAB_WEB, 'src', 'lesson', `${name}.tsx`));
const cases = plain(read(LAB_WEB, 'casefiles', 'cases.yaml'));
const points = (f: number) => Math.round(100 * f);

describe('Choose the order: picking a bay by chance', () => {
  const bays = JSON.parse(read(LAB_WEB, 'src', 'lesson', 'data', 'bays.json')) as { levels: { id: string; costs: Record<string, number>; nearest: string }[] };
  it('costs as much as a typical order, and some orders cost more', () => {
    for (const l of bays.levels) {
      const all = Object.values(l.costs), mean = all.reduce((a, b) => a + b, 0) / all.length, worse = all.filter((c) => c > mean).length;
      expect(worse, l.id).toBeGreaterThan(0);
      expect(worse, l.id).toBeLessThan(all.length * 0.75);
    }
    const ends = bays.levels.find((l) => l.id === 'ends')!, mean = Object.values(ends.costs).reduce((a, b) => a + b, 0) / 24;
    expect(ends.costs[ends.nearest]).toBeGreaterThan(mean);
    expect(lesson('Bays')).toContain('On average it costs as much as a typical order. A good order is cheaper, but some orders are worse.');
    expect(lesson('Bays')).not.toContain('nearly any order');
  });
});

describe('Lab 4 · Search: who chose the order', () => {
  it('12 of the 16 drives chose it, C1 to C4 were given one', () => {
    const table = read(REPO, 'docs', 'RESULTS.md').split('### The searching mission in Gazebo')[1].split('\n\n')[2].split('\n').filter((r) => /^\| [A-D]\d_/.test(r));
    expect(table).toHaveLength(16);
    const policy = table.filter((r) => r.split('|')[5].trim() === 'policy').map((r) => r.split('|')[1].trim().slice(0, 2));
    expect(policy).toHaveLength(12);
    expect(table.map((r) => r.split('|')[1].trim().slice(0, 2)).filter((id) => !policy.includes(id))).toEqual(['C1', 'C2', 'C3', 'C4']);
    expect(cases).toContain('In 12 of the 16 drives it looked in the four bays in the order with the lowest expected cost. In C1 to C4 it was given an order to follow.');
  });
});

describe('Lab 3 · Map: Cartographer with loop closure and without', () => {
  const rows = (JSON.parse(read(REPO, 'docs', 'data', 'lab3', 'results.json')) as { backends: { backend: string; arm: string; f1: number }[] }).backends.filter((b) => b.backend === 'cartographer');
  const range = (arm: string) => { const p = rows.filter((b) => b.arm === arm).map((b) => points(b.f1)); return `${Math.min(...p)} to ${Math.max(...p)}`; };
  it('scores 17 to 19 with it and 88 to 91 without, on both drives, every round', () => {
    expect(rows).toHaveLength(8);
    expect(range('loop')).toBe('17 to 19');
    expect(range('noloop')).toBe('88 to 91');
    expect(lesson('Mapping')).toContain(`Cartographer’s maps were worse with it on both drives, every time: <Shown by="loop-backends">${range('loop')} with it, ${range('noloop')} without</Shown>.`);
    expect(cases).toContain(`worth ${range('loop')} points of 100. Without it, it drew them well: ${range('noloop')} points.`);
  });
});

describe('Follow the path', () => {
  it('a move too close comes within about 25 cm of COCO’s middle: Nav2’s inscribed radius', () => {
    const control = read(REPO, 'coco_lab', 'coco_lab', 'control.py');
    expect(control).toMatch(/inscribed \(253\)\s+within \(robot_radius \+ padding\) cos\(pi\/16\) = 0\.255 m/);
    expect(lesson('Follow')).toContain('less than about 25 cm from COCO’s middle');
    expect(lesson('Walls')).toContain('can’t come closer than 25 cm');
  });

  it('33 is our DWA in the browser, 52 is Nav2’s DWB in Gazebo', () => {
    const row = read(REPO, 'docs', 'v8.0.1', 'data', 'ros2_ends.txt').split('\n').find((l) => /^control\s+dwb\s/.test(l))!.trim().split(/\s{2,}/);
    expect(row.slice(4, 6)).toEqual(['33', '52']);
    expect(lesson('Follow')).toContain(`With DWA it arrived ${row[4]} times in the browser, and with Nav2’s DWB ${row[5]} times in Gazebo.`);
    expect(lesson('Follow')).not.toContain('with DWA 33 and 52 times');
  });
});
