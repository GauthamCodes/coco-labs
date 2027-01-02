// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  COLLISION_ZONES, PARK_HOLD_S, PARK_TOL_M, cellCentre, clearAt, reachable, roomNear, scanPoints, setupActivity, startActivity,
  stepActivity, toCell, zoneEffect, zoneOf, type GridMap, type Lidar, type Sample,
} from '../src/game/activities';

/** A walled room: w x h cells of `res`, border occupied, optional interior wall cells. */
function room(w: number, h: number, res = 0.05, walls: [number, number][] = []): { m: GridMap; occ: Uint8Array } {
  const m: GridMap = { width: w, height: h, resolution: res, origin: [0, 0] };
  const occ = new Uint8Array(w * h);
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) if (r === 0 || c === 0 || r === h - 1 || c === w - 1) occ[r * w + c] = 1;
  for (const [c, r] of walls) occ[r * w + c] = 1;
  return { m, occ };
}
const S = (t: number, pose: [number, number, number], v = 0, w = 0, blocked = false): Sample => ({ t, pose, v, w, blocked });

describe('grid layout follows coco_lab.maps (row 0 is the TOP row)', () => {
  it('toCell and cellCentre invert each other, and +y moves up the rows', () => {
    const { m } = room(100, 80);
    const [c, r] = toCell(m, 1.02, 0.02);
    expect([c, r]).toEqual([20, 79]);          // y just above the origin: the bottom row
    expect(toCell(m, 1.02, 3.98)[1]).toBe(0);  // the top row
    const [x, y] = cellCentre(m, c, r);
    expect(x).toBeCloseTo(1.025, 6); expect(y).toBeCloseTo(0.025, 6);
  });
  it('matches coco_lab.maps.cell_centre text in the Python source', () => {
    const py = readFileSync(join(__dirname, '../../coco_lab/coco_lab/maps.py'), 'utf-8');
    expect(py).toMatch(/row 0 is the TOP row/);
    expect(py).toMatch(/self\.origin\[1\] \+ \(self\.height - 1 - row \+ 0\.5\) \* r/);
  });
});

describe('placing targets', () => {
  const { m, occ } = room(120, 120);  // 6 m x 6 m
  const start: [number, number, number] = [3, 3, 0];

  it('clearance and reachability respect walls', () => {
    expect(clearAt(m, occ, 3, 3, 0.45)).toBe(true);
    expect(clearAt(m, occ, 0.2, 3, 0.45)).toBe(false);
    const reach = reachable(m, occ, 3, 3, 0.25);
    const [c, r] = toCell(m, 0.1, 3);
    expect(reach[r * m.width + c]).toBe(0);
  });
  it('a goal beside something goes to the nearest place with room for COCO, and stays where it is if there is room', () => {
    expect(roomNear(m, occ, 3, 3)).toEqual([3, 3]);
    const p = roomNear(m, occ, 0.2, 3)!;   // against the west wall
    expect([clearAt(m, occ, p[0], p[1], 0.3), Math.abs(p[1] - 3) < 0.1, Math.hypot(p[0] - 0.2, p[1] - 3) < 0.5]).toEqual([true, true, true]);
    expect(roomNear(m, occ, -9, 3)).toBeNull();   // far outside the hall
  });

  it('a split room: targets are never placed beyond a wall the robot cannot pass', () => {
    const walls: [number, number][] = [];
    for (let r = 0; r < 120; r++) walls.push([70, r]);   // a full wall at x = 3.5 m
    const split = room(120, 120, 0.05, walls);
    const wp = setupActivity('waypoints', split.m, split.occ, [1.5, 3, 0]);
    for (const p of wp.points ?? []) expect(p[0]).toBeLessThan(3.5);
    const park = setupActivity('park', split.m, split.occ, [1.5, 3, 0]);
    if (park.bay) expect(park.bay.x).toBeLessThan(3.5);
  });

  it('is deterministic and keeps targets clear of walls', () => {
    const a = setupActivity('park', m, occ, start), b = setupActivity('park', m, occ, start);
    expect(a).toEqual(b);
    expect(a.bay).toBeDefined();
    expect(clearAt(m, occ, a.bay!.x, a.bay!.y, 0.45)).toBe(true);
    const wp = setupActivity('waypoints', m, occ, start);
    expect(wp.points!.length).toBeGreaterThanOrEqual(3);
    for (const p of wp.points!) expect(clearAt(m, occ, p[0], p[1], 0.45)).toBe(true);
    for (let i = 1; i < wp.points!.length; i++) {
      const d = Math.hypot(wp.points![i][0] - wp.points![i - 1][0], wp.points![i][1] - wp.points![i - 1][1]);
      expect(d).toBeGreaterThanOrEqual(1.0); expect(d).toBeLessThanOrEqual(2.5);
    }
  });

  it('says plainly when a world has no room for an activity', () => {
    const tiny = room(12, 12);
    expect(setupActivity('park', tiny.m, tiny.occ, [0.3, 0.3, 0]).unavailable).toMatch(/no clear bay/);
    expect(setupActivity('waypoints', tiny.m, tiny.occ, [0.3, 0.3, 0]).unavailable).toBeTruthy();
  });
});

