// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

// The world as the site draws it (V9's 'day' look, V10's dark one). Its chase camera never goes through a wall and never lets one hide COCO, on the shapes of
// screen the site is checked on, a phone held sideways among them, which is how COCO is driven there (V10); COCO is whole on each of them, large enough and clear of the
// controls; the ramps it draws are the World Spec's; and only what is orange in a real warehouse is orange beside COCO and its path.

import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { describe as group, expect, it, vi } from 'vitest';

import { CHASE, DAY_CHASE, GameCamera, HAND_CHASE } from '../src/game/render/camera';
import { along, DayView, OFF, route, smooth } from '../src/game/render/day_view';
import { colliderMeshes } from '../src/game/world/build3d';
import { bayColour, DAY, FLOOR, ground, RAMPS, rampParts, WHITE, YELLOW } from '../src/game/world/day';
import { describe, type Part, type Spec } from '../src/game/world/describe';
import { Flat, type XY } from '../src/game/world/flat';
import { LEAST } from '../src/game/world/light';
import { REPO } from './helpers';

type Pose = [number, number, number];
const load = (id: string) => JSON.parse(readFileSync(join(REPO, 'worlds', `${id}.json`), 'utf-8')) as Spec;
/** a world as the 'day' look draws it, and what its camera may not see through */
const world = (id: string) => {
  const look = describe(load(id)), drawn = { ...look, parts: [...look.parts, ...rampParts(look)] };
  return { look, solids: drawn.parts.filter((p) => p.cls === 'solid' || p.cls === 'wall'), colliders: colliderMeshes(drawn) };
};
const WORLDS = { depot: world('coco_depot_v1'), proving: world('coco_arena_v1') };
/** `hand`: a phone, which is held sideways to drive; its own browser tab is lower still */
const SCREENS: [screen: string, w: number, h: number, hand: boolean][] = [['desktop', 1440, 900, false], ['a phone sideways', 915, 412, true], ['a phone sideways, in a browser’s tab', 710, 269, true], ['a phone held upright', 412, 915, true]];

/** Poses at 60 Hz: still for a second, then each leg of (m/s, rad/s, s), as the model would drive it. */
function drive([x, y, th]: Pose, legs: [number, number, number][]): Pose[] {
  const out: Pose[] = Array.from({ length: 60 }, () => [x, y, th]);
  for (const [v, w, s] of legs) for (let k = 0; k < s * 60; k++) { th += w / 60; x += v * Math.cos(th) / 60; y += v * Math.sin(th) / 60; out.push([x, y, th]); }
  return out;
}
/** Whether the way from a to b passes through a part's box. */
function crosses(a: number[], b: number[], p: Part): boolean {
  let t0 = 0, t1 = 1;
  for (let k = 0; k < 3; k++) {
    const d = b[k] - a[k];
    if (Math.abs(d) < 1e-12) { if (a[k] <= p.min[k] || a[k] >= p.max[k]) return false; continue; }
    const u = (p.min[k] - a[k]) / d, v = (p.max[k] - a[k]) / d;
    t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
    if (t0 >= t1) return false;
  }
  return true;
}

