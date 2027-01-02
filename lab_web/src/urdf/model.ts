// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * V6.3 URDF Studio: a URDF's structure, checked. Pure (no DOM): the Studio's tree, inspector and error
 * list read this; the 3D view is built by urdf-loader from the same text, only after it passes here.
 *
 * Errors stop the robot being shown, except those that only a simulator minds (`physics`); warnings are shown beside it. Every finding
 * names its line. What is an error was taken from ROS's own reader and Gazebo's (docs/v8.0.1/data/urdf_readers.txt).
 */
import { kid, kids, parseXml, XmlError, type XmlNode } from './xml';
import { leftOut, noColour, sensorSlips, slips } from './slips';

export type JointType = 'revolute' | 'continuous' | 'prismatic' | 'fixed' | 'floating' | 'planar';
const JOINT_TYPES: JointType[] = ['revolute', 'continuous', 'prismatic', 'fixed', 'floating', 'planar'];

export interface Origin { xyz: [number, number, number]; rpy: [number, number, number] }
export type Geometry =
  | { kind: 'box'; size: [number, number, number] }
  | { kind: 'cylinder'; radius: number; length: number }
  | { kind: 'sphere'; radius: number }
  | { kind: 'mesh'; filename: string; scale: [number, number, number] };
export interface Shape { origin: Origin; geometry: Geometry | null; line: number; /** ROS and Gazebo leave it out, and so does the picture */ lost?: boolean }
export interface Inertial { origin: Origin; mass: number; inertia: { ixx: number; ixy: number; ixz: number; iyy: number; iyz: number; izz: number }; line: number; /** where the six numbers stand */ inertiaLine: number }
export interface Link { name: string; line: number; start: number; end: number; inertial: Inertial | null; visuals: Shape[]; collisions: Shape[] }
export interface Joint {
  name: string; type: JointType; line: number; start: number; end: number;
  parent: string; child: string; origin: Origin; axis: [number, number, number];
  limit: { lower: number; upper: number; effort: number; velocity: number } | null;
  mimic: string | null;
}
export interface Plugin { filename: string; name: string; line: number; allowed: boolean; why: string }
/** `physics`: the robot can be drawn, but no simulator can take it as it is. */
export interface Finding { level: 'error' | 'warning'; line: number; message: string; where?: string; physics?: true }
export interface Robot {
  name: string; links: Link[]; joints: Joint[]; root: string | null;
  /** every file the URDF names (meshes, textures): resolved only from an upload, never fetched */
  files: { path: string; line: number; kind: 'mesh' | 'texture' }[];
  plugins: Plugin[];
  /** <sensor> elements (dropped from a hosted spawn: rendering sensors cost CPU) */
  sensors: { name: string; type: string; line: number }[];
}
export interface Checked { robot: Robot | null; findings: Finding[] }

/**
 * Gazebo plugins an uploaded robot may keep in a hosted spawn (V6.5): exact system names, nothing with a
 * path. Everything else is stripped before Gazebo ever sees the file (sanitizeForGazebo).
 */
export const PLUGIN_ALLOWLIST: Record<string, string> = {
  'gz-sim-joint-state-publisher-system': 'it tells the joints’ angles',
  'gz-sim-joint-position-controller-system': 'it moves one joint',
  'gz-sim-diff-drive-system': 'it drives two wheels',
  'gz-sim-odometry-publisher-system': 'it tells where the robot is',
};

