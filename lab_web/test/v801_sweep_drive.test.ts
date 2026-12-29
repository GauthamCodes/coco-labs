// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1 sweep, driving faults D1, D3, D4 and D5 (D2, the pacing, is in g1_session_pacing.test.ts).
 *
 * - D1: in the Proving Ground the browser model holds each ramp as its footprint at the laser's height, so a ramp stops
 *   COCO like a wall. The pages say so, and so does COCO when it is stopped there.
 * - D3: a click on the Depot's raised floor lands where it was clicked, not where the line of sight meets z = 0.
 * - D4: the motor's hum stops when the model is paused (Pause, a finished round).
 * - D5: a goal moved more than about half a metre is not called "right beside it".
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe as group, expect, it } from 'vitest';

import { movedWords } from '../src/game/activities';
import { floorHit, surfaces } from '../src/game/world/day';
import { describe, type Spec } from '../src/game/world/describe';
import { RAMP_SCAN, RAMP_WORDS, RAMPS, stoppedByRamp } from '../src/game/world/ramps';
import { PAGES } from '../src/pages/AllPages';
import { REPO } from './helpers';

const load = (id: string) => JSON.parse(readFileSync(join(REPO, 'worlds', `${id}.json`), 'utf-8')) as Spec & Record<string, unknown>;
type V = [number, number, number];

group('v8.0.1 D1: the Proving Ground’s ramps stop COCO like walls, and the site says so', () => {
  it('holds the ramps where the model does: their footprint at the laser’s height', () => {
    const spec = load('coco_arena_v1') as unknown as { robot: { ground_clearance: number; lidar: { mount: number[] } }; ramps: { angle_deg: number; foot_x: number; run: number; platform_length: number }; world_to_map: number[] };
    expect(RAMP_SCAN).toBeCloseTo(spec.robot.ground_clearance + spec.robot.lidar.mount[2], 9);
    // coco_lab worldspec.ramp_rectangles: solid from scan_height / tan(angle) past each foot
    const inset = RAMP_SCAN / Math.tan((spec.ramps.angle_deg * Math.PI) / 180), x0 = spec.ramps.foot_x + inset + spec.world_to_map[0];
    const x1 = spec.ramps.foot_x + 2 * spec.ramps.run + spec.ramps.platform_length - inset + spec.world_to_map[0];
    const r = 0.22;
    expect(stoppedByRamp(x0 - r, RAMPS.middles[2], r)).toBe(true);
    expect(stoppedByRamp(x1 + r, RAMPS.middles[3], r)).toBe(true);
    expect(stoppedByRamp(x0 - r - 0.1, RAMPS.middles[2], r)).toBe(false);
  });
  it('knows the places where the checker was stopped, and no others', () => {
    // where COCO stood when the model stopped it (the checker's drives, findings_v801 D1)
    expect([[3.536, 2.0], [3.55, -2.0], [7.67, 6.0]].map(([x, y]) => stoppedByRamp(x, y, 0.22))).toEqual([true, true, true]);
    // the open floor before a ramp, the middle of the floor, beside a ramp's lane
    expect([[2.6, 2.0], [0, 0], [3.536, 4.0], [5.6, 0]].map(([x, y]) => stoppedByRamp(x, y, 0.22))).toEqual([false, false, false, false]);
  });
  it('says it on the Proving Ground’s card, in the list of all pages and when COCO is stopped there', () => {
    expect(readFileSync('src/drive/Worlds.tsx', 'utf-8')).toContain('ramps that stop COCO like walls');
    const entry = PAGES.flatMap((g) => g.of).find((e) => e.href.endsWith('world=proving'));
    expect(entry?.says).toMatch(/ramps stop COCO like walls/);
    expect(entry?.says).toMatch(/Depot/);
    expect(RAMP_WORDS).toBe('In this world a ramp stops COCO like a wall.');
    const play = readFileSync('src/game/PlayGame.tsx', 'utf-8');
    expect(play).toMatch(/rampStops\(t, p\.world, p\.custom, w\?\.radius\) \? RAMP_WORDS : 'COCO touched something\.'/);
    expect(play).toMatch(/rampStops\(tick, p\.world, p\.custom, s\.current\?\.world\?\.radius\) \? `\$\{RAMP_WORDS\} Drive the other way, or turn\.`/);
    // only in the browser model of that world: LIVE drives real ramps, and a level from the editor is not the Proving Ground
    expect(play).toMatch(/t\.mode !== 'live' && !custom && world === 'proving' && t\.blocked && stoppedByRamp/);
  });
});