describe('park', () => {
  const { m, occ } = room(120, 120);
  const setup = setupActivity('park', m, occ, [3, 3, 0]);
  const b = setup.bay!;
  /** COCO comes from the start (v8.0.1: begun in the bay, it would first have to drive away from it) */
  const coming = () => stepActivity(startActivity(setup), S(-0.1, [3, 3, 0], 0.3), null, null);

  it('needs position AND heading within tolerance, held still for a second', () => {
    let s = coming();
    s = stepActivity(s, S(0, [b.x, b.y, b.heading + Math.PI / 2]), null, null);   // right place, wrong heading
    expect(s.status).toMatch(/heading 90° off/);
    for (let t = 0.1; t < 3; t += 0.1) s = stepActivity(s, S(t, [b.x, b.y, b.heading + Math.PI / 2]), null, null);
    expect(s.done).toBe(false);
    s = stepActivity(s, S(3.1, [b.x + 0.1, b.y, b.heading + 0.1], 0.2), null, null);  // inside but moving
    expect(s.status).toMatch(/now stop/);
    let t = 3.2;
    for (; t < 3.2 + PARK_HOLD_S + 0.15; t += 0.1) s = stepActivity(s, S(t, [b.x + 0.1, b.y, b.heading + 0.1]), null, null);
    expect(s.done).toBe(true);
    expect(s.result!.position_error_cm).toBeCloseTo(10, 0);
    expect(s.result!.heading_error_deg).toBeCloseTo(5.7, 0);
  });

  it('just outside the tolerance never finishes', () => {
    let s = coming();
    for (let t = 0; t < 5; t += 0.1) s = stepActivity(s, S(t, [b.x + PARK_TOL_M + 0.01, b.y, b.heading]), null, null);
    expect(s.done).toBe(false);
  });
});

describe('waypoints', () => {
  const { m, occ } = room(120, 120);
  const setup = setupActivity('waypoints', m, occ, [3, 3, 0]);

  it('counts rings only in order, and reports the straight-line lower bound', () => {
    const p = setup.points!;
    let s = startActivity(setup);
    s = stepActivity(s, S(0, [3, 3, 0]), null, null);
    s = stepActivity(s, S(0.5, [p[1][0], p[1][1], 0]), null, null);   // ring 2 first: not counted
    expect(s.next).toBe(0);
    let t = 1;
    for (const q of p) { s = stepActivity(s, S(t, [q[0] + 0.2, q[1], 0]), null, null); t += 5; }
    expect(s.done).toBe(true);
    // from where COCO started, as driven_m counts (v8.0.1 C4: the first leg was left out)
    let straight = Math.hypot(p[0][0] - 3, p[0][1] - 3); for (let i = 1; i < p.length; i++) straight += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    expect(s.result!.straight_line_m).toBeCloseTo(straight, 1);
    expect(s.result!.rings).toBe(p.length);
  });
});

describe('map', () => {
  it('beams mark the floor they cross; spinning in place in an open room sees most of it', () => {
    const { m, occ } = room(80, 80);   // 4 m x 4 m: a 360° scan from the centre sees everything
    const setup = setupActivity('map', m, occ, [2, 2, 0]);
    expect(setup.room!.cells).toBeGreaterThan(1000);
    const lidar: Lidar = { angle_min: -Math.PI, angle_max: Math.PI, samples: 721, range_max: 12, mount: [0, 0, 0] };
    // ranges to the walls from (2, 2): exact for a square room
    const ranges = (th: number) => Float32Array.from({ length: 721 }, (_, k) => {
      const a = th - Math.PI + (k * 2 * Math.PI) / 720, ca = Math.cos(a), sa = Math.sin(a);
      const tx = ca > 0 ? (3.95 - 2) / ca : ca < 0 ? (0.05 - 2) / ca : Infinity;
      const ty = sa > 0 ? (3.95 - 2) / sa : sa < 0 ? (0.05 - 2) / sa : Infinity;
      return Math.min(tx, ty);
    });
    let s = startActivity(setup, m);
    s = stepActivity(s, S(0, [2, 2, 0]), ranges(0), lidar, m);
    expect(s.done).toBe(true);
    expect(Number(s.result!.floor_seen_pct)).toBeGreaterThanOrEqual(80);
  });
  it('a narrow forward scan sees only part of the room', () => {
    const { m, occ } = room(80, 80);
    const setup = setupActivity('map', m, occ, [2, 2, 0]);
    const lidar: Lidar = { angle_min: -0.3, angle_max: 0.3, samples: 61, range_max: 12, mount: [0, 0, 0] };
    let s = startActivity(setup, m);
    s = stepActivity(s, S(0, [2, 2, 0]), new Float32Array(61).fill(1.9), lidar, m);
    expect(s.done).toBe(false);
    expect(s.progress).toBeLessThan(0.3);
  });
});