/** A number as ROS reads one; a word, a comma or nothing at all is none (NaN). `d` is for what is not written. */
const num = (s: string | undefined, d = 0) => (s === undefined ? d : /^\s*[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?\s*$/.test(s) ? Number(s) : NaN);
const vec3 = (s: string | undefined, d: [number, number, number]): [number, number, number] => {
  if (s === undefined) return d;
  const p = s.trim().split(/\s+/).map((v) => num(v));
  return p.length === 3 ? [p[0], p[1], p[2]] : [NaN, NaN, NaN];
};
const finite = (...v: number[]) => v.every(Number.isFinite);
/** Where a part stands on another; numbers that are none are a mistake on the <origin>'s own line. */
function originOf(n: XmlNode | null, push: (f: Finding) => void, says: string, where: string): Origin {
  const o: Origin = { xyz: vec3(n?.attrs.xyz, [0, 0, 0]), rpy: vec3(n?.attrs.rpy, [0, 0, 0]) };
  if (n && !finite(...o.xyz, ...o.rpy)) push({ level: 'error', line: n.line, message: `${says}: <origin> xyz and rpy need three numbers each`, where });
  else if (n) {
    const most = Math.max(...o.rpy.map(Math.abs)), far = Math.max(...o.xyz.map(Math.abs));
    if (most > 2 * Math.PI + .01) push({ level: 'warning', line: n.line, message: `${says}: rpy="${n.attrs.rpy}" is read as radians, which is ${Math.round(most / (2 * Math.PI))} turns. If degrees were meant: ${most} degrees are ${radians(most)}`, where });
    if (far > 2.5 * HUGE) push({ level: 'warning', line: n.line, message: `${says}: xyz="${n.attrs.xyz}" is ${far} m away. URDF counts in metres: ${far} mm are ${+(far / 1000).toPrecision(4)}`, where });
  }
  return o;
}

const huge = (n: XmlNode, what: string, size: number, way: string, push: (f: Finding) => void, where: string) => { if (size > HUGE) push({ level: 'warning', line: n.line, message: `${where}: this ${what} is ${size} m ${way}. URDF counts in metres: ${size} mm are ${+(size / 1000).toPrecision(4)}`, where }); };
function geometryOf(shape: XmlNode, push: (f: Finding) => void, where: string): Geometry | null {
  const g = kid(shape, 'geometry');
  if (!g) { push({ level: 'error', line: shape.line, message: `${where}: it has no <geometry>`, where }); return null; }
  const c = g.children[0];
  if (!c) { push({ level: 'error', line: g.line, message: `${where}: <geometry> is empty`, where }); return null; }
  if (c.tag === 'box') {
    const size = vec3(c.attrs.size, [NaN, NaN, NaN]);
    // (ROS and Gazebo read a side below zero: docs/v8.0.1/data/urdf_readers.txt)
    if (!finite(...size)) push({ level: 'error', line: c.line, message: `${where}: <box size="${c.attrs.size ?? ''}"> needs three positive numbers`, where });
    else if (size.some((v) => v <= 0)) push({ level: 'warning', line: c.line, message: `${where}: <box size="${c.attrs.size}"> has a side that is not above zero. No real part has such a size`, where });
    else huge(c, 'box', Math.max(...size), 'long', push, where);
    return { kind: 'box', size };
  }
  if (c.tag === 'cylinder' || c.tag === 'sphere') {
    const radius = num(c.attrs.radius, NaN), length = num(c.attrs.length, NaN);
    if (!finite(radius) || (c.tag === 'cylinder' && !finite(length))) push({ level: 'error', line: c.line, message: `${where}: <${c.tag}> needs a positive radius${c.tag === 'cylinder' ? ' and length' : ''}`, where });
    else if (!(radius > 0) || (c.tag === 'cylinder' && !(length > 0))) push({ level: 'warning', line: c.line, message: `${where}: <${c.tag}> has a radius${c.tag === 'cylinder' ? ' or length' : ''} that is not above zero. No real part has such a size`, where });
    else huge(c, c.tag === 'sphere' ? 'ball' : 'cylinder', Math.max(2 * radius, c.tag === 'cylinder' ? length : 0), 2 * radius >= (length || 0) ? 'across' : 'long', push, where);
    return c.tag === 'cylinder' ? { kind: 'cylinder', radius, length } : { kind: 'sphere', radius };
  }
  if (c.tag === 'mesh') {
    const filename = c.attrs.filename ?? '';
    if (!filename) push({ level: 'error', line: c.line, message: `${where}: <mesh> has no filename`, where });
    const scale = vec3(c.attrs.scale, [1, 1, 1]);
    if (!finite(...scale)) push({ level: 'error', line: c.line, message: `${where}: <mesh scale="${c.attrs.scale}"> needs three numbers, as in "0.001 0.001 0.001"`, where });
    return { kind: 'mesh', filename, scale };
  }
  push({ level: 'error', line: c.line, message: `${where}: unknown geometry <${c.tag}>`, where });
  return null;
}

type Three = [number, number, number];
/** The three principal moments of an inertia, smallest first, and the body's own axes that they belong to, right-handed (Jacobi's rotations). */
export function principalAxes({ ixx, ixy, ixz, iyy, iyz, izz }: Inertial['inertia']): { moments: Three; axes: [Three, Three, Three] } {
  const m = [[ixx, ixy, ixz], [ixy, iyy, iyz], [ixz, iyz, izz]], v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let sweep = 0; sweep < 12; sweep++) for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) {
    if (m[p][q] === 0) continue;
    const t0 = (m[q][q] - m[p][p]) / (2 * m[p][q]), t = Math.sign(t0 || 1) / (Math.abs(t0) + Math.hypot(t0, 1)), c = 1 / Math.hypot(t, 1), s = t * c, r = 3 - p - q;
    const [pp, qq, pq, pr, qr] = [m[p][p], m[q][q], m[p][q], m[p][r], m[q][r]];
    m[p][p] = pp - t * pq; m[q][q] = qq + t * pq; m[p][q] = m[q][p] = 0;
    m[p][r] = m[r][p] = c * pr - s * qr; m[q][r] = m[r][q] = s * pr + c * qr;
    for (const row of v) { const [a, b] = [row[p], row[q]]; row[p] = c * a - s * b; row[q] = s * a + c * b; }
  }
  const order = [0, 1, 2].sort((a, b) => m[a][a] - m[b][b]), [x, y] = order.map((k) => v.map((row) => row[k]));
  return { moments: order.map((k) => m[k][k]) as Three, axes: [x as Three, y as Three, [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]] };
}
export const principalMoments = (I: Inertial['inertia']) => principalAxes(I).moments;
/** Roll, pitch and yaw as ROS writes them: turned about x, then y, then z of the part it stands on. */
export function turned([r, p, y]: Three): number[][] {
  const [a, b, c, d, e, f] = [Math.cos(r), Math.sin(r), Math.cos(p), Math.sin(p), Math.cos(y), Math.sin(y)];
  return [[e * c, e * d * b - f * a, e * d * a + f * b], [f * c, f * d * b + e * a, f * d * a - e * b], [-d, c * b, c * a]];
}
const times = (A: number[][], B: number[][]) => A.map((row) => [0, 1, 2].map((k) => row[0] * B[0][k] + row[1] * B[1][k] + row[2] * B[2][k]));
const into = (R: number[][], [x, y, z]: Three) => R.map((row) => row[0] * x + row[1] * y + row[2] * z) as Three;
/** Where a part stands in the frame of another that it hangs from, and how it is turned there, with every joint at zero (m); nothing when it does not hang from it. */
export function poseOf(joints: readonly Joint[], link: string, from: string): { t: Three; R: number[][] } | null {
  const by = new Map(joints.map((j) => [j.child, j]));
  let at = link, pose = { t: [0, 0, 0] as Three, R: turned([0, 0, 0]) };
  for (let steps = 0; at !== from; steps++) {
    const j = by.get(at);
    if (!j || steps > joints.length) return null;
    pose = placed({ t: j.origin.xyz, R: turned(j.origin.rpy) }, pose); at = j.parent;
  }
  return pose;
}
/** What stands at `q` in a frame that itself stands at `p`. */
export const placed = (p: { t: Three; R: number[][] }, q: { t: Three; R: number[][] }) => ({ t: into(p.R, q.t).map((v, k) => v + p.t[k]) as Three, R: times(p.R, q.R) });
/** Can a real body have this inertia? Its principal moments are all at least zero, and none is more than the other two together. A thin rod has a moment of zero, and so have weights at points on one line. */
export function inertiaValid(I: Inertial['inertia']): boolean {
  if (!finite(I.ixx, I.ixy, I.ixz, I.iyy, I.iyz, I.izz)) return false;
  const [a, b, c] = principalMoments(I), room = 1e-12 * Math.abs(I.ixx + I.iyy + I.izz);
  return a >= -room && a + b >= c - room;   // (gz-math's MassMatrix3::IsValid allows about a thousandth of this room, and the equal sides too: what that means for one that is turned, see onEdge)
}
/** A moment that is zero, or as good as. */
const flat = (I: Inertial['inertia']) => principalMoments(I)[0] <= 1e-9 * Math.abs(I.ixx + I.iyy + I.izz);
/**
 * At the edge of what a real body can have (a moment of zero, or one as large as the other two together), and turned against the axes it is written along. Of such a
 * one Gazebo's library works the moments out, to about eight digits, and compares them to fifteen: it refuses about every second one. A millionth of room is enough
 * for it. Along the axes it compares the numbers themselves (docs/v8.0.1/data/gz_edge.txt).
 */
export function onEdge(I: Inertial['inertia']): boolean {
  const [a, b, c] = principalMoments(I), slant = Math.max(Math.abs(I.ixy), Math.abs(I.ixz), Math.abs(I.iyz));
  return slant > 1e-6 * Math.max(I.ixx, I.iyy, I.izz) && Math.min(a, a + b - c) < 1e-7 * (a + b + c);
}

