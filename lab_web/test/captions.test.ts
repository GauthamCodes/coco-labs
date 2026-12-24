// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { caption, lately } from '../src/arena/lens/captions';
import { does } from '../src/arena/lens/mission';
import { FamilyStore } from '../src/arena/lens/store';
import { REPO } from './helpers';

const CMD = 'coco.control.local.command.v1';
const store = (status: string, nCandidates: number, nValid: number) => {
  const s = new FamilyStore();
  s.add({ channel: CMD, tick: 5, columns: { status: [status], n_candidates: new Float64Array([nCandidates]), n_valid: new Float64Array([nValid]) }, scalars: {} });
  return s;
};

describe('the sentence under the picture, following the way', () => {
  it('of a recorded Lab 5 cycle it says what Nav2 logged, never the note that the converter left', () => {
    expect(caption('move', store('eval', 819, 0), 5)).toBe('Nav2 tried 819 moves here, and could use 0.');
    expect(caption('move', store('eval', 819, -1), 5)).toBe('Nav2 tried 819 moves here.');
    for (const s of [store('rollout', 819, 12), store('rollout:n_valid_unknown', 819, -1), store('cmd_vel_nav', 0, 0)]) expect(caption('move', s, 5)).toBeNull();
  });

  it('of the model it says when no move is safe', () => {
    expect(caption('move', store('ok', 231, 200), 5)).toBeNull();
    expect(caption('move', store('no_valid_candidate', 231, 0), 5)).toBe('None of its 231 moves is safe, so COCO stops.');
  });

  it('it stays for three seconds, then goes', () => {
    const s = store('no_valid_candidate', 231, 0);
    expect(lately('move', s, 34)).toMatch(/^None of its/);
    expect(lately('move', s, 35)).toBeNull();
    expect(lately('move', s, 4)).toBeNull();   // it has not happened yet
  });
});

describe('what COCO does, in words', () => {
  it('every step of the robot’s mission and of the model’s has a sentence', () => {
    const robot = [...readFileSync(join(REPO, 'coco_mission', 'scripts', 'mission_states.py'), 'utf-8').split('TERMINAL_STATES')[0].matchAll(/^([A-Z_]+) = '\1'$/gm)].map((m) => m[1]);
    const model = [...readFileSync(join(REPO, 'coco_lab', 'coco_lab', 'mission_arena.py'), 'utf-8').matchAll(/self\._go\(a, '([a-z_]+)'/g)].map((m) => m[1]);
    expect(robot.length).toBeGreaterThan(20);
    expect(model.length).toBeGreaterThan(4);
    for (const s of [...robot, ...model]) expect(does(s, ''), s).not.toMatch(/^COCO: /);
  });
  it('and why it chose a bay, with the number the model worked out', () => {
    expect(does('go_to_bay', 'Bay 3 (bay_3): expected 30.4 m')).toBe('COCO drives to bay 3. In this order it expects to drive 30.4 metres until it has the thing.');
  });
});
