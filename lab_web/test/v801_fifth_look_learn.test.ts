// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1, the fifth look at Learn's interactive parts: six faults a checker found. Each test names its finding (L1..L6).
 * L1, the room to map, is held to the model in tools/test_lesson_model.py; here only what the page asks of it.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { helpUsed, lessonProgress, stars, updateLesson } from '../src/course/progress';
import { missed, NEAR, readCases } from '../src/lesson/Detective';
import { ONE, SIDES, seen } from '../src/lesson/Talk';
import { told } from '../src/lesson/Wheels';
import { LAB_WEB } from './helpers';

const source = (name: string) => readFileSync(join(LAB_WEB, 'src/lesson', name), 'utf-8');

describe('L1: a square in the room to map can be pressed only if COCO can drive there', () => {
  it('the page offers only the squares that the model lists as open, and the model lists only those it can reach', () => {
    expect(source('Mapping.tsx')).toMatch(/open\.has\(cell\.join\(\)\)/);
    expect(source('model.py')).toMatch(/only the open squares that COCO can drive to from here/);
  });
});

describe('L2: the Switch station draws the faster wheels on the outside of the turn', () => {
  it('in a left turn the right wheels are drawn faster than the left ones', () => {
    const last = ONE.commands.at(-1)!, [x, y, a] = [ONE.amcl.x, ONE.amcl.y, ONE.amcl.yaw];
    expect(last.w).toBeGreaterThan(0);
    // which of the two is on COCO's left, seen from outside: to the left of its heading
    const leftOf = ({ y: v }: { y: number }) => { const [px, py] = seen([x, y, a], [0, v]); return Math.cos(a) * (py - y) - Math.sin(a) * (px - x) > 0; };
    const left = SIDES.find(leftOf)!, right = SIDES.find((s) => !leftOf(s))!;
    expect(right.speed).toBeGreaterThan(left.speed);
    expect(right.speed).toBeCloseTo(last.v + last.w * 0.137 * 1.1, 6);
    expect(left.speed).toBeCloseTo(last.v - last.w * 0.137 * 1.1, 6);
  });
});

describe('L3: without WebGL, "Pick it up" still finishes the chapter', () => {
  it('the button is not disabled for the flat picture, and the press finishes it there', () => {
    const page = source('Grasp.tsx'), button = page.slice(page.indexOf('data-testid="grasp-go"'));
    expect(button.slice(0, button.indexOf('</button>'))).not.toMatch(/\|\| flat/);
    expect(button.slice(0, button.indexOf('</button>'))).toMatch(/if \(flat\) \{[^}]*finish\(info\.id\)/);
  });
});

describe('L4: a hint or our way opened after passing is not counted as help to pass', () => {
  it('before passing it counts; after, it does not', () => {
    helpUsed('fifth-look-a', { hints: 1 });
    expect(lessonProgress('fifth-look-a').hints).toBe(1);
    updateLesson('fifth-look-a', (l) => ({ ...l, passed: true, attempts: 1 }));
    helpUsed('fifth-look-a', { hints: 3 });
    helpUsed('fifth-look-a', { solution: true });
    expect(lessonProgress('fifth-look-a')).toMatchObject({ passed: true, hints: 1, solution: false });
    expect(stars(lessonProgress('fifth-look-a'))).toBe(2);
    helpUsed('fifth-look-b', { solution: true });
    helpUsed('fifth-look-b', { hints: 2 });
    helpUsed('fifth-look-b', { hints: 1 });
    expect(lessonProgress('fifth-look-b')).toMatchObject({ hints: 2, solution: true });
  });
  it('the writing page records help only through it', () => {
    const page = source('Write.tsx');
    expect(page).toMatch(/helpUsed\(id, \{ hints: n \}\)/);
    expect(page).toMatch(/helpUsed\(id, \{ solution: true \}\)/);
    expect(page).not.toMatch(/updateLesson\(id, \(l\) => \(\{ \.\.\.l, (hints|solution)/);
  });
});

describe('L5: which wheels run faster goes by how fast, also backwards', () => {
  // (30 December: the way COCO turns was right, but "faster, so it turns left" said the opposite of the chapter's own rule, which holds only forwards)
  it('left -10, right -5: the left wheels go further, and COCO turns left', () => {
    expect(told(-10, -5)).toBe('COCO backs up, and its left wheels go further. So its back swings to the right, and its front turns left.');
    expect(told(-5, -10)).toBe('COCO backs up, and its right wheels go further. So its back swings to the left, and its front turns right.');
    expect(told(30, 22)).toBe('The left wheels run faster and go further, so COCO turns right.');
    expect(told(0, -5)).toBe('COCO backs up, and its right wheels go further. So its back swings to the left, and its front turns right.');
    expect(told(5, -10)).toBe('The left wheels run forwards and the others backwards, so COCO turns right.');
    expect(told(-7, 5)).toBe('The right wheels run forwards and the others backwards, so COCO turns left.');
  });
});

describe('L6: how far off a mark is, in words', () => {
  it('one second is singular, and a neighbouring frame of every recording is "Nearly."', async () => {
    expect(missed(-1.1)).toBe('Nearly.');
    expect(missed(2.1)).toBe('2 seconds too late.');
    expect(missed(-2.5)).toMatch(/^(2|3) seconds too early\.$/);
    expect(missed(-3.1)).toBe('3 seconds too early.');
    const data = await readCases(JSON.parse(readFileSync(join(LAB_WEB, 'src/lesson/data/cases.json'), 'utf-8')));
    for (const c of data.cases) {
      const offs = [...c.at].map((t) => (t - c.moment) / 10), wrong = offs.filter((o) => Math.abs(o) > NEAR / 10);
      const before = Math.max(...wrong.filter((o) => o < 0)), after = Math.min(...wrong.filter((o) => o > 0));
      expect([missed(before), missed(after)]).toEqual(['Nearly.', 'Nearly.']);
      for (const o of wrong.filter((o) => o < before || o > after)) expect(missed(o)).not.toBe('Nearly.');
      for (const o of wrong) expect(missed(o)).not.toMatch(/^1 seconds/);
    }
  });
});
