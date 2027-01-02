// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

// v8.0.1 ninth look, Drive's rounds and challenges.
// R2: Park's bay is placed from the world's start, so "Do it again" right after parking (or a start in the bay)
//     was scored "Parked in 1 s" and kept as the best. The clock now starts when COCO moves; and when it began in the
//     bay, only once it is as far from it as the start is.
// R3: DROP was offered while COCO's centre was in the drop zone, but the object is put down 0.154 m ahead
//     (grasp.py's window middle), maybe outside it, where the delivery does not count. DROP now asks about that point.
// (R1 and R4, the release in the model, are tested in coco_lab/test/test_grasp_assist_release.py.)

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { keepActivityBest, readActivityBest } from '../src/drive/best';
import { inBay, setupActivity, startActivity, stepActivity, type ActivityState, type GridMap, type Sample } from '../src/game/activities';
import { PUT_DOWN_AHEAD, primaryAction, putDownPoint } from '../src/game/rules_view';
import type { GameTick, GameZone } from '../src/game/session';

function room(w: number, h: number, res = 0.05): { m: GridMap; occ: Uint8Array } {
  const m: GridMap = { width: w, height: h, resolution: res, origin: [0, 0] };
  const occ = new Uint8Array(w * h);
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) if (r === 0 || c === 0 || r === h - 1 || c === w - 1) occ[r * w + c] = 1;
  return { m, occ };
}
const S = (t: number, pose: [number, number, number], v = 0, w = 0): Sample => ({ t, pose, v, w, blocked: false });

