// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1: Build says what is wrong with a robot's file, and its ready-made changes change what is seen and what is simulated alike. What counts as a
 * mistake was taken from ROS's own reader and Gazebo's (docs/v8.0.1/data/urdf_readers.txt); inertias are checked against bodies made of point masses.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { cocoForBrowser, extendArm, formatXml, setWheelRadius, WHEEL_LIMITS } from '../src/urdf/edit';
import { bodiesOf, checkUrdf, inertiaValid, principalAxes, type Finding, type Robot } from '../src/urdf/model';
import { noShape, told } from '../src/urdf/words';

const COCO = formatXml(cocoForBrowser(readFileSync('tools/assets/coco_robo2.urdf', 'utf-8')));
const INERTIA = '<inertia ixx="0.001" iyy="0.001" izz="0.001" ixy="0" ixz="0" iyz="0"/>', BOX = '<box size="0.1 0.1 0.1"/>';
/** A robot of two links; one line each, so that a finding's line says which part it means. */
const robot = (o: { a?: string; j?: string; end?: string; name?: string } = {}) => ['<?xml version="1.0"?>', `<robot${o.name ?? ' name="t"'}>`,
  '<link name="a">', '<inertial>', '<mass value="1"/>', INERTIA, '</inertial>', o.a ?? `<visual><geometry>${BOX}</geometry></visual>`, '</link>',
  `<link name="b"><inertial><mass value="1"/>${INERTIA}</inertial></link>`, '<joint name="j" type="revolute"><parent link="a"/><child link="b"/><axis xyz="0 0 1"/><limit lower="-1" upper="1" effort="1" velocity="1"/>', o.j ?? '', '</joint>', o.end ?? '', '</robot>'].join('\n');
const found = (text: string, level: Finding['level']) => checkUrdf(text).findings.filter((f) => f.level === level);

describe('numbers that are no numbers', () => {
  const bad = ['xyz="0 0"', 'xyz="a b c"', 'xyz=""', 'xyz="0x10 0 0"', 'xyz="0,1 0 0"', 'xyz="1e999 0 0"', 'rpy="0 0 0 0"', 'rpy="0 zero 0"'];
  it.each(['visual', 'collision'])('a %s whose <origin> is broken is an error with its line', (tag) => {
    for (const attr of bad) {
      const f = found(robot({ a: `<${tag}>\n<origin ${attr}/>\n<geometry>${BOX}</geometry></${tag}>` }), 'error');
      expect(f, attr).toHaveLength(1);
      expect(f[0]).toMatchObject({ line: 9, where: 'a' });
      expect(f[0].message).toMatch(new RegExp(`link "a" ${tag}: <origin> .*three numbers`));
    }
  });
  it('an <inertial> whose <origin> is broken', () => {
    const f = found(robot().replace('<mass value="1"/>', '<origin xyz="0 0"/><mass value="1"/>'), 'error');
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ line: 5, where: 'a' });
  });
  it('a mesh whose scale is not three numbers', () => {
    for (const scale of ['0.001', 'a b c', '1 1', '']) {
      const f = found(robot({ a: `<visual><geometry>\n<mesh filename="a.stl" scale="${scale}"/></geometry></visual>` }), 'error');
      expect(f, scale).toHaveLength(1);
      expect(f[0].line).toBe(9);
      expect(f[0].message).toMatch(/scale.*three numbers/);
    }
    expect(found(robot({ a: '<visual><geometry><mesh filename="a.stl" scale="0.001 0.001 -0.001"/></geometry></visual>' }), 'error')).toEqual([]);   // a mirrored part is common
  });
  it('an inertia that lacks a value, or has a word for one', () => {
    for (const [was, is] of [[' ixy="0"', ''], ['ixy="0"', 'ixy="x"'], ['ixx="0.001"', 'ixx="0,1"']]) {
      const f = found(robot().replace(was, is), 'error');
      expect(f, is).toHaveLength(1);
      expect(f[0].line).toBe(6);
    }
  });
  it('a joint’s dynamics, mimic and safety controller', () => {
    for (const x of ['<dynamics damping="x"/>', '<dynamics friction=""/>', '<mimic joint="k" multiplier="two"/>', '<mimic multiplier="2"/>', '<safety_controller soft_lower_limit="-1"/>', '<safety_controller k_velocity="fast"/>'])
      expect(found(robot({ j: x }), 'error').map((f) => f.line), x).toEqual([12]);
    expect(found(robot({ j: '<dynamics damping="0.1" friction="0"/><mimic joint="k" multiplier="-1" offset="0.2"/><safety_controller k_velocity="10"/>' }), 'error')).toEqual([]);
  });
  it('a shape that is missing, and a colour that is none', () => {
    expect(found(robot({ a: '<visual/>' }), 'error').map((f) => f.line)).toEqual([8]);
    expect(found(robot({ a: `<visual><geometry>${BOX}</geometry><material name="m">\n<color rgba="red"/></material></visual>` }), 'error').map((f) => f.line)).toEqual([9]);
    for (const rgba of ['1 0 0', '255 0 0 1']) expect(found(robot({ a: `<visual><geometry>${BOX}</geometry><material name="m">\n<color rgba="${rgba}"/></material></visual>` }), 'warning').map((f) => f.line), rgba).toEqual([9]);
  });
});

