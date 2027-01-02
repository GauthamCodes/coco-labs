// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
// V9: what the Build page says about COCO, held to COCO's own file; and where its ready-made changes put things.
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { addSensorMount, cocoForBrowser, COCO_WHEEL_RADIUS, extendArm, formatXml, lineDiff, setWheelRadius, WHEEL_LIMITS } from '../src/urdf/edit';
import { checkUrdf, movable, type Origin, type Robot } from '../src/urdf/model';
import { Changes, Findings, ForGazebo, oldFirst } from '../src/urdf/Paper';
import { Parts } from '../src/urdf/Parts';
import { sanitizeForGazebo } from '../src/urdf/sanitize';
import { isCoco, mass, place, plainName, shapes } from '../src/urdf/words';

const COCO = formatXml(cocoForBrowser(readFileSync('tools/assets/coco_robo2.urdf', 'utf8')));
const parse = (text: string) => { const c = checkUrdf(text); expect(c.findings.filter((f) => f.level === 'error')).toEqual([]); return c.robot!; };
const coco = parse(COCO);
const words = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/\s+/g, ' ').replace(/ ([,.:])(?=\s|$)/g, '$1');

/** Where every link is with every joint at zero, in base_link. */
function poses(r: Robot) {
  const at = (o: Origin) => new THREE.Matrix4().compose(new THREE.Vector3(...o.xyz), new THREE.Quaternion().setFromEuler(new THREE.Euler(...o.rpy, 'ZYX')), new THREE.Vector3(1, 1, 1));
  const of = new Map([['base_link', new THREE.Matrix4()]]);
  const walk = (link: string) => { for (const j of r.joints.filter((x) => x.parent === link)) { of.set(j.child, of.get(link)!.clone().multiply(at(j.origin))); walk(j.child); } };
  walk('base_link');
  /** the middle of a link's (first) collision shape */
  return (name: string) => { const l = r.links.find((x) => x.name === name)!, o = l.collisions[0]?.origin ?? { xyz: [0, 0, 0], rpy: [0, 0, 0] }; return new THREE.Vector3().setFromMatrixPosition(of.get(name)!.clone().multiply(at(o))); };
}
const link = (r: Robot, name: string) => r.links.find((l) => l.name === name)!;