describe('R2: Park', () => {
  const { m, occ } = room(120, 120);
  const start: [number, number, number] = [3, 3, 0];
  const setup = setupActivity('park', m, occ, start);
  const b = setup.bay!;
  const parked: [number, number, number] = [b.x, b.y, b.heading];

  /** "Do it again" right after parking: the same bay, COCO standing still in it */
  const again = (moveAt: number | null, until = 30) => {
    let s = startActivity(setup);
    for (let k = 0; k < until && !s.done; k++) {
      const t = 100 + k * 0.1, moving = moveAt !== null && k >= moveAt && k < moveAt + 3;
      s = stepActivity(s, S(t, parked, 0, moving ? 0.4 : 0), null, null);
    }
    return s;
  };

  it('a run that begins in the bay is not scored while COCO stands still', () => {
    const s = again(null, 60);
    expect(s.done).toBe(false);
    expect(s.t0).toBeNull();
    expect(s.beganInBay).toBe(true);
    expect(s.status).toMatch(/in the bay already/);
  });

  const store = () => {
    const kept: Record<string, string> = {};
    vi.stubGlobal('window', { localStorage: { getItem: (k: string) => kept[k] ?? null, setItem: (k: string, v: string) => { kept[k] = v; }, removeItem: () => undefined } });
    return kept;
  };
  /** out of the bay in a straight line, so many metres, and back again, at 0.5 m/s; then it stands still */
  const outAndBack = (metres: number) => {
    let s = startActivity(setup), t = 100;
    const put = (d: number, v: number) => { s = stepActivity(s, S(t, [b.x + d, b.y, b.heading], v), null, null); t += 0.1; };
    for (let k = 0; k < 10; k++) put(0, 0);
    const n = Math.round(metres / 0.05);
    for (let k = 1; k <= n; k++) put(k * 0.05, 0.5);
    for (let k = n - 1; k >= 0; k--) put(k * 0.05, -0.5);
    for (let k = 0; k < 15 && !s.done; k++) put(0, 0);
    return s;
  };

  it('turning a little in the bay, or a few steps out of it, is no drive: nothing is scored', () => {
    for (const s of [again(10, 60), outAndBack(0.5), outAndBack(1.5)]) {
      expect([s.done, s.t0, s.driven_m]).toEqual([false, null, 0]);
      expect(s.status).toBe('COCO is in the bay already. Drive 2 metres away, then park again: the clock starts there.');
    }
  });

  it('as far away as the first time the clock starts, and that drive can be the best', () => {
    expect(b.away).toBe(2);   // (from the start of this room to its bay)
    const kept = store(), s = outAndBack(2.2);
    expect(s.done).toBe(true);
    // from the step that brought it 2 m away: 0.2 m more, 2.2 m back, all in steps of 5 cm, and a second still
    expect(s.result!.driven_m).toBeCloseTo(0.05 + 0.2 + 2.2, 6);
    expect(s.result!.time_s).toBeCloseTo((0.05 + 0.2 + 2.2) / 0.5 + 1, 0);
    expect(keepActivityBest('depot', s)).toBe(true);
    expect(readActivityBest('depot', 'park')).toBe(s.result!.time_s);
    expect(Object.keys(kept)).toEqual(['coco.play.best.v1.v6-activity.depot.park']);
  });

  it('a best of one second, which v8.0.0 kept without a drive, no longer stands in the way', () => {
    const kept = store();
    kept['coco.play.best.v1.v6-activity.depot.park'] = JSON.stringify({ position_error_cm: 3, heading_error_deg: 2, time_s: 1, driven_m: 0 });
    expect(readActivityBest('depot', 'park')).toBeNull();
    expect(keepActivityBest('depot', outAndBack(2.2))).toBe(true);
    expect(readActivityBest('depot', 'park')).toBeGreaterThan(4);
    // nor does one that was begun right beside the bay; an honest one stays, also when it was a short way: the nearest bay is 1.5 m from a start
    kept['coco.play.best.v1.v6-activity.depot.park'] = JSON.stringify({ position_error_cm: 3, heading_error_deg: 2, time_s: 2.2, driven_m: 0.45 });
    expect(readActivityBest('depot', 'park')).toBeNull();
    kept['coco.play.best.v1.v6-activity.depot.park'] = JSON.stringify({ position_error_cm: 3, heading_error_deg: 2, time_s: 3.9, driven_m: 1.4 });
    expect(readActivityBest('depot', 'park')).toBe(3.9);
  });

  it('30 December: begun half a metre outside the bay, the clock waits as well, and nothing is scored', () => {
    const from = (d: number) => { let s = startActivity(setup), t = 0; const put = (x: number, v: number) => { s = stepActivity(s, S(t, [b.x - x, b.y, b.heading], v), null, null); t += 0.1; };
      put(d, 0); const said = s.status; for (let x = d - 0.05; x > -0.001; x -= 0.05) put(Math.max(0, x), 0.5); for (let k = 0; k < 15 && !s.done; k++) put(0, 0); return { said, s }; };
    const near = from(0.5);
    expect(near.said).toBe('COCO is too close to the bay. Drive 2 metres away, then park: the clock starts there.');
    expect([near.s.done, near.s.driven_m]).toEqual([false, 0]);
    const far = from(b.away); expect([far.said.includes('cm from the bay'), far.s.done]).toEqual([true, true]);   // from where the challenge itself puts COCO
  });

  it('a drive from the start into the bay is timed from the first move and kept', () => {
    let s: ActivityState = startActivity(setup);
    let t = 0;
    for (let k = 0; k < 5; k++, t += 0.1) s = stepActivity(s, S(t, start), null, null);      // waiting at the start
    expect(s.t0).toBeNull();
    expect(s.status).toMatch(/cm from the bay/);
    const moveFrom = t;
    for (let k = 1; k <= 20; k++, t += 0.1) {
      const f = k / 20;
      s = stepActivity(s, S(t, [start[0] + (b.x - start[0]) * f, start[1] + (b.y - start[1]) * f, b.heading], 0.5), null, null);
    }
    for (let k = 0; k < 15 && !s.done; k++, t += 0.1) s = stepActivity(s, S(t, parked), null, null);
    expect(s.done).toBe(true);
    expect(s.beganInBay).toBe(false);
    expect(s.t0).toBeCloseTo(moveFrom - 0.1, 6);                                              // the tick before the first move, as the race
    store();
    expect(keepActivityBest('depot', s)).toBe(true);
    expect(readActivityBest('depot', 'park')).toBe(s.result!.time_s);
  });

  it('"in the bay" is the bay\'s rectangle, whichever way COCO faces', () => {
    const along = (d: number, across = 0): [number, number, number] => [b.x + d * Math.cos(b.heading) - across * Math.sin(b.heading), b.y + d * Math.sin(b.heading) + across * Math.cos(b.heading), b.heading + 2];
    expect(inBay(b, along(0))).toBe(true);
    expect(inBay(b, along(b.length / 2 - 0.01))).toBe(true);
    expect(inBay(b, along(b.length / 2 + 0.01))).toBe(false);
    expect(inBay(b, along(0, b.width / 2 + 0.01))).toBe(false);
    expect(inBay(b, start)).toBe(false);
  });

  afterEach(() => { vi.unstubAllGlobals(); });
});