describe('safety zones are COCO\'s collision monitor, as configured', () => {
  it('the constants are the ones in nav2_params.yaml', () => {
    const yaml = readFileSync(join(__dirname, '../../gazebo_models/config/nav2_params.yaml'), 'utf-8');
    const block = yaml.slice(yaml.indexOf('collision_monitor:')).split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
    expect(block).toMatch(/PolygonStop:\s*\n\s*type: "circle"\s*\n\s*radius: 0\.25\s*\n\s*action_type: "stop"\s*\n\s*min_points: 4/);
    expect(block).toMatch(/PolygonSlow:[\s\S]*?points: "\[\[0\.4, 0\.4\], \[0\.4, -0\.4\], \[-0\.4, -0\.4\], \[-0\.4, 0\.4\]\]"[\s\S]*?slowdown_ratio: 0\.3/);
    expect(block).toMatch(/PolygonLimit:[\s\S]*?points: "\[\[0\.55, 0\.55\], \[0\.55, -0\.55\], \[-0\.55, -0\.55\], \[-0\.55, 0\.55\]\]"[\s\S]*?linear_limit: 0\.4\s*\n\s*angular_limit: 0\.5/);
    expect(COLLISION_ZONES.stop.radius).toBe(0.25);
    expect(COLLISION_ZONES.slow).toEqual({ half: 0.4, ratio: 0.3 });
    expect(COLLISION_ZONES.limit).toEqual({ half: 0.55, linear: 0.4, angular: 0.5 });
  });

  const lidar: Lidar = { angle_min: -0.2, angle_max: 0.2, samples: 41, range_max: 12, mount: [0, 0, 0] };
  const wallAt = (d: number) => new Float32Array(41).fill(d);
  it('a wall ahead at 0.5, 0.35 and 0.2 m is LIMIT, SLOW and STOP; 3 points are not enough', () => {
    expect(zoneOf(scanPoints(wallAt(2), lidar)).zone).toBe('clear');
    expect(zoneOf(scanPoints(wallAt(0.5), lidar)).zone).toBe('limit');
    expect(zoneOf(scanPoints(wallAt(0.35), lidar)).zone).toBe('slow');
    expect(zoneOf(scanPoints(wallAt(0.2), lidar)).zone).toBe('stop');
    const three = new Float32Array(41).fill(5); three[0] = three[1] = three[2] = 0.2;
    expect(zoneOf(scanPoints(three, lidar)).zone).toBe('clear');
  });
  it('the effect on a command: STOP zeroes it, SLOW scales it by 0.3, LIMIT caps it at 0.4 m/s and 0.5 rad/s', () => {
    expect(zoneEffect('stop', 0.3, 0.5)).toEqual({ v: 0, w: 0 });
    expect(zoneEffect('slow', 0.3, 1)).toEqual({ v: expect.closeTo(0.09, 6), w: expect.closeTo(0.3, 6) });
    // driving by hand in the model reaches the world's teleop limit (0.5 m/s): LIMIT caps it; the
    // planner's own top speed (0.3 m/s, coco_lab.control) is already under the cap
    expect(zoneEffect('limit', 0.5, 1.0)).toEqual({ v: 0.4, w: 0.5 });
    expect(zoneEffect('limit', 0.3, 0.2)).toEqual({ v: 0.3, w: 0.2 });
  });
  it('finishes once LIMIT, SLOW and STOP were each seen', () => {
    let s = startActivity(setupActivity('safety', { width: 1, height: 1, resolution: 1, origin: [0, 0] }, new Uint8Array(1), [0, 0, 0]));
    s = stepActivity(s, S(0, [0, 0, 0], 0.3), wallAt(0.5), lidar);
    s = stepActivity(s, S(1, [0, 0, 0], 0.2), wallAt(0.35), lidar);
    expect(s.done).toBe(false);
    expect(s.status).toMatch(/SLOW zone.*from 0\.20 to 0\.06/);
    s = stepActivity(s, S(2, [0, 0, 0], 0.1, 0, true), wallAt(0.2), lidar);
    expect(s.done).toBe(true);
    expect(s.result).toMatchObject({ zones: 3, top_speed_mps: 0.3, contacts: 1 });
  });
});
