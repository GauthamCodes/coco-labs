// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1 third look, the Drive challenges (C1-C5). The checker replayed race.ghost_inputs through the Arena into
 * stepActivity; the race here is the same replay, from the committed ghost_track (the pose after each 0.1 s step).
 *
 * - C1: the race clock counts the step that first moved COCO, as coco_lab/race.py does: a tie is a tie, and the
 *   planner's COCO is where it was after as many steps as the driver's.
 * - C2: when a challenge carries COCO off (the race, "Where is COCO?"), what drove it last is cleared, so a goal it was
 *   driving to does not move it off by itself and start the clock.
 * - C3: a rod round whose delivery a bump took away does not read as a plain delivery, and is not "your best".
 * - C4: the straight-line bound of the waypoints counts from where COCO started, as the metres it drove do.
 * - C5: the map's percentage is not rounded up to the target before the target is met.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { resultWords } from '../src/drive/Challenges';
import { fullRound, RoundOver, roundWords, type RoundEnd } from '../src/drive/Round';
import { ghostAt, MAP_TARGET, setupActivity, startActivity, stepActivity, type ActivityState, type GridMap, type Lidar, type RaceLevel, type Sample } from '../src/game/activities';

const LAB = join(__dirname, '..');
const races = (JSON.parse(readFileSync(join(LAB, 'play/levels.json'), 'utf-8')).challenges['race-the-ghost'].levels) as RaceLevel[];
const m: GridMap = { width: 100, height: 100, resolution: 0.1, origin: [-5, -5] }, occ = new Uint8Array(10000);
const S = (t: number, pose: [number, number, number], v = 0, w = 0): Sample => ({ t, pose, v, w, blocked: false });

describe('C1: the race clock counts the first step that moved COCO (coco_lab/race.py)', () => {
  for (const race of races) {
    it(`${race.id}: driving the planner's own drive is a tie, and its COCO keeps step with the driver's`, () => {
      const track = race.ghost_track, from = [...track[0]] as [number, number, number];
      let s: ActivityState = startActivity(setupActivity('race', m, occ, from, 0, race), m);
      // the page's ticks: t_world after each 0.1 s step. The driver reads the level for five steps, then drives as the planner did
      for (let k = 1; k <= 5; k++) s = stepActivity(s, S(+(k * 0.1).toFixed(1), from), null, null);
      expect(s.t0).toBeNull();
      for (let j = 1; j < track.length && !s.done; j++) {
        const [a, b] = [track[j - 1], track[j]];
        s = stepActivity(s, S(+((5 + j) * 0.1).toFixed(1), [b[0], b[1], b[2]], Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1, (b[2] - a[2]) / 0.1), null, null);
        if (!s.done) expect(ghostAt(s)).toEqual(track[j]);
      }
      expect(s.done).toBe(true);
      expect(s.result!.time_s).toBe(s.result!.ghost_time_s);
      expect(resultWords(s)).toContain('you were just as fast');
    });
  }
  it('a drive that moves on its very first tick also counts that step', () => {
    const race = races[0], from = [...race.ghost_track[0]] as [number, number, number], b = race.ghost_track[1];
    const s = stepActivity(startActivity(setupActivity('race', m, occ, from, 0, race), m), S(0.1, [b[0], b[1], b[2]], 0.2, 0.4), null, null);
    expect(s.t0).toBeCloseTo(0, 9);
    expect(ghostAt(s)).toEqual(race.ghost_track[1]);
  });
});

describe('C2: carrying COCO off clears what drove it last', () => {
  it('the challenge that puts COCO somewhere first takes the wheels back before the kidnap', () => {
    const src = readFileSync(join(LAB, 'src/game/PlayGame.tsx'), 'utf-8');
    const line = src.split('\n').find((l) => l.includes("kind: 'kidnap'") && l.includes('setup.from'));
    expect(line).toBeTruthy();
    expect(line!).toMatch(/s\.current!?\.manual\(\);[^\n]*kind: 'kidnap'/);
  });
});