/** Points of COCO that must be in sight: how far behind its middle, how far to its left, how high (m). */
const SEEN = [-0.15, -0.1, -0.05, 0, 0.05, 0.1, 0.15].flatMap((left) => [[0, left, 0.2], [0.14, left, 0.06]]);
// beside walls and racks, into corners, backwards into them, and turning on the spot next to them
const PATHS: [keyof typeof WORLDS, string, Pose, [number, number, number][]][] = [
  ['depot', 'along the south wall, west', [30, 0.6, Math.PI], [[0.5, 0, 6]]],
  ['depot', 'along the south wall, turning out', [20, 0.6, 0], [[0.5, 0, 4], [0.3, 0.8, 2]]],
  ['depot', 'into the west hall corner', [16.2, 2.0, Math.PI * 0.75], [[0.5, 0, 2.5], [0, 1.2, 2.6]]],
  ['depot', 'backwards into the south wall', [26, 1.2, Math.PI / 2], [[-0.3, 0, 2.5]]],
  ['depot', 'turning on the spot beside the south wall', [28, 0.55, 0], [[0, 1.2, 5.3]]],
  ['depot', 'down the first aisle', [16.5, 17.3, 0], [[0.5, 0, 8]]],
  ['depot', 'out of the second aisle', [31, 21.9, Math.PI], [[0.5, 0, 6], [0.3, -0.6, 2]]],
  ['depot', 'close along a rack', [18, 16.4, 0], [[0.4, 0, 6]]],
  // two spots of "Dodge the forklifts" where a shelf and a rack's post hid COCO on an upright phone (2026-12-25)
  ['depot', 'its back close to a shelf, then off slowly', [20, 16.5, Math.PI / 2], [[0, 0, 2], [0.03, 0, 4], [0.2, 0, 1.5]]],
  ['depot', 'past the end post of a rack, in a small bend', [23.27, 15.44, -1.6], [[0.3, 0, 1.6], [0.26, -0.72, 0.95], [0.26, 0.66, 1.05], [0.3, 0, 2.5]]],
  ['depot', 'turning on the spot in an aisle', [20, 17.3, 0], [[0, 1.2, 5.3]]],
  ['depot', 'into the maze', [15.2, 3, Math.PI], [[0.5, 0, 3], [0.2, 0.9, 2]]],
  ['depot', 'turning on the spot in the maze', [11, 1, 0], [[0, 1.0, 6.3]]],
  ['depot', 'through the office door', [15.5, 26.5, Math.PI], [[0.4, 0, 4]]],
  ['depot', 'past the pallets', [37.6, 3.6, 0], [[0.4, 0, 8]]],
  ['depot', 'beside the mezzanine', [37, 23.65, 0], [[0.4, 0, 6]]],
  ['depot', 'into the corner by the docks', [45.5, 1.5, 0], [[0.5, 0, 3], [0, 1.2, 2]]],
  ['proving', 'towards the ramps', [0, 0, 0], [[0.5, 0, 5]]],
  ['proving', 'turning on the spot at the start', [0, 0, 0], [[0, 1.2, 5.3]]],
  ['proving', 'backwards', [1, -1, Math.PI], [[-0.3, 0, 3]]],
  ['proving', 'an arc', [0, 0, 0], [[0.3, 0.3, 4]]],
  ['proving', 'into a bay', [-2, 2, Math.PI], [[0.4, 0, 4]]],
];

group("V9 'day' chase camera: beside walls, racks and corners", () => {
  for (const [screen, w, h, hand] of SCREENS) for (const [name, what, start, legs] of PATHS) {
    it(`${screen}: ${what} (${name})`, () => {
      const { look, solids, colliders } = WORLDS[name], cam = new GameCamera(), faults: string[] = [];
      cam.day = true; cam.hand = hand; cam.colliders = colliders; cam.setAspect(w, h);
      let jump = 0, was: THREE.Vector3 | null = null;
      for (const [k, pose] of drive(start, legs).entries()) {
        const [x, y, th] = pose;
        expect(look.footprints.some((f) => f.kind === 'box' && x > f.min[0] - 0.2 && x < f.max[0] + 0.2 && y > f.min[1] - 0.2 && y < f.max[1] + 0.2), 'the path itself is not free').toBe(false);
        cam.update(1 / 60, pose, 0, 0);
        if (k < 60) continue;
        const c = cam.camera.position.toArray();
        if (c[2] < 0.2) faults.push(`frame ${k}: the camera is at the floor (${c[2].toFixed(2)} m)`);
        for (const p of solids) {
          if (c.every((v, a) => v > p.min[a] - 0.02 && v < p.max[a] + 0.02)) faults.push(`frame ${k}: the camera is in ${p.id}`);
          // COCO's top, and the back of its floor: a rack's post is 9 cm wide, and its first shelf only 25 cm high
          else if (SEEN.some(([back, left, up]) => crosses(c, [x - back * Math.cos(th) - left * Math.sin(th), y - back * Math.sin(th) + left * Math.cos(th), up], p))) faults.push(`frame ${k}: ${p.id} hides COCO`);
        }
        if (was) jump = Math.max(jump, was.distanceTo(cam.camera.position));
        was = cam.camera.position.clone();
      }
      expect(faults.slice(0, 4)).toEqual([]);
      expect(jump, 'the most the camera moves in one frame (m)').toBeLessThan(0.35);
    });
  }
});

