// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * V6.3 URDF Studio: a URDF's structure, checked. Pure (no DOM): the Studio's tree, inspector and error
 * list read this; the 3D view is built by urdf-loader from the same text, only after it passes here.
 *
 * Errors stop the robot being shown; warnings are shown beside it. Every finding names its line.
 */
import { kid, kids, parseXml, XmlError, type XmlNode } from './xml';

export type JointType = 'revolute' | 'continuous' | 'prismatic' | 'fixed' | 'floating' | 'planar';
const JOINT_TYPES: JointType[] = ['revolute', 'continuous', 'prismatic', 'fixed', 'floating', 'planar'];

export interface Origin { xyz: [number, number, number]; rpy: [number, number, number] }
export type Geometry =
  | { kind: 'box'; size: [number, number, number] }
  | { kind: 'cylinder'; radius: number; length: number }
  | { kind: 'sphere'; radius: number }
  | { kind: 'mesh'; filename: string; scale: [number, number, number] };
export interface Shape { origin: Origin; geometry: Geometry | null; line: number }
export interface Inertial { origin: Origin; mass: number; inertia: { ixx: number; ixy: number; ixz: number; iyy: number; iyz: number; izz: number }; line: number }
export interface Link { name: string; line: number; start: number; end: number; inertial: Inertial | null; visuals: Shape[]; collisions: Shape[] }
export interface Joint {
  name: string; type: JointType; line: number; start: number; end: number;
  parent: string; child: string; origin: Origin; axis: [number, number, number];
  limit: { lower: number; upper: number; effort: number; velocity: number } | null;
  mimic: string | null;
}
export interface Plugin { filename: string; name: string; line: number; allowed: boolean; why: string }
export interface Finding { level: 'error' | 'warning'; line: number; message: string; where?: string }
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
  'gz-sim-joint-state-publisher-system': 'publishes joint angles (read only)',
  'gz-sim-joint-position-controller-system': 'moves one joint to a commanded angle (the joint sliders)',
  'gz-sim-diff-drive-system': 'drives two wheels (only for a robot matching the differential-drive template)',
  'gz-sim-odometry-publisher-system': 'publishes the base pose (read only)',
};

const num = (s: string | undefined, d = 0) => { if (s === undefined || s.trim() === '') return d; const v = Number(s); return v; };
const vec3 = (s: string | undefined, d: [number, number, number]): [number, number, number] => {
  if (!s) return d;
  const p = s.trim().split(/\s+/).map(Number);
  return p.length === 3 ? [p[0], p[1], p[2]] : [NaN, NaN, NaN];
};
const originOf = (n: XmlNode | null): Origin => ({ xyz: vec3(n?.attrs.xyz, [0, 0, 0]), rpy: vec3(n?.attrs.rpy, [0, 0, 0]) });
const finite = (...v: number[]) => v.every(Number.isFinite);

function geometryOf(g: XmlNode | null, push: (f: Finding) => void, where: string): Geometry | null {
  if (!g) return null;
  const c = g.children[0];
  if (!c) { push({ level: 'error', line: g.line, message: `${where}: <geometry> is empty`, where }); return null; }
  if (c.tag === 'box') {
    const size = vec3(c.attrs.size, [NaN, NaN, NaN]);
    if (!finite(...size) || size.some((v) => v <= 0)) push({ level: 'error', line: c.line, message: `${where}: <box size="${c.attrs.size ?? ''}"> needs three positive numbers`, where });
    return { kind: 'box', size };
  }
  if (c.tag === 'cylinder' || c.tag === 'sphere') {
    const radius = num(c.attrs.radius, NaN), length = num(c.attrs.length, NaN);
    if (!(radius > 0) || (c.tag === 'cylinder' && !(length > 0))) push({ level: 'error', line: c.line, message: `${where}: <${c.tag}> needs a positive radius${c.tag === 'cylinder' ? ' and length' : ''}`, where });
    return c.tag === 'cylinder' ? { kind: 'cylinder', radius, length } : { kind: 'sphere', radius };
  }
  if (c.tag === 'mesh') {
    const filename = c.attrs.filename ?? '';
    if (!filename) push({ level: 'error', line: c.line, message: `${where}: <mesh> has no filename`, where });
    return { kind: 'mesh', filename, scale: vec3(c.attrs.scale, [1, 1, 1]) };
  }
  push({ level: 'error', line: c.line, message: `${where}: unknown geometry <${c.tag}>`, where });
  return null;
}

