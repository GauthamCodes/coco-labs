// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1 sweep, the world editor (src/editor): what the drawing writes for the reader (a gap is as wide
 * everywhere), what a door does when chosen or removed, what a link keeps, how a wall turns and how long it
 * is drawn. The reader's own side is coco_lab/test/test_level_check.py.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  History, MAX_GOALS, MAX_PIECES, MAX_TITLE, TRIM, addDoor, addGoal, addSolid, addWall, asLevel, doorRect, move, newLevel,
  pieceRect, rotate, toSpec, type Level, type Piece,
} from '../src/editor/model';
import { decodeLevel, encodeLevel } from '../src/editor/level_link';

const depot = { robot: { radius: 0.22 }, arena: { resolution: 0.1 } };
const source = (f: string) => readFileSync(new URL(`../src/editor/${f}`, import.meta.url), 'utf8');
type Kit = { id: string; kind: string; from?: [number, number]; to?: [number, number]; at?: number; width?: number; size?: [number, number]; center?: [number, number] }[];
const kitOf = (l: Level, trim: boolean) => (toSpec(l, depot, { trim }) as { kit: Kit }).kit;

describe('E2: the editor writes each drawn piece a millionth of a metre smaller, each door as much wider', () => {
  let floor = addWall(newLevel(), [6.5, 0], [6.5, 4])!;               // wall_1, upright
  floor = addWall(floor, [6.5, 4.5], [6.5, 9])!;                       // wall_2: a 0.5 m gap between them
  floor = addWall(floor, [0, 6], [5, 6])!;                             // wall_3, along x
  floor = addSolid(addDoor(floor, [2.5, 6])!, 'box', [9, 2]);          // door_4 in wall_3, box_5

  it('without trim, as before (the ROS 2 comparison keeps its numbers)', () => {
    const kit = kitOf(floor, false);
    expect(kit.find((k) => k.id === 'wall_1')).toMatchObject({ from: [6.5, 0], to: [6.5, 4] });
    expect(kit.find((k) => k.id === 'door_4')).toMatchObject({ at: 2.5, width: 1.2 });
    expect(kit.find((k) => k.id === 'box_5')).toMatchObject({ center: [9, 2], size: [1, 1] });
  });

  it('with trim: wall ends in, doors wider about the same middle, sizes smaller, outer walls as they are', () => {
    const kit = kitOf(floor, true), one = (id: string) => kit.find((k) => k.id === id)!;
    expect(one('wall_1').from).toEqual([6.5, TRIM]); expect(one('wall_1').to).toEqual([6.5, 4 - TRIM]);
    expect(one('wall_2').from).toEqual([6.5, 4.5 + TRIM]); expect(one('wall_2').to).toEqual([6.5, 9 - TRIM]);
    expect(one('wall_3').from).toEqual([TRIM, 6]); expect(one('wall_3').to).toEqual([5 - TRIM, 6]);
    const d = one('door_4');
    expect(d.width).toBeCloseTo(1.2 + 2 * TRIM, 12);
    expect(one('wall_3').from![0] + d.at!).toBeCloseTo(2.5, 12);       // the opening stays where it was drawn
    expect(one('box_5').size).toEqual([1 - 2 * TRIM, 1 - 2 * TRIM]); expect(one('box_5').center).toEqual([9, 2]);
    expect(one('outer_s')).toMatchObject({ from: [0, 0], to: [12, 0] });
  });

  it('a wall drawn from its far end, and every 0.5 m gap across the floor, is trimmed the same way', () => {
    const back: Level = { ...newLevel(), pieces: [{ id: 'wall_1', kind: 'wall', from: [6.5, 9], to: [6.5, 4.5] }], seq: 2 };
    expect(kitOf(back, true)[4]).toMatchObject({ from: [6.5, 9 - TRIM], to: [6.5, 4.5 + TRIM] });
    for (let y0 = 0.5; y0 <= 8; y0 += 0.5) {
      const l = addWall(addWall(newLevel(), [6.5, 0], [6.5, y0])!, [6.5, y0 + 0.5], [6.5, 9])!, kit = kitOf(l, true);
      expect(kit[5].from![1] - kit[4].to![1]).toBeCloseTo(0.5 + 2 * TRIM, 12);
    }
  });

  it('leaves a wall alone whose door is flush with an end, so the reader’s checks of it stay exact', () => {
    const l: Level = { ...newLevel(), pieces: [{ id: 'wall_1', kind: 'wall', from: [0, 4], to: [6, 4] }, { id: 'door_2', kind: 'door', wall: 'wall_1', at: 0.6, width: 1.2 }], seq: 3 };
    expect(kitOf(l, true).slice(4)).toMatchObject([{ from: [0, 4], to: [6, 4] }, { at: 0.6, width: 1.2 }]);
  });
});