describe('names that lead nowhere', () => {
  it('a joint that follows one that is not there', () => {
    const f = found(robot({ j: '<mimic joint="nobody"/>' }), 'warning');
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ line: 12, where: 'j' });
    expect(f[0].message).toMatch(/"nobody"/);
  });
  it('a material that is never defined; one defined at the end, or in another part, is fine', () => {
    const uses = `<visual><geometry>${BOX}</geometry>\n<material name="red"/></visual>`, red = '<material name="red"><color rgba="1 0 0 1"/></material>';
    const f = found(robot({ a: uses }), 'warning');
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ line: 9 });
    expect(f[0].message).toMatch(/material "red"/);
    expect(found(robot({ a: uses, end: red }), 'warning')).toEqual([]);
    expect(found(robot({ a: uses + `<visual><geometry>${BOX}</geometry>${red}</visual>` }), 'warning')).toEqual([]);
  });
  it('a robot without a name: ROS and Gazebo refuse the file, and it is still drawn', () => { expect(found(robot({ name: '' }), 'error').map((f) => [f.line, /name/.test(f.message), f.physics])).toEqual([[2, true, true]]); });
  it('COCO itself has no finding', () => { expect(checkUrdf(COCO).findings).toEqual([]); });
});

// -- inertia -----------------------------------------------------------------------------------------------------------------------------------------
type I6 = { ixx: number; ixy: number; ixz: number; iyy: number; iyz: number; izz: number };
/** The inertia of point masses about their common centre: the definition itself. */
function ofPoints(p: number[][]): I6 {
  const m = p.reduce((s, q) => s + q[3], 0), c = [0, 1, 2].map((k) => p.reduce((s, q) => s + q[3] * q[k], 0) / m), I = { ixx: 0, ixy: 0, ixz: 0, iyy: 0, iyz: 0, izz: 0 };
  for (const q of p) { const [x, y, z] = [0, 1, 2].map((k) => q[k] - c[k]), w = q[3]; I.ixx += w * (y * y + z * z); I.iyy += w * (x * x + z * z); I.izz += w * (x * x + y * y); I.ixy -= w * x * y; I.ixz -= w * x * z; I.iyz -= w * y * z; }
  return I;
}
/** A tensor with the principal moments a, b, c, turned by three angles. */
function turned(a: number, b: number, c: number, [u, v, w]: number[]): I6 {
  const [cu, su, cv, sv, cw, sw] = [Math.cos(u), Math.sin(u), Math.cos(v), Math.sin(v), Math.cos(w), Math.sin(w)];
  const R = [[cv * cw, su * sv * cw - cu * sw, cu * sv * cw + su * sw], [cv * sw, su * sv * sw + cu * cw, cu * sv * sw - su * cw], [-sv, su * cv, cu * cv]];
  const at = (i: number, j: number) => a * R[i][0] * R[j][0] + b * R[i][1] * R[j][1] + c * R[i][2] * R[j][2];
  return { ixx: at(0, 0), ixy: at(0, 1), ixz: at(0, 2), iyy: at(1, 1), iyz: at(1, 2), izz: at(2, 2) };
}
let seed = 801;
const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };

