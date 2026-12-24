// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { addSensorMount, cocoForBrowser, COCO_WHEEL_RADIUS, decodeShare, encodeShare, extendArm, formatXml, lineDiff, setWheelRadius } from '../src/urdf/edit';
import { checkUrdf } from '../src/urdf/model';

const RAW = readFileSync('tools/assets/coco_robo2.urdf', 'utf-8');
const COCO = cocoForBrowser(RAW);
const errs = (t: string) => checkUrdf(t).findings.filter((f) => f.level === 'error');

describe('layout, diff and share links', () => {
  it('formatXml gives one element per line and keeps the robot identical', () => {
    const f = formatXml(COCO);
    expect(f.split('\n').length).toBeGreaterThan(300);
    const a = checkUrdf(COCO).robot!, b = checkUrdf(f).robot!;
    expect(b.links.map((l) => l.name)).toEqual(a.links.map((l) => l.name));
    expect(b.joints.map((j) => [j.name, j.origin, j.axis])).toEqual(a.joints.map((j) => [j.name, j.origin, j.axis]));
    expect(formatXml(f)).toBe(f);           // stable
  });
  it('lineDiff shows exactly the changed lines', () => {
    const f = formatXml(COCO), g = formatXml(setWheelRadius(f, 0.07));
    const d = lineDiff(f, g).filter((x) => x.op !== ' ');
    expect(d.filter((x) => x.op === '+').length).toBe(d.filter((x) => x.op === '-').length);
    expect(d.some((x) => x.op === '+' && /radius="0\.07"/.test(x.text))).toBe(true);
    expect(lineDiff(f, f).every((x) => x.op === ' ')).toBe(true);
  });
  it('a share link round-trips COCO edited, and is short enough for a URL', () => {
    const t = setWheelRadius(formatXml(COCO), 0.08);
    const tok = encodeShare(t);
    expect(decodeShare(tok)).toBe(t);
    expect(tok.length).toBeLessThan(12_000);
    expect(tok).toMatch(/^1\.[A-Za-z0-9_-]+$/);
    expect(() => decodeShare('9.abc')).toThrow(/newer COCO Lab/);
  });
});

describe('guided edits on COCO: valid URDF, and the right numbers', () => {
  it('wheel radius: cylinders, meshes, inertia, and the base raised so the wheels touch the ground', () => {
    const t = setWheelRadius(COCO, 0.08);
    expect(errs(t)).toEqual([]);
    const r = checkUrdf(t).robot!;
    for (const w of ['wheel1', 'wheel2', 'wheel3', 'wheel4']) {
      const l = r.links.find((x) => x.name === w)!;
      expect(l.collisions[0].geometry).toMatchObject({ kind: 'cylinder', radius: 0.08 });
      expect((l.visuals[0].geometry as { scale: number[] }).scale[0]).toBeCloseTo(0.001 * 0.08 / COCO_WHEEL_RADIUS, 8)   // written to 6 significant figures;
      expect(l.inertial!.inertia.izz).toBeCloseTo(0.4 * 0.08 * 0.08 / 2, 6);
    }
    const bj = r.joints.find((j) => j.name === 'base_footprint_joint')!;
    expect(bj.origin.xyz[2]).toBeCloseTo(0.0135 + (0.08 - COCO_WHEEL_RADIUS), 9);
    expect(setWheelRadius(t, COCO_WHEEL_RADIUS)).not.toBe(COCO);   // numbers are rewritten, not restored byte for byte
    expect(checkUrdf(setWheelRadius(t, COCO_WHEEL_RADIUS)).robot!.joints.find((j) => j.name === 'base_footprint_joint')!.origin.xyz[2]).toBeCloseTo(0.0135, 9);
    expect(() => setWheelRadius(COCO, 0.5)).toThrow(/between/);
  });
  it('sensor mount: one new link with inertia on a fixed joint', () => {
    const t = addSensorMount(COCO);
    expect(errs(t)).toEqual([]);
    const r = checkUrdf(t).robot!;
    expect(r.links).toHaveLength(17);
    expect(r.joints.find((j) => j.name === 'sensor_mount_joint')).toMatchObject({ type: 'fixed', parent: 'base_link', child: 'sensor_mount' });
    expect(() => addSensorMount(t)).toThrow(/already exists/);
  });
  it('longer arm: the elbow moves out along the link and a cylinder fills the gap', () => {
    const t = extendArm(COCO, 0.05);
    expect(errs(t)).toEqual([]);
    const before = checkUrdf(COCO).robot!.joints.find((j) => j.name === 'm_link2_Revolute-7')!.origin.xyz;
    const after = checkUrdf(t).robot!.joints.find((j) => j.name === 'm_link2_Revolute-7')!.origin.xyz;
    expect(Math.hypot(...after) - Math.hypot(...before)).toBeCloseTo(0.05, 5)   // xyz written to 6 significant figures;
    expect(checkUrdf(t).robot!.links.find((l) => l.name === 'm_link2')!.visuals.at(-1)!.geometry).toMatchObject({ kind: 'cylinder', length: 0.05 });
  });
});
