// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1, the second look at Build: five reviewers read the change, and an engineer without history used the repaired page (docs/v8.0.1/STUDENTS.md). What ROS's
 * reader and Gazebo's do with each of these was asked of both (docs/v8.0.1/data/urdf_odd.txt).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { bodyOf, cocoForBrowser, extendArm, formatXml, setWheelRadius, standsOn } from '../src/urdf/edit';
import { checkUrdf, principalMoments } from '../src/urdf/model';
import { ForGazebo } from '../src/urdf/Paper';
import { Parts } from '../src/urdf/Parts';
import { forDrawing, sanitizeForGazebo } from '../src/urdf/sanitize';
import { resolveIn } from '../src/urdf/upload';
import { noShape } from '../src/urdf/words';
import { kid, kids, parseXml, type XmlNode } from '../src/urdf/xml';
import { bot, drawn, found, IN, of, one } from './bot';

const BOX = (before = '', after = '', tag = 'visual') => `<${tag}>${before}<geometry><box size="0.3 0.3 0.3"/></geometry>${after}</${tag}>`;
const picture = (text: string) => parseXml(forDrawing(text, checkUrdf(text).robot!)), part = (root: XmlNode, name: string) => kids(root, 'link').find((l) => l.attrs.name === name)!;
const text = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el).replace(/<!-- -->|<[^>]+>/g, '').replaceAll('&quot;', '"').replaceAll('&#x27;', "'").replaceAll('&lt;', '<').replaceAll('&gt;', '>');
const gazebo = (file: string) => { const c = checkUrdf(file); return text(h(ForGazebo, { robot: c.robot, text: file, found: c.findings, missing: [], coco: false, onLine: () => {} })); };

describe('what a number that ROS cannot read costs', () => {
  it.each([['visual', BOX('<origin xyz="0.1\t0 0"/>'), 'a tab'], ['visual', BOX().replace('0.3 0.3 0.3', '0.3\n0.3 0.3'), 'a line break'], ['collision', BOX('<origin rpy="0 0 0\t"/>', '', 'collision'), 'a tab']])('in a %s: that shape, not the robot', (tag, shape, sign) => {
    const file = bot({ b: `${IN}${shape}${BOX()}` });
    one(file, 'warning', 4, new RegExp(`^link "b": ROS and Gazebo leave out this ${tag}, because in \\w+ ${sign} stands`));
    expect(drawn(file)).toBe(true);
    expect(kids(part(picture(file), 'b'), tag)).toHaveLength(tag === 'visual' ? 1 : 0);   // the picture shows what they show
  });
  it('in the mass: the mass, and then Gazebo leaves out the part that moves', () => {
    const f = of(bot({ b: IN.replace('value="1"', 'value="1 "') }));
    expect(f).toEqual([['warning', 4, expect.stringMatching(/leaves it out/)], ['warning', 4, expect.stringMatching(/^link "b": ROS and Gazebo leave out its mass and inertia, because in value a space stands/)]]);
  });
  it('in a joint: the whole robot', () => { one(bot({ axis: '<axis xyz="0\t0 1"/>' }), 'error', 7, /ROS refuses this file, because in xyz a tab/); });
});

describe('names', () => {
  it('two materials of one name at the top', () => {
    const file = bot({ more: '<material name="r"><color rgba="1 0 0 1"/></material>\n<material name="r"><color rgba="0 1 0 1"/></material>\n' });
    one(file, 'error', 9, /^material "r" is defined twice \(first on line 8\): ROS and Gazebo refuse the file/);
    expect(drawn(file)).toBe(true);
    const two = (c: string) => BOX('', `<material name="r"><color rgba="${c}"/></material>`);
    one(bot({ b: IN + two('1 0 0 1') + two('0 1 0 1') }), 'warning', 4, /^material "r" has a colour of its own here/);   // in two parts it is no mistake, but one colour is lost
  });
  it('a joint with the name of a part', () => {
    const file = bot().replace('joint name="j"', 'joint name="b"');
    one(file, 'error', 5, /^joint "b" has the same name as a part\. ROS takes it, Gazebo refuses the robot/);
    expect(drawn(file)).toBe(true);
  });
  it.each([['a::b', /"::"/], ['__b__', /__/], ['world', /world/]])('a moved part that is called %s', (name, says) => {
    const file = bot().replace('link name="b"', `link name="${name}"`).replace('child link="b"', `child link="${name}"`);
    one(file, 'error', 4, says); expect(found(file)[0].message).toMatch(/Gazebo refuses the robot/);
    expect(drawn(file)).toBe(true);
  });
  it('the first part may be called world', () => { expect(of(bot({ a: '' }).replaceAll('"a"', '"world"'))).toEqual([]); });
});

