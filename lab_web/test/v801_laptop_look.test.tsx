// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1, 29 and 30 December: what was found when the joined site was tried in a real browser with 3D for the first time. The faults of Drive are held in the
 * browser itself (tools/v801/controls_check.mjs); these are the ones of "Look inside COCO". The ticks are the model's own (docs/v8.0.1/INTEGRATION.md).
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { LensControls } from '../src/arena/lens/controls';
import { DRAWERS, type DrawContext } from '../src/arena/lens/draw';
import { holds, latestEstimate, runningSince } from '../src/arena/lens/localise';
import { MissionPanel } from '../src/arena/lens/mission';
import '../src/arena/lens/move';
import type { InputRow, Tick } from '../src/arena/protocol';
import { nothingYet } from '../src/lesson/About';
import { why } from '../src/lesson/Grasp';
import { told } from '../src/lesson/Wheels';
import { ArenaSession } from '../src/arena/session';

const f64 = (...v: number[]) => new Float64Array(v);
const EST = 'coco.estimate.pose.v1', SET = 'coco.localise.particles.set.v1', MOVES = 'coco.control.local.candidates.v1', CMD = 'coco.control.local.command.v1';
/** A session of `n` ticks; `at`: what was sent in which tick. */
function session(n: number, at: Record<number, Partial<InputRow>[]> = {}, path: Record<number, number[]> = {}) {
  const s = new ArenaSession(10, 10, .1);
  for (let k = 1; k <= n; k++) s.onTick({ tick: k, t_world: k / 10, pose: [k / 100, 0, 0], v: 0, w: 0, mode: 'goal', blocked: false, arrived: false, hash: '', chain: '', plans: [], inputs: (at[k] ?? []) as InputRow[], ...(path[k] ? { path: path[k] } : {}) } as unknown as Tick, new Float32Array());
  return s;
}
const config = (choice: string) => [{ kind: 'config' as const, choice }];
const guess = (s: ArenaSession, who: string, ...ticks: number[]) => ticks.forEach((tick) => {
  s.families.add({ channel: EST, tick, columns: { x: f64(tick), y: f64(0), theta: f64(0), cov_xx: f64(1), cov_xy: f64(0), cov_yy: f64(1) }, scalars: { estimator: who } });
  if (who === 'mcl') s.families.add({ channel: SET, tick, columns: { x: f64(tick), y: f64(0), weight: f64(1) }, scalars: { update: 0 } });
});
/** What a lens draws: the marks that are on the picture afterwards. */
function drawn(lens: 'localise' | 'move', s: ArenaSession, tick: number, stack = false) {
  const on = new Set<string>(), put = (id: string) => { on.add(id); };
  const layers = { points: put, poses: put, ellipses: put, segments: put, remove: (id: string) => { on.delete(id); }, setVisible: () => {}, alpha: () => 1 };
  DRAWERS[lens]!({ layers, session: s, tick, on: () => true, stack } as unknown as DrawContext);
  return [...on].sort();
}
const c = (s: ArenaSession, tick: number) => ({ session: s, tick }) as unknown as DrawContext;

describe('what is switched off is not on the picture', () => {
  // the model's own ticks: both filters from 1, only the guesses from 21, none from 41, only the Kalman filter from 61
  const s = session(75, { 1: config('localise.filter=both'), 21: config('localise.filter=mcl'), 41: config('localise.filter=off'), 61: config('localise.filter=ekf') });
  guess(s, 'mcl', 1, 10, 19, 21, 29, 37); guess(s, 'ekf', 1, 10, 19, 61, 70); guess(s, 'odometry', 1, 10, 19, 21, 29, 37, 61, 70);
  const last = (who: string, tick: number) => latestEstimate(c(s, tick), who)?.tick ?? null;
  it('each filter speaks only while it runs', () => {
    expect([15, 25, 45, 65].map((t) => [last('mcl', t), last('ekf', t), last('odometry', t)])).toEqual([[10, 10, 10], [21, null, 21], [null, null, null], [null, 61, 61]]);
    expect(runningSince(c(s, 45), 'mcl')).toBe(Infinity);
  });
  it('and so the guesses, the estimate and its oval go with it', () => {
    expect(drawn('localise', s, 25)).toEqual(['covariance', 'estimate', 'odometry', 'particles']);
    expect(drawn('localise', s, 45)).toEqual([]);
    expect(drawn('localise', s, 65)).toEqual(['covariance', 'estimate', 'odometry']);
  });
  it('a recording says nothing about it: there the latest counts', () => {
    const r = session(75); guess(r, 'mcl', 1, 10); guess(r, 'amcl@map', 5);
    expect([latestEstimate(c(r, 70), 'mcl')!.tick, latestEstimate(c(r, 70), 'amcl@map')!.tick]).toEqual([10, 5]);
  });
  it('nor does anybody say how far off COCO reckons with being', () => {
    const say = (off: boolean) => {
      const m = session(9, { 1: config('localise.filter=mcl'), 5: off ? config('localise.filter=off') : [] });
      m.families.add({ channel: 'coco.mission.fsm.transition.v1', tick: 1, columns: { to_state: ['go_to_bay'], reason: [''] }, scalars: {} });
      m.families.add({ channel: 'coco.metrics.values.v1', tick: 3, columns: { name: ['loc_error', 'loc_sigma'], value: f64(4, .33), tick: f64(3, 3) }, scalars: {} });
      return renderToStaticMarkup(<MissionPanel session={m} tick={9} />);
    };
    expect(say(false)).toMatch(/4\.00 metres from where it believes it is.*0\.33/); expect(say(true)).toMatch(/4\.00 metres from where it believes it is/); expect(say(true)).not.toContain('0.33');
  });
});