group("V9 'day' chase camera: COCO on the screen", () => {
  // COCO's model at rest: its box, front to back, side to side, floor to top (m)
  const [X, Y, Z] = [[-0.149, 0.17], [-0.154, 0.154], [0, 0.234]];
  /** how large COCO is to be: the least and the most of the screen's width; the free floor below the box around it, at least (px; its round wheels end about 10 px higher) */
  const SHARE: Record<string, [least: number, most: number, below: number]> = {
    desktop: [0.14, 0.2, 12],
    // at least as large as on the public site on 2026-12-26: 195 px of 915, 150 px of 710 (Gautham's order of that day)
    'a phone sideways': [195 / 915, 0.26, 12], 'a phone sideways, in a browser’s tab': [150 / 710, 0.26, 8],
    'a phone held upright': [0.28, 0.4, 160],   // (there the thumbs have the bottom of the screen)
  };
  for (const [screen, w, h, hand] of SCREENS) it(screen, () => {
    const cam = new GameCamera();
    cam.day = true; cam.hand = hand; cam.setAspect(w, h);
    for (let k = 0; k < 60; k++) cam.update(1 / 60, [30, 12, 0.7], 0, 0);
    cam.camera.updateMatrixWorld();
    const at = X.flatMap((x) => Y.flatMap((y) => Z.map((z) => new THREE.Vector3(30 + x * Math.cos(0.7) - y * Math.sin(0.7), 12 + x * Math.sin(0.7) + y * Math.cos(0.7), z).project(cam.camera))));
    const xs = at.map((p) => ((p.x + 1) / 2) * w), ys = at.map((p) => ((1 - p.y) / 2) * h), [least, most, below] = SHARE[screen];
    const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    expect((right - left) / w).toBeGreaterThan(least);
    expect((right - left) / w).toBeLessThan(most);
    // whole, with floor below it, in the lower half
    expect(h - bottom).toBeGreaterThan(below);
    expect((top + bottom) / 2 / h).toBeGreaterThan(0.5);
    // between the thumbs: the stick is 150 px wide with its edge, STOP 110 px
    if (w > h) { expect(left).toBeGreaterThan(150); expect(right).toBeLessThan(w - 110); }
    // and what is ahead is in the picture: the far floor is on the screen, well above COCO
    const far = new THREE.Vector3(30 + 60 * Math.cos(0.7), 12 + 60 * Math.sin(0.7), 0).project(cam.camera), horizon = ((1 - far.y) / 2) * h;
    expect(horizon).toBeGreaterThan(h * 0.05);
    expect(horizon).toBeLessThan(top - h * 0.25);
  });
  it('is the night camera until a game asks for the day, and the phone’s only on a phone held sideways', () => {
    const cam = new GameCamera(), of = (w: number, h: number, day: boolean, hand: boolean) => { cam.day = day; cam.hand = hand; cam.setAspect(w, h); cam.update(1 / 60, [30, 12, 0], 0, 0); return cam.camera.fov; };
    expect(of(915, 412, false, false)).toBe(58);
    expect(of(915, 412, false, true)).toBe(58);
    expect(of(412, 915, true, true)).toBe(of(412, 915, true, false));
    expect(of(915, 412, true, true)).not.toBe(of(915, 412, true, false));   // (a computer's low window keeps its own)
    for (const D of [DAY_CHASE, HAND_CHASE]) expect(Math.max(...D.dist)).toBeLessThan(CHASE.minDist);
  });
  it('a drag starts from the view on the screen, not from somewhere else', () => {
    const cam = new GameCamera();
    cam.day = true; cam.reducedMotion = true; cam.setAspect(915, 412);
    for (let k = 0; k < 5; k++) cam.update(1 / 60, [30, 12, 0.7], 0, 0);
    const before = cam.camera.position.clone();
    cam.drag(0, 0); cam.update(1 / 60, [30, 12, 0.7], 0, 0);
    expect(cam.mode).toBe('orbit');
    expect(cam.camera.position.distanceTo(before)).toBeLessThan(1e-6);
  });
});