group('v8.0.1 D3: a click lands on the raised floor it was made on', () => {
  const depot = surfaces(describe(load('coco_depot_v1')));
  const towards = (o: V, at: V): V => [at[0] - o[0], at[1] - o[1], at[2] - o[2]];
  it('meets the Mezzanine’s deck, not the floor 0.65 m below it', () => {
    // the checker's case: camera behind COCO on the deck, the pointer over (40.69, 28.08) on the deck; z = 0 gave (43.78, 28.17)
    const cam: V = [36.84, 27.96, 1.46];
    for (const at of [[40.69, 28.08], [39.55, 28.05]]) {
      const hit = floorHit(depot, cam, towards(cam, [at[0], at[1], 0.649839392466]))!;
      expect(Math.hypot(hit[0] - at[0], hit[1] - at[1])).toBeLessThan(0.01);
      expect(hit[2]).toBeCloseTo(0.649839392466, 6);
    }
  });
  it('meets the ramp’s slope, and the floor wherever nothing raised is in the way', () => {
    const cam: V = [30, 27.85, 2];
    const slope = floorHit(depot, cam, towards(cam, [35, 27.85, 0.649839392466 / 2]))!;
    expect(slope[0]).toBeCloseTo(35, 6);
    expect(slope[2]).toBeCloseTo(0.649839392466 / 2, 6);
    // from the deck down past its edge to the floor (COCO’s own height as the plane would get this wrong)
    expect(floorHit(depot, [38, 28, 1.46], [-6, -6, -1.46])).toEqual([32, 22, 0]);
    // on flat floor it is the plane z = 0, as before
    const flat = floorHit(depot, [20, 5, 1.5], [1, 0, -0.5])!;
    expect(flat[0]).toBeCloseTo(23, 9);
    expect(flat[2]).toBeCloseTo(0, 9);
    // and nothing when the line of sight points up
    expect(floorHit(depot, [20, 5, 1.5], [1, 0, 0.1])).toBeNull();
  });
  it('takes the nearest surface the line of sight meets', () => {
    // a deck behind a deck: the first one met wins
    const two = [{ min: [2, -1, 0], max: [3, 1, 1], climb: 0 }, { min: [4, -1, 0], max: [5, 1, 0.5], climb: 0 }];
    expect(floorHit(two, [0, 0, 2], [1, 0, -0.5])).toEqual([2, 0, 1]);
    expect(floorHit(two, [3.5, 0, 2], [1, 0, -1])).toEqual([5, 0, 0.5]);
  });
  it('is what the renderer’s pick uses, with the Proving Ground’s ramps only where they are drawn', () => {
    const r = readFileSync('src/game/render/GameRenderer.ts', 'utf-8');
    expect(r).toContain('floorHit(this.floors, [o.x, o.y, o.z], [d.x, d.y, d.z])');
    expect(r).toContain('this.floors = surfaces(look, !!this.day)');
    expect(r).not.toContain('intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0)');
    const proving = describe(load('coco_arena_v1'));
    expect([surfaces(proving, true).length, surfaces(proving, false).length]).toEqual([12, 0]);
  });
});

group('v8.0.1 D4: the motor falls silent when the model is paused', () => {
  it('in Pause, in a finished round and while LIVE takes over', () => {
    const play = readFileSync('src/game/PlayGame.tsx', 'utf-8');
    expect(play).toContain('if (liveOn || p.paused || over) { s.current?.pause(); sound.current.motor(0, 1); }');
    expect(play).toMatch(/ss\.pause\(\); sound\.current\.motor\(0, 1\);/);
  });
});

group('v8.0.1 D5: a goal moved far is not "right beside it"', () => {
  it('says how far it went beyond about half a metre', () => {
    expect(movedWords(0)).toBe('Goal set. Press Go.');
    expect(movedWords(0.12)).toBe('Goal set. Press Go.');
    expect(movedWords(0.3)).toBe('COCO has no room just there, so the goal is right beside it. Press Go.');
    expect(movedWords(0.5)).toBe('COCO has no room just there, so the goal is right beside it. Press Go.');
    // the checker's moves on the Proving Ground's map: 1.68, 1.08 and 0.88 m
    expect(movedWords(1.68)).toBe('COCO has no room there. The nearest place that has is 1.7 metres away. Press Go.');
    expect(movedWords(1.08)).toBe('COCO has no room there. The nearest place that has is 1.1 metres away. Press Go.');
    expect(movedWords(0.88)).toBe('COCO has no room there. The nearest place that has is 0.9 metres away. Press Go.');
  });
  it('is what the goal on the map says', () => {
    expect(readFileSync('src/game/PlayGame.tsx', 'utf-8')).toContain('movedWords(Math.hypot(x - px, y - py))');
  });
});