describe('C3: a delivery a bump took away', () => {
  const end = (card: Record<string, unknown>, best = false): RoundEnd => ({ card, reference: { deliveries: 1, net_deliveries: 1 }, stars: 1, driven_m: 9, route_m: 9, reference_s: null, stack: null, best });
  it('says so in the first line', () => {
    expect(roundWords('fetch_colour', end({ deliveries: 1, net_deliveries: 0, contacts: 1, time_used: 50 })).first).toBe('Delivered in 50 seconds, but the bump took it away.');
    expect(roundWords('fetch_colour', end({ deliveries: 1, net_deliveries: -1, contacts: 2, time_used: 50 })).first).toBe('Delivered in 50 seconds, but the bumps took it away.');
    expect(roundWords('fetch_colour', end({ deliveries: 1, net_deliveries: 1, contacts: 0, time_used: 50 })).first).toBe('Delivered in 50 seconds.');
    const two = { card: { deliveries: 2, net_deliveries: 1, contacts: 1, time_used: 80 }, reference: { deliveries: 2 } };
    expect(roundWords('fetch_rush', { ...end(two.card), reference: two.reference }).first).toBe('All two delivered in 80 seconds, but a bump took one away.');
  });
  it('is not a best: only a round with every delivery kept is', () => {
    expect(fullRound({ deliveries: 1, net_deliveries: 0 }, { deliveries: 1 })).toBe(false);
    expect(fullRound({ deliveries: 1, net_deliveries: 1 }, { deliveries: 1 })).toBe(true);
    expect(fullRound({ deliveries: 2, net_deliveries: 1 }, { deliveries: 2 })).toBe(false);
    const src = readFileSync(join(LAB, 'src/game/PlayGame.tsx'), 'utf-8');
    expect(src).toMatch(/const best = [^\n]*keepRoundBest\([^\n]*&& fullRound\(card, /);
    const html = renderToStaticMarkup(createElement(RoundOver, { game: 'fetch_colour', end: end({ deliveries: 1, net_deliveries: 0, contacts: 1, time_used: 50 }), next: null, onAgain() {}, onNext() {}, onMore() {}, onEnd() {} }));
    expect(html).not.toContain('Your best here');
  });
});

describe('C4: the waypoints’ straight lines start where COCO started', () => {
  it('counts the leg from the start to the first ring', () => {
    const start: [number, number, number] = [0, 0, 0], setup = setupActivity('waypoints', m, occ, start), p = setup.points!;
    let s = startActivity(setup), t = 0;
    s = stepActivity(s, S(t, start), null, null);
    for (const q of p) { t += 3; s = stepActivity(s, S(t, [q[0], q[1], 0]), null, null); }
    expect(s.done).toBe(true);
    let straight = Math.hypot(p[0][0] - start[0], p[0][1] - start[1]);
    for (let i = 1; i < p.length; i++) straight += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    expect(s.result!.straight_line_m).toBeCloseTo(straight, 2);
    expect(Number(s.result!.straight_line_m)).toBeLessThanOrEqual(Number(s.result!.driven_m) + 1e-9);
  });
});

describe('C5: the map does not say 60 % before 60 % are seen', () => {
  it('floors the percentage', () => {
    const setup = setupActivity('map', m, occ, [0, 0, 0]), total = setup.room!.cells;
    const lidar: Lidar = { angle_min: 0, angle_max: 0, samples: 1, range_max: 12, mount: [0, 0, 0] };
    const nothing = { ...setup, roomMask: new Uint8Array(m.width * m.height) };   // so the scan adds nothing
    const at = (count: number) => stepActivity({ ...startActivity(nothing, m), seenCount: count }, S(0, [0, 0, 0]), new Float32Array(1).fill(1), lidar, m);
    const short = at(Math.ceil(MAP_TARGET * total) - 1);
    expect(short.done).toBe(false);
    expect(short.status).toBe(`${Math.floor((100 * (Math.ceil(MAP_TARGET * total) - 1)) / total)} % of the floor seen, you need 60 %`);
    expect(short.status.startsWith('59 %')).toBe(true);
    const enough = at(Math.ceil(MAP_TARGET * total));
    expect(enough.done).toBe(true);
    expect(enough.result!.floor_seen_pct).toBe(60);
  });
});
