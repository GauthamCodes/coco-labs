// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1, a fifth look at Build. What it calls a mistake follows ROS's own reader and Gazebo's (docs/v8.0.1/data/urdf_readers.txt): a zero moment of
 * inertia and a part made of points on one line are fine for both, a robot without a name is refused by both, a negative box and limits the wrong way
 * round are read by both, and an axis of zeros is refused by Gazebo alone. The command for Gazebo names the copy by its whole path. A longer arm stays
 * right after the elbow was moved by hand, and a share link is never inflated past its limit.
 */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { deflateSync } from 'three/examples/jsm/libs/fflate.module.js';
import { describe, expect, it } from 'vitest';
import { cocoForBrowser, decodeShare, encodeShare, extendArm, formatXml, SHARE_MAX_INFLATED, ShareError } from '../src/urdf/edit';
import { bodiesOf, checkUrdf, inertiaValid, turned } from '../src/urdf/model';
import { ForGazebo } from '../src/urdf/Paper';
import { Parts } from '../src/urdf/Parts';
import { bot, drawn, IN, of, one } from './bot';

const COCO = formatXml(cocoForBrowser(readFileSync('tools/assets/coco_robo2.urdf', 'utf-8')));
const text = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el).replace(/<!-- -->|<[^>]+>/g, '').replaceAll('&quot;', '"').replaceAll('&#x27;', "'").replaceAll('&gt;', '>');
const gazebo = (file: string) => text(h(ForGazebo, { robot: checkUrdf(file).robot, text: file, found: checkUrdf(file).findings, missing: [], coco: false, onLine: () => {} }));
const I = (ixx: number, iyy: number, izz: number) => ({ ixx, iyy, izz, ixy: 0, ixz: 0, iyz: 0 });

describe('B1: an inertia as Gazebo judges it (gz-math MassMatrix3::IsValid)', () => {
  it('a moment of zero, and a moment as large as the other two together, are possible', () => {
    expect(inertiaValid(I(0, 1, 1))).toBe(true);
    expect(inertiaValid(I(0, 0, 0))).toBe(true);
    expect(inertiaValid(I(1, 1, 2))).toBe(true);
    expect(inertiaValid(I(1, 1, 2 + 1e-13))).toBe(true);
  });
  it('a moment below zero, or one larger than the other two, is not', () => {
    expect(inertiaValid(I(-1e-6, 1, 1))).toBe(false);
    expect(inertiaValid(I(1, 1, 2.0002))).toBe(false);
    expect(inertiaValid(I(1, 1, 2 + 1e-9))).toBe(false);
  });
  it('a thin rod with ixx 0 is drawn and is no simulator problem; its zero moment is a warning', () => {
    const rod = bot({ b: '<inertial><mass value="1"/><inertia ixx="0" iyy="0.0833" izz="0.0833" ixy="0" ixz="0" iyz="0"/></inertial><visual><geometry><box size="1 0.01 0.01"/></geometry></visual>' });
    one(rod, 'warning', 4, /^link "b": one of its principal moments is zero.*ROS and Gazebo take it/);
  });
  it('two parts that weigh something at a point each, fixed together, make one body of points on a line: Gazebo takes it', () => {
    const Z = (m: string) => `<inertial><mass value="${m}"/><inertia ixx="0" ixy="0" ixz="0" iyy="0" iyz="0" izz="0"/></inertial>`;
    const t = `<?xml version="1.0"?>\n<robot name="r">\n<link name="base">${Z('1')}<visual><geometry><box size="0.3 0.2 0.1"/></geometry></visual></link>\n<link name="cam">${Z('0.1')}<visual><geometry><box size="0.02 0.05 0.02"/></geometry></visual></link>\n<joint name="cj" type="fixed"><origin xyz="0.15 0 0.05"/><parent link="base"/><child link="cam"/></joint>\n</robot>\n`;
    const f = checkUrdf(t).findings;
    expect(f.filter((x) => x.level === 'error')).toEqual([]);
    expect(f.map((x) => [x.level, x.line, x.message])).toEqual([['warning', 3, expect.stringMatching(/^link "base" and what is fixed to it have a principal moment of zero together/)]]);
  });
  it('an impossible inertia says that each moment must be at least zero', () => {
    const f = of(bot({ b: '<inertial><mass value="1"/><inertia ixx="1" iyy="0.1" izz="0.1" ixy="0" ixz="0" iyz="0"/></inertial>' }));
    expect(f).toEqual([['error', 4, expect.stringMatching(/impossible for a real body.*each must be at least zero, and at most the other two together/)]]);
  });
  it('COCO itself still has no finding', () => { expect(checkUrdf(COCO).findings).toEqual([]); });
});

