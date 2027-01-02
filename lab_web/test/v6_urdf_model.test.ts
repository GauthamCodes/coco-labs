// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { cocoForBrowser } from '../src/urdf/edit';
import { parseXml, XmlError } from '../src/urdf/xml';
import { checkUrdf, inertiaValid, movable, PLUGIN_ALLOWLIST, treeOf } from '../src/urdf/model';

const RAW = readFileSync('tools/assets/coco_robo2.urdf', 'utf-8');
const COCO = cocoForBrowser(RAW);
const errors = (t: string) => checkUrdf(t).findings.filter((f) => f.level === 'error');
const L = (name: string, inertial = true) => `<link name="${name}">${inertial ? '<inertial><mass value="1"/><inertia ixx="0.001" iyy="0.001" izz="0.001" ixy="0" ixz="0" iyz="0"/></inertial>' : ''}<visual><geometry><box size="0.1 0.1 0.1"/></geometry></visual></link>`;
const J = (name: string, parent: string, child: string, type = 'revolute', extra = '<limit lower="-1" upper="1" effort="1" velocity="1"/>') =>
  `<joint name="${name}" type="${type}"><parent link="${parent}"/><child link="${child}"/><axis xyz="0 0 1"/>${extra}</joint>`;
const robot = (...parts: string[]) => `<?xml version="1.0"?>\n<robot name="t">\n${parts.join('\n')}\n</robot>`;

describe('xml reader (untrusted input)', () => {
  it('keeps lines and offsets; decodes the predefined entities', () => {
    const r = parseXml('<?xml version="1.0"?>\n<!-- c -->\n<a x="1 &amp; 2">\n  <b/>\n  <c>t&lt;</c>\n</a>');
    expect(r.tag).toBe('a'); expect(r.line).toBe(3); expect(r.attrs.x).toBe('1 & 2');
    expect(r.children.map((c) => [c.tag, c.line])).toEqual([['b', 4], ['c', 5]]);
    expect(r.children[1].text).toBe('t<');
  });
  it('refuses DOCTYPE/ENTITY (no external entity can ever load), unknown entities and broken nesting', () => {
    expect(() => parseXml('<!DOCTYPE r [<!ENTITY x SYSTEM "file:///etc/passwd">]><r>&x;</r>')).toThrow(/DOCTYPE and ENTITY/);
    expect(() => parseXml('<r>&x;</r>')).toThrow(/unknown entity/);
    expect(() => parseXml('<a><b></a></b>')).toThrow(XmlError);
    expect(() => parseXml('<a></a><b/>')).toThrow(/more than one root/);
    expect(() => parseXml('<a x=1/>')).toThrow(/not quoted/);
    expect(() => parseXml('<a>')).toThrow(/never closed/);
    // "--" inside a comment: browsers refuse it, so the Studio does too (with a clear message, not a crash)
    expect(() => parseXml('<a><!-- run --fast --></a>')).toThrow(/"--" is not allowed/);
  });
  it("COCO's committed file trips that rule in its first comment; cocoForBrowser changes only that comment", () => {
    expect(checkUrdf(RAW).findings[0].message).toMatch(/"--" is not allowed/);
    expect(COCO.length).toBe(RAW.length);
    expect(COCO.replace('(from-xacro)', '--from-xacro')).toBe(RAW);
  });
});

describe("COCO's real URDF (the xacro the v5.0.0 container uses, expanded by ROS's xacro)", () => {
  const c = checkUrdf(COCO);
  it('parses with no errors; its tree and joints are those of the xacro', () => {
    expect(errors(COCO)).toEqual([]);
    const r = c.robot!;
    expect(r.name).toBe('coco');
    expect(r.links).toHaveLength(16);
    expect(r.joints).toHaveLength(15);
    expect(r.root).toBe('base_footprint');
    expect(treeOf(r).get('base_footprint')!.map((j) => j.child)).toContain('base_link');
  });
  it('names its meshes (resolved from the bundled model, never fetched) and its Gazebo plugins', () => {
    const r = c.robot!;
    expect(r.files.filter((f) => f.kind === 'mesh').map((f) => f.path.split('/').pop()).sort()).toEqual(
      ['base.stl', 'grip1.stl', 'grip2.stl', 'm_link1.stl', 'm_link2.stl', 'm_link3.stl', 'wheel1.stl', 'wheel2.stl', 'wheel3.stl', 'wheel4.stl']);
    expect([...new Set(r.plugins.map((p) => p.filename))].sort()).toEqual(['gz-sim-detachable-joint-system', 'gz-sim-odometry-publisher-system', 'gz_ros2_control-system', 'gz_ros2_control/GazeboSimSystem']);
    // COCO is the reference robot; an UPLOAD carrying these would have all but odometry stripped
    expect(r.plugins.filter((p) => p.allowed).map((p) => p.filename)).toEqual(['gz-sim-odometry-publisher-system']);
  });
  it('the sliders move the wheels and the arm', () => {
    const names = movable(c.robot!).map((j) => j.name);
    expect(names.length).toBeGreaterThanOrEqual(6);
    for (const w of ['base_Revolute-1', 'base_Revolute-4', 'm_link1_Revolute-6', 'm_link3_Revolute-8']) expect(names).toContain(w);
  });
});