/** Parts that no joint moves against each other, as one body. */
interface Body { top: Link; of: Link[]; mass: number; inertia: Inertial['inertia'] }
/** What each rigid piece of the robot weighs and how it resists being turned, the way sdformat adds its parts up: moved to the top part's own frame, about the middle of the mass. */
export function bodiesOf(links: readonly Link[], joints: readonly Joint[], kept: ReadonlySet<string> = new Set()): Body[] {
  const by = new Map(joints.map((j) => [j.child, j])), byName = new Map(links.map((l) => [l.name, l])), bodies = new Map<string, { of: Link[]; parts: { m: number; c: Three; I: number[][] }[] }>();
  for (const l of links) {
    let at = l, t: Three = [0, 0, 0], R = turned([0, 0, 0]);
    // up to the part that moves, or to the one they all hang from; what stands on a first part called "world" is no piece of it (Gazebo has a world already)
    for (let j = by.get(at.name); j && j.type === 'fixed' && !kept.has(j.name) && !(j.parent === 'world' && !by.has('world')); j = by.get(at.name)) {
      const up = turned(j.origin.rpy), o = j.origin.xyz;
      t = into(up, t).map((v, k) => v + o[k]) as Three; R = times(up, R); at = byName.get(j.parent)!;
    }
    const b = bodies.get(at.name) ?? { of: [], parts: [] }, i = l.inertial;
    bodies.set(at.name, b); b.of.push(l);
    if (!i) continue;
    const Q = times(R, turned(i.origin.rpy)), { ixx, ixy, ixz, iyy, iyz, izz } = i.inertia;
    b.parts.push({ m: i.mass, c: into(R, i.origin.xyz).map((v, k) => v + t[k]) as Three, I: times(times(Q, [[ixx, ixy, ixz], [ixy, iyy, iyz], [ixz, iyz, izz]]), [0, 1, 2].map((r) => Q.map((row) => row[r]))) });
  }
  return [...bodies].map(([name, { of, parts }]) => {
    const mass = parts.reduce((n, p) => n + p.m, 0), c = [0, 1, 2].map((k) => parts.reduce((n, p) => n + p.m * p.c[k], 0) / (mass || 1)), S = [0, 1, 2].map((a) => [0, 1, 2].map((b) => parts.reduce((n, p) => {
      const d = p.c.map((v, k) => v - c[k]);
      return n + p.I[a][b] + p.m * ((a === b ? d[0] ** 2 + d[1] ** 2 + d[2] ** 2 : 0) - d[a] * d[b]);
    }, 0)));
    return { top: byName.get(name)!, of, mass, inertia: { ixx: S[0][0], ixy: S[0][1], ixz: S[0][2], iyy: S[1][1], iyz: S[1][2], izz: S[2][2] } };
  });
}
/** Fixed joints that Gazebo is told to keep. */
const keptJoints = (root: XmlNode) => new Set(kids(root, 'gazebo').filter((g) => g.children.some((c) => (c.tag === 'preserveFixedJoint' || c.tag === 'disableFixedJointLumping') && /^\s*(true|1)\s*$/i.test(c.text))).map((g) => g.attrs.reference ?? ''));
/** Longer than any robot's part, in metres: millimetres that were written as metres. */
const HUGE = 20;
/** Heavier than any robot's part, in kilograms a litre: grams that were written as kilograms. */
const HEAVY = 25;
const radians = (degrees: number) => +((degrees * Math.PI) / 180).toPrecision(4);