describe('B2: a robot without a name', () => {
  const nameless = bot().replace('<robot name="bot">', '<robot>');
  it('is refused by ROS and by Gazebo, and is still drawn', () => {
    expect(nameless).not.toBe(bot());
    const f = checkUrdf(nameless).findings;
    expect(f).toEqual([{ level: 'error', line: 2, message: expect.stringMatching(/^the robot has no name\. ROS and Gazebo refuse a file without one/), physics: true }]);
    expect(drawn(nameless)).toBe(true);
  });
  it('the sheet for Gazebo says that Gazebo refuses it, and offers no copy', () => {
    const said = gazebo(nameless);
    expect(said).toMatch(/Gazebo refuses this robot as it is: see line 2\./);
    expect(said).not.toMatch(/Download the copy|ros_gz_sim/);
  });
});

describe('B3: what ROS and Gazebo read stays in sight', () => {
  it('a box with a negative side is a warning, and the robot is drawn; a box without numbers is still an error', () => {
    one(bot({ b: `${IN}<visual><geometry><box size="-0.1 0.1 0.1"/></geometry></visual>` }), 'warning', 4, /<box size="-0\.1 0\.1 0\.1"> has a side that is not above zero/);
    one(bot({ b: `${IN}<visual><geometry><box size="0 0.1 0.1"/></geometry></visual>` }), 'warning', 4, /not above zero/);
    one(bot({ b: `${IN}<visual><geometry><box size="a 0.1 0.1"/></geometry></visual>` }), 'error', 4, /three positive numbers/);
  });
  it('a cylinder or a ball whose size is not above zero is a warning; one without a radius is still an error', () => {
    one(bot({ b: `${IN}<visual><geometry><cylinder radius="-0.1" length="0.2"/></geometry></visual>` }), 'warning', 4, /<cylinder> has a radius or length that is not above zero/);
    one(bot({ b: `${IN}<visual><geometry><sphere radius="0"/></geometry></visual>` }), 'warning', 4, /<sphere> has a radius that is not above zero/);
    expect(of(bot({ b: `${IN}<visual><geometry><cylinder length="0.2"/></geometry></visual>` })).map(([level]) => level)).toEqual(['error']);
  });
  it('a revolute joint whose lower limit is above its upper one is read by both: Gazebo swaps the two, and so does the slider', () => {
    const t = bot({ limit: '<limit lower="1" upper="-1" effort="1" velocity="1"/>' });
    one(t, 'warning', 7, /^joint "j": lower limit 1 is above upper limit -1\. ROS takes the file, and Gazebo swaps the two/);
    expect(drawn(t)).toBe(true);
    const robot = checkUrdf(t).robot!, html = renderToStaticMarkup(h(Parts, { robot, coco: false, values: { j: 0 }, open: 'b', still: { current: true }, onOpen: () => {}, onJoint: () => {}, onLine: () => {}, edits: null }));
    const ranges = [...html.matchAll(/<input type="range" min="([^"]+)" max="([^"]+)"/g)].map((m) => [Number(m[1]), Number(m[2])]);
    expect(ranges.length).toBeGreaterThan(0);
    for (const r of ranges) expect(r).toEqual([-1, 1]);
  });
  it('a prismatic joint the wrong way round is a warning too', () => {
    one(bot({ type: 'prismatic', limit: '<limit lower="0.2" upper="0.1" effort="1" velocity="1"/>' }), 'warning', 7, /lower limit 0\.2 is above upper limit 0\.1\. ROS takes the file/);
  });
  it('an axis of zeros: ROS takes it, Gazebo refuses the robot, and it is drawn', () => {
    const t = bot({ axis: '<axis xyz="0 0 0"/>' });
    expect(checkUrdf(t).findings).toEqual([{ level: 'error', line: 7, message: expect.stringMatching(/^joint "j": <axis xyz="0 0 0"> points nowhere\. ROS takes it, Gazebo refuses the robot/), where: 'j', physics: true }]);
    expect(drawn(t)).toBe(true);
    expect(of(bot({ axis: '<axis xyz="z"/>' })).map(([level]) => level)).toEqual(['error']);
    expect(drawn(bot({ axis: '<axis xyz="z"/>' }))).toBe(false);
  });
});

