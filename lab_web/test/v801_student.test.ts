// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1: robot files as a student brings them. Somebody without history opened a hundred of their own in Build; what the page told wrong or not at all is
 * here (docs/v8.0.1/STUDENTS.md). What is right was asked of ROS's own reader and Gazebo's (docs/v8.0.1/data/urdf_odd.txt).
 */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { zipSync } from 'three/examples/jsm/libs/fflate.module.js';
import { describe, expect, it } from 'vitest';
import { checkUrdf, type Finding } from '../src/urdf/model';
import { Findings, ForGazebo } from '../src/urdf/Paper';
import { forDrawing } from '../src/urdf/sanitize';
import { readUpload, UploadError } from '../src/urdf/upload';
import { asFile, elsewhere, noShape } from '../src/urdf/words';
import { kid, kids, parseXml } from '../src/urdf/xml';

const IN = '<inertial><mass value="1"/><inertia ixx="0.01" iyy="0.01" izz="0.01" ixy="0" ixz="0" iyz="0"/></inertial>';
interface Of { head?: string; name?: string; a?: string; b?: string; joint?: string; type?: string; axis?: string; limit?: string; more?: string }
/** Two parts and a joint. What is not given is right. */
const bot = ({ head = '<?xml version="1.0"?>\n', name = 'bot', a = IN, b = IN, joint = '<origin xyz="0.1 0.2 0.3" rpy="0 0 0"/>', type = 'revolute', axis = '<axis xyz="0 0 1"/>', limit = '<limit lower="-1" upper="1" effort="1" velocity="1"/>', more = '' }: Of = {}) => `${head}<robot name="${name}">
<link name="a">${a}</link>
<link name="b">${b}</link>
<joint name="j" type="${type}"><parent link="a"/><child link="b"/>
${joint}
${axis}${limit}</joint>
${more}</robot>
`;
const found = (text: string) => checkUrdf(text).findings, of = (text: string) => found(text).map((f): [string, number, string] => [f.level, f.line, f.message]);
const one = (text: string, level: Finding['level'], line: number, says: RegExp) => { const f = of(text); expect(f).toEqual([[level, line, expect.stringMatching(says)]]); };
/** The stops of a file that can still be drawn: only a simulator or ROS refuses it. */
const drawn = (text: string) => { const c = checkUrdf(text); return !!c.robot && c.findings.every((f) => f.level === 'warning' || f.physics); };