group("V9 COCO's path", () => {
  it('is hidden as far as COCO has driven it: round a corner after a long stretch too, never less, and not on to where it crosses itself', () => {
    const r = route([[0, 0], [4, 0], [4, 4], [2, 4], [2, -2]]);
    expect(along(r, [1, 0.1])).toBeCloseTo(1, 9);
    expect(along(r, [0.5, 0])).toBeCloseTo(1, 9);
    expect(along(r, [2, 0])).toBeCloseTo(2, 9);   // the path comes through this point again, 12 m on
    expect(along(r, [3.9, 0.1])).toBeCloseTo(3.9, 9);
    expect(along(r, [4.05, 1])).toBeCloseTo(5, 9);
  });
  it('leads to the rod before it leads home, although both lie on one line', () => {
    // "Fetch a coloured rod", yellow: 1.5 m ahead to where COCO can grasp it, and straight back to Dispatch behind it (the model's own points)
    const r = route(smooth([[23.05, 6.05], [23.05, 7.55], [23.05, 1.35]]));
    expect(along(r, [23, 6])).toBeLessThan(0.1);   // it stands at the start, 5 cm beside the line
    for (let y = 6; y <= 7.3; y += 0.02) expect(along(r, [23.02, y])).toBeLessThan(1.35);   // driving there, all of the way home is still to come
    along(r, [23.05, 7.5]);
    for (let y = 7.4; y >= 3; y -= 0.02) expect(along(r, [23.02, y])).toBeGreaterThan(1.4 + 7.4 - y - 0.15);   // and driving home it goes on
    // turned round before the end, because the arm could reach it from there: it is on its way home all the same
    const early = route(smooth([[23.05, 6.05], [23.05, 7.55], [23.05, 1.35]]));
    for (let y = 6; y <= 7.2; y += 0.02) along(early, [23.05, y]);
    for (let y = 7.2; y >= 5; y -= 0.02) along(early, [23.05, y]);
    expect(along(early, [23.05, 5])).toBeCloseTo(3.95, 1);
  });
  // a planner's way over a grid of 5 cm squares: along x, slantwise, along y, back slantwise, and a wobble of one square
  const cells: XY[] = [];
  for (let [i, j, k] = [0, 0, 0]; k < 90; k++) { cells.push([i * 0.05, j * 0.05]); if (k < 60) i++; if (k >= 20 && k < 70) j++; if (k >= 70) i--; if (k === 40) j--; }
  const near = (p: XY, pts: readonly XY[]) => Math.min(...pts.slice(1).map((b, k) => {
    const a = pts[k], dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
  }));
  it("is drawn as a smooth line that is nowhere more than 5 cm off the planner's own, from its first point to its last", () => {
    const line = smooth(cells);
    expect([line[0], line[line.length - 1]]).toEqual([cells[0], cells[cells.length - 1]]);
    const even = (pts: readonly XY[]) => pts.slice(1).flatMap((b, k) => Array.from({ length: 8 }, (_, i): XY => [pts[k][0] + ((b[0] - pts[k][0]) * i) / 8, pts[k][1] + ((b[1] - pts[k][1]) * i) / 8]));
    expect(OFF).toBeLessThanOrEqual(0.05);
    expect(Math.max(...even(line).map((p) => near(p, cells)))).toBeLessThanOrEqual(OFF + 1e-9);
    expect(Math.max(...even(cells).map((p) => near(p, line)))).toBeLessThanOrEqual(OFF + 0.01);
    // and it turns only a little at each of its points
    const way = line.slice(1).map((b, k) => Math.atan2(b[1] - line[k][1], b[0] - line[k][0]));
    expect(Math.max(...way.slice(1).map((w, k) => Math.abs(Math.atan2(Math.sin(w - way[k]), Math.cos(w - way[k])))))).toBeLessThan(0.3);
  });
  it('begins under COCO, on the planner’s own line, wherever it leads and however far COCO has come', () => {
    // (V9 left out what the arm might hide, so it began beside COCO; now it begins where COCO stands, and COCO hides that end)
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => new Proxy({}, { get: (_, k) => (() => (k === 'measureText' ? { width: 10 } : { addColorStop() {} })), set: () => true }) }) });
    const day = new DayView(), camera = new THREE.PerspectiveCamera(), drawn = () => (day as unknown as { span: { value: THREE.Vector2 } }).span.value.x;
    for (const to of [[5, 0], [0, 5], [-5, 0]] as XY[]) {
      day.setPlan([[0, 0], to]);
      day.frame([0, 0], camera, 900); expect(drawn()).toBeCloseTo(0, 6);
      day.frame([to[0] * 0.3, to[1] * 0.3], camera, 900); expect(drawn()).toBeCloseTo(1.5, 1);
    }
    vi.unstubAllGlobals();
  });
  it('lies on the ramps it leads over', () => {
    const g = ground(WORLDS.proving.look), { foot, run, top, rise, middles } = RAMPS;
    expect(g.on(0, 0)).toEqual([0, 0]);
    expect(g.on(foot + run / 2, middles[1])[0]).toBeCloseTo(rise / 2, 9);
    expect(g.on(foot + run + top / 2, middles[1])).toEqual([rise, 0]);
    const f = new Flat(0.005, g);
    f.band([[foot - 1, middles[1]], [foot + 2 * run + top + 1, middles[1]]], 0.06, 0xffffff);
    const at = f.mesh(new THREE.MeshBasicMaterial()).geometry.attributes.position, off: number[] = [];
    for (let k = 0; k < at.count; k++) off.push(at.getZ(k) - Math.max(g.on(at.getX(k) - 1e-4, at.getY(k))[0], g.on(at.getX(k) + 1e-4, at.getY(k))[0]));
    expect(Math.min(...off)).toBeGreaterThan(0.004);
    expect(Math.max(...off)).toBeLessThan(0.006);
    expect(Math.max(...Array.from({ length: at.count }, (_, k) => at.getZ(k)))).toBeCloseTo(rise + 0.005, 6);
  });
});