describe('V9: COCO’s parts have plain names that are true', () => {
  const where = poses(coco), named = (plain: string) => coco.links.find((l) => plainName(l.name, true) === plain)!.name;

  it('the wheels stand where their names say, and the left ones are the ones the controller calls left', () => {
    // REP 103: x is forward and y is left
    for (const [name, x, y] of [['Front right wheel', 1, -1], ['Rear right wheel', -1, -1], ['Front left wheel', 1, 1], ['Rear left wheel', -1, 1]] as const) {
      const p = where(named(name));
      expect([Math.sign(p.x), Math.sign(p.y)], name).toEqual([x, y]);
      expect(Math.min(Math.abs(p.x), Math.abs(p.y)), name).toBeGreaterThan(0.05);
    }
    const left = /left_wheel_names:\s*\[([^\]]+)\]/.exec(readFileSync('../gazebo_models/urdf/coco_controllers.yaml', 'utf8'))![1].match(/[\w-]+/g)!;
    const joints = (names: string[]) => names.map((n) => coco.joints.find((j) => j.child === named(n))!.name).sort();
    expect(joints(['Front left wheel', 'Rear left wheel'])).toEqual([...left].sort());
  });

  it('the arm’s parts hang from one another in the order of an arm, and the fingers are left and right', () => {
    const holds = (child: string) => plainName(coco.joints.find((j) => j.child === named(child))!.parent, true);
    expect(['Arm base', 'Upper arm', 'Forearm', 'Right finger', 'Left finger'].map(holds)).toEqual(['Body', 'Arm base', 'Upper arm', 'Forearm', 'Forearm']);
    expect(where(named('Left finger')).y).toBeGreaterThan(where(named('Right finger')).y + 0.005);
  });

  it('the sensors are the ones in the file', () => {
    const sensorOf = (l: string) => new RegExp(`<gazebo reference="${l}">[\\s\\S]*?<sensor [^>]*type="([^"]+)"`).exec(COCO)?.[1];
    expect(['Laser scanner', 'Depth camera', 'Motion sensor'].map((n) => sensorOf(named(n)))).toEqual(['gpu_lidar', 'rgbd_camera', 'imu']);
  });

  it('the three points without a body are where their names say', () => {
    const wheels = ['wheel1', 'wheel2', 'wheel3', 'wheel4'].map(where), mean = (k: 'x' | 'y') => wheels.reduce((s, w) => s + w[k], 0) / 4;
    expect(named('Middle of COCO')).toBe('base_link');
    expect([Math.abs(mean('x')) < 0.01, Math.abs(mean('y')) < 0.01]).toEqual([true, true]);        // the wheels stand evenly round it
    const foot = coco.joints.find((j) => j.name === 'base_footprint_joint')!;
    expect([foot.parent, foot.child, foot.origin.xyz.slice(0, 2)]).toEqual([named('Floor point'), 'base_link', [0, 0]]);
    for (const w of wheels) expect(foot.origin.xyz[2] + w.z - COCO_WHEEL_RADIUS).toBeCloseTo(0, 2);      // the wheels touch the floor at its height
    expect(coco.joints.find((j) => j.child === named('Camera’s view'))!.parent).toBe(named('Depth camera'));
  });

  it('every part has one, and only COCO’s parts do', () => {
    for (const l of coco.links) expect(plainName(l.name, true), l.name).toBeTruthy();
    expect(plainName('wheel1', false)).toBeNull();
    expect(isCoco(coco)).toBe(true);
    expect(isCoco(checkUrdf('<robot name="r"><link name="m_link2"/></robot>').robot)).toBe(false);
  });
});

describe('V9: the ready-made changes', () => {
  it('stand every wheel on the floor at every radius the slider has', () => {
    for (let mm = 1000 * WHEEL_LIMITS[0]; mm <= 1000 * WHEEL_LIMITS[1]; mm += 2.5) {
      const r = parse(setWheelRadius(COCO, mm / 1000)), up = r.joints.find((j) => j.name === 'base_footprint_joint')!.origin.xyz[2], at = poses(r);
      for (const w of ['wheel1', 'wheel2', 'wheel3', 'wheel4']) {
        const g = link(r, w).collisions[0].geometry!, floor = (radius: number, height: number) => height - radius;
        const before = coco.joints.find((j) => j.name === 'base_footprint_joint')!.origin.xyz[2];
        expect(g).toMatchObject({ kind: 'cylinder', radius: mm / 1000 });
        expect(up + floor(mm / 1000, at(w).z), `${w} at ${mm} mm`).toBeCloseTo(before + floor(COCO_WHEEL_RADIUS, poses(coco)(w).z), 6);
      }
    }
  });

  it('put the sensor plate on COCO’s right, clear of the largest wheels and under the laser’s sight', () => {
    const r = parse(addSensorMount(setWheelRadius(COCO, WHEEL_LIMITS[1]))), at = poses(r), plate = at('sensor_mount'), [sx, sy, sz] = (link(r, 'sensor_mount').collisions[0].geometry as { size: number[] }).size;
    expect(plate.y + sy / 2).toBeLessThan(0);
    expect(plate.z + sz / 2).toBeLessThan(at('lidar_link').z - 0.02);
    for (const w of ['wheel1', 'wheel2', 'wheel3', 'wheel4']) {
      const g = link(r, w).collisions[0].geometry as { radius: number; length: number }, c = at(w);
      const beside = Math.abs(plate.y - c.y) >= sy / 2 + g.length / 2, away = Math.hypot(Math.max(0, Math.abs(plate.x - c.x) - sx / 2), Math.max(0, Math.abs(plate.z - c.z) - sz / 2)) >= g.radius;
      expect(beside || away, w).toBe(true);
    }
    // its post reaches down to the body
    const post = link(r, 'sensor_mount').visuals[1], long = (post.geometry as { length: number }).length, body = link(r, 'chassis_link').collisions[0], top = at('chassis_link').z + (body.geometry as { size: number[] }).size[2] / 2;
    expect(plate.z + post.origin.xyz[2] - long / 2).toBeLessThanOrEqual(top + 0.001);
  });

  it('move the elbow 5 cm further out, as the button says', () => {
    const elbow = (r: Robot) => Math.hypot(...r.joints.find((j) => j.name === 'm_link2_Revolute-7')!.origin.xyz);
    expect(elbow(parse(extendArm(COCO, 0.05))) - elbow(coco)).toBeCloseTo(0.05, 5);
  });

  it('are counted right beside the robot', () => {
    const now = setWheelRadius(COCO, 0.075), d = lineDiff(COCO, now), n = d.filter((l) => l.op === '+').length;
    expect(d.filter((l) => l.op === '-')).toHaveLength(n);
    expect(words(renderToStaticMarkup(<Changes before={COCO} now={now} />))).toContain(`${n} new lines (+) in place of ${n} old ones (−).`);
    const plate = addSensorMount(COCO);
    expect(words(renderToStaticMarkup(<Changes before={COCO} now={plate} />))).toContain(`${lineDiff(COCO, plate).filter((l) => l.op === '+').length} new lines (+).`);
    expect(words(renderToStaticMarkup(<Changes before={COCO} now={COCO} />))).toContain('Nothing yet.');
  });
});

