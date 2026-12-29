// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9: what the world editor says about a floor that does not work. The reader (Python) decides; the page only puts its refusal into words. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { addSolid, addWall, newLevel, remove } from '../src/editor/model';
import { pieceName, wrongInWords, wrongPiece } from '../src/editor/words';

const python = (f: string) => readFileSync(new URL(`../../coco_lab/coco_lab/${f}`, import.meta.url), 'utf8');
let floor = addWall(newLevel(), [6, 0], [6, 9])!;              // wall_1
floor = addSolid(addSolid(floor, 'rack', [3, 6.5])!, 'box', [3, 7.5])!;   // rack_2, box_3

describe('the world editor names pieces as a person counts them', () => {
  it('counts within one kind, and says what the edge of the floor is', () => {
    expect(pieceName(floor, 'rack_2')).toBe('Rack 1');
    expect(pieceName(addSolid(floor, 'rack', [9, 3])!, 'rack_4')).toBe('Rack 2');
    expect(pieceName(remove(addSolid(floor, 'rack', [9, 3])!, 'rack_2'), 'rack_4')).toBe('Rack 1');
    expect(pieceName(floor, 'outer_n')).toBe('The outer wall');
  });
});

describe('the reader’s refusals in words', () => {
  const said: [string, string][] = [
    ["kit 'rack_2': 'box_3' stands in its +y aisle (1.2 m clear required)", 'Rack 1 needs 1.2 m of free floor on its open side. Box 1 stands there.'],
    ["kit 'rack_2': 'outer_n' stands in its +y aisle (1.2 m clear required)", 'Rack 1 needs 1.2 m of free floor on its open side. The outer wall stands there.'],
    ["kit 'rack_2': its +y aisle runs outside the bounds", 'Rack 1 needs 1.2 m of free floor on its open side, and the floor ends there.'],
    ["kit 'wall_1': outside the bounds and their margin", 'Wall 1 is not on the floor.'],
    ["COCO does not fit at the start (1.5, 1.5): its 0.22 m radius reaches an obstacle or a wall", 'COCO doesn’t fit where it starts.'],
    ["goal 1 (10, 7) is not reachable from the start: no path wide enough for COCO's 0.22 m radius", 'COCO can’t get to goal 1. No way there is wide enough.'],
    // v8.0.1: a goal off the floor, and one in a piece or too close to it, are not "no way wide enough"
    ['goal 1 (10.5, 7.5) is outside the map', 'Goal 1 is not on the floor.'],
    ['goal 1 (6.0, 1.5) lies inside or too close to something: COCO fits 0.7 m from it at the nearest, and arrives within 0.12 m', 'Goal 1 is in something, or too close to it. Move it.'],
  ];
  it.each(said)('%s', (python_says, words) => expect(wrongInWords(floor, [python_says])).toBe(words));
  it('names every goal COCO cannot reach, and the floor’s own fault before a goal', () => {
    expect(wrongInWords(floor, ['goal 1 (1, 1) is not reachable', 'goal 3 (2, 2) is not reachable', 'goal 4 (99, 2) is not reachable'])).toMatch(/^COCO can’t get to goals 1, 3 and 4\./);
    expect(wrongInWords(floor, ['goal 1 (1, 1) is not reachable', 'goal 2 (99, 2) is outside the map', 'goal 3 (6, 1.5) lies inside or too close to something: …', 'goal 4 (6, 9) lies inside or too close to something: …', 'goal 5 (98, 2) is outside the map']))
      .toBe('Goals 2 and 5 are not on the floor. Goals 3 and 4 are in something, or too close to it. Move them. COCO can’t get to goal 1. No way there is wide enough.');
    expect(wrongInWords(floor, ['goal 1 (1, 1) is not reachable', said[2][0]])).toBe(said[2][1]);
  });
  it('says anything else as the reader says it', () => {
    expect(wrongInWords(floor, ['spec_version is not known'])).toBe('spec_version is not known');
    expect(wrongInWords(floor, ["kit 'box_3': a new rule"])).toBe('Box 1: a new rule');
  });
  it('marks the piece the refusal is about', () => {
    expect(wrongPiece([said[0][0]])).toBe('rack_2');
    expect(wrongPiece([said[5][0]])).toBeNull();
  });
  it('knows the reader’s present words', () => {
    const reader = python('worldspec_v3.py').replace(/['"]\s*\n\s*f?['"]/g, ''), check = python('level_check.py').replace(/['"]\s*\n\s*f?['"]/g, '');
    for (const words of [/stands in its/, /aisle runs outside the bounds/, /outside the bounds and their margin/, /the opening runs past the end of/]) expect(reader).toMatch(words);
    for (const words of [/COCO does not fit at the start/, /is not reachable from the start/, /is outside the map'/, /lies inside or too close to something/]) expect(check).toMatch(words);
  });
  it('draws the free floor a rack needs as deep as the reader wants it', () => {
    const editor = readFileSync(new URL('../src/editor/WorldEditor.tsx', import.meta.url), 'utf8'), model = readFileSync(new URL('../src/editor/model.ts', import.meta.url), 'utf8');
    expect(/const AISLE = ([\d.]+);/.exec(editor)![1]).toBe(/aisle: ([\d.]+),/.exec(model)![1]);
  });
});