group("V9 'day' world", () => {
  it("draws World Spec v1's own ramps", () => {
    const spec = JSON.parse(readFileSync(join(REPO, 'worlds', 'coco_arena_v1.json'), 'utf-8'));
    const r = spec.ramps as { angle_deg: number; centres_y: number[]; foot_x: number; platform_length: number; run: number; width: number };
    expect(RAMPS.foot).toBeCloseTo(r.foot_x + spec.world_to_map[0], 9);
    expect([RAMPS.run, RAMPS.top, RAMPS.width]).toEqual([r.run, r.platform_length, r.width]);
    expect(RAMPS.rise).toBeCloseTo(r.run * Math.tan((r.angle_deg * Math.PI) / 180), 9);
    expect(RAMPS.middles).toEqual(r.centres_y.map((y) => y + spec.world_to_map[1]));
    expect(rampParts(WORLDS.proving.look).length).toBe(12);
    expect(rampParts(WORLDS.depot.look)).toEqual([]);   // no other world has them
  });
  it('V10: a raised deck is painted along its edge, not all over', () => {
    const { parts } = WORLDS.depot.look, deck = parts.find((p) => p.mat === 'mezz')!, edge = parts.filter((p) => p.mat === 'hazard' && p.footprint === deck.id), area = (p: Part) => (p.max[0] - p.min[0]) * (p.max[1] - p.min[1]);
    expect(edge).toHaveLength(4);
    expect(edge.reduce((sum, p) => sum + area(p), 0) / area(deck)).toBeLessThan(0.06);
    // and all the way round
    for (const k of [0, 1]) { expect(Math.min(...edge.map((p) => p.min[k]))).toBe(deck.min[k]); expect(Math.max(...edge.map((p) => p.max[k]))).toBe(deck.max[k]); }
  });
  it('V10: where no lamp reaches, one still sees the floor and every edge', () => {
    // three.js's film (ACES) at the day's exposure, as the screen shows it: 0 to 255
    const seen = (hex: number, least: number) => {
      const c = new THREE.Color(hex), l = [0.9, 1, 1.16].map((x, i) => (x * least * c.toArray()[i] * 1.25) / 0.6), mul = (m: number[][], v: number[]) => m.map((r) => r.reduce((t, x, i) => t + x * v[i], 0));
      const film = mul([[0.59719, 0.35458, 0.04823], [0.076, 0.90834, 0.01566], [0.0284, 0.13383, 0.83777]], l).map((v) => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081));
      const out = new THREE.Color(...mul([[1.60475, -0.53108, -0.07367], [-0.10208, 1.10813, -0.00605], [-0.00327, -0.07276, 1.07602]], film).map((v) => Math.min(1, Math.max(0, v))) as [number, number, number]).convertLinearToSRGB();
      return 255 * (0.299 * out.r + 0.587 * out.g + 0.114 * out.b);
    };
    const floor = seen(FLOOR, LEAST.floor);
    expect(floor).toBeGreaterThan(18);
    // what stands on it differs from it by half as much again, also in the darkest corner
    for (const mat of ['upright', 'beam', 'railing', 'office', 'labpanel'] as const) expect(Math.abs(seen(DAY[mat].color, LEAST.hall) - floor) / floor, mat).toBeGreaterThan(0.2);
    expect(seen(0xffffff, LEAST.moves)).toBeGreaterThan(5 * floor);
  });
  it('is orange only where a real warehouse is: the beams of its racks, between blue posts', () => {
    const hsl = { h: 0, s: 0, l: 0 };
    const colours = [...Object.entries(DAY).map(([k, m]) => [k, m.color] as const), ['white', WHITE], ['yellow', YELLOW], ...['red', 'green', 'blue', 'yellow'].map((c) => [`bay ${c}`, bayColour(`${c}_bay`)] as const)] as [string, number][];
    const orange = colours.filter(([, hex]) => { new THREE.Color(hex).getHSL(hsl, THREE.SRGBColorSpace); return hsl.s > 0.6 && hsl.h * 360 > 12 && hsl.h * 360 < 42; });
    expect(orange.map(([name]) => name)).toEqual(['beam']);
    expect([DAY.beam.color, DAY.upright.color]).toEqual([0xff6a13, 0x1763e6]);
  });
});