describe('inertias a real body can have', () => {
  it('the one that passed: its principal moments are 1, 1 and 3', () => { expect(inertiaValid({ ixx: 1, iyy: 2, izz: 2, ixy: 0, ixz: 0, iyz: 1 })).toBe(false); });
  it('2,000 bodies made of point masses are all possible, flat ones too', () => {
    for (let k = 0; k < 2000; k++) {
      const flat = k % 4 === 0, size = 10 ** (4 * rnd() - 3), p = Array.from({ length: 5 }, () => [size * rnd(), size * rnd(), flat ? 0 : size * rnd(), rnd() + 0.01]);
      expect(inertiaValid(ofPoints(p)), JSON.stringify(p)).toBe(true);
    }
  });
  it('2,000 tensors with a moment larger than the other two together, turned any way, are not', () => {
    for (let k = 0; k < 2000; k++) {
      const size = 10 ** (8 * rnd() - 6), a = size * (0.1 + rnd()), b = size * (0.1 + rnd()), over = 10 ** (-6 * rnd()), angles = [6.3 * rnd(), 6.3 * rnd(), 6.3 * rnd()];
      expect(inertiaValid(turned(a, b, (a + b) * (1 + over), angles)), `${a} ${b} ${over}`).toBe(false);
      expect(inertiaValid(turned(a, b, Math.max(a, b) + Math.min(a, b) * (1 - over), angles))).toBe(true);
      expect(inertiaValid(turned(a, b, -size * over, angles))).toBe(false);
    }
  });
});

// -- the ready-made changes --------------------------------------------------------------------------------------------------------------------------
/** The wheel that is seen: every corner of its mesh, placed in the link's frame as the file says. */
function seen(r: Robot, link: string) {
  const v = r.links.find((l) => l.name === link)!.visuals[0], g = v.geometry as { filename: string; scale: number[] }, b = readFileSync(`../gazebo_models/meshes/${g.filename.split('/').pop()}`);
  const n = b.readUInt32LE(80), [rr, pp, yy] = v.origin.rpy, [cr, sr, cp, sp, cy, sy] = [Math.cos(rr), Math.sin(rr), Math.cos(pp), Math.sin(pp), Math.cos(yy), Math.sin(yy)];
  const R = [[cy * cp, cy * sp * sr - sy * cr, cy * sp * cr + sy * sr], [sy * cp, sy * sp * sr + cy * cr, sy * sp * cr - cy * sr], [-sp, cp * sr, cp * cr]];
  let radius = 0, lo = Infinity, hi = -Infinity, cx = [Infinity, -Infinity], cyy = [Infinity, -Infinity];
  for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) {
    const at = 84 + t * 50 + 12 + k * 12, p = [0, 1, 2].map((d) => b.readFloatLE(at + 4 * d) * g.scale[d]), q = R.map((row, d) => row[0] * p[0] + row[1] * p[1] + row[2] * p[2] + v.origin.xyz[d]);
    radius = Math.max(radius, Math.hypot(q[0], q[1])); lo = Math.min(lo, q[2]); hi = Math.max(hi, q[2]); cx = [Math.min(cx[0], q[0]), Math.max(cx[1], q[0])]; cyy = [Math.min(cyy[0], q[1]), Math.max(cyy[1], q[1])];
  }
  return { radius, width: hi - lo, middle: (hi + lo) / 2, off: Math.hypot((cx[0] + cx[1]) / 2, (cyy[0] + cyy[1]) / 2) };
}
const collider = (r: Robot, link: string) => { const c = r.links.find((l) => l.name === link)!.collisions[0], g = c.geometry as { radius: number; length: number }; return { radius: g.radius, width: g.length, middle: c.origin.xyz[2] }; };
const WHEELS = ['wheel1', 'wheel2', 'wheel3', 'wheel4'];
const read = (text: string) => { const c = checkUrdf(text); expect(c.findings).toEqual([]); return c.robot!; };

