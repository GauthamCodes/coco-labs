// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1, the third look at Build: what three reviewers found in the repairs of the second (docs/v8.0.1/STUDENTS.md). What ROS's reader and Gazebo's do with
 * each file was asked of both (docs/v8.0.1/data/urdf_odd.txt, from "a fixed joint follows one that turns" on).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { cocoForBrowser, extendArm, formatXml, setWheelRadius, standsOn, wheelsAre } from '../src/urdf/edit';
import { checkUrdf } from '../src/urdf/model';
import { ForGazebo } from '../src/urdf/Paper';
import { forDrawing } from '../src/urdf/sanitize';
import { kid, kids, parseXml, type XmlNode } from '../src/urdf/xml';
import { bot, drawn, found, IN, of, one } from './bot';

const LIMIT = '<limit lower="-1" upper="1" effort="1" velocity="1"/>', TURNS = `<axis xyz="0 0 1"/>${LIMIT}`;
const BOX = (after = '') => `<visual><geometry><box size="0.3 0.3 0.3"/></geometry>${after}</visual>`, red = '<material name="r"><color rgba="1 0 0 1"/></material>', green = red.replace('1 0 0 1', '0 1 0 1'), blue = red.replace('1 0 0 1', '0 0 1 1');
/** a third part c on a joint f */
const third = (type: string, inside: string, c = IN, on = 'a') => `<link name="c">${c}</link>\n<joint name="f" type="${type}"><parent link="${on}"/><child link="c"/>${inside}</joint>\n`;
const follow = (whom: string) => `<mimic joint="${whom}"/>`, gazebo = (file: string) => { const c = checkUrdf(file); return renderToStaticMarkup(h(ForGazebo, { robot: c.robot, text: file, found: c.findings, missing: [], coco: false, onLine: () => {} })).replace(/<!-- -->|<[^>]+>/g, ''); };
const picture = (text: string) => parseXml(forDrawing(text, checkUrdf(text).robot!)), part = (root: XmlNode, name: string) => kids(root, 'link').find((l) => l.attrs.name === name)!;

describe('a joint that follows another', () => {
  const kept = '<gazebo reference="f"><preserveFixedJoint>true</preserveFixedJoint></gazebo>\n';
  it.each([['one that turns', 'j', ''], ['itself', 'f', ''], ['nobody', 'k', ''], ['nobody, and is kept', 'k', kept], ['itself, and is kept', 'f', kept]])('and is fixed itself: nobody asks it, and nobody refuses the robot (%s)', (_, whom, more) => {
    const file = bot({ more: third('fixed', follow(whom)) + more });
    expect(found(file).filter((f) => /refuses/.test(f.message) || f.level === 'error')).toEqual([]);
    expect(gazebo(file)).toMatch(/Download the copy/);
    expect(forDrawing(file, checkUrdf(file).robot!)).not.toContain('joint="f"');
  });
  it('two that follow each other stop a program of ROS, and no simulator', () => {
    const file = bot({ limit: LIMIT + follow('f'), more: third('revolute', TURNS + follow('j')) });
    one(file, 'warning', 7, /"j" and "f" follow each other, so nothing moves them.*joint_state_publisher stops/);
    expect(gazebo(file)).toMatch(/Download the copy/);
    expect(forDrawing(file, checkUrdf(file).robot!)).not.toContain('mimic');
  });
  it('one of a part without mass: Gazebo has left that joint out, and refuses the robot', () => {
    for (const none of ['', IN.replace('mass value="1"', 'mass value="0"')]) {
      const file = bot({ limit: LIMIT + follow('f'), more: third('revolute', TURNS, none) }), f = of(file).filter(([level]) => level === 'error');
      expect(f).toEqual([['error', 7, expect.stringMatching(/^joint "j" follows "f", which moves "c", a part without mass\. Gazebo leaves both out, finds no "f" any more and refuses the robot/)]]);
      expect(drawn(file)).toBe(true); expect(gazebo(file)).toMatch(/Gazebo refuses this robot as it is: see line 7/);
    }
  });
  it('one that hangs on a part without mass, too', () => {
    const file = bot({ limit: LIMIT + follow('g'), more: `${third('revolute', TURNS, '')}<link name="d">${IN}</link>\n<joint name="g" type="revolute"><parent link="c"/><child link="d"/>${TURNS}</joint>\n` });
    expect(of(file).filter(([level]) => level === 'error')).toEqual([['error', 7, expect.stringMatching(/^joint "j" follows "g", which hangs on "c", a part without mass\. Gazebo leaves both out/)]]);
  });
  it('and is left out itself: nobody is refused', () => {
    for (const whom of ['j', 'k']) expect(found(bot({ more: third('revolute', TURNS + follow(whom), '') })).filter((f) => f.level === 'error' || /refuses/.test(f.message))).toEqual([]);
  });
});