describe('V9: the paper beside the robot', () => {
  it('says what the copy for Gazebo leaves out, each with its line and its reason', () => {
    const { removed, kept } = sanitizeForGazebo(COCO, new Set(coco.files.map((f) => f.path)));
    const count = (is: RegExp) => removed.filter((x) => is.test(x.what)).length;
    const said = words(renderToStaticMarkup(<ForGazebo robot={coco} text={COCO} found={[]} missing={[]} coco onLine={() => {}} />));
    expect(said).toContain(`it leaves out ${count(/^<sensor/)} sensors, ${count(/^<plugin/)} plugins and the motor drivers, because those start programs on your computer.`);
    expect(said).toContain('it neither sees nor drives there');
    expect(count(/^<sensor/) + count(/^<plugin/) + count(/^<ros2_control/)).toBe(removed.length);
    for (const x of removed) expect(said).toContain(`Line ${x.line}: ${x.why}.`);
    expect(kept).toEqual(['gz-sim-odometry-publisher-system']);
    expect(said).toContain('stays: it tells where the robot is.');
  });

  it('names the shape files that are not there, and the folder they belong in', () => {
    const lost = (missing: string[]) => words(renderToStaticMarkup(<Findings found={[]} missing={missing} left={[]} onLine={() => undefined} />));
    expect(lost(['package://tb3/models/base.dae', 'package://tb3/models/tire.dae'])).toContain('2 shapes are not drawn, because their files are not here: base.dae, tire.dae. Load a .zip that has them in tb3/models.');
    expect(lost(['package://a/x.stl', 'package://b/y.stl'])).toContain('Load them in one .zip with the robot’s file.');
    expect(lost(['mesh.stl'])).toContain('A shape is not drawn, because its file is not here: mesh.stl.');
    expect(lost([])).toBe('');   // (nothing is said when nothing is wrong)
  });

  it('names a line for every mistake', () => {
    const c = checkUrdf(COCO.replace('<parent link="base_footprint"/>', '<parent link="nope"/>')), said = words(renderToStaticMarkup(<Findings found={c.findings} missing={[]} left={[]} onLine={() => undefined} />));
    expect(c.findings.length).toBeGreaterThan(0);
    for (const f of c.findings) expect(said).toContain(`Line ${f.line}: ${f.message.replace(/\s+/g, ' ')}`);
  });
});