describe('R3: DROP asks where the object would be put down', () => {
  it('PUT_DOWN_AHEAD is the middle of grasp.py\'s window, as grasp_assist.py\'s release puts it', () => {
    const py = readFileSync(join(__dirname, '../../coco_lab/coco_lab/grasp.py'), 'utf-8');
    const [, near, far] = /^WINDOW = \(([\d.]+), ([\d.]+)\)$/m.exec(py)!;
    expect(PUT_DOWN_AHEAD).toBe((Number(near) + Number(far)) / 2);
    const ga = readFileSync(join(__dirname, '../../coco_lab/coco_lab/grasp_assist.py'), 'utf-8');
    expect(ga).toMatch(/mid = \(WINDOW\[0\] \+ WINDOW\[1\]\) \/ 2\n\s+ox, oy = x \+ mid \* math\.cos\(th\), y \+ mid \* math\.sin\(th\)/);
  });

  const zones: GameZone[] = [{ id: 'dock_2', role: 'drop', label: 'Dock 2', center: [42, 1.3], size: [2.6, 2] }];
  const tick = (pose: [number, number, number]) => ({
    tick: 1, t_world: 0.1, pose, v: 0, w: 0, mode: 'idle', blocked: false, arrived: false, hash: '', chain: '', plans: [],
    game: { assist: { phase: 'carry', target: 'obj_dock', carried: 'obj_dock', want: 'any', reason: '', attempt: 1 },
      fetch: { t: 0, seconds: 180, over: false, order: ['obj_dock', 'dock_2'], k: 0, orders: 2, deliveries: 0, contacts: 0, ghost: null } },
  }) as unknown as GameTick;
  const drop = (pose: [number, number, number]) => primaryAction({ game: 'fetch_rush', tick: tick(pose), cands: [], zones, goal: null, auto: false, latched: false });
  const edge = 42 + 1.3;   // the zone's right edge

  it('COCO\'s centre inside, facing out at the edge: the object would land outside, so DROP waits', () => {
    expect(drop([edge - 0.05, 1.3, 0])).toMatchObject({ kind: 'drop', enabled: false, why: 'Go to DOCK 2' });
    expect(putDownPoint([edge - 0.05, 1.3, 0])[0]).toBeGreaterThan(edge);
  });
  it('COCO\'s centre outside, facing in: the object would land inside, so DROP is offered', () => {
    expect(drop([edge + 0.05, 1.3, Math.PI])).toMatchObject({ kind: 'drop', enabled: true, target: 'dock_2' });
  });
  it('well inside, either way', () => {
    expect(drop([42, 1.3, 0])).toMatchObject({ kind: 'drop', enabled: true });
    expect(drop([42, 1.3, Math.PI / 2])).toMatchObject({ kind: 'drop', enabled: true });
  });
});