describe('bigger wheels', () => {
  it('the wheel that is seen and the wheel that is simulated stay the same wheel', () => {
    const was = read(COCO);
    for (const r of [WHEEL_LIMITS[0], 0.0585, 0.07, 0.075, WHEEL_LIMITS[1]]) {
      const now = read(setWheelRadius(COCO, r));
      for (const w of WHEELS) {
        const s0 = seen(was, w), s = seen(now, w), c = collider(now, w);
        expect(c).toEqual({ radius: r, width: 0.04, middle: collider(was, w).middle });
        expect(s.radius).toBeCloseTo((s0.radius * r) / 0.0585, 5);
        expect(s.width).toBeCloseTo(s0.width, 6);          // not one bit wider
        expect(s.middle).toBeCloseTo(s0.middle, 6);
        expect(s.off).toBeCloseTo((s0.off * r) / 0.0585, 5);   // still round its axle
        expect(Math.abs(s.radius - c.radius)).toBeLessThan(0.002);
      }
    }
  });
  it('no size lets two wheels touch each other, or the body touch the floor', () => {
    const r = read(COCO), x = WHEELS.map((w) => r.joints.find((j) => j.child === w)!.origin.xyz[0]);
    expect(Math.abs(x[0] - x[1])).toBeCloseTo(0.18, 9);
    expect(2 * WHEEL_LIMITS[1]).toBeLessThanOrEqual(0.18 - 0.005);
    // the body's lowest point is 4.5 cm under the axles (chassis_collision: y is up there)
    const box = r.links.find((l) => l.name === 'chassis_link')!.collisions[0], low = box.origin.xyz[1] - (box.geometry as { size: number[] }).size[1] / 2, axle = r.joints.find((j) => j.child === 'wheel1')!.origin.xyz[1];
    expect(axle - low).toBeCloseTo(0.045, 9);
    expect(WHEEL_LIMITS[0]).toBeGreaterThan(axle - low);
    for (const bad of [0.12, 0.09, 0.0851, 0.04, 0, NaN]) expect(() => setWheelRadius(COCO, bad)).toThrow(/between/);
  });
});

