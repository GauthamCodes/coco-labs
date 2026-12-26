// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * What Sensors draws is the scan and nothing else: every beam that came back, from the scanner to its hit, with the distance it measured, which is its colour.
 * (V9 drew the outlines of COCO's map on the floor as well, and this file held them to the map. V10 does not draw them any more.)
 */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { near, RED, BLUE } from '../src/design/turbo';
import { Senses } from '../src/game/render/senses';

const SHAPE = { min: -2.0944, max: 2.0944, samples: 480 }, STEP = (SHAPE.max - SHAPE.min) / (SHAPE.samples - 1), FAR = 12;
const read = (s: Senses) => {
  const [beams, dots] = s.group.children as [THREE.Mesh, THREE.Points], a = (o: THREE.Mesh | THREE.Points, name: string) => o.geometry.getAttribute(name) as THREE.BufferAttribute;
  return { beams: beams.geometry.drawRange.count / 3, dots: dots.geometry.drawRange.count, hit: (k: number) => new THREE.Vector3().fromBufferAttribute(a(dots, 'position'), k), range: (k: number) => a(dots, 'aRange').getX(k),
    /** a beam's slice: its two far corners, and what it measured */
    slice: (k: number) => ({ ends: [1, 2].map((c) => new THREE.Vector3().fromBufferAttribute(a(beams, 'position'), 3 * k + c)), measured: a(beams, 'aBeam').getX(3 * k + 1) }) };
};

describe('V10 Sensors: the scan as it was measured', () => {
  it('every beam that came back is drawn at the distance it measured, and one that met nothing is not', () => {
    const s = new Senses(), ranges = Array.from({ length: SHAPE.samples }, (_, i) => (i % 7 === 0 ? Infinity : i % 11 === 0 ? FAR : 0.5 + (i % 50) / 10)), at = [3, 4, 0.2], heading = 0.6;
    s.scan(ranges, SHAPE, at, heading, FAR);
    const shown = read(s), back = ranges.map((r, i) => [r, i] as const).filter(([r]) => r < FAR);
    expect([shown.beams, shown.dots]).toEqual([back.length, back.length]);
    back.forEach(([r, i], k) => {
      const a = heading + SHAPE.min + i * STEP, hit = shown.hit(k), { ends, measured } = shown.slice(k);
      expect(hit.x).toBeCloseTo(3 + r * Math.cos(a), 4); expect(hit.y).toBeCloseTo(4 + r * Math.sin(a), 4); expect(hit.z).toBeCloseTo(0.2, 5);
      expect(shown.range(k)).toBeCloseTo(r, 4); expect(measured).toBeCloseTo(r, 4);
      // the beam lies in the middle of its slice, which ends where the hit is
      const middle = ends[0].clone().add(ends[1]).multiplyScalar(0.5);
      expect(middle.distanceTo(hit)).toBeLessThan(1e-3 * r + 1e-3);
    });
  });
  it('a new scan replaces the one before, whole', () => {
    const s = new Senses();
    s.scan(new Array(SHAPE.samples).fill(2), SHAPE, [0, 0, 0.2], 0, FAR); expect(read(s).dots).toBe(480);
    s.scan(new Array(SHAPE.samples).fill(Infinity), SHAPE, [0, 0, 0.2], 0, FAR); expect([read(s).dots, read(s).beams]).toEqual([0, 0]);
  });
  it('near is red and far is blue, one metre and less at one end, five and more at the other', () => {
    expect([near(0.3), near(1)]).toEqual([RED, RED]); expect([near(5), near(11)].map((v) => +v.toFixed(6))).toEqual([BLUE, BLUE]);
    for (let r = 1; r < 4.85; r += 0.1) expect(near(r + 0.1)).toBeLessThan(near(r));
  });
});