describe('robot files from a course', () => {
  it('a file without a mistake is told to have none', () => { expect(of(bot())).toEqual([]); });

  it.each(['floating', 'planar'])('a %s joint: the robot is drawn, and Gazebo refuses it', (type) => {
    const text = bot({ type, limit: '' });
    expect(drawn(text)).toBe(true);
    one(text, 'error', 5, /Gazebo cannot read a \w+ joint and refuses the robot.*robot_state_publisher.*fixed/);
  });

  it('of two of a kind only the first is read, by ROS, by Gazebo and in the picture', () => {
    const text = bot({ joint: '<origin xyz="0.25 0 0"/><origin xyz="0.5 0 0"/>' });
    one(text, 'warning', 6, /joint "j" has two <origin>.*only the first/);
    expect(checkUrdf(text).robot!.joints[0].origin.xyz).toEqual([0.25, 0, 0]);
    const j = kid(parseXml(forDrawing(text, checkUrdf(text).robot!)), 'joint')!;
    expect(kids(j, 'origin').map((o) => o.attrs.xyz)).toEqual(['0.25 0 0']);
    one(bot({ b: `${IN}<visual><geometry><box size="1 1 1"/><sphere radius="0.5"/></geometry></visual>` }), 'warning', 4, /two shapes in one <geometry>.*only the first/);
  });

  it('a name with a capital letter is not that name', () => {
    const text = bot({ joint: '<Origin xyz="0.25 0 0"/>' });
    one(text, 'warning', 6, /<Origin> is not read.*<origin>/);
    expect(forDrawing(text, checkUrdf(text).robot!)).not.toContain('Origin');
    one(bot({ more: '<Joint name="k" type="fixed"><parent link="a"/><child link="b"/></Joint>\n' }), 'warning', 8, /<Joint> is not read.*<joint>/);
  });

  it('a slip in a name is said, and what was probably meant', () => {
    one(bot({ b: `${IN}<colision><geometry><box size="1 1 1"/></geometry></colision>` }), 'warning', 4, /<colision> is not read.*<collision>/);
    one(bot({ joint: '<origin xzy="0.1 0.2 0.3"/>' }), 'warning', 6, /<origin> has no "xzy".*xyz and rpy/);
    one(bot({ joint: '<origin pos="0.1 0.2 0.3"/>' }), 'warning', 6, /<origin> has no "pos"/);
    // what others add for themselves is nobody's slip
    expect(of(bot({ b: `${IN}<self_collision_checking/><contact name="x"/>`, more: '<transmission name="t"/><ros2_control name="r" type="system"/>\n' }))).toEqual([]);
  });

  it.each([['tab', 'xyz="0.1\t0.2\t0.3"'], ['line break', 'xyz="0.1\n0.2 0.3"'], ['tab', 'xyz="0.1 0.2 0.3\t"']])('a %s between numbers: ROS refuses the file, and the picture shows it all the same', (what, xyz) => {
    const text = bot({ joint: `<origin ${xyz}/>` });
    expect(drawn(text)).toBe(true);
    one(text, 'error', 6, new RegExp(`ROS refuses this file.*xyz.*${what}`));
  });
  it('spaces between numbers may be many, and a tab may come first', () => { for (const s of ['0.1  0.2   0.3', ' 0.1 0.2 0.3 ', '\t0.1 0.2 0.3']) expect(of(bot({ joint: `<origin xyz="${s}"/>` }))).toEqual([]); });
  it('a single number with a space after it is refused by ROS too', () => { one(bot({ b: IN.replace('value="1"', 'value="1 "') }), 'error', 4, /ROS refuses this file.*value.*space/); });

  it('a joint that follows itself, or in a circle, is drawn standing still', () => {
    const self = bot({ limit: '<limit lower="-1" upper="1" effort="1" velocity="1"/><mimic joint="j"/>' });
    expect(drawn(self)).toBe(true);
    one(self, 'error', 7, /joint "j" follows itself/);
    expect(forDrawing(self, checkUrdf(self).robot!)).not.toContain('mimic');
    const more = `<link name="c">${IN}</link>\n<joint name="k" type="revolute"><parent link="b"/><child link="c"/><axis xyz="0 0 1"/><limit lower="-1" upper="1" effort="1" velocity="1"/><mimic joint="j"/></joint>\n`;
    const round = bot({ limit: '<limit lower="-1" upper="1" effort="1" velocity="1"/><mimic joint="k"/>', more });
    expect(drawn(round)).toBe(true);
    expect(of(round)).toEqual([['error', 7, expect.stringMatching(/"j" and "k" follow each other/)]]);
    expect(forDrawing(round, checkUrdf(round).robot!)).not.toContain('mimic');
  });
  it('a joint cannot follow one that is fixed: Gazebo has made that one disappear', () => {
    const text = bot({ limit: '<limit lower="-1" upper="1" effort="1" velocity="1"/><mimic joint="f"/>', more: `<link name="c">${IN}</link>\n<joint name="f" type="fixed"><parent link="a"/><child link="c"/></joint>\n` });
    expect(drawn(text)).toBe(true);
    one(text, 'error', 7, /follows "f", which is fixed.*Gazebo.*refuses the robot/);
  });

  it('an empty line before the declaration: drawn, and said', () => {
    const text = bot({ head: '\n<?xml version="1.0"?>\n' });
    one(text, 'warning', 2, /nothing may stand before <\?xml/);
    expect(forDrawing(text, checkUrdf(text).robot!).startsWith('<?xml')).toBe(true);
    one(bot({ head: '<!-- mine -->\n<?xml version="1.0"?>\n' }), 'error', 2, /<\?xml.*has to come first/);
  });

  it('what is left open is named, at the line where it was opened', () => {
    one(bot().replace(`${IN}</link>`, IN), 'error', 3, /<link name="a"> is never closed: <\/robot> comes first, on line 8/);
    one(bot().replace('</joint>', '</jont>'), 'error', 7, /<\/jont> closes nothing.*<joint name="j"> from line 5/);
  });

  it('degrees, millimetres and grams are asked about', () => {
    one(bot({ limit: '<limit lower="-90" upper="90" effort="1" velocity="1"/>' }), 'warning', 7, /-90 to 90.*radians.*90 degrees are 1\.571/);
    one(bot({ joint: '<origin xyz="0 0 0" rpy="0 90 0"/>' }), 'warning', 6, /rpy.*radians.*90 degrees are 1\.571/);
    one(bot({ b: `${IN}<visual><geometry><box size="300 200 100"/></geometry></visual>` }), 'warning', 4, /box is 300 m .*metres.*300 mm are 0\.3/);
    one(bot({ type: 'prismatic', limit: '<limit lower="0" upper="800" effort="1" velocity="1"/>' }), 'warning', 7, /slides up to 800 m.*metres.*800 mm are 0\.8/);
    // a wheel of 10 cm across and 2 cm wide that weighs 200: more than ten times as heavy as lead
    one(bot({ b: `<inertial><mass value="200"/><inertia ixx="0.1" iyy="0.1" izz="0.2" ixy="0" ixz="0" iyz="0"/></inertial><collision><geometry><cylinder radius="0.05" length="0.02"/></geometry></collision>` }), 'warning', 4, /200 kg.*1273 kg a litre.*lead.*kilograms.*200 g are 0\.2/);
    // turns that robots do have: the UR5's joints go twice round
    expect(of(bot({ limit: '<limit lower="-6.2831853" upper="6.2831853" effort="1" velocity="1"/>' }))).toEqual([]);
  });

  it('an inertia that its mass cannot have in that shape, as when it was copied from another part', () => {
    const wheel = (i: string) => `<inertial><mass value="0.2"/><inertia ixx="${i}" iyy="${i}" izz="${i}" ixy="0" ixz="0" iyz="0"/></inertial><visual><geometry><cylinder radius="0.05" length="0.02"/></geometry></visual>`;
    one(bot({ b: wheel('0.0217') }), 'warning', 4, /inertia.*larger than 0\.2 kg can have in this shape.*another part/);
    expect(of(bot({ b: wheel('0.00025') }))).toEqual([]);
    // an inertia that no body has at all is one mistake, not two
    expect(of(bot({ b: wheel('0.0217').replace('izz="0.0217"', 'izz="0.1"') })).map(([level]) => level)).toEqual(['error']);
    // a shape in a file is not known here, so nothing is said about it
    expect(of(bot({ b: wheel('0.0217').replace('<cylinder radius="0.05" length="0.02"/>', '<mesh filename="package://r/w.stl"/>') }))).toEqual([]);
  });

  it('a joint that nothing can move', () => {
    one(bot({ limit: '<limit lower="-1" upper="1" effort="0" velocity="1"/>' }), 'warning', 7, /effort 0.*simulator.*cannot move/);
    one(bot({ limit: '<limit lower="-1" upper="1" effort="1" velocity="0"/>' }), 'warning', 7, /velocity 0/);
    one(bot({ limit: '<limit effort="1" velocity="1"/>' }), 'warning', 7, /lower and upper are both 0.*never moves/);
    expect(of(bot({ type: 'continuous', limit: '<limit effort="1" velocity="1"/>' }))).toEqual([]);
  });

  it('a mass on the first part, which robot_state_publisher complains about', () => {
    const text = bot({ a: IN, more: '' }), said = found(text.replace('name="a"', 'name="base_link"').replace('link="a"', 'link="base_link"')).map((f) => f.message);
    expect(said).toEqual([]);   // (it is told beside the file, not as a mistake: words.ts)
  });

  it('names that belong to nothing in the robot', () => {
    one(bot({ more: '<gazebo reference="left_whel"><mu1>1</mu1></gazebo>\n' }), 'warning', 8, /reference="left_whel".*no part or joint/);
    one(bot({ more: '<gazebo><plugin filename="gz-sim-diff-drive-system" name="d"><left_joint>left_whel_joint</left_joint></plugin></gazebo>\n' }), 'warning', 8, /<left_joint>.*left_whel_joint.*no joint/);
    one(bot({ more: '<ros2_control name="r" type="system"><joint name="left_whel_joint"/></ros2_control>\n' }), 'warning', 8, /<ros2_control>.*left_whel_joint.*no joint/);
    expect(of(bot({ more: '<gazebo reference="b"><mu1>1</mu1></gazebo>\n<gazebo reference="j"><mu1>1</mu1></gazebo>\n<ros2_control name="r" type="system"><joint name="j"/></ros2_control>\n' }))).toEqual([]);
  });

  it('good robots by other people are not warned about what is no mistake', () => {
    // a 1 cm box that stands for a sensor (PR2, A1), limits of the maker's own (ANYmal), a colour given again (Go2)
    expect(of(bot({ b: `<inertial><mass value="1"/><inertia ixx="0.01" iyy="0.01" izz="0.01" ixy="0" ixz="0" iyz="0"/></inertial><visual><geometry><box size="0.01 0.01 0.01"/></geometry></visual>` }))).toEqual([]);
    expect(of(bot({ limit: '<limit lower="-1" upper="1" effort="1" velocity="1" command_effort="80" gear_velocity="10" current="10"/>' }))).toEqual([]);
    expect(of(bot({ b: `${IN}<visual><geometry><box size="1 1 1"/></geometry><material name="x"><color rgba="1 1 1 1"/></material><material name="y"><color rgba="1 0 0 1"/></material></visual>` }))).toEqual([]);
    one(bot({ limit: '<limit lower="-1" uper="1" effort="1" velocity="1"/>' }), 'warning', 7, /<limit> has no "uper"/);
    one(bot({ more: '<gazebo reference="x"/>\n<gazebo reference="y"/>\n<gazebo reference="z"/>\n' }), 'warning', 8, /reference="x".*The same goes for 2 more, the next on line 9/);
  });

  it('the file for Gazebo has a name that a command can take', () => {
    expect([asFile('my bot'), asFile('tb3'), asFile("it's/a <robot>"), asFile('')]).toEqual(['my_bot', 'tb3', 'it_s_a_robot', 'robot']);
  });
});