describe('a robot on a world', () => {
  const file = (a: string, more = '') => `<robot name="r">\n<link name="world"/>\n<link name="a">${a}</link>\n<link name="b">${IN}</link>\n<joint name="f" type="fixed"><parent link="world"/><child link="a"/></joint>\n<joint name="j" type="revolute"><parent link="a"/><child link="b"/><axis xyz="0 0 1"/><limit lower="-1" upper="1" effort="1" velocity="1"/></joint>\n${more}</robot>\n`;
  it('its base needs a mass like any other', () => {
    expect(of(file(IN))).toEqual([]);
    one(file(BOX()), 'error', 3, /^link "a" has no mass, and neither has anything fixed to it: Gazebo needs a base that weighs something, and refuses the robot/);
  });
  it('a robot of which nothing is left is refused as well', () => {
    const alone = (type: string) => `<robot name="r">\n<link name="world"/>\n<link name="a"/>\n<joint name="f" type="${type}"><parent link="world"/><child link="a"/><limit lower="-1" upper="1" effort="1" velocity="1"/></joint>\n</robot>\n`;
    for (const type of ['fixed', 'revolute']) one(alone(type), 'error', 3, /^link "a" has no mass.*refuses the robot/);
  });
  it('what is fixed to that base may have it', () => { expect(found(file('', `<link name="c">${IN}</link><joint name="g" type="fixed"><parent link="a"/><child link="c"/></joint>\n`)).filter((f) => f.level === 'error')).toEqual([]); });
});

describe('axes and limits', () => {
  it('an <axis> without numbers', () => {
    const f = bot({ axis: '<axis/>' });
    one(f, 'error', 7, /^joint "j": <axis> has no xyz\. ROS takes 1 0 0, Gazebo refuses the robot/);
    expect(drawn(f)).toBe(true);
    expect(kid(kid(picture(f), 'joint')!, 'axis')).toBeNull();
    expect(of(bot({ axis: '' }))).toEqual([]);
  });
  it('a space before the first number, and two between: read by ROS, and by the picture', () => {
    const f = bot({ axis: '<axis xyz=" 0 0  1"/>', b: `${IN}${BOX('', '<material name="r"><color rgba="1  0 0  1"/></material>')}` });
    expect(of(f)).toEqual([]);
    const p = picture(f);
    expect(kid(kid(p, 'joint')!, 'axis')!.attrs.xyz).toBe('0 0 1');
    expect(kid(kid(kid(part(p, 'b'), 'visual')!, 'material')!, 'color')!.attrs.rgba).toBe('1 0 0 1');
  });
  it('an effort below zero is no mistake: Gazebo takes it for no limit', () => { one(bot({ limit: '<limit lower="-1" upper="1" effort="-1" velocity="1"/>' }), 'warning', 7, /effort -1 is below zero.*Gazebo.*no limit/); });
  it('a speed below zero is told too', () => { one(bot({ limit: '<limit lower="-1" upper="1" effort="1" velocity="-1"/>' }), 'warning', 7, /velocity -1 is below zero/); });
  it('limits that are not written stop a program of ROS', () => {
    one(bot({ limit: '<limit effort="1" velocity="1"/>' }), 'warning', 7, /lower and upper are both 0, as they are when they are not written, so it never moves.*joint_state_publisher stops/);
    one(bot({ limit: '<limit upper="1" effort="1" velocity="1"/>' }), 'warning', 7, /lower is not written.*counts as 0.*joint_state_publisher stops/);
  });
  it('a mass that was changed alone: ten times too easy to turn is let pass, a hundred times is said', () => {
    const wheel = (m: number) => bot({ b: `<inertial><mass value="${m}"/><inertia ixx="3.95e-04" ixy="0" ixz="0" iyy="3.95e-04" iyz="0" izz="6.85e-04"/></inertial><collision><geometry><cylinder radius="0.0585" length="0.04"/></geometry></collision>` });
    for (const m of [.4, 4]) expect(of(wheel(m)).filter(([, , says]) => /inertia/.test(says))).toEqual([]);
    expect(of(wheel(9))).toContainEqual(['warning', 4, expect.stringMatching(/its inertia, 0\.000685, is far too small for 9 kg in this shape\. A solid one would have about 0\.015\..*Was only the mass changed/)]);
  });
  it('a joint that follows one that follows another goes only as far as that one is taken', () => {
    const lim = (r: number) => `<limit lower="${-r}" upper="${r}" effort="1" velocity="1"/>`;
    const chain = (last: number) => bot({ more: `<link name="c">${IN}</link><link name="d">${IN}</link>\n<joint name="m1" type="revolute"><parent link="a"/><child link="c"/><axis xyz="0 0 1"/>${lim(6)}<mimic joint="j" multiplier="-1"/></joint>\n<joint name="m2" type="revolute"><parent link="a"/><child link="d"/><axis xyz="0 0 1"/>${lim(last)}<mimic joint="m1" multiplier="-2"/></joint>\n` });
    expect(of(chain(6))).toEqual([]);
    one(chain(1), 'warning', 10, /"m2" follows "m1" and would turn from -2 to 2, beyond its own limits of -1 to 1/);
  });
});