describe('B4: the command for Gazebo', () => {
  it('names the copy by its whole path, since Gazebo looks for a bare name where it was started', () => {
    const said = gazebo(bot({ name: 'my bot' }));
    expect(said).toContain('ros2 run ros_gz_sim create -file "$PWD/my_bot.gazebo.urdf"');
    expect(said).toMatch(/Run it in the folder that holds the copy/);
  });
});

describe('B5: a longer arm after the elbow was changed by hand', () => {
  const ELBOW = 'xyz="0.1499957 0.0 -0.0011363699999999977"';
  /** the first match after a part's opening tag, changed */
  const within = (t: string, link: string, re: RegExp, to: string) => { const at = t.indexOf(`<link name="${link}">`), rest = t.slice(at); return t.slice(0, at) + rest.replace(re, to); };
  const arm = (t: string) => checkUrdf(t).robot!.links.find((l) => l.name === 'm_link2')!;
  const body = (t: string) => { const r = checkUrdf(t).robot!; return bodiesOf(r.links, r.joints).find((b) => b.top.name === 'm_link2')!; };
  const close = (a: number[], b: number[], tol: number) => a.forEach((v, k) => expect(Math.abs(v - b[k]), `${k}: ${v} ${b[k]}`).toBeLessThan(tol));
  const six = (i: { ixx: number; ixy: number; ixz: number; iyy: number; iyz: number; izz: number }) => [i.ixx, i.ixy, i.ixz, i.iyy, i.iyz, i.izz];

  it('the piece lies along the gap when the elbow stands off the link’s x-z plane', () => {
    expect(COCO).toContain(ELBOW);
    const t = COCO.replace(ELBOW, 'xyz="0.15 0.05 0"'), now = arm(extendArm(t, 0.05)), piece = now.collisions.find((s) => s.geometry?.kind === 'cylinder')!;
    const u = [0.15, 0.05, 0].map((v) => v / Math.hypot(0.15, 0.05)), R = turned(piece.origin.rpy);
    close([R[0][2], R[1][2], R[2][2]], u, 1e-5);
    close(piece.origin.xyz, [0.15, 0.05, 0].map((v, k) => v + u[k] * 0.025), 1e-6);
    const seen = now.visuals.find((s) => s.geometry?.kind === 'cylinder')!;
    expect(seen.origin).toEqual(piece.origin);
  });
  it('on COCO itself the piece is turned about y alone, as before', () => {
    const piece = arm(extendArm(COCO, 0.05)).collisions.find((s) => s.geometry?.kind === 'cylinder')!;
    expect(piece.origin.rpy[0]).toBe(0);
    expect(piece.origin.rpy[2]).toBe(0);
    expect(piece.origin.rpy[1]).toBeCloseTo(Math.atan2(0.1499957, -0.0011363699999999977), 5);
  });
  it('an inertia that the file turns with <origin rpy> is added up in the link’s own axes', () => {
    const rpy: [number, number, number] = [0.3, -0.2, 1.1], turnedFile = within(COCO, 'm_link2', /<origin rpy="0 0 0"/, `<origin rpy="${rpy.join(' ')}"`);
    expect(turnedFile).not.toBe(COCO);
    // the same body, its inertia written along the link's axes
    const was = arm(turnedFile).inertial!, R = turned(rpy), M = [[was.inertia.ixx, was.inertia.ixy, was.inertia.ixz], [was.inertia.ixy, was.inertia.iyy, was.inertia.iyz], [was.inertia.ixz, was.inertia.iyz, was.inertia.izz]];
    const L = [0, 1, 2].map((i) => [0, 1, 2].map((j) => [0, 1, 2].reduce((s, a) => s + [0, 1, 2].reduce((t, b) => t + R[i][a] * M[a][b] * R[j][b], 0), 0)));
    const plain = within(COCO, 'm_link2', /<inertia [^>]*\/>/, `<inertia ixx="${L[0][0]}" ixy="${L[0][1]}" ixz="${L[0][2]}" iyy="${L[1][1]}" iyz="${L[1][2]}" izz="${L[2][2]}"/>`);
    close(six(body(turnedFile).inertia), six(body(plain).inertia), 1e-12);
    const a = extendArm(turnedFile, 0.05), b = extendArm(plain, 0.05);
    expect(arm(a).inertial!.origin.rpy).toEqual(rpy);
    expect(arm(a).inertial!.mass).toBeCloseTo(arm(b).inertial!.mass, 12);
    close(arm(a).inertial!.origin.xyz, arm(b).inertial!.origin.xyz, 1e-9);
    close(six(body(a).inertia), six(body(b).inertia), 1e-11);
  });
  it('an <inertial> without <origin> stands at 0 0 0, and the piece still weighs something', () => {
    const none = within(COCO, 'm_link2', /<origin rpy="0 0 0" xyz="[^"]*"\/>\s*/, ''), zero = within(COCO, 'm_link2', /<origin rpy="0 0 0" xyz="[^"]*"\/>/, '<origin rpy="0 0 0" xyz="0 0 0"/>');
    expect(arm(none).inertial!.origin.xyz).toEqual([0, 0, 0]);
    const a = arm(extendArm(none, 0.05)).inertial!, b = arm(extendArm(zero, 0.05)).inertial!;
    expect(a.mass).toBeGreaterThan(arm(none).inertial!.mass);
    expect(a.mass).toBe(b.mass);
    expect(a.origin).toEqual(b.origin);
    expect(a.inertia).toEqual(b.inertia);
    expect(checkUrdf(extendArm(none, 0.05)).findings).toEqual([]);
  });
});