/** A shape's size along its own axes and its volume; null for one that stands in a file of its own. */
function extentOf(g: Geometry | null): { size: Three; volume: number } | null {
  if (!g || g.kind === 'mesh') return null;
  if (g.kind === 'box') return { size: g.size, volume: g.size[0] * g.size[1] * g.size[2] };
  if (g.kind === 'sphere') return { size: [2 * g.radius, 2 * g.radius, 2 * g.radius], volume: (4 / 3) * Math.PI * g.radius ** 3 };
  return { size: [2 * g.radius, 2 * g.radius, g.length], volume: Math.PI * g.radius ** 2 * g.length };
}
/** How hard a solid body of this shape and mass is to turn, about the axis where it is hardest. */
function solid(g: Geometry | null, m: number): number {
  if (!g || g.kind === 'mesh') return NaN;
  if (g.kind === 'box') { const [a, b] = [...g.size].sort((x, y) => y - x); return (m * (a * a + b * b)) / 12; }
  if (g.kind === 'sphere') return 0.4 * m * g.radius ** 2;
  return Math.max((m * g.radius ** 2) / 2, (m * (3 * g.radius ** 2 + g.length ** 2)) / 12);
}
/** A mass or an inertia that this shape cannot have: grams written as kilograms, or numbers copied from another part. Nothing is said where a shape is not known here. */
function measured(l: Link, push: (f: Finding) => void) {
  const { mass, inertia, origin, inertiaLine, line } = l.inertial!, all = [...l.visuals, ...l.collisions], sizes = all.map((s) => extentOf(s.geometry));
  if (!all.length || !(mass > 0) || !finite(mass, ...Object.values(inertia), ...origin.xyz) || sizes.some((s) => !s || !finite(...s.size))) return;
  const sum = (from: number, n: number) => sizes.slice(from, from + n).reduce((v, s) => v + s!.volume, 0), litres = 1000 * Math.max(sum(0, l.visuals.length), sum(l.visuals.length, l.collisions.length)), each = mass / litres;
  if (litres < .01 || mass < .01) return;   // a small box or a few grams only stand for something: many good robots give a sensor or a frame round numbers
  if (each > HEAVY) { push({ level: 'warning', line, message: `link "${l.name}": ${mass} kg in a shape of ${+litres.toPrecision(2)} litres would be ${Math.round(each)} kg a litre, and lead is 11. URDF counts in kilograms: ${mass} g are ${+(mass / 1000).toPrecision(4)}`, where: l.name }); return; }
  if (!inertiaValid(inertia)) return;   // no body at all has it: that is said already
  // no piece of the part is farther from the middle of its mass than the farthest corner of its shapes
  const far = Math.max(...all.map((s, i) => { const R = turned(s.origin.rpy), h = sizes[i]!.size.map((v) => v / 2); return Math.max(...[-1, 1].flatMap((a) => [-1, 1].flatMap((b) => [-1, 1].map((c) => { const p = into(R, [a * h[0], b * h[1], c * h[2]]); return Math.hypot(...p.map((v, k) => v + s.origin.xyz[k] - origin.xyz[k])); })))); }));
  const most = principalMoments(inertia)[2], can = mass * far * far;
  if (most > can * 1.001) push({ level: 'warning', line: inertiaLine, message: `link "${l.name}": its inertia, ${+most.toPrecision(3)}, is larger than ${mass} kg can have in this shape, which is ${+can.toPrecision(2)} at most. Was it copied from another part?`, where: l.name });
}
/** The three principal moments, with as many digits as it takes to see what is wrong with them. */
function momentsOf(I: Inertial['inertia']): string[] {
  const m = principalMoments(I);
  for (let digits = 3; ; digits++) { const s = m.map((v) => String(+v.toPrecision(digits))), [a, b, c] = s.map(Number); if (digits > 12 || a < 0 || a + b < c) return s; }
}
/** The joints that hang on each part. */
function hanging(joints: readonly Joint[]): Map<string, Joint[]> {
  const out = new Map<string, Joint[]>();
  for (const j of joints) out.set(j.parent, [...(out.get(j.parent) ?? []), j]);
  return out;
}
/** The joints that a simulator leaves out, each with the part on whose account: one that moves and weighs nothing goes with its joint and with all that hangs on it. */
function leftWith(links: readonly Link[], joints: readonly Joint[], kept: ReadonlySet<string>): Map<string, string> {
  const up = new Map(joints.map((j) => [j.child, j])), under = hanging(joints), out = new Map<string, string>();
  const go = (j: Joint, part: string) => { if (out.has(j.name)) return; out.set(j.name, part); for (const k of under.get(j.child) ?? []) go(k, part); };
  for (const b of bodiesOf(links, joints, kept)) { const j = up.get(b.top.name); if (j && !(b.mass > 0)) go(j, b.top.name); }
  return out;
}
/** What a simulator makes of the masses: a base without any stops it, a moving part without any is left out with what hangs on it, an impossible inertia stops it when the whole piece has one. */
function weigh(root: XmlNode, links: Link[], joints: Joint[], push: (f: Finding) => void) {
  const kept = keptJoints(root);
  const up = new Map(joints.map((j) => [j.child, j])), under = hanging(joints), below = (name: string): number => (under.get(name) ?? []).reduce((n, j) => n + 1 + below(j.child), 0);
  const impossible = (l: Link) => `link "${l.name}": this inertia is impossible for a real body. Its principal moments are ${momentsOf(l.inertial!.inertia).join(', ').replace(/, ([^,]*)$/, ' and $1')}; each must be at least zero, and at most the other two together`;
  const none = (I: Inertial['inertia']) => Object.values(I).every((v) => v === 0);
  const onWorld = (name: string) => { const j = up.get(name); return j?.type === 'fixed' && !kept.has(j.name) && j.parent === 'world' && !up.has('world'); };
  // on a world, somebody has to weigh something: Gazebo refuses a robot of which nothing is left
  const bodies = bodiesOf(links, joints, kept), first = bodies.filter((b) => up.get(b.top.name)?.parent === 'world' && !up.has('world')), empty = first.length && !first.some((b) => b.mass > 0) ? first[0].top.name : null;
  for (const b of bodies) {
    const { top, of } = b, odd = of.filter((l) => l.inertial && !none(l.inertial.inertia) && !inertiaValid(l.inertial.inertia)), line = (l: Link) => l.inertial?.line ?? l.line;
    if (!(b.mass > 0)) {
      const hangs = below(top.name);
      if (!up.has(top.name) || (onWorld(top.name) && hangs) || top.name === empty) { if (top.name !== 'world') push({ level: 'error', line: line(top), message: `link "${top.name}" has no mass, and neither has anything fixed to it: Gazebo needs a base that weighs something, and refuses the robot`, where: top.name, physics: true }); }
      else push({ level: 'warning', line: line(top), message: `link "${top.name}" ${onWorld(top.name) ? 'stands on "world"' : up.get(top.name)!.type === 'fixed' ? 'is kept apart' : 'moves'} but has no mass: Gazebo leaves it out${hangs ? `, and the ${hangs === 1 ? 'part that hangs' : `${hangs} parts that hang`} on it` : ''}`, where: top.name });
      continue;
    }
    const wrong = !none(b.inertia) && !inertiaValid(b.inertia), weighs = of.filter((l) => l.inertial);
    // (Gazebo keeps the numbers of a part that is alone as they are written; several it adds up along the first one's axes)
    const thin = !wrong && !none(b.inertia) && flat(b.inertia), edge = !wrong && !none(b.inertia) && onEdge(weighs.length === 1 && weighs[0] === top ? top.inertial!.inertia : b.inertia);
    for (const l of odd) push(wrong ? { level: 'error', line: l.inertial!.inertiaLine, message: impossible(l), where: l.name, physics: true }
      : { level: 'warning', line: l.inertial!.inertiaLine, message: `${impossible(l)}. Gazebo adds it to ${l === top ? 'what is fixed to it' : `"${top.name}", to which it is fixed`}, and takes the sum`, where: l.name });
    if (wrong && !odd.length) push({ level: 'error', line: line(top), message: `link "${top.name}" and what is fixed to it have an impossible inertia together`, where: top.name, physics: true });
    if (none(b.inertia)) push({ level: 'warning', line: line(top), message: `link "${top.name}" weighs something, but its inertia is zero: a simulator turns it without any effort`, where: top.name });
    else if (thin || edge) {
      const what = of.length === 1 ? `link "${top.name}": ${thin ? 'one of its principal moments is zero, as for a thin rod' : 'its largest principal moment is as large as the other two together, as for a plate without thickness'}`
        : `link "${top.name}" and what is fixed to it have ${thin ? 'a principal moment of zero together, as weights at points on one line have' : 'a largest principal moment as large as the other two together'}`;
      push({ level: 'warning', line: of.length === 1 ? top.inertial!.inertiaLine : line(top), where: top.name, message: `${what}. ${!edge ? 'ROS and Gazebo take it, but a simulator turns it about that axis without any effort'
        : `ROS takes it, but Gazebo works the moments out with some rounding, and refuses about every second robot like this. ${thin ? 'A small moment instead of zero helps: a millionth of the largest is enough' : 'A little less helps: a millionth is enough'}`}` });
    }
    else if (of.length === 1 && b.mass > .01 && !wrong) {
      const shapes = [...top.visuals, ...top.collisions].map((s) => s.geometry), as = Math.max(...shapes.map((g) => solid(g, b.mass))), has = principalMoments(b.inertia)[2];
      // (a shape in millimetres and a mass in grams have been told already)
      const odd = shapes.some((g) => Math.max(...(extentOf(g)?.size ?? [0])) > HUGE) || b.mass / (1000 * Math.max(...shapes.map((g) => extentOf(g)?.volume ?? 0))) > HEAVY;
      if (shapes.length && Number.isFinite(as) && !odd && has < as / 20) push({ level: 'warning', line: top.inertial!.inertiaLine, message: `link "${top.name}": its inertia, ${+has.toPrecision(3)}, is far too small for ${+b.mass.toPrecision(3)} kg in this shape. A solid one would have about ${+as.toPrecision(2)}. What is so easy to turn shakes in a simulator. Was only the mass changed?`, where: top.name });
    }
    for (const l of of) if (l !== top && !l.inertial && (l.visuals.length || l.collisions.length)) push({ level: 'warning', line: l.line, message: `link "${l.name}" has no <inertial>: Gazebo makes it one piece with "${top.name}", to which it is fixed`, where: l.name });
  }
}