describe('a longer arm', () => {
  const LINK = 'm_link2';
  /** a body's inertia about the link's own origin: what adds up when bodies are put together */
  const about = (i: { mass: number; origin: { xyz: number[] }; inertia: I6 }) => {
    const [x, y, z] = i.origin.xyz, m = i.mass, I = i.inertia;
    return [m, m * x, m * y, m * z, I.ixx + m * (y * y + z * z), I.iyy + m * (x * x + z * z), I.izz + m * (x * x + y * y), I.ixy - m * x * y, I.ixz - m * x * z, I.iyz - m * y * z];
  };
  it.each([1, 2])('pressed %i time(s): the piece can be touched, weighs something, and the link’s mass, centre and inertia include it', (times) => {
    let text = COCO; for (let k = 0; k < times; k++) text = extendArm(text, 0.05);
    const was = read(COCO).links.find((l) => l.name === LINK)!, now = read(text).links.find((l) => l.name === LINK)!, added = now.visuals.slice(1);
    expect(added).toHaveLength(times);
    expect(now.collisions.slice(was.collisions.length).map((c) => [c.geometry, c.origin])).toEqual(added.map((v) => [v.geometry, v.origin]));   // what is seen is what is touched
    const names = [...text.matchAll(/<(visual|collision) name="([^"]+)"/g)].map((m) => m[0]);
    expect(new Set(names).size).toBe(names.length);
    // the pieces as 40,000 points each, summed up by the definition
    const points: number[][] = [], each = (now.inertial!.mass - was.inertial!.mass) / times;
    for (const v of added) {
      const g = v.geometry as { radius: number; length: number }, p = v.origin.rpy[1], N = 20;
      expect(each / (Math.PI * g.radius ** 2 * g.length)).toBeGreaterThan(800); expect(each / (Math.PI * g.radius ** 2 * g.length)).toBeLessThan(1400);   // the plastic a printed arm is made of, kg per m³
      for (let a = 0; a < 40; a++) for (let b = 0; b < 25; b++) for (let c = 0; c < 2 * N; c++) {
        const r = g.radius * Math.sqrt((b + 0.5) / 25), t = (2 * Math.PI * a) / 40, z = g.length * ((c + 0.5) / (2 * N) - 0.5), [x, y] = [r * Math.cos(t), r * Math.sin(t)];
        points.push([x * Math.cos(p) + z * Math.sin(p) + v.origin.xyz[0], y + v.origin.xyz[1], -x * Math.sin(p) + z * Math.cos(p) + v.origin.xyz[2], each / 40000]);
      }
    }
    const sum = about(was.inertial!), I = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (const [x, y, z, m] of points) [m, m * x, m * y, m * z, m * (y * y + z * z), m * (x * x + z * z), m * (x * x + y * y), -m * x * y, -m * x * z, -m * y * z].forEach((v, k) => { I[k] += v; });
    about(now.inertial!).forEach((v, k) => expect(Math.abs(v - sum[k] - I[k]), `sum ${k}`).toBeLessThan(2e-3 * Math.abs(I[k]) + 2e-9));
    expect(inertiaValid(now.inertial!.inertia)).toBe(true);
  });
  it('each press moves the elbow 5 cm further out along the arm', () => {
    const at = (t: string) => read(t).joints.find((j) => j.name === 'm_link2_Revolute-7')!.origin.xyz, once = extendArm(COCO, 0.05), twice = extendArm(once, 0.05), d = (a: number[], b: number[]) => Math.hypot(...a.map((v, k) => v - b[k]));
    expect(d(at(once), at(COCO))).toBeCloseTo(0.05, 6); expect(d(at(twice), at(COCO))).toBeCloseTo(0.1, 6);
  });

  it('a joint that follows another beyond its own limits is said: ROS moves it all the same, a simulator may not', () => {
    const link = (n: string) => `<link name="${n}"><inertial><mass value="1"/>${INERTIA}</inertial></link>`, file = (own: string, mimic: string) => `<robot name="r">${link('a')}${link('b')}${link('c')}
<joint name="left" type="revolute"><parent link="a"/><child link="b"/><axis xyz="0 -1 0"/><limit lower="0" upper="0.725" effort="1" velocity="1"/></joint>
<joint name="right" type="${own ? 'revolute' : 'continuous'}"><parent link="a"/><child link="c"/><axis xyz="0 1 0"/>${own}
<mimic joint="left" ${mimic}/></joint></robot>`;
    const said = (own: string, mimic: string) => checkUrdf(file(own, mimic)).findings.filter((f) => /follows/.test(f.message));
    // the Robotiq 85's right finger as its makers wrote it
    const own = '<limit lower="0" upper="0.8757" effort="1" velocity="1"/>';
    expect(said(own, 'multiplier="-1"')).toEqual([{ level: 'warning', line: 4, where: 'right', message: 'joint "right" follows "left" and would turn from -0.725 to 0, beyond its own limits of 0 to 0.8757: ROS shows it there, a simulator may stop it' }]);
    expect(said(own, 'multiplier="1"')).toEqual([]);
    expect(said(own, 'multiplier="-1" offset="0.8"')).toEqual([]);
    expect(said('', 'multiplier="-1"')).toEqual([]);
  });

  it('shapes in a kind of file that is not read are named, instead of "not here"', () => {
    const mesh = (f: string) => `<robot name="r"><link name="a"><visual><geometry><mesh filename="${f}"/></geometry></visual><collision><geometry><sphere radius="0.1"/></geometry></collision></link></robot>`;
    const says = (f: string) => noShape(checkUrdf(mesh(f)).robot!);
    expect(says('package://iiwa/link_0.gltf')).toBe('Its shapes are .gltf files, and this page reads .stl, .dae and .obj. These are its simpler collision shapes.');
    expect(says('package://iiwa/link_0.stl')).toBe('The files with its shape are not here. These are its simpler collision shapes.');
    expect(noShape(checkUrdf(mesh('a.stl').replace(/<collision>.*<\/collision>/, '')).robot!)).toBe('The files with its shape are not here, so there is nothing to draw.');
  });

  it('other wheels: how much farther COCO then drives, if its controller is not told (measured in Gazebo)', () => {
    expect(told(0.0585)).toBe('');
    const drove = JSON.parse(readFileSync('../docs/v8.0.1/data/gazebo_edits.json', 'utf-8')) as { name: string; drove_m: number }[], far = (n: string) => drove.find((d) => d.name === n)!.drove_m / drove.find((d) => d.name === 'original')!.drove_m;
    for (const [n, r] of [['wheels_85mm', 0.085], ['wheels_50mm', 0.05]] as const) expect(Number(/COCO drives ([\d.]+) times/.exec(told(r))![1])).toBeCloseTo(far(n), 1);
  });
});