describe('V9: the changes, as a reader of files expects them', () => {
  it('each old line, then the new one, and only what differs is marked', () => {
    const html = renderToStaticMarkup(<Changes before={COCO} now={setWheelRadius(COCO, 0.075)} />), rows = [...html.matchAll(/<li data-op="(old|new)">(.*?)<\/li>/g)];
    expect(rows.length).toBeGreaterThan(20);
    rows.forEach(([, op], i) => expect(op).toBe(i % 2 ? 'new' : 'old'));
    expect([...rows[1][2].matchAll(/<mark>(.*?)<\/mark>/g)].map((m) => m[1])).toEqual(['0.03']);
    for (const [, op, row] of rows) if (op === 'new') { const m = [...row.matchAll(/<mark>(.*?)<\/mark>/g)].map((x) => x[1]); expect(m.length).toBeGreaterThan(0); for (const x of m) expect(x).toMatch(/^[-\d.e]+$/); }
  });
  it('keeps every line of the difference, and puts the old ones first where their number differs', () => {
    const now = addSensorMount(COCO), all = lineDiff(COCO, now), sorted = oldFirst(all), only = (op: string, xs: { op: string; text: string }[]) => xs.filter((l) => l.op === op).map((l) => l.text);
    for (const op of [' ', '+', '-']) expect(only(op, sorted)).toEqual(only(op, all));
    expect(oldFirst([{ op: '+', text: 'n1' }, { op: '-', text: 'o1' }, { op: '+', text: 'n2' }]).map((l) => l.text)).toEqual(['o1', 'n1', 'n2']);
  });
});

describe('V9: a part, opened', () => {
  const open = (r: Robot, name: string | null, isIt = true) => words(renderToStaticMarkup(<Parts robot={r} coco={isIt} values={Object.fromEntries(movable(r).map((j) => [j.name, 0]))} open={name} still={{ current: false }} onOpen={() => undefined} onJoint={() => undefined} onLine={() => undefined} edits={isIt ? { wheels: () => undefined, arm: () => undefined, mount: () => undefined } : null} />));

  it('says how it moves, what it weighs and where it is in the file', () => {
    const w = link(coco, 'wheel1'), j = coco.joints.find((x) => x.child === 'wheel1')!, said = open(coco, 'wheel1');
    expect(said).toContain(`${coco.links.length} parts, ${coco.joints.length} joints`);
    expect(said).toContain(`Its joint ${j.name} turns freely`);
    expect(said).toContain(`Mass ${mass(w.inertial!.mass)}`);
    expect(said).toContain(`In the file line ${w.line}, its joint line ${j.line}`);
    expect(COCO.split('\n')[w.line - 1]).toContain('<link name="wheel1">');
    expect(said).toContain(`Move the ${movable(coco).length} joints that can move`);
  });

  it('offers a change only on the part it changes, and none on another robot', () => {
    expect(open(coco, 'm_link2')).toContain('Make it 5 cm longer');
    expect(open(coco, 'chassis_link')).toContain('Add a sensor plate');
    expect(open(coco, 'wheel3')).toContain('Radius of all four wheels 5.85 cm');
    for (const l of ['m_link3', 'lidar_link', null]) expect(open(coco, l)).not.toMatch(/longer|sensor plate|all four wheels/);
    expect(open(coco, 'm_link2', false)).not.toContain('longer');
  });

  it('gives angles in degrees and lengths in centimetres, with a true minus sign', () => {
    const arm = coco.joints.find((j) => j.name === 'm_link2_Revolute-7')!;
    expect(place(arm, -Math.PI / 2)).toBe('−90°');
    expect(place({ ...arm, type: 'prismatic' }, 0.025)).toBe('2.5 cm');
    expect(shapes([{ line: 1, origin: { xyz: [0, 0, 0], rpy: [0, 0, 0] }, geometry: { kind: 'cylinder', radius: 0.05, length: 0.04 } }])).toBe('a cylinder, 10 cm across and 4 cm long');
    expect(shapes([])).toBe('none');
  });
});