/** Is the inertia tensor physically possible (positive definite, triangle inequality on its principal moments)? */
export function inertiaValid(I: Inertial['inertia']): boolean {
  const { ixx, ixy, ixz, iyy, iyz, izz } = I;
  if (!finite(ixx, ixy, ixz, iyy, iyz, izz)) return false;
  const d1 = ixx, d2 = ixx * iyy - ixy * ixy;
  const d3 = ixx * (iyy * izz - iyz * iyz) - ixy * (ixy * izz - iyz * ixz) + ixz * (ixy * iyz - iyy * ixz);
  if (!(d1 > 0 && d2 > 0 && d3 > 0)) return false;
  // for a diagonal-ish tensor the triangle inequality on the diagonal is the practical check
  const tol = 1e-12;
  return ixx + iyy >= izz - tol && iyy + izz >= ixx - tol && izz + ixx >= iyy - tol;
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
  if (root.tag !== 'robot') {
    const xacro = /xmlns:xacro|<xacro:/.test(text);
    return { robot: null, findings: [{ level: 'error', line: root.line, message: xacro ? 'this looks like xacro; the Studio reads plain URDF (run `xacro file.xacro > file.urdf` first)' : `the root element is <${root.tag}>, not <robot>` }] };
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
  if (xacroLine) push({ level: 'error', line: xacroLine, message: 'this file still contains xacro (${...}, $(...) or <xacro:...>): the Studio reads plain URDF. Expand it with `xacro file.xacro > file.urdf` first.' });

  const links: Link[] = [];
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
      const inertia = { ixx: num(it?.attrs.ixx, NaN), ixy: num(it?.attrs.ixy, 0), ixz: num(it?.attrs.ixz, 0), iyy: num(it?.attrs.iyy, NaN), iyz: num(it?.attrs.iyz, 0), izz: num(it?.attrs.izz, NaN) };
      inertial = { origin: originOf(kid(ine, 'origin')), mass, inertia, line: ine.line };
      if (!m || !(mass > 0)) push({ level: 'error', line: (m ?? ine).line, message: `link "${name}": <mass value> must be a positive number`, where: name });
      if (!it) push({ level: 'error', line: ine.line, message: `link "${name}": <inertial> has no <inertia>`, where: name });
      else if (!inertiaValid(inertia)) push({ level: 'error', line: it.line, message: `link "${name}": this inertia is impossible for a real body (it must be positive definite, and each of ixx, iyy, izz at most the sum of the other two)`, where: name });
    }
    const shapes = (tag: 'visual' | 'collision') => kids(l, tag).map((s) => ({ origin: originOf(kid(s, 'origin')), geometry: geometryOf(kid(s, 'geometry'), push, `link "${name}" ${tag}`), line: s.line }));
    links.push({ name, line: l.line, start: l.start, end: l.end, inertial, visuals: shapes('visual'), collisions: shapes('collision') });
  }
  if (!links.length) push({ level: 'error', line: root.line, message: 'the robot has no <link>' });
  const linkNames = new Set(links.map((l) => l.name));

  const joints: Joint[] = [];
  const jseen = new Map<string, number>();
  const parentOf = new Map<string, string>();
  for (const j of kids(root, 'joint')) {
    const name = j.attrs.name ?? '', type = (j.attrs.type ?? '') as JointType;
    if (!name) { push({ level: 'error', line: j.line, message: '<joint> without a name' }); continue; }
    if (jseen.has(name)) push({ level: 'error', line: j.line, message: `joint "${name}" is defined twice (first on line ${jseen.get(name)})`, where: name });
    jseen.set(name, j.line);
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
    if (type !== 'fixed' && type !== 'floating' && (!finite(...axis) || an < 1e-9)) push({ level: 'error', line: (ax ?? j).line, message: `joint "${name}": the axis must be a non-zero vector`, where: name });
    else if (an > 0 && Math.abs(an - 1) > 1e-3) { push({ level: 'warning', line: (ax ?? j).line, message: `joint "${name}": the axis is not a unit vector (length ${an.toFixed(3)}); it is normalised`, where: name }); axis = [axis[0] / an, axis[1] / an, axis[2] / an]; }
    const lim = kid(j, 'limit');
    let limit: Joint['limit'] = null;
    if (lim) {
      limit = { lower: num(lim.attrs.lower, 0), upper: num(lim.attrs.upper, 0), effort: num(lim.attrs.effort, NaN), velocity: num(lim.attrs.velocity, NaN) };
      if (!finite(limit.lower, limit.upper)) push({ level: 'error', line: lim.line, message: `joint "${name}": lower and upper limits must be numbers`, where: name });
      else if ((type === 'revolute' || type === 'prismatic') && limit.lower > limit.upper) push({ level: 'error', line: lim.line, message: `joint "${name}": lower limit ${limit.lower} is above upper limit ${limit.upper}`, where: name });
      if (!(limit.effort >= 0) || !(limit.velocity >= 0)) push({ level: 'error', line: lim.line, message: `joint "${name}": <limit> needs effort and velocity (zero or more)`, where: name });
    } else if (type === 'revolute' || type === 'prismatic') push({ level: 'error', line: j.line, message: `joint "${name}": a ${type} joint needs <limit lower upper effort velocity>`, where: name });
    const o = originOf(kid(j, 'origin'));
    if (!finite(...o.xyz, ...o.rpy)) push({ level: 'error', line: (kid(j, 'origin') ?? j).line, message: `joint "${name}": <origin> xyz and rpy need three numbers each`, where: name });
    joints.push({ name, type, line: j.line, start: j.start, end: j.end, parent, child, origin: o, axis, limit, mimic: kid(j, 'mimic')?.attrs.joint ?? null });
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

  // physics: a moving link without inertia cannot be simulated
  for (const l of links) {
    if (l.inertial) continue;
    const moving = joints.some((j) => j.child === l.name && j.type !== 'fixed');
    const isRoot = roots.length === 1 && roots[0] === l.name;
    if (moving) push({ level: 'error', line: l.line, message: `link "${l.name}" moves (its joint is not fixed) but has no <inertial>: Gazebo cannot simulate it`, where: l.name });
    else if (!isRoot && (l.visuals.length || l.collisions.length)) push({ level: 'warning', line: l.line, message: `link "${l.name}" has no <inertial>: Gazebo merges or ignores it`, where: l.name });
  }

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
      plugins.push({ filename, name: n.attrs.name ?? '', line: n.line, allowed, why: allowed ? PLUGIN_ALLOWLIST[filename] : 'not on the allowlist: removed before a hosted Gazebo spawn' });
    }
    if (n.tag === 'sensor') sensors.push({ name: n.attrs.name ?? '', type: n.attrs.type ?? '', line: n.line });
    n.children.forEach(walkG);
  };
  walkG(root);
  for (const f of files) if (/^(https?|ftp|file|data):/i.test(f.path) || f.path.startsWith('//')) push({ level: 'warning', line: f.line, message: `"${f.path}" points outside your files: it is never fetched (only files you upload are used)` });

  return { robot: { name: root.attrs.name ?? 'robot', links, joints, root: roots.length === 1 ? roots[0] : null, files, plugins, sensors }, findings };
}

/** The joints a slider can move: revolute, continuous and prismatic (mimic joints follow theirs). */
export const movable = (r: Robot) => r.joints.filter((j) => (j.type === 'revolute' || j.type === 'continuous' || j.type === 'prismatic') && !j.mimic);

/** Children of each link, for the tree view (joint, child link). */
export function treeOf(r: Robot): Map<string, Joint[]> {
  const m = new Map<string, Joint[]>();
  for (const j of r.joints) { const a = m.get(j.parent) ?? []; a.push(j); m.set(j.parent, a); }
  return m;
}