describe('validation: clear errors with lines', () => {
  it('unknown parent link', () => {
    const e = errors(robot(L('a'), L('b'), J('j', 'nope', 'b')));
    expect(e.map((x) => x.message)).toContain('joint "j": unknown parent link "nope"');
    expect(e.find((x) => x.message.includes('nope'))!.line).toBe(5);
  });
  it('a loop, two parents, more than one root', () => {
    expect(errors(robot(L('a'), L('b'), J('j1', 'a', 'b'), J('j2', 'b', 'a'))).some((x) => /loop/.test(x.message))).toBe(true);
    expect(errors(robot(L('a'), L('b'), L('c'), J('j1', 'a', 'c'), J('j2', 'b', 'c'))).some((x) => /two parents/.test(x.message))).toBe(true);
    expect(errors(robot(L('a'), L('b'))).some((x) => /more than one root/.test(x.message))).toBe(true);
  });
  it('missing inertia on a moving link; impossible inertia', () => {
    // Gazebo takes the rest of the robot (docs/v8.0.1/data/urdf_lumps.json); without a base that weighs something it takes nothing
    const said = (level: string, text: string) => checkUrdf(text).findings.filter((x) => x.level === level).map((x) => x.message);
    expect(said('warning', robot(L('a'), L('b', false), J('j', 'a', 'b')))).toEqual(['link "b" moves but has no mass: Gazebo leaves it out']);
    expect(said('error', robot(L('a', false), L('b'), J('j', 'a', 'b')))).toEqual([expect.stringMatching(/^link "a" has no mass.*refuses the robot$/)]);
    const bad = robot(L('a'), '<link name="b"><inertial><mass value="1"/><inertia ixx="1" iyy="0.1" izz="0.1" ixy="0" ixz="0" iyz="0"/></inertial></link>', J('j', 'a', 'b'));
    expect(errors(bad).some((x) => /impossible for a real body/.test(x.message))).toBe(true);
    expect(inertiaValid({ ixx: 1, iyy: 1, izz: 1, ixy: 0, ixz: 0, iyz: 0 })).toBe(true);
    expect(inertiaValid({ ixx: 1, iyy: 1, izz: -1, ixy: 0, ixz: 0, iyz: 0 })).toBe(false);
  });
  it('bad limits: lower above upper (ROS and Gazebo read it: a warning, v8.0.1); a revolute joint with no limit; non-positive mass', () => {
    expect(checkUrdf(robot(L('a'), L('b'), J('j', 'a', 'b', 'revolute', '<limit lower="1" upper="-1" effort="1" velocity="1"/>'))).findings.some((x) => x.level === 'warning' && /lower limit 1 is above upper limit -1/.test(x.message))).toBe(true);
    expect(errors(robot(L('a'), L('b'), J('j', 'a', 'b', 'revolute', ''))).some((x) => /needs <limit/.test(x.message))).toBe(true);
    const b = (mass: string, type: string) => robot(L('a'), `<link name="b"><inertial><mass value="${mass}"/><inertia ixx="1" iyy="1" izz="1" ixy="0" ixz="0" iyz="0"/></inertial></link>`, type === 'fixed' ? J('j', 'a', 'b', 'fixed', '') : J('j', 'a', 'b')), said = (text: string) => checkUrdf(text).findings.map((x) => `${x.level}: ${x.message}`);
    expect(said(b('0', 'revolute'))).toEqual(['warning: link "b" moves but has no mass: Gazebo leaves it out']);
    expect(said(b('0', 'fixed'))).toEqual([]);   // one piece with a part that weighs something: UR5 and Kinova have such parts
    expect(said(b('-1', 'fixed'))).toContain('warning: link "b": <mass value> is below zero');
  });
  it('xacro is named, not half-parsed', () => {
    expect(errors('<robot xmlns:xacro="http://www.ros.org/wiki/xacro" name="r"><xacro:property name="a" value="1"/><link name="b"/></robot>')[0].message).toMatch(/xacro/);
  });
  it('a size limit', () => {
    expect(checkUrdf('<robot name="r">' + ' '.repeat(3_000_000) + '</robot>').findings[0].message).toMatch(/limit is 2 MB/);
  });
});

describe('plugins and files from an upload', () => {
  it('only allowlisted system names are kept; a path or any other plugin is flagged for removal', () => {
    const t = robot(L('a'), '<gazebo><plugin filename="gz-sim-joint-state-publisher-system" name="x"/><plugin filename="/tmp/evil.so" name="y"/><plugin filename="libgazebo_ros_factory.so" name="z"/></gazebo>');
    const r = checkUrdf(t).robot!;
    expect(r.plugins.map((p) => [p.filename, p.allowed])).toEqual([['gz-sim-joint-state-publisher-system', true], ['/tmp/evil.so', false], ['libgazebo_ros_factory.so', false]]);
    expect(Object.keys(PLUGIN_ALLOWLIST).every((k) => /^gz-sim-[a-z-]+-system$/.test(k))).toBe(true);
  });
  it('a URL in a mesh or texture is reported and never fetched', () => {
    const t = robot('<link name="a"><visual><geometry><mesh filename="https://example.com/x.stl"/></geometry><material name="m"><texture filename="http://example.com/t.png"/></material></visual></link>');
    const c = checkUrdf(t);
    expect(c.robot!.files.map((f) => f.kind)).toEqual(['mesh', 'texture']);
    expect(c.findings.filter((f) => /never fetched/.test(f.message))).toHaveLength(2);
  });
});