describe('colours', () => {
  it('a colour without a name costs the shape', () => {
    const file = bot({ b: `${IN}${BOX('', '<material><color rgba="1 0 0 1"/></material>')}` });
    one(file, 'warning', 4, /^link "b": ROS and Gazebo leave out this visual, because its <material> has no name/);
    expect(kids(part(picture(file), 'b'), 'visual')).toHaveLength(0);
  });
  it('tabs in a colour cost the colour', () => {
    const file = bot({ b: `${IN}${BOX('', '<material name="r"><color rgba="1\t0\t0\t1"/></material>')}` });
    one(file, 'warning', 4, /^material "r": ROS and Gazebo do not read its colour, because in rgba a tab stands/);
    expect(kid(kid(kid(part(picture(file), 'b'), 'visual')!, 'material')!, 'color')).toBeNull();
  });
});

describe('a prefix that nobody declared', () => {
  it.each([['at the top', { more: '<my:note a="1"/>\n' }, 8], ['in a part', { b: `${IN}<my:note/>` }, 4]])('%s: said once, and left out of the picture', (_, o, line) => {
    const file = bot(o);
    one(file, 'warning', line, /my:.*xmlns:my.*ROS and Gazebo let it pass.*stop there/);
    expect(forDrawing(file, checkUrdf(file).robot!)).not.toContain('my:');
  });
  it('one that is declared is left out of the picture without a word', () => {
    const file = bot({ more: '<my:note/>\n' }).replace('<robot ', '<robot xmlns:my="http://x" ').replace('<link name="b">', '<link my:tag="1" name="b">');
    expect(of(file)).toEqual([]); expect(forDrawing(file, checkUrdf(file).robot!)).not.toMatch(/<my:|my:tag/);
  });
});

describe('sensors', () => {
  const S = (name = 's') => `<sensor name="${name}" type="gpu_lidar"/>`, on = (ref: string, name = 's') => `<gazebo reference="${ref}">${S(name)}</gazebo>\n`, fixed = `<link name="c">${IN}</link><joint name="f" type="fixed"><parent link="a"/><child link="c"/></joint>\n`;
  it('one that stands where Gazebo does not look is lost', () => {
    one(bot({ b: IN + S() }), 'warning', 4, /<sensor name="s"> stands in link "b"\. Gazebo reads a sensor only inside <gazebo reference="…">/);
    one(bot({ more: `${S()}\n` }), 'warning', 8, /<sensor name="s"> stands by itself\..*only inside <gazebo reference="…">/);
    expect(of(bot({ more: '<ros2_control name="r" type="sensor"><hardware/><sensor name="ft"><state_interface name="force.x"/></sensor></ros2_control>\n' }))).toEqual([]);   // that is ros2_control's own
    one(bot({ more: fixed + on('f') }), 'warning', 9, /<sensor name="s">.*"f" is a fixed joint.*lost/);
    for (const ref of ['b', 'j']) expect(of(bot({ more: on(ref) }))).toEqual([]);
  });
  it('two of one name on one piece: Gazebo refuses the robot, and takes the copy without them', () => {
    const twice = bot({ more: on('b') + on('b') });
    one(twice, 'error', 9, /^two sensors are called "s" on "b": Gazebo refuses the robot/);
    one(bot({ more: fixed + on('a') + on('c') }), 'error', 10, /two sensors are called "s" on "a" and "c", which are one piece/);
    expect(of(bot({ more: on('a') + on('b') }))).toEqual([]);
    expect(gazebo(twice)).toMatch(/Download the copy/);
  });
});