describe('what stands in a joint', () => {
  it.each([['<axis xyz="0\t0 1"/>'], ['<axis/>']])('that is fixed: nobody reads its axis, %s', (axis) => { expect(of(bot({ more: third('fixed', axis) }))).toEqual([]); });
  it.each([[LIMIT.replace('upper="1"', 'upper="1 "'), 'upper'], ['<mimic joint="j" offset="1 "/>', 'offset'], ['<dynamics damping="1 "/>', 'damping']])('but the rest of it is read: %s', (inside, key) => {
    expect(of(bot({ more: third('fixed', inside) })).filter(([level]) => level === 'error')).toEqual([['error', 9, expect.stringMatching(new RegExp(`ROS refuses this file, because in ${key} a space`))]]);
  });
  it.each([['<safety_controller soft_lower_limit="1 " k_velocity="1"/>', /because in soft_lower_limit a space stands after the number/], ['<calibration rising="0 "/>', /because in rising a space stands after the number/], ['<calibration rising="up"/>', /<calibration> rising must be a number/]])('%s', (inside, says) => { one(bot({ limit: LIMIT + inside }), 'error', 7, says); });
  it('right ones of both are no fault', () => { expect(of(bot({ limit: `${LIMIT}<safety_controller k_velocity="1" soft_upper_limit="0.5"/><calibration rising="0" falling="0.1"/>` }))).toEqual([]); });
});

describe('one name with two colours', () => {
  const colours = (file: string) => { const root = picture(file), top = new Map(kids(root, 'material').map((m) => [m.attrs.name, kid(m, 'color')?.attrs.rgba])); return ['b', 'c'].map((l) => top.get(kid(kid(part(root, l), 'visual')!, 'material')!.attrs.name)); };
  it('in two parts: ROS and Gazebo give both the first, so the picture does, and it is said', () => {
    const file = bot({ b: IN + BOX(red), more: third('fixed', '', IN + BOX(green)) });
    expect(colours(file)).toEqual(['1 0 0 1', '1 0 0 1']);
    one(file, 'warning', 8, /^material "r" has a colour of its own here and another one on line 4\. ROS and Gazebo take that one everywhere/);
  });
  it('one of them at the top, wherever that stands: that one', () => {
    const file = bot({ b: IN + BOX(red), more: `${third('fixed', '', IN + BOX('<material name="r"/>'))}${blue}\n` });
    expect(colours(file)).toEqual(['0 0 1 1', '0 0 1 1']);
    one(file, 'warning', 4, /another one on line 10/);
  });
  it('the same colour twice is no fault, and a name that is empty is none', () => {
    expect(of(bot({ b: IN + BOX(red) + BOX(red.replace('1 0 0 1', '1.0 0 0  1')) }))).toEqual([]);
    expect(of(bot({ b: IN + BOX(red.replace('"r"', '""')) + BOX(green.replace('"r"', '""')) }))).toEqual([]);
  });
});