describe('what the controller does next is of this moment', () => {
  const moves = (s: ArenaSession, from: number, to: number) => { for (let tick = from; tick <= to; tick++) {
    s.families.add({ channel: MOVES, tick, columns: { valid: [true, false], cost: f64(1, 2), traj_offset: f64(0, 2), traj_len: f64(2, 2), traj_x: f64(0, 1, 0, 1), traj_y: f64(0, 0, 0, 1) }, scalars: { controller_id: 'dwa' } });
    s.families.add({ channel: CMD, tick, columns: { chosen: f64(0), lookahead_x: f64(1), lookahead_y: f64(1) }, scalars: {} });
  } };
  it('its moves are there while it drives, and gone when COCO has arrived', () => {
    const s = session(80); moves(s, 1, 65);
    expect(drawn('move', s, 40)).toEqual(expect.arrayContaining(['chosen', 'rejected', 'lookahead'])); expect(drawn('move', s, 66)).toContain('rejected');
    expect(drawn('move', s, 75)).toEqual([]);
    expect(drawn('move', s, 75, true)).toContain('rejected');   // a recording of the stack: its controller has a pace of its own
  });
  it('a path that COCO was given whole goes when it is sent somewhere, or another way is chosen', () => {
    const way = [0, 0, 1, 0, 2, 0], s = session(90, { 5: config('move.scenario=crossing'), 40: config('move.scenario=none'), 60: config('move.scenario=crossing'), 80: [{ kind: 'goal', x: 1, y: 1 }] }, { 5: way, 60: way });
    expect([4, 5, 39, 40, 59, 60, 79, 80].map((t) => s.givenAt(t)?.tick ?? null)).toEqual([null, 5, 5, null, null, 60, 60, null]);
    expect([drawn('move', s, 30).includes('given_path'), drawn('move', s, 50).includes('given_path')]).toEqual([true, false]);
    const r = session(20, {}, { 5: way }); expect(r.givenAt(20)?.tick).toBe(5);   // a recording
  });
});

describe('the key and the words', () => {
  it('no line for a mark that a recording never draws: wheel odometry in a frame of its own', () => {
    const s = session(5); guess(s, 'wheel_odometry@odom', 1); guess(s, 'map:truth', 1);
    expect([holds({ session: s }, 'estimate'), holds({ session: s }, 'odometry')]).toEqual([false, false]);
    guess(s, 'amcl@map', 2); guess(s, 'wheel_odometry@map', 2);
    expect([holds({ session: s }, 'estimate'), holds({ session: s }, 'odometry')]).toEqual([true, true]);
  });
  it('the filter begins where COCO really is, so nobody says that the laser found its place', () => {
    const says = renderToStaticMarkup(<LensControls lens="decide" send={() => {}} />);
    expect(says).not.toMatch(/find its place|put it right/); expect(says).toContain('Switched on again, that begins where COCO really is.');
  });
});

describe('Learn', () => {
  it('chapter 1: the way COCO turns, and where its back goes, are those of its two speeds', () => {
    // a body whose sides move at l and r turns by (r - l) / width, left when that is positive; its back, behind the middle, goes the other way
    for (const l of [-10, -7, -4, 0, 5, 22, 30]) for (const r of [-10, -5, -4, 0, 5, 22, 30]) {
      if (l === r) continue;
      const left = r > l, says = told(l, r);
      expect([l, r, says.includes(left ? 'turns left' : 'turns right') || says.includes(left ? 'to the left.' : 'to the right.')]).toEqual([l, r, true]);
      if (/back swings/.test(says)) expect([l, r, l + r < 0, says.includes(left ? 'back swings to the right' : 'back swings to the left')]).toEqual([l, r, true, true]);
      if (/run faster/.test(says)) expect([l, r, l >= 0 && r >= 0]).toEqual([l, r, true]);   // only there does "towards the slower side" hold
    }
  });
  it('chapter 11 without 3D speaks of no black strip', () => {
    expect(why('outside_window')).toMatch(/the black strip on the floor/); expect(why('outside_window', false)).not.toMatch(/black/); expect(why('too_wide', false)).toBe(why('too_wide'));
  });
  it('who has finished only chapters without an answer is told which those are', () => {
    expect(nothingYet(false)).toBe('There is no answer to put in the link yet. Chapters 1, 2, 11 and 12 have none that can be tested again. Finish another one, or write something in Python.');
    expect(nothingYet(true)).toBe('There is no answer to put in the link yet. Finish one first.');
  });
});