describe('a copy for Gazebo', () => {
  it('is not offered for a robot that Gazebo refuses', () => {
    const file = bot().replace('joint name="j"', 'joint name="b"');
    expect(gazebo(file)).not.toMatch(/Download the copy/); expect(gazebo(file)).toMatch(/Gazebo refuses this robot as it is: see line 5/);
    expect(gazebo(bot({ axis: '' }).replace('type="revolute"', 'type="wrong"'))).toMatch(/First correct what is wrong in the file/);
  });
  it('leaves out a <mimic> of a joint that is not there, and says so', () => {
    const c = sanitizeForGazebo(bot({ limit: '<limit lower="-1" upper="1" effort="1" velocity="1"/><mimic joint="k"/>' }), new Set());
    expect(c.text).not.toContain('<mimic'); expect(c.removed).toEqual([{ what: '<mimic joint="k">', line: 7, why: 'there is no joint of that name' }]);
    expect(gazebo(bot({ limit: '<limit lower="-1" upper="1" effort="1" velocity="1"/><mimic joint="k"/>' }))).toMatch(/Download the copy/);
  });
  it.each(['preserveFixedJoint', 'disableFixedJointLumping'])('keeps <%s>: without it a joint that another follows is gone', (tag) => {
    const more = `<link name="c">${IN}</link><joint name="f" type="fixed"><parent link="a"/><child link="c"/></joint><gazebo reference="f"><${tag}>true</${tag}></gazebo>\n`;
    expect(sanitizeForGazebo(bot({ more }), new Set()).text).toContain(`<${tag}>true</${tag}>`);
  });
});

describe('words', () => {
  it('a robot without shapes is not told that files are missing', () => {
    const r = (b: string) => checkUrdf(bot({ b })).robot!;
    expect(noShape(r(IN))).toBe('This robot’s file gives no shapes, so there is nothing to draw.');
    expect(noShape(r(IN + BOX('', '', 'collision')))).toBe('This robot’s file gives no <visual>, so RViz and Gazebo show nothing. These are its simpler collision shapes.');
  });
  it('a shape called model:// is found in the .zip like one called package://, and what RViz does is said', () => {
    expect(resolveIn(new Map([['p/meshes/m.stl', new Uint8Array(1)]]), 'p/urdf/r.urdf', 'model://p/meshes/m.stl')).toBe('p/meshes/m.stl');
    one(bot({ b: `${IN}${BOX().replace('<box size="0.3 0.3 0.3"/>', '<mesh filename="model://p/meshes/m.stl"/>')}` }), 'warning', 4, /"model:\/\/p\/meshes\/m\.stl": Gazebo finds a file by such a name, RViz does not\. package:\/\/ works in both/);
  });
  it('a part with a mass and no shape is a body, not a point', () => {
    const says = (b: string) => { const robot = checkUrdf(bot({ b })).robot!; return text(h(Parts, { robot, coco: false, values: {}, open: 'b', still: { current: false }, onOpen: () => {}, onJoint: () => {}, onLine: () => {}, edits: null })); };
    expect(says('')).toContain('A point without a body: a place to measure from.');
    expect(says(IN)).toContain('It has a mass and no shape'); expect(says(IN)).not.toContain('without a body');
  });
  it('the three moments that are shown break the rule that is quoted beside them', () => {
    const file = bot({ b: '<inertial><mass value="1"/><inertia ixx="0.1" iyy="0.1" izz="0.2000001" ixy="0" ixz="0" iyz="0"/></inertial>' });
    one(file, 'error', 4, /principal moments are/);
    const [a, b, c] = /are ([\d.e-]+), ([\d.e-]+) and ([\d.e-]+);/.exec(found(file)[0].message)!.slice(1).map(Number);
    expect(a + b).toBeLessThan(c);
  });
});