describe('B6: a share link is inflated no further than its limit', () => {
  const token = (u: Uint8Array) => { let s = ''; for (let k = 0; k < u.length; k += 0x8000) s += String.fromCharCode(...u.subarray(k, k + 0x8000)); return `1.${btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`; };
  it('valid links come back as they were, up to exactly 2 MB', () => {
    for (const t of [COCO, 'ä ö ü — ✓ <robot name="ü"/>', '', 'x'.repeat(SHARE_MAX_INFLATED)]) expect(decodeShare(encodeShare(t))).toBe(t);
    expect(() => decodeShare(encodeShare('x'.repeat(SHARE_MAX_INFLATED + 1)))).toThrow(/more than 2 MB/);
  });
  it('a small link that would inflate to 40 MB stops at 2 MB', () => {
    const bomb = token(deflateSync(new Uint8Array(40_000_000), { level: 9 }));
    expect(bomb.length).toBeLessThan(100_000);
    expect(() => decodeShare(bomb)).toThrow(ShareError);
    expect(() => decodeShare(bomb)).toThrow(/more than 2 MB/);
  });
  it('it stops before it reaches the end: a stream cut short after 4 MB of zeros says it is too large, not that it is cut short', () => {
    const whole = deflateSync(new Uint8Array(8_000_000), { level: 9 }), cut = token(whole.subarray(0, whole.length >> 1));
    expect(() => decodeShare(cut)).toThrow(ShareError);
  });
  it('a link that is broken or cut short still fails', () => {
    const whole = deflateSync(new TextEncoder().encode(COCO), { level: 9 });
    expect(() => decodeShare(token(whole.subarray(0, whole.length >> 1)))).toThrow();
    expect(() => decodeShare('9.abc')).toThrow(/newer COCO Lab/);
  });
});