describe('the picture of a large file', () => {
  it('is worked out in one go, however many numbers have to be set right', () => {
    const n = 4000, file = `<robot name="large">\n<link name="p0">${IN}</link>\n${Array.from({ length: n }, (_, i) => `<link name="p${i + 1}">${IN}<visual><origin xyz="1 2 3 " rpy="0 0  0"/><geometry><box size="1 1 1"/></geometry></visual></link>\n<joint name="j${i + 1}" type="fixed"><origin xyz="0 0  1 "/><parent link="p${i}"/><child link="p${i + 1}"/></joint>\n`).join('')}</robot>\n`;
    const robot = checkUrdf('<robot name="r"><link name="a"/></robot>').robot!, time = (text: string) => { const t = performance.now(); const out = forDrawing(text, robot); return [performance.now() - t, out] as const; };
    time(file); const [plain] = time(file.replace(/ "/g, '"').replace(/ {2}/g, ' ')), [slow, out] = time(file);
    expect(out).toContain('xyz="1 2 3" rpy="0 0 0"'); expect(out).not.toMatch(/\d "|\d {2}\d/);
    expect(slow).toBeLessThan(6 * plain + 100);   // it took 35 times as long
  });
  it('keeps every piece in its place when cuts lie side by side, and one inside another', () => {
    const file = bot({ head: '', b: `${IN}<visual><Origin xyz="9 9 9 "/><origin xyz=" 1 0 0"/><origin xyz="5 5  5"/><geometry><box size="1  1 1"/><sphere radius="2"/></geometry><material name="r"><color rgba="1 0 0 1"/><texture filename="x.png"/></material></visual>`, more: '<gazebo><a xyz="1  1 1"/></gazebo>\n<my:note my:x="1"/>\n' }), out = parseXml(forDrawing(file, checkUrdf(file).robot!)), v = kid(part(out, 'b'), 'visual')!;
    expect(v.children.map((c) => c.tag)).toEqual(['origin', 'geometry', 'material']); expect(kid(v, 'origin')!.attrs.xyz).toBe('1 0 0'); expect(kid(v, 'geometry')!.children.map((c) => [c.tag, c.attrs.size])).toEqual([['box', '1 1 1']]);
    expect(out.children.map((c) => c.tag)).toEqual(['material', 'link', 'link', 'joint']);
  });
});

describe('COCO after more changes by hand', () => {
  const COCO = formatXml(cocoForBrowser(readFileSync(join(process.cwd(), 'tools/assets/coco_robo2.urdf'), 'utf8'))), WHEELS = ['wheel1', 'wheel2', 'wheel3', 'wheel4'];
  /** the lowest point of a wheel's cylinder over the floor point, from a ring of points on both its ends: three.js's matrices, no formula of ours */
  const lowest = (file: string) => WHEELS.map((w) => {
    const r = checkUrdf(file).robot!, l = r.links.find((x) => x.name === w)!, hit = l.collisions.find((c) => c.geometry?.kind === 'cylinder')!, g = hit.geometry as { radius: number; length: number };
    const m = (o: { xyz: number[]; rpy: number[] }) => new Matrix4().compose(new Vector3(...(o.xyz as [number, number, number])), new Quaternion().setFromEuler(new Euler(o.rpy[0], o.rpy[1], o.rpy[2], 'ZYX')), new Vector3(1, 1, 1));
    const at = m(hit.origin); for (let j = r.joints.find((x) => x.child === w); j; j = r.joints.find((x) => x.child === j!.parent)) at.premultiply(m(j.origin));
    return Math.min(...[-1, 1].flatMap((s) => Array.from({ length: 3600 }, (_, k) => new Vector3(g.radius * Math.cos((k * Math.PI) / 1800), g.radius * Math.sin((k * Math.PI) / 1800), (s * g.length) / 2).applyMatrix4(at).z)));
  });
  const within = (file: string, link: string, from: RegExp | string, to: string) => { const at = file.indexOf(`<link name="${link}"`), end = file.indexOf('</link>', at), l = file.slice(at, end), now = l.replace(from, to); expect(now).not.toBe(l); return file.slice(0, at) + now + file.slice(end); };
  const all = (r: number, file: string) => checkUrdf(file).robot!.links.filter((l) => WHEELS.includes(l.name)).every((l) => [...l.collisions, ...l.visuals].every((s) => s.geometry?.kind !== 'cylinder' || s.geometry.radius === r));
  const before = /<collision/, BIG = .075;
  it.each([
    ['a wheel that is seen as a cylinder', within(COCO, 'wheel1', /<mesh [^>]*>/, '<cylinder radius="0.0585" length="0.04"/>')],
    ['a small box before the cylinder that touches the floor', within(COCO, 'wheel2', before, '<collision><geometry><box size="0.01 0.01 0.01"/></geometry></collision>\n<collision')],
    ['no <origin> in the joint that holds the floor point', COCO.replace(/(<joint name="base_footprint_joint"[^>]*>\s*)<origin [^>]*>/, '$1')],
  ])('%s: bigger wheels are bigger, and on the floor', (_, file) => {
    expect(file).not.toBe(COCO);
    const now = setWheelRadius(file, BIG);
    expect(all(BIG, now)).toBe(true);
    for (const b of lowest(now)) expect(b).toBeCloseTo(0, 5);
    expect([standsOn(now), wheelsAre(now, BIG), wheelsAre(now, .06)]).toEqual([true, true, false]);
  });
  it.each([
    ['the body is tilted', COCO.replace(/(<joint name="base_footprint_joint"[^>]*>\s*<origin [^>]*rpy=")[^"]*"/, '$10 0.2 0"')],
    ['a wheel’s cylinder is off its axle', within(COCO, 'wheel3', /(<collision[\s\S]*?<origin [^>]*xyz=")[^"]*"/, '$10.02 0.02 0"')],
    ['a wheel’s cylinder is turned', within(COCO, 'wheel3', /(<collision[\s\S]*?<origin [^>]*rpy=")[^"]*"/, '$10.3 0.3 0"')],
  ])('%s: the lowest wheel touches the floor, and the page does not say that all do', (_, file) => {
    expect(file).not.toBe(COCO);
    const now = setWheelRadius(file, BIG), b = lowest(now);
    expect(Math.min(...b)).toBeCloseTo(0, 5); expect(Math.max(...b)).toBeGreaterThan(1e-3); expect(standsOn(now)).toBe(false);
  });
  it('what is said about wheels that do not all stand is true for every reason', () => { expect(readFileSync(join(process.cwd(), 'src/urdf/UrdfStudio.tsx'), 'utf8')).toContain('They do not all stand on the floor, because they are not all at one height.'); });
  it('a longer arm never writes a number that is none', () => {
    const light = within(COCO, 'm_link2', /<mass value="[^"]*"/, '<mass value="0"'), now = extendArm(light, .05);
    expect(now).not.toMatch(/NaN|Infinity/); expect(checkUrdf(now).findings.filter((f) => f.level === 'error' && !f.physics)).toEqual([]);
    expect(checkUrdf(now).robot!.links.find((l) => l.name === 'm_link2')!.collisions.length).toBe(checkUrdf(COCO).robot!.links.find((l) => l.name === 'm_link2')!.collisions.length + 1);
    const nowhere = COCO.replace(/(<joint name="m_link2_Revolute-7"[^>]*>\s*<origin [^>]*xyz=")[^"]*"/, '$10 0 0"'); expect(nowhere).not.toBe(COCO);
    expect(() => extendArm(nowhere, .05)).toThrow(/stands in the middle of m_link2.*no direction/);
  });
});