describe('E3, E7: a door’s opening and a wall’s outline on the plan', () => {
  const l = addDoor(addWall(addWall(newLevel(), [2, 3], [5, 3])!, [8, 1], [8, 7])!, [8, 4])!;   // wall_1, wall_2, door_3 in wall_2
  it('draws a wall from its start to its end, with its thickness across it only', () => {
    expect(pieceRect(l.pieces[0])).toEqual([2, 3 - 0.075, 5, 3 + 0.075]);
    expect(pieceRect(l.pieces[1])).toEqual([8 - 0.075, 1, 8 + 0.075, 7]);
    expect(pieceRect(l.pieces[2])).toBeNull();
  });
  it('knows where a door’s opening is, so that Remove can take the door alone', () => {
    const door = l.pieces[2] as Extract<Piece, { kind: 'door' }>;
    expect(door).toMatchObject({ wall: 'wall_2', at: 3, width: 1.2 });
    const r = doorRect(l.pieces, door)!;
    expect(r.map((v) => Math.round(v * 1000) / 1000)).toEqual([7.925, 3.4, 8.075, 4.6]);
    expect(doorRect(l.pieces.filter((p) => p.id !== 'wall_2'), door)).toBeNull();
    const editor = source('WorldEditor.tsx');
    expect(editor).toMatch(/tool === 'erase'\) \{\s*const piece = hit\(p, true\)/);   // Remove looks for a door first
    expect(editor).toMatch(/doorsFirst \? \[\.\.\.pieces\]\.reverse\(\)\.find\(\(q\) => q\.kind === 'door'/);
  });
});

describe('E4: a chosen door neither moves nor turns, and makes no undo step', () => {
  const l = addDoor(addWall(newLevel(), [0, 4], [10, 4])!, [5, 4])!;
  it('move and rotate give the same level back for a door', () => {
    expect(move(l, 'door_2', 0, 0.5)).toBe(l);
    expect(rotate(l, 'door_2')).toBe(l);
    expect(move(l, 'nothing', 1, 0)).toBe(l);
    expect(move(l, 'wall_1', -0.25, 0)).toBe(l);                      // a move that snaps to nothing
    const h = new History(l);
    expect(h.push(move(l, 'door_2', 0.5, 0))).toBe(false);
    expect(h.push(rotate(l, 'door_2'))).toBe(false);
    expect(h.canUndo).toBe(false);
  });
  it('says only what works for a door, and turns nothing', () => {
    const editor = source('WorldEditor.tsx');
    expect(editor).toContain("`${chosen} is chosen. ${onPhone() ? 'Remove takes it away.' : 'Delete removes it.'} It moves with its wall.`");
    expect(editor).toMatch(/disabled=\{door \|\| \(!chosen && tool !== 'start'\)\} data-testid="r5-rotate"/);
  });
});

describe('E5, E6: a link always opens, or says that it did not', () => {
  it('cuts a name longer than 80 characters instead of losing the floor', async () => {
    const l = addGoal(addSolid({ ...newLevel(), title: 'A'.repeat(92) }, 'box', [5, 5]), [9, 7]);
    const back = asLevel((await decodeLevel(await encodeLevel({ spec: toSpec(l, depot), goals: l.goals, editor: l }))).editor);
    expect(back?.title).toBe('A'.repeat(MAX_TITLE));
    expect(back?.pieces).toEqual(l.pieces);
    expect(source('WorldEditor.tsx')).toMatch(/data-testid="r5-title" maxLength=\{MAX_TITLE\}/);
  });
  it('adds no goal or piece past what a link holds', () => {
    let l = newLevel();
    for (let k = 0; k < MAX_GOALS; k++) l = addGoal(l, [1 + (k % 10), 1 + Math.floor(k / 10)]);
    expect(addGoal(l, [5, 5])).toBe(l);
    l = { ...l, pieces: Array.from({ length: MAX_PIECES }, (_, k) => ({ id: `box_${k + 1}`, kind: 'box' as const, center: [1, 1] as [number, number], size: [1, 1] as [number, number], height: 1 })) };
    expect(addSolid(l, 'box', [5, 5])).toBe(l);
    expect(addWall(l, [1, 1], [3, 1])).toBeNull();
    expect(asLevel(JSON.parse(JSON.stringify(l)))).not.toBeNull();     // the fullest floor still opens
  });
  it('says so when the drawing in a link does not open', () => {
    const editor = source('WorldEditor.tsx');
    expect(editor).toContain('The drawing in this link did not open. The link is incomplete, or it was changed. Copy all of it and try again.');
    expect(editor).toMatch(/else if \(\/\(\?:\^#\|&\)level=\/\.test\(window\.location\.hash\)\) setHint\(LOST\)/);
  });
});

describe('E9: two turns give the same wall back', () => {
  it('for every length from 0.5 to 3 m, lying or upright, wherever it starts', () => {
    for (let len = 0.5; len <= 3; len += 0.5) {
      for (const [x, y] of [[2, 3], [2.5, 3.5], [0.5, 1], [7, 6.5]]) {
        for (const upright of [false, true]) {
          const l = upright ? addWall(newLevel(), [x, y], [x, y + len])! : addWall(newLevel(), [x, y], [x + len, y])!, w = l.pieces[0];
          const once = rotate(l, 'wall_1').pieces[0] as Extract<Piece, { kind: 'wall' }>;
          expect(Math.abs(once.to[0] - once.from[0]) + Math.abs(once.to[1] - once.from[1])).toBe(len);   // same length,
          expect(once.from[upright ? 1 : 0]).toBe(once.to[upright ? 1 : 0]);                              // the other way
          expect(rotate(rotate(l, 'wall_1'), 'wall_1').pieces[0]).toEqual(w);
          expect(rotate(rotate(rotate(rotate(l, 'wall_1'), 'wall_1'), 'wall_1'), 'wall_1').pieces[0]).toEqual(w);
        }
      }
    }
  });
});