export function checkUrdf(text: string, opts: { maxBytes?: number } = {}): Checked {
  const findings: Finding[] = [];
  const push = (f: Finding) => findings.push(f);
  const maxBytes = opts.maxBytes ?? 2_000_000;
  if (text.length > maxBytes) return { robot: null, findings: [{ level: 'error', line: 1, message: `the URDF is ${(text.length / 1e6).toFixed(1)} MB; the limit is ${(maxBytes / 1e6).toFixed(0)} MB` }] };
  let root: XmlNode;
  try { root = parseXml(text); } catch (e) {
    return { robot: null, findings: [{ level: 'error', line: e instanceof XmlError ? e.line : 1, message: e instanceof XmlError ? e.message.replace(/^line \d+: /, '') : String(e) }] };
  }
  // (the picture's own reader refuses it, so it is drawn without: sanitize.ts)
  const before = /^\ufeff?(\s+)<\?xml/.exec(text);
  if (before) push({ level: 'warning', line: before[1].split('\n').length, message: 'nothing may stand before <?xml, not even an empty line. ROS and Gazebo let it pass, but xacro and other tools stop there' });
  if (root.tag !== 'robot') {
    const xacro = /xmlns:xacro|<xacro:/.test(text);
    return { robot: null, findings: [{ level: 'error', line: root.line, message: xacro ? 'this looks like xacro; this page reads plain URDF (run `xacro file.xacro > file.urdf` first)' : `the root element is <${root.tag}>, not <robot>` }] };
  }
  // leftover xacro: an <xacro:...> element, or ${...} / $(...) in an attribute (text inside a plugin's
  // <parameters> may legitimately hold $(find ...), which the plugin substitutes at run time)
  let xacroLine = 0;
  const findXacro = (n: XmlNode) => {
    if (xacroLine) return;
    if (n.tag.startsWith('xacro:') || Object.values(n.attrs).some((v) => /\$\{|\$\(/.test(v))) { xacroLine = n.line; return; }
    n.children.forEach(findXacro);
  };
  findXacro(root);
  if (xacroLine) push({ level: 'error', line: xacroLine, message: 'this file still contains xacro (${...}, $(...) or <xacro:...>): this page reads plain URDF. Expand it with `xacro file.xacro > file.urdf` first.' });

  const links: Link[] = [], light = new Set<string>();   // parts whose mass ROS and Gazebo cannot read
  const seen = new Map<string, number>();
  for (const l of kids(root, 'link')) {
    const name = l.attrs.name ?? '';
    if (!name) { push({ level: 'error', line: l.line, message: '<link> without a name' }); continue; }
    if (seen.has(name)) push({ level: 'error', line: l.line, message: `link "${name}" is defined twice (first on line ${seen.get(name)})`, where: name });
    seen.set(name, l.line);
    const ine = kid(l, 'inertial');
    let inertial: Inertial | null = null;
    if (ine) {
      const m = kid(ine, 'mass'), it = kid(ine, 'inertia');
      const mass = num(m?.attrs.value, NaN);
      const of = (k: string) => num(it?.attrs[k], NaN), inertia = { ixx: of('ixx'), ixy: of('ixy'), ixz: of('ixz'), iyy: of('iyy'), iyz: of('iyz'), izz: of('izz') };
      inertial = { origin: originOf(kid(ine, 'origin'), push, `link "${name}" inertial`, name), mass, inertia, line: ine.line, inertiaLine: (it ?? ine).line };
      if (!m || Number.isNaN(mass)) push({ level: 'error', line: (m ?? ine).line, message: `link "${name}": <mass value> must be a number`, where: name });
      else if (mass < 0) push({ level: 'warning', line: m.line, message: `link "${name}": <mass value> is below zero`, where: name });
      if (!it) push({ level: 'error', line: ine.line, message: `link "${name}": <inertial> has no <inertia>`, where: name });
      else if (!finite(...Object.values(inertia))) push({ level: 'error', line: it.line, message: `link "${name}": <inertia> needs six numbers: ixx, ixy, ixz, iyy, iyz and izz`, where: name });
    }
    const shapes = (tag: 'visual' | 'collision') => kids(l, tag).map((s) => ({ origin: originOf(kid(s, 'origin'), push, `link "${name}" ${tag}`, name), geometry: geometryOf(s, push, `link "${name}" ${tag}`), line: s.line, ...(leftOut(s) && { lost: true }) }));
    links.push({ name, line: l.line, start: l.start, end: l.end, inertial, visuals: shapes('visual'), collisions: shapes('collision') });
    if (ine && leftOut(ine)) light.add(name);
    if (ine) measured(links[links.length - 1], push);
  }
  if (!links.length) push({ level: 'error', line: root.line, message: 'the robot has no <link>' });
  const linkNames = new Set(links.map((l) => l.name));

  const joints: Joint[] = [];
  const jseen = new Map<string, number>();
  const parentOf = new Map<string, string>(), follows: { name: string; whom: string; line: number; times: number; plus: number }[] = [];
  for (const j of kids(root, 'joint')) {
    const name = j.attrs.name ?? '', type = (j.attrs.type ?? '') as JointType;
    if (!name) { push({ level: 'error', line: j.line, message: '<joint> without a name' }); continue; }
    if (jseen.has(name)) push({ level: 'error', line: j.line, message: `joint "${name}" is defined twice (first on line ${jseen.get(name)})`, where: name });
    jseen.set(name, j.line);
    if (type === 'floating' || type === 'planar') push({ level: 'error', line: j.line, message: `joint "${name}": Gazebo cannot read a ${type} joint and refuses the robot. ROS’s robot_state_publisher takes it as fixed, and so does this picture`, where: name, physics: true });
    if (!JOINT_TYPES.includes(type)) push({ level: 'error', line: j.line, message: `joint "${name}": type "${j.attrs.type ?? ''}" is not one of ${JOINT_TYPES.join(', ')}`, where: name });
    const parent = kid(j, 'parent')?.attrs.link ?? '', child = kid(j, 'child')?.attrs.link ?? '';
    if (!linkNames.has(parent)) push({ level: 'error', line: (kid(j, 'parent') ?? j).line, message: `joint "${name}": unknown parent link "${parent}"`, where: name });
    if (!linkNames.has(child)) push({ level: 'error', line: (kid(j, 'child') ?? j).line, message: `joint "${name}": unknown child link "${child}"`, where: name });
    if (parent && parent === child) push({ level: 'error', line: j.line, message: `joint "${name}" joins link "${parent}" to itself`, where: name });
    if (child && parentOf.has(child)) push({ level: 'error', line: j.line, message: `link "${child}" has two parents ("${parentOf.get(child)}" and "${parent}"): a URDF must be a tree`, where: name });
    else if (child) parentOf.set(child, parent);
    const ax = kid(j, 'axis');
    let axis = vec3(ax?.attrs.xyz, [1, 0, 0]);
    const an = Math.hypot(...axis);
    if (type !== 'fixed' && type !== 'floating' && ax && ax.attrs.xyz === undefined) push({ level: 'error', line: ax.line, message: `joint "${name}": <axis> has no xyz. ROS takes 1 0 0, Gazebo refuses the robot`, where: name, physics: true });
    else if (type !== 'fixed' && type !== 'floating' && !finite(...axis)) push({ level: 'error', line: (ax ?? j).line, message: `joint "${name}": the axis must be a non-zero vector`, where: name });
    else if (type !== 'fixed' && type !== 'floating' && an < 1e-9) push({ level: 'error', line: (ax ?? j).line, message: `joint "${name}": <axis xyz="${ax?.attrs.xyz ?? ''}"> points nowhere. ROS takes it, Gazebo refuses the robot`, where: name, physics: true });
    else if (an > 0 && Math.abs(an - 1) > 1e-3) { push({ level: 'warning', line: (ax ?? j).line, message: `joint "${name}": the axis is not a unit vector (length ${an.toFixed(3)}); it is normalised`, where: name }); axis = [axis[0] / an, axis[1] / an, axis[2] / an]; }
    const lim = kid(j, 'limit');
    let limit: Joint['limit'] = null;
    if (lim) {
      limit = { lower: num(lim.attrs.lower, 0), upper: num(lim.attrs.upper, 0), effort: num(lim.attrs.effort, NaN), velocity: num(lim.attrs.velocity, NaN) };
      if (!finite(limit.lower, limit.upper)) push({ level: 'error', line: lim.line, message: `joint "${name}": lower and upper limits must be numbers`, where: name });
      else if (type === 'revolute' || type === 'prismatic') {
        // (ROS reads them as they are, Gazebo swaps the two, of either kind of joint: docs/v8.0.1/data/urdf_readers.txt)
        const { lower, upper, effort, velocity } = limit, most = Math.max(Math.abs(lower), Math.abs(upper)), still = [effort === 0 && 'effort 0', velocity === 0 && 'velocity 0'].filter(Boolean).join(' and ');
        const away = ['lower', 'upper'].filter((k) => lim.attrs[k] === undefined), stop = away.length ? '. ROS’s joint_state_publisher stops at such a file' : '';
        if (lower > upper && !away.length) push({ level: 'warning', line: lim.line, message: `joint "${name}": lower limit ${lower} is above upper limit ${upper}. ROS takes the file, and Gazebo swaps the two`, where: name });
        if (lower === 0 && upper === 0) push({ level: 'warning', line: lim.line, message: `joint "${name}": lower and upper are both 0${away.length === 2 ? ', as they are when they are not written' : away.length ? `, as ${away[0]} is when it is not written` : ''}, so it never moves${stop}`, where: name });
        else if (away.length) push({ level: 'warning', line: lim.line, message: `joint "${name}": ${away[0]} is not written, and counts as 0${stop}`, where: name });
        else if (type === 'revolute' && most > 4 * Math.PI + 1e-3) push({ level: 'warning', line: lim.line, message: `joint "${name}": its limits, ${lower} to ${upper}, are read as radians, which is ${Math.round(most / (2 * Math.PI))} turns. If degrees were meant: ${most} degrees are ${radians(most)}`, where: name });
        else if (type === 'prismatic' && most > HUGE) push({ level: 'warning', line: lim.line, message: `joint "${name}" slides up to ${most} m. URDF counts in metres: ${most} mm are ${+(most / 1000).toPrecision(4)}`, where: name });
        if (still) push({ level: 'warning', line: lim.line, message: `joint "${name}": ${still} means a motor ${effort === 0 ? 'without strength' : 'that stands still'}. In a simulator it cannot move the joint`, where: name });
      }
      if (!finite(limit.effort, limit.velocity)) push({ level: 'error', line: lim.line, message: `joint "${name}": <limit> needs effort and velocity`, where: name });
      if (limit.effort < 0) push({ level: 'warning', line: lim.line, message: `joint "${name}": effort ${limit.effort} is below zero. Gazebo takes that for no limit at all`, where: name });
      if (limit.velocity < 0) push({ level: 'warning', line: lim.line, message: `joint "${name}": velocity ${limit.velocity} is below zero, which no top speed can be`, where: name });
    } else if (type === 'revolute' || type === 'prismatic') push({ level: 'error', line: j.line, message: `joint "${name}": a ${type} joint needs <limit lower upper effort velocity>`, where: name });
    for (const [tag, has] of [['dynamics', ['damping', 'friction']], ['mimic', ['multiplier', 'offset']], ['safety_controller', ['soft_lower_limit', 'soft_upper_limit', 'k_position', 'k_velocity']], ['calibration', ['rising', 'falling']]] as const) {
      const n = kid(j, tag), bad = n ? has.filter((k) => Number.isNaN(num(n.attrs[k]))) : [];
      if (n && bad.length) push({ level: 'error', line: n.line, message: `joint "${name}": <${tag}> ${bad.join(' and ')} must be a number`, where: name });
      if (n && tag === 'safety_controller' && n.attrs.k_velocity === undefined) push({ level: 'error', line: n.line, message: `joint "${name}": <safety_controller> needs k_velocity`, where: name });
    }
    const mim = kid(j, 'mimic'), mimic = mim?.attrs.joint || null;
    if (mim && !mimic) push({ level: 'error', line: mim.line, message: `joint "${name}": <mimic> names no joint to follow`, where: name });
    else if (mim) follows.push({ name, whom: mimic!, line: mim.line, times: num(mim.attrs.multiplier, 1), plus: num(mim.attrs.offset, 0) });
    joints.push({ name, type, line: j.line, start: j.start, end: j.end, parent, child, origin: originOf(kid(j, 'origin'), push, `joint "${name}"`, name), axis, limit, mimic });
  }
  // names that Gazebo keeps for itself
  const reserved = (what: string, name: string, line: number) => {
    const why = name.includes('::') ? 'it uses "::" to join the names of a model and its parts' : /^__.*__$/.test(name) ? 'names between __ and __ are its own' : null;
    if (why) push({ level: 'error', line, message: `${what} "${name}": Gazebo refuses the robot, because ${why}. ROS takes the name`, where: name, physics: true });
  };
  for (const l of links) { reserved('link', l.name, l.line); if (l.name === 'world' && parentOf.has('world')) push({ level: 'error', line: l.line, message: 'link "world" hangs on another part: Gazebo refuses the robot, because only the first part may be called world', where: l.name, physics: true }); }
  for (const j of joints) { reserved('joint', j.name, j.line); if (linkNames.has(j.name)) push({ level: 'error', line: j.line, message: `joint "${j.name}" has the same name as a part. ROS takes it, Gazebo refuses the robot`, where: j.name, physics: true }); }
  const round = circles(joints), told = new Set(round.flat());
  // the one it follows can take it past its own stops: ROS shows it there (robot_state_publisher does not look at them), a simulator holds it back
  // (one that follows another goes as far as that one is taken, whatever its own limits say)
  const reach = (name: string): [number, number] | null => {
    const j = joints.find((x) => x.name === name), f = told.has(name) ? undefined : follows.find((x) => x.name === name);
    if (f) { const lead = reach(f.whom); return lead && lead.map((v) => v * f.times + f.plus).sort((a, b) => a - b) as [number, number]; }
    return !j?.limit || j.type === 'continuous' || j.type === 'fixed' ? null : stops(j.limit);
  };
  for (const f of follows) {
    const own = joints.find((j) => j.name === f.name)!, taken = told.has(f.name) ? null : reach(f.name);
    if (!own.limit || own.type === 'continuous' || !taken) continue;
    const [from, to] = taken, [lo, hi] = stops(own.limit), show = (v: number) => String(Number(v.toFixed(4)) || 0);
    if (from < lo - 1e-3 || to > hi + 1e-3) push({ level: 'warning', line: f.line, message: `joint "${f.name}" follows "${f.whom}" and would ${own.type === 'prismatic' ? 'slide' : 'turn'} from ${show(from)} to ${show(to)}, beyond its own limits of ${show(lo)} to ${show(hi)}: ROS shows it there, a simulator may stop it`, where: f.name });
  }

  // the tree: exactly one root, no loop, every link reached
  const roots = links.filter((l) => !parentOf.has(l.name)).map((l) => l.name);
  if (links.length && roots.length === 0) push({ level: 'error', line: root.line, message: 'every link has a parent: the joints form a loop' });
  if (roots.length > 1) push({ level: 'error', line: links.find((l) => l.name === roots[1])!.line, message: `more than one root link (${roots.slice(0, 4).join(', ')}${roots.length > 4 ? ', …' : ''}): every link but one needs a joint to a parent` });
  for (const l of links) {
    const path = new Set<string>(); let at: string | undefined = l.name;
    while (at !== undefined && parentOf.has(at)) {
      if (path.has(at)) { push({ level: 'error', line: l.line, message: `the joints loop back through link "${at}"`, where: at }); break; }
      path.add(at); at = parentOf.get(at);
    }
  }

  // masses and inertias: Gazebo makes one body of the parts that are fixed to each other, and judges the whole (docs/v8.0.1/data/urdf_lumps.json)
  if (roots.length === 1 && !findings.some((f) => f.level === 'error' && !f.physics)) {
    weigh(root, links.map((l) => (light.has(l.name) ? { ...l, inertial: null } : l)), joints, push);
    const kept = keptJoints(root), piece = new Map(bodiesOf(links, joints, kept).flatMap((b) => b.of.map((l) => [l.name, b.top.name])));
    sensorSlips(root, (link) => piece.get(link) ?? link, new Map(joints.map((j) => [j.name, j])), kept, push);
  }

  // Gazebo looks for the joint that another one follows among those that it has. It has none that is fixed (both parts are one piece), and none that moves a
  // part without mass, or hangs on one. Whoever is gone in such a way, or is fixed, follows nobody and is not asked (docs/v8.0.1/data/urdf_odd.txt)
  const by = new Map(joints.map((j) => [j.name, j])), kept = keptJoints(root), whole = roots.length === 1 && !findings.some((f) => f.level === 'error' && !f.physics);
  const gone = whole ? leftWith(links.map((l) => (light.has(l.name) ? { ...l, inertial: null } : l)), joints, kept) : new Map<string, string>(), asked = (name: string) => by.get(name)?.type !== 'fixed' && !gone.has(name);
  for (const names of round) {
    const line = follows.find((f) => f.name === names[0])!.line, all = names.map((n) => `"${n}"`).join(', ').replace(/, ([^,]*)$/, ' and $1');
    if (names.length > 1 && !names.some((n) => by.get(n)?.type === 'fixed')) push({ level: 'warning', line, message: `joints ${all} follow each other, so nothing moves them, and ROS’s joint_state_publisher stops`, where: names[0] });
    else if (names.length === 1 && asked(names[0])) push({ level: 'error', line, message: `joint ${all} follows itself: Gazebo refuses the robot`, where: names[0], physics: true });
  }
  for (const f of follows) {
    const lead = by.get(f.whom), without = gone.get(f.whom), no = `finds no "${f.whom}" any more and refuses the robot`;
    if (!asked(f.name) || f.whom === f.name) continue;
    if (!jseen.has(f.whom)) push({ level: 'warning', line: f.line, message: `joint "${f.name}" follows joint "${f.whom}", which is not in this file: it stays where it is, and Gazebo refuses the robot`, where: f.name });
    else if (lead?.type === 'fixed' && !kept.has(f.whom)) push({ level: 'error', line: f.line, message: `joint "${f.name}" follows "${f.whom}", which is fixed. Gazebo makes one piece of what a fixed joint holds, ${no}`, where: f.name, physics: true });
    else if (without !== undefined) push({ level: 'error', line: f.line, message: `joint "${f.name}" follows "${f.whom}", which ${lead?.child === without ? 'moves' : 'hangs on'} "${without}", a part without mass. Gazebo leaves both out, ${no}`, where: f.name, physics: true });
  }
  slips(root, linkNames, new Set(jseen.keys()), push);

  if (!root.attrs.name) push({ level: 'error', line: root.line, message: 'the robot has no name. ROS and Gazebo refuse a file without one, as in <robot name="my_robot">', physics: true });

  // colours: a material is defined where it has a colour or a picture, at the top or inside any part, and used by its name elsewhere
  const defined = new Set<string>(), used = new Map<string, number>();
  const walkM = (n: XmlNode) => {
    if (n.tag === 'material' && n.attrs.name !== undefined) { if (kid(n, 'color') || kid(n, 'texture')) defined.add(n.attrs.name); else if (n.attrs.name && !used.has(n.attrs.name)) used.set(n.attrs.name, n.line); }
    if (n.tag === 'material') for (const c of kids(n, 'color')) {
      const v = (c.attrs.rgba ?? '').trim().split(/\s+/).map((x) => num(x, NaN));
      if (v.some(Number.isNaN)) push({ level: 'error', line: c.line, message: `material "${n.attrs.name ?? ''}": <color rgba="${c.attrs.rgba ?? ''}"> needs four numbers from 0 to 1` });
      else if (v.length !== 4 || v.some((x) => x < 0 || x > 1)) push({ level: 'warning', line: c.line, message: `material "${n.attrs.name ?? ''}": ROS does not read the colour "${c.attrs.rgba}". It needs four numbers from 0 to 1: red, green, blue and how solid it is` });
      else if (noColour(c)) push({ level: 'warning', line: c.line, message: `material "${n.attrs.name ?? ''}": ROS and Gazebo do not read its colour, because ${noColour(c)}` });
    }
    n.children.forEach(walkM);
  };
  for (const n of root.children) if (n.tag !== 'gazebo') walkM(n);
  const atTop = new Map<string, number>();
  for (const m of kids(root, 'material')) {
    const name = m.attrs.name ?? '', first = atTop.get(name);
    if (first !== undefined) push({ level: 'error', line: m.line, message: `material "${name}" is defined twice (first on line ${first}): ROS and Gazebo refuse the file`, physics: true });
    else atTop.set(name, m.line);
  }
  // a name has one colour for the whole robot: the one at the top, wherever that stands, or else the first in a part
  const colours = new Map<string, { line: number; rgba: number[]; top: boolean }[]>(), collect = (n: XmlNode, top: boolean) => {
    const c = n.tag === 'material' && n.attrs.name ? kid(n, 'color') : null, rgba = c && !noColour(c) ? (c.attrs.rgba ?? '').trim().split(/\s+/).map(Number) : [];
    if (rgba.length === 4 && finite(...rgba)) colours.set(n.attrs.name!, [...(colours.get(n.attrs.name!) ?? []), { line: n.line, rgba, top }]);
    n.children.forEach((k) => collect(k, false));
  };
  for (const n of root.children) if (n.tag === 'link' || n.tag === 'material') collect(n, true);
  for (const [name, all] of colours) {
    const shown = all.find((c) => c.top) ?? all[0], other = all.find((c) => c !== shown && !c.top && c.rgba.some((v, k) => v !== shown.rgba[k]));
    if (other) push({ level: 'warning', line: other.line, message: `material "${name}" has a colour of its own here and another one on line ${shown.line}. ROS and Gazebo take that one everywhere` });
  }
  for (const [name, line] of used) if (!defined.has(name)) push({ level: 'warning', line, message: `material "${name}" is used here but defined nowhere, so the part has no colour of its own` });

  const files: Robot['files'] = [];
  const walk = (n: XmlNode) => {
    if (n.tag === 'mesh' && n.attrs.filename) files.push({ path: n.attrs.filename, line: n.line, kind: 'mesh' });
    if (n.tag === 'texture' && n.attrs.filename) files.push({ path: n.attrs.filename, line: n.line, kind: 'texture' });
    n.children.forEach(walk);
  };
  walk(root);
  const plugins: Plugin[] = [], sensors: Robot['sensors'] = [];
  const walkG = (n: XmlNode) => {
    if (n.tag === 'plugin') {
      // a Gazebo plugin names its library in `filename`; a ros2_control hardware plugin names it in its text
      const filename = n.attrs.filename ?? n.text.trim(), allowed = !!n.attrs.filename && filename in PLUGIN_ALLOWLIST;
      plugins.push({ filename, name: n.attrs.name ?? '', line: n.line, allowed, why: allowed ? PLUGIN_ALLOWLIST[filename] : 'a plugin is a program, and this one is unknown here' });
    }
    if (n.tag === 'sensor') sensors.push({ name: n.attrs.name ?? '', type: n.attrs.type ?? '', line: n.line });
    n.children.forEach(walkG);
  };
  walkG(root);
  for (const f of files) if (/^(https?|ftp|file|data):/i.test(f.path) || f.path.startsWith('//')) push({ level: 'warning', line: f.line, message: `"${f.path}" points outside your files: it is never fetched (only files you upload are used)` });
  const gz = files.find((f) => f.path.startsWith('model://'));
  if (gz) push({ level: 'warning', line: gz.line, message: `"${gz.path}": Gazebo finds a file by such a name, RViz does not. package:// works in both` });

  return { robot: { name: root.attrs.name ?? 'robot', links, joints, root: roots.length === 1 ? roots[0] : null, files, plugins, sensors }, findings };
}

/** Joints that follow each other in a circle, or themselves: each circle once, from the joint that comes first in the file. */
export function circles(joints: readonly Joint[]): string[][] {
  const whom = new Map(joints.filter((j) => j.mimic).map((j) => [j.name, j.mimic!])), out: string[][] = [], seen = new Set<string>();
  for (const name of whom.keys()) {
    const path: string[] = [];
    for (let at: string | undefined = name; at !== undefined && !seen.has(at); at = whom.get(at)) { const k = path.indexOf(at); if (k >= 0) { out.push(path.slice(k)); break; } path.push(at); }
    path.forEach((n) => seen.add(n));
  }
  return out;
}

/** A joint's two limits, the smaller first, as Gazebo takes them when the file has them the wrong way round. */
export const stops = (l: { lower: number; upper: number }): [number, number] => (l.lower > l.upper ? [l.upper, l.lower] : [l.lower, l.upper]);

/** The joints a slider can move: revolute, continuous and prismatic (mimic joints follow theirs). */
export const movable = (r: Robot) => r.joints.filter((j) => (j.type === 'revolute' || j.type === 'continuous' || j.type === 'prismatic') && !j.mimic);

/** Children of each link, for the tree view (joint, child link). */
export function treeOf(r: Robot): Map<string, Joint[]> {
  const m = new Map<string, Joint[]>();
  for (const j of r.joints) { const a = m.get(j.parent) ?? []; a.push(j); m.set(j.parent, a); }
  return m;
}