/** COCO's file, changed by hand first: what the ready-made changes make of it. */
describe('COCO after a change by hand', () => {
  const COCO = formatXml(cocoForBrowser(readFileSync(join(process.cwd(), 'tools/assets/coco_robo2.urdf'), 'utf8'))), WHEELS = ['wheel1', 'wheel2', 'wheel3', 'wheel4'];
  /** where a wheel's middle stands over the floor point: the file's joints one after the other, with three.js's matrices */
  const facts = (file: string) => {
    const r = checkUrdf(file).robot!;
    return WHEELS.map((w) => {
      const at = new Matrix4();
      for (let j = r.joints.find((x) => x.child === w); j; j = r.joints.find((x) => x.child === j!.parent)) at.premultiply(new Matrix4().compose(new Vector3(...j.origin.xyz), new Quaternion().setFromEuler(new Euler(...j.origin.rpy, 'ZYX')), new Vector3(1, 1, 1)));
      const z = new Vector3().setFromMatrixPosition(at).z, l = r.links.find((x) => x.name === w)!, hit = l.collisions[0].geometry!, seen = l.visuals[0].geometry!;
      if (hit.kind !== 'cylinder' || seen.kind !== 'mesh') throw new Error('not COCO');
      return { bottom: z - hit.radius, radius: hit.radius, drawn: 58.5 * Math.max(...seen.scale), wide: seen.scale[1], beside: l.visuals[0].origin.xyz[1] / Math.max(...seen.scale), izz: principalMoments(l.inertial!.inertia)[2], mass: l.inertial!.mass };
    });
  };
  const by = (of: string, to: string, only = WHEELS) => only.reduce((t, w) => { const at = t.indexOf(`<link name="${w}"`), i = t.indexOf(of, at); return t.slice(0, i) + to + t.slice(i + of.length); }, COCO);
  it('its own file stands on the floor', () => { for (const f of facts(COCO)) expect([f.bottom, f.drawn]).toEqual([expect.closeTo(0, 6), expect.closeTo(.0585, 6)]); expect(standsOn(COCO)).toBe(true); });
  it.each([['all four smaller', by('radius="0.0585"', 'radius="0.03"')], ['one larger', by('radius="0.0585"', 'radius="0.09"', ['wheel1'])], ['another one larger', by('radius="0.0585"', 'radius="0.07"', ['wheel3'])],
    ['only the shape that is seen', by('scale="0.001 0.001 0.001"', 'scale="0.002 0.002 0.002"')], ['the body higher', COCO.replace('0 0 0.0135', '0 0 0.05')]])('%s, then bigger wheels: all four are what the page says, and stand on the floor', (_, file) => {
    expect(file).not.toBe(COCO);
    for (const r of [.075, .0585]) {
      const now = setWheelRadius(file, r);
      for (const f of facts(now)) {
        expect([f.radius, f.drawn, f.bottom]).toEqual([r, expect.closeTo(r, 5), expect.closeTo(0, 6)]);
        expect([f.beside, f.wide]).toEqual([expect.closeTo(8.1173, 2), .001]);   // the shape's middle is on the axle, and it is no wider than what is simulated
        expect(f.izz).toBeCloseTo((f.mass * r * r) / 2, 6);
      }
      expect(standsOn(now)).toBe(true);
    }
  });
  it('a wheel whose joint was moved by hand: the lowest one stands, and the page does not say that all do', () => {
    const joint = checkUrdf(COCO).robot!.joints.find((j) => j.child === 'wheel1')!, y = joint.origin.xyz[1], lines = COCO.split('\n'), i = lines.findIndex((l, k) => k >= joint.line - 1 && l.includes('<origin'));
    lines[i] = lines[i].replace(/xyz="(\S+) \S+ (\S+)"/, `xyz="$1 ${y + .02} $2"`);   // (the body is turned on its side: up is its y)
    const now = setWheelRadius(lines.join('\n'), .075), b = facts(now).map((f) => f.bottom);
    expect(Math.min(...b)).toBeCloseTo(0, 6); expect(Math.max(...b)).toBeCloseTo(.02, 6); expect(standsOn(now)).toBe(false);
  });
  it('the piece in a longer arm weighs what the page says, whatever the arm weighs', () => {
    expect(bodyOf(extendArm(COCO, .05), 'm_link2') - bodyOf(COCO, 'm_link2')).toBeCloseTo(.026, 3);
    const m = checkUrdf(COCO).robot!.links.find((l) => l.name === 'm_link2')!.inertial!.mass, heavy = COCO.replace(`<mass value="${m}"`, '<mass value="1"');
    expect(heavy).not.toBe(COCO); expect(bodyOf(extendArm(heavy, .05), 'm_link2') - 1).toBeCloseTo(1 / 3, 2);
  });
});