describe('masses: parts that are fixed to each other are one body, as Gazebo has it', () => {
  const cases = JSON.parse(readFileSync('../docs/v8.0.1/data/urdf_lumps.json', 'utf-8')) as { case: string; urdf: string; taken: boolean; links: string[] }[];
  it.each(cases.map((c) => [c.case, c] as const))('%s: refused only if Gazebo refuses it, and what it leaves out is said', (_, c) => {
    const { robot: r, findings } = checkUrdf(c.urdf), fixed = new Set(r!.joints.filter((j) => j.type === 'fixed').map((j) => j.child));
    expect(findings.some((f) => f.level === 'error')).toBe(!c.taken);
    if (!c.taken) return;
    // parts that are gone although nothing holds them: Gazebo left them out
    const gone = r!.links.map((l) => l.name).filter((n) => n !== 'world' && !c.links.includes(n) && !fixed.has(n) && !r!.joints.some((j) => j.type === 'fixed' && j.parent === n && c.links.includes(j.child)));
    const said = findings.filter((f) => /Gazebo leaves it out/.test(f.message)), hangs = said.map((f) => Number(/and the (\d+|part)/.exec(f.message)?.[1].replace('part', '1') ?? 0));
    expect(said.length + hangs.reduce((a, b) => a + b, 0)).toBe(gone.length);
  });

  it('the sum of a piece is that of its parts’ point masses', () => {
    const of = (m: number, I: number[], o: string) => `<inertial><origin ${o}/><mass value="${m}"/><inertia ixx="${I[0]}" iyy="${I[1]}" izz="${I[2]}" ixy="${I[3]}" ixz="${I[4]}" iyz="${I[5]}"/></inertial>`;
    const text = `<robot name="r"><link name="a">${of(2, [0.2, 0.3, 0.4, 0.01, 0.02, -0.03], 'xyz="0.1 0 0.2" rpy="0.3 -0.2 0.5"')}</link><link name="b">${of(0.7, [0.05, 0.06, 0.07, 0, 0.01, 0], 'xyz="0 0.3 0" rpy="1 0 -1"')}</link><link name="c">${of(1.3, [0.1, 0.12, 0.15, 0.02, 0, 0.01], 'xyz="0.2 0.1 -0.1"')}</link>`
      + '<joint name="j" type="fixed"><origin xyz="0.4 -0.1 0.2" rpy="0.7 0.4 -1.1"/><parent link="a"/><child link="b"/></joint><joint name="k" type="fixed"><origin xyz="0 0.2 0.5" rpy="-0.5 1.2 0.3"/><parent link="b"/><child link="c"/></joint></robot>';
    const r = checkUrdf(text).robot!, [body] = bodiesOf(r.links, r.joints), points: number[][] = [];
    // each part as six weights on its principal axes, carried through the joints one after another with a turn about each axis
    const spin = ([x, y, z]: number[], [ro, pi, ya]: number[]) => { [y, z] = [y * Math.cos(ro) - z * Math.sin(ro), y * Math.sin(ro) + z * Math.cos(ro)]; [x, z] = [x * Math.cos(pi) + z * Math.sin(pi), -x * Math.sin(pi) + z * Math.cos(pi)]; return [x * Math.cos(ya) - y * Math.sin(ya), x * Math.sin(ya) + y * Math.cos(ya), z]; };
    for (const l of r.links) {
      const { mass, inertia, origin } = l.inertial!, { moments, axes } = principalAxes(inertia), half = moments.reduce((n, v) => n + v, 0) / 2;
      moments.forEach((I, k) => { const d = Math.sqrt((half - I) * 3 / mass); for (const side of [-d, d]) {
        let p = spin(axes[k].map((v) => v * side), origin.rpy).map((v, i) => v + origin.xyz[i]);
        for (let j = r.joints.find((x) => x.child === l.name); j; j = r.joints.find((x) => x.child === j!.parent)) p = spin(p, j.origin.rpy).map((v, i) => v + j!.origin.xyz[i]);
        points.push([...p, mass / 6]);
      } });
    }
    const M = points.reduce((n, p) => n + p[3], 0), c = [0, 1, 2].map((k) => points.reduce((n, p) => n + p[k] * p[3], 0) / M), sum = (f: (x: number, y: number, z: number) => number) => points.reduce((n, p) => n + p[3] * f(p[0] - c[0], p[1] - c[1], p[2] - c[2]), 0);
    expect(body.mass).toBeCloseTo(4, 12);
    expect([body.inertia.ixx, body.inertia.iyy, body.inertia.izz, body.inertia.ixy, body.inertia.ixz, body.inertia.iyz].map((v) => +v.toFixed(9)))
      .toEqual([sum((_, y, z) => y * y + z * z), sum((x, _, z) => x * x + z * z), sum((x, y) => x * x + y * y), -sum((x, y) => x * y), -sum((x, _, z) => x * z), -sum((_, y, z) => y * z)].map((v) => +v.toFixed(9)));
  });
});