group('V9 pictures that the page paints itself', () => {
  // one that lives on the graphics chip is blank after the chip was lost, and three.js then draws the world with black walls (tools/v9/lost_chip_check.mjs)
  it('those that become textures, or are painted once and drawn again and again, stay in ordinary memory', () => {
    const made = ['game/world/textures.ts', 'game/render/simview.ts', 'drive/Plan.tsx', 'fleet/FleetApp.tsx', 'lesson/Mapping.tsx', 'live/mapdraw.ts', 'design/search_race.ts'];
    const read = (f: string) => readFileSync(join(REPO, 'lab_web/src', f), 'utf-8');
    for (const f of made) expect(read(f), f).toContain("getContext('2d', { willReadFrequently: true })");
    for (const f of ['game/world/textures.ts', 'game/render/simview.ts', 'game/render/GameRenderer.ts', 'game/render/day_view.ts', 'game/render/senses.ts', 'game/world/day.ts', 'game/world/flat.ts', 'game/world/build3d.ts']) expect(read(f), f).not.toMatch(/getContext\('2d'\)/);
  });
});

group('V10 pictures, light and scenes (docs/v10/MEDIA.json)', () => {
  const list = join(REPO, 'docs/v10/MEDIA.json');
  it('names every shipped file, with its hash, its class and how it was made', () => {
    const media = JSON.parse(readFileSync(list, 'utf-8')) as { files: { path: string; shows: string; made_with: string; sources: string[]; evidence: string; licence: string; sha256: string }[] };
    const shipped = ['scene', 'light', 'learn', 'guide/codespace', 'research', 'social'].flatMap((d) => readdirSync(join(REPO, 'lab_web/public', d)).map((f) => `lab_web/public/${d}/${f}`)).sort();
    expect(media.files.map((f) => f.path).sort()).toEqual(shipped);
    for (const f of media.files) {
      expect(createHash('sha256').update(readFileSync(join(REPO, f.path))).digest('hex'), f.path).toBe(f.sha256);
      expect(['MODEL', 'STACK', 'SCREEN']).toContain(f.evidence);
      expect(f.licence).toBe('Apache-2.0');
      expect(f.shows.length).toBeGreaterThan(20);
      for (const s of [f.made_with, ...f.sources]) expect(existsSync(join(REPO, s)), `${f.path}: ${s}`).toBe(true);
    }
  });
  it('stays small enough for a phone', () => {
    const pub = join(REPO, 'lab_web/public'), size = (f: string) => statSync(join(pub, f)).size, of = (dir: string) => readdirSync(join(pub, dir));
    // the baked light of a world: at most 500 KB (Gautham, 2026-12-25)
    for (const w of ['depot', 'proving']) expect(of('light').filter((f) => f.startsWith(w + '.')).reduce((n, f) => n + size(`light/${f}`), 0), w).toBeLessThanOrEqual(500e3);
    // every picture is there as AVIF, which nearly every browser takes, and as WebP; the first one of a page in one step of a slow line
    for (const dir of ['scene', 'learn']) for (const f of of(dir).filter((f) => f.endsWith('.avif'))) { expect(of(dir), f).toContain(f.replace('.avif', '.webp')); expect(size(`${dir}/${f}`), f).toBeLessThan(/^(home|recorded|file|ros2|book|depot|proving|hall)/.test(f) ? 100e3 : dir === 'scene' ? 170e3 : 300e3); }
    for (const f of of('learn').filter((f) => f.endsWith('-s.avif'))) expect(size(`learn/${f}`), f).toBeLessThan(110e3);
    // and no page brings a picture that nothing shows: one address for each
    expect(of('scene').filter((f) => /\.(png|jpe?g|mp4|gif)$/.test(f))).toEqual([]);
  });
});