const bytes = (s: string) => new TextEncoder().encode(s), zip = (files: Record<string, string>) => zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, bytes(v)])));
const says = (name: string, b: Uint8Array) => { try { readUpload(name, b); return 'read'; } catch (e) { expect(e).toBeInstanceOf(UploadError); return (e as Error).message; } };
const utf16 = (s: string, little = true) => { const b = new Uint8Array(2 + 2 * s.length); b.set(little ? [0xff, 0xfe] : [0xfe, 0xff]); for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); b[2 + 2 * i + (little ? 0 : 1)] = c & 255; b[2 + 2 * i + (little ? 1 : 0)] = c >> 8; } return b; };

describe('what is opened', () => {
  it('a .xacro and a .sdf say what they are and what to do', () => {
    expect(says('x.xacro', bytes('<robot/>'))).toMatch(/\.xacro.*xacro x\.xacro > x\.urdf/);
    expect(says('s.sdf', bytes('<sdf/>'))).toMatch(/SDF.*Gazebo's own format.*URDF/);
    expect(says('s.zip', zip({ 'm/model.sdf': '<sdf/>', 'm/model.config': '' }))).toMatch(/model\.sdf.*Gazebo's own format/);
    expect(says('x.zip', zip({ 'r/r.xacro': '<robot/>' }))).toMatch(/r\.xacro.*xacro r\.xacro > r\.urdf/);
    expect(says('n.zip', zip({ 'r/readme.txt': '' }))).toMatch(/no \.urdf file/);
  });
  it('a file in UTF-16 says so', () => { for (const little of [true, false]) expect(says('u.urdf', utf16(bot(), little))).toMatch(/UTF-16.*UTF-8/); });
  it('two robots in one .zip: the other one is named', () => {
    const u = readUpload('two.zip', zip({ 'r/a.urdf': bot(), 'r/b.urdf': bot({ name: 'arm' }) }));
    expect([u.urdfPath, u.others]).toEqual(['r/a.urdf', ['r/b.urdf']]);
    expect(readUpload('one.urdf', bytes(bot())).others).toEqual([]);
  });
  it('a package is known by the name in its package.xml', () => {
    const u = readUpload('p.zip', zip({ 'my_robot/package.xml': '<?xml version="1.0"?><package format="3"><name>my_robot</name><version>0.0.1</version></package>', 'my_robot/urdf/r.urdf': bot(), 'my_robot/meshes/m.stl': 'x' }));
    expect([u.packages, u.skipped]).toEqual([['my_robot'], []]);
  });
});

const text = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el).replace(/<!-- -->|<[^>]+>/g, '').replaceAll('&quot;', '"').replaceAll('&#x27;', "'").replaceAll('&gt;', '>');
describe('what is said beside the robot', () => {
  const MESH = (more = '') => `${IN}<visual><geometry><mesh filename="package://my_robot/meshes/b.stl"/></geometry></visual>${more}`;
  const gazebo = (file: string, missing: string[] = []) => text(h(ForGazebo, { robot: checkUrdf(file).robot, text: file, errors: 0, missing, coco: false }));
  it('the command for Gazebo works for a name with a space', () => { expect(gazebo(bot({ name: 'my bot' }))).toContain('ros2 run ros_gz_sim create -file my_bot.gazebo.urdf'); });
  it('a copy that names shape files says that they have to come along (tried in Gazebo: docs/v8.0.1/data/gazebo_facts.txt)', () => {
    const one = gazebo(bot({ b: MESH() }));
    expect(one).toMatch(/Its shape stands in a file of its own, which the copy only names\. Gazebo finds it where the ROS package my_robot is installed\. Without it the robot is there, but you do not see that part\./);
    expect(gazebo(bot({ b: MESH('<collision><geometry><mesh filename="package://my_robot/meshes/c.stl"/></geometry></collision>') }))).toMatch(/2 files of their own.*fall through the floor/);
    expect(gazebo(bot())).not.toMatch(/file of its own/);
  });
  it('a joint that follows another hangs loose in Gazebo, and a mass on the first part is no harm', () => {
    const more = `<link name="c">${IN}</link>\n<joint name="k" type="revolute"><parent link="b"/><child link="c"/><axis xyz="0 0 1"/><limit lower="-1" upper="1" effort="1" velocity="1"/><mimic joint="j"/></joint>\n`;
    expect(gazebo(bot({ more }))).toMatch(/Joint k follows another one\. Gazebo\u2019s usual physics engine does not make joints follow/);
    expect(gazebo(bot())).toMatch(/ROS will warn about the mass on a,.*That does no harm/);
    expect(gazebo(bot({ a: '' }).replace('<link name="a"></link>', '<link name="a"/>'))).not.toMatch(/ROS will warn/);
  });
  const said = (o: Partial<Parameters<typeof Findings>[0]>) => text(h(Findings, { found: [], missing: [], left: [], onLine: () => {}, ...o }));
  it('a shape file that is here and cannot be read is not called missing', () => {
    expect(said({ broken: ['package://r/a.stl', 'package://r/c.dae'] })).toBe('2 shapes are not drawn, because their files cannot be read: a.stl, c.dae. They are here, but cut short or not of the kind their names say.');
    expect(noShape(checkUrdf(bot({ b: MESH() })).robot!, true)).toBe('The files with its shape are here, but cannot be read. So there is nothing to draw.');
  });
  it('a shape of a hundred metres, and another robot in the same .zip', () => {
    expect(said({ huge: [{ path: 'package://r/a.stl', long: 100.4 }] })).toMatch(/^a\.stl is 100 m long here\. URDF counts in metres\..*millimetres needs scale="0\.001 0\.001 0\.001"\.$/);
    expect(said({ others: ['r/arm.urdf'] })).toBe('The .zip has another robot, which is not shown: arm.urdf.');
    expect(said({})).toBe('');
  });
  it('shapes in a package of another name than package.xml says', () => {
    const r = checkUrdf(bot({ b: MESH() })).robot!;
    expect(elsewhere(r, ['my_robot'])).toEqual([]); expect(elsewhere(r, [])).toEqual([]);
    expect(elsewhere(r, ['robot_description'])).toEqual([{ level: 'warning', line: 4, message: 'ROS looks for this shape in the package "my_robot", and package.xml calls this one "robot_description". The picture shows it all the same' }]);
  });
});
