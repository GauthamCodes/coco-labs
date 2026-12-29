// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * V6.3: text tools for the Studio's editor. A readable layout (COCO's expanded URDF holds whole elements
 * on one line), a line diff (what you changed from COCO), the share-link codec, and the three guided
 * edits on COCO: the wheel radius, a sensor mount, a longer arm link. Each edit changes the XML text the
 * visitor can read, and nothing else; the 3D view re-reads that text. Pure.
 */
import { deflateSync, Inflate, strFromU8, strToU8 } from 'three/examples/jsm/libs/fflate.module.js';
import { checkUrdf, placed, poseOf, turned, type Link, type Robot } from './model';
import { parseXml, type XmlNode } from './xml';

/**
 * COCO's committed URDF (tools/assets/coco_robo2.urdf) begins with a comment that says
 * "convert_robot.py --from-xacro". XML forbids "--" inside a comment and browsers refuse the file, so the
 * Studio changes that one comment when it loads COCO. The committed file, and the sha recorded for it, stay.
 */
export const cocoForBrowser = (raw: string) => raw.replace('convert_robot.py --from-xacro', 'convert_robot.py (from-xacro)');

// -- layout ------------------------------------------------------------------------------------------

/** One element per line, indented by depth; comments and text kept. A file that does not parse is returned as it is. */
export function formatXml(text: string): string {
  try { parseXml(text); } catch { return text; }
  const tokens = text.replace(/>\s+</g, '><').split(/(<!--[\s\S]*?-->|<[^>]+>)/).filter((t) => t !== '');
  const out: string[] = [];
  let depth = 0;
  for (let k = 0; k < tokens.length; k++) {
    const t = tokens[k];
    if (t.startsWith('<!--') || t.startsWith('<?')) { out.push('  '.repeat(depth) + t.trim()); continue; }
    if (t.startsWith('</')) { depth = Math.max(0, depth - 1); out.push('  '.repeat(depth) + t); continue; }
    if (t.startsWith('<')) {
      const selfClose = t.endsWith('/>');
      // <tag>text</tag> stays on one line
      if (!selfClose && tokens[k + 1] !== undefined && !tokens[k + 1].startsWith('<') && tokens[k + 2]?.startsWith('</')) {
        out.push('  '.repeat(depth) + t + tokens[k + 1].trim() + tokens[k + 2]); k += 2; continue;
      }
      out.push('  '.repeat(depth) + t);
      if (!selfClose) depth++;
      continue;
    }
    if (t.trim()) out.push('  '.repeat(depth) + t.trim());
  }
  return out.join('\n') + '\n';
}

// -- diff --------------------------------------------------------------------------------------------

export interface DiffLine { op: ' ' | '+' | '-'; text: string; a?: number; b?: number }

/** A line diff (longest common subsequence); `a`/`b` are 1-based line numbers in each side. */
export function lineDiff(before: string, after: string): DiffLine[] {
  const A = before.split('\n'), B = after.split('\n');
  // trim the common head and tail first (most edits are small)
  let h = 0; while (h < A.length && h < B.length && A[h] === B[h]) h++;
  let t = 0; while (t < A.length - h && t < B.length - h && A[A.length - 1 - t] === B[B.length - 1 - t]) t++;
  const a = A.slice(h, A.length - t), b = B.slice(h, B.length - t);
  if (a.length * b.length > 4_000_000) return [...a.map((x, i) => ({ op: '-' as const, text: x, a: h + i + 1 })), ...b.map((x, i) => ({ op: '+' as const, text: x, b: h + i + 1 }))];
  const L = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out: DiffLine[] = [];
  for (let k = 0; k < h; k++) out.push({ op: ' ', text: A[k], a: k + 1, b: k + 1 });
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { out.push({ op: ' ', text: a[i], a: h + i + 1, b: h + j + 1 }); i++; j++; }
    else if (j < b.length && (i >= a.length || L[i][j + 1] >= L[i + 1][j])) { out.push({ op: '+', text: b[j], b: h + j + 1 }); j++; }
    else { out.push({ op: '-', text: a[i], a: h + i + 1 }); i++; }
  }
  for (let k = 0; k < t; k++) out.push({ op: ' ', text: A[A.length - t + k], a: A.length - t + k + 1, b: B.length - t + k + 1 });
  return out;
}

// -- share links -------------------------------------------------------------------------------------

const b64url = (u: Uint8Array) => { let s = ''; for (let k = 0; k < u.length; k += 0x8000) s += String.fromCharCode(...u.subarray(k, k + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
export const SHARE_MAX_INFLATED = 2_000_000;
export class ShareError extends Error {}

/** The URDF in a link fragment (#urdf=1.<deflate, base64url>): it stays in the link, never sent to a server. */
export function encodeShare(text: string): string { return `1.${b64url(deflateSync(strToU8(text), { level: 9 }))}`; }
export function decodeShare(token: string): string {
  if (!token.startsWith('1.')) throw new ShareError('it was made by a newer COCO Lab');
  const raw = unb64url(token.slice(2));
  if (raw.length > SHARE_MAX_INFLATED) throw new ShareError('it is too long');
  // a few bytes in at a time, so that a small link which would grow to many megabytes stops at the limit: 2 KB grow to 2.1 MB at most.
  // The last byte goes alone, because only the last step says what is missing, and it says so before it hands over what it inflated.
  const parts: Uint8Array[] = [], STEP = 2048, end = Math.max(0, raw.length - 1);
  let size = 0;
  const inflate = new Inflate((chunk: Uint8Array) => { size += chunk.length; if (size <= SHARE_MAX_INFLATED) parts.push(chunk); });
  for (let k = 0; k < end; k += STEP) {
    inflate.push(raw.subarray(k, Math.min(k + STEP, end)), false);
    if (size > SHARE_MAX_INFLATED) throw new ShareError('it holds more than 2 MB');
  }
  inflate.push(raw.subarray(end), true);
  if (size > SHARE_MAX_INFLATED) throw new ShareError('it holds more than 2 MB');
  const out = new Uint8Array(size);
  parts.reduce((at, p) => { out.set(p, at); return at + p.length; }, 0);
  return strFromU8(out);
}

// -- editing by element ------------------------------------------------------------------------------

function find(root: XmlNode, pred: (n: XmlNode) => boolean): XmlNode | null {
  if (pred(root)) return root;
  for (const c of root.children) { const f = find(c, pred); if (f) return f; }
  return null;
}
const all = (root: XmlNode, pred: (n: XmlNode) => boolean, out: XmlNode[] = []): XmlNode[] => { if (pred(root)) out.push(root); root.children.forEach((c) => all(c, pred, out)); return out; };

/** Replace (or add) one attribute in an element's opening tag, by offsets; edits applied last-first. */
type Edit = { at: number; end: number; text: string };
function setAttr(text: string, n: XmlNode, attr: string, value: string): Edit {
  const close = text.indexOf('>', n.start);
  const open = text.slice(n.start, close);
  const re = new RegExp(`(\\s${attr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*=\\s*)(["'])([^"']*)\\2`);
  const m = re.exec(open);
  if (m) { const s = n.start + m.index + m[1].length + 1; return { at: s, end: s + m[3].length, text: value }; }
  const ins = open.endsWith('/') ? close - 1 : close;
  return { at: ins, end: ins, text: ` ${attr}="${value}"` };
}
function apply(text: string, edits: Edit[]): string {
  let out = text;
  for (const e of [...edits].sort((x, y) => y.at - x.at)) out = out.slice(0, e.at) + e.text + out.slice(e.end);
  return out;
}
/** Put lines before the element at `at`, one step further in than its line, or in place when that line holds more. */
function before(text: string, at: number, lines: string[]): Edit {
  const bol = text.lastIndexOf('\n', at - 1) + 1, lead = text.slice(bol, at);
  return /^[ \t]*$/.test(lead) ? { at: bol, end: bol, text: lines.map((l) => `${lead}  ${l}\n`).join('') } : { at, end: at, text: `\n${lines.join('\n')}\n` };
}
const ORANGE = '<color rgba="0.9 0.45 0.1 1"/>';
const fmt = (v: number) => String(+v.toPrecision(6));
const v3 = (s: string | undefined) => (s ?? '0 0 0').trim().split(/\s+/).map(Number);

export const COCO_WHEEL_RADIUS = 0.0585;
/** The smallest and the largest wheel COCO can stand on (m): its body hangs 4.5 cm under the axles, and the axles of one side are 18 cm apart. */
export const WHEEL_LIMITS: [number, number] = [0.05, 0.085];
const WHEELS = ['wheel1', 'wheel2', 'wheel3', 'wheel4'];
/** COCO's own wheel shapes: this scale makes them as large as its wheels are, and their middle stands this far from the axle (m, across it). */
const OWN = { file: /\/wheel[1-4]\.stl$/, scale: 0.001, off: [2.387e-06, 0.008117301100053282] } as const;

/** The cylinder of a wheel that touches the floor: the first one among its collision shapes. */
export function tyreOf(l: Link | undefined) {
  for (const s of l?.collisions ?? []) if (s.geometry?.kind === 'cylinder') return { origin: s.origin, ...s.geometry };
  return null;
}
/** How high the lowest point of each wheel is over the floor point (m), with its own radius or with this one; nothing where the file no longer says where a wheel is. */
function above(r: Robot | null, radius?: number): number[] | null {
  const base = r?.joints.find((j) => j.name === 'base_footprint_joint');
  const all = base ? WHEELS.map((w) => {
    const c = tyreOf(r!.links.find((l) => l.name === w)), link = c && poseOf(r!.joints, w, base.parent);
    if (!c || !link) return NaN;
    const at = placed(link, { t: c.origin.xyz, R: turned(c.origin.rpy) }), up = Math.min(1, Math.abs(at.R[2][2]));   // how far its axle is from lying flat
    return at.t[2] - (radius ?? c.radius) * Math.sqrt(1 - up * up) - (c.length / 2) * up;
  }) : [];
  return all.length && all.every(Number.isFinite) ? all : null;
}
/** Do all four wheels touch the floor, and does none reach under it? To half a millimetre. */
export function standsOn(text: string, r: Robot | null = checkUrdf(text).robot): boolean {
  return above(r)?.every((h) => Math.abs(h) < 5e-4) ?? false;
}
/** Is every wheel this large, to be seen and to be touched, and does COCO stand on them? */
export function wheelsAre(text: string, r: number): boolean {
  const robot = checkUrdf(text).robot;   // (read once: a slider asks at every step)
  return standsOn(text, robot) && WHEELS.every((w) => {
    const l = robot!.links.find((x) => x.name === w)!, seen = l.visuals[0]?.geometry;
    return tyreOf(l)!.radius === r && (seen?.kind !== 'cylinder' || seen.radius === r) && (seen?.kind !== 'mesh' || !OWN.file.test(seen.filename) || Math.abs(Math.max(...seen.scale) / (OWN.scale * r / COCO_WHEEL_RADIUS) - 1) < 1e-3);
  });
}
/** What a part weighs, in kilograms; 0 when its file does not say. */
export const bodyOf = (text: string, link: string): number => checkUrdf(text).robot?.links.find((l) => l.name === link)?.inertial?.mass || 0;

/**
 * COCO's wheel radius: the four collision cylinders, the wheel meshes (wider across the axle's circle, never along it, so that the wheel that is
 * seen stays the one that is simulated), each wheel's inertia (solid cylinder, as COCO's file says: izz = m r^2 / 2, ixx = iyy = m (3 r^2 + w^2) / 12),
 * and the base as high as the wheels are then (base_footprint_joint z). Each number is worked out from the wheel it is for, so what was changed by hand before does
 * not matter: the lowest wheel touches the floor.
 */
export function setWheelRadius(text: string, r: number): string {
  if (!(r >= WHEEL_LIMITS[0] && r <= WHEEL_LIMITS[1])) throw new Error(`choose a radius between ${WHEEL_LIMITS[0]} and ${WHEEL_LIMITS[1]} m`);
  const root = parseXml(text), edits: Edit[] = [];
  for (const w of WHEELS) {
    const link = find(root, (n) => n.tag === 'link' && n.attrs.name === w);
    if (!link) throw new Error(`this is not COCO's URDF: link "${w}" is missing`);
    const cylinder = (n: XmlNode) => n.tag === 'cylinder', cyl = link.children.filter((c) => c.tag === 'collision').map((c) => find(c, cylinder)).find((c) => c);
    if (!cyl) throw new Error(`link "${w}" has no cylinder collision`);
    const old = Number(cyl.attrs.radius);
    edits.push(setAttr(text, cyl, 'radius', fmt(r)));
    const vis = find(link, (n) => n.tag === 'visual');
    const mesh = vis && find(vis, (n) => n.tag === 'mesh'), vo = vis && vis.children.find((c) => c.tag === 'origin'), round = vis && find(vis, cylinder);
    if (round) edits.push(setAttr(text, round, 'radius', fmt(r)));   // somebody put it where the mesh was
    // the wheel turns about its link's z; the mesh is turned against the link, so its own axis along the axle is another one
    const [roll, pitch] = v3(vo?.attrs.rpy), axle = [-Math.sin(pitch), Math.cos(pitch) * Math.sin(roll), Math.cos(pitch) * Math.cos(roll)].map((a) => Math.abs(a) > 0.99);
    const scale = v3(mesh?.attrs.scale ?? '1 1 1'), own = !!mesh && OWN.file.test(mesh.attrs.filename ?? ''), now = scale[axle.indexOf(false)], to = own ? (OWN.scale * r) / COCO_WHEEL_RADIUS : (now * r) / old, k = to / now;
    // (its own shape, at a size that somebody else gave it, stands beside its axle: it goes back to where it belongs)
    const strayed = own && Math.abs(now / ((OWN.scale * old) / COCO_WHEEL_RADIUS) - 1) > 1e-3;
    if (mesh) edits.push(setAttr(text, mesh, 'scale', scale.map((s, i) => fmt(!axle[i] ? to : own ? OWN.scale : s)).join(' ')));
    if (mesh && vo) edits.push(setAttr(text, vo, 'xyz', v3(vo.attrs.xyz).map((s, i) => fmt(i === 2 ? s : strayed ? (OWN.off[i] * r) / COCO_WHEEL_RADIUS : s * k)).join(' ')));
    const ine = find(link, (n) => n.tag === 'inertial');
    const m = Number(ine && find(ine, (n) => n.tag === 'mass')?.attrs.value);
    const len = Number(cyl.attrs.length);
    const it = ine && find(ine, (n) => n.tag === 'inertia');
    if (it && m > 0 && len > 0) {
      const ixx = (m * (3 * r * r + len * len)) / 12, izz = (m * r * r) / 2;
      edits.push(setAttr(text, it, 'ixx', ixx.toExponential(3)), setAttr(text, it, 'iyy', ixx.toExponential(3)), setAttr(text, it, 'izz', izz.toExponential(3)));
    }
  }
  const bj = find(root, (n) => n.tag === 'joint' && n.attrs.name === 'base_footprint_joint');
  const bo = bj && bj.children.find((c) => c.tag === 'origin'), high = above(checkUrdf(text).robot, r);
  if (bj && high) {
    const [x, y, z] = v3(bo?.attrs.xyz), xyz = [x, y, z - Math.min(...high)].map(fmt).join(' '), at = bj.children[0].start;
    edits.push(bo ? setAttr(text, bo, 'xyz', xyz) : { at, end: at, text: `<origin xyz="${xyz}" rpy="0 0 0"/>\n${/[ \t]*$/.exec(text.slice(0, at))![0]}` });
  }
  return apply(text, edits);
}

/** A place for a sensor: a small plate on a short post, on a fixed joint (a link with inertia, visual and collision). On
 *  COCO it stands on the body's right half, under the laser scanner's sight and clear of the largest wheels. */
export function addSensorMount(text: string, name = 'sensor_mount'): string {
  const root = parseXml(text);
  if (find(root, (n) => n.tag === 'link' && n.attrs.name === name)) throw new Error(`a link named "${name}" already exists`);
  const parent = find(root, (n) => n.tag === 'link' && n.attrs.name === 'base_link') ? 'base_link' : root.children.find((c) => c.tag === 'link')?.attrs.name;
  if (!parent) throw new Error('the robot has no link to mount on');
  return apply(text, [before(text, text.lastIndexOf('</robot>'), [
    '<!-- a place for a sensor -->',
    `<link name="${name}">`,
    '  <inertial>', '    <mass value="0.05"/>', '    <inertia ixx="1.56e-05" ixy="0" ixz="0" iyy="1.56e-05" iyz="0" izz="3e-05"/>', '  </inertial>',
    '  <visual>', '    <geometry>', '      <box size="0.06 0.06 0.012"/>', '    </geometry>', '    <material name="mount_orange">', `      ${ORANGE}`, '    </material>', '  </visual>',
    '  <visual>', '    <origin xyz="0 0 -0.023" rpy="0 0 0"/>', '    <geometry>', '      <cylinder radius="0.007" length="0.034"/>', '    </geometry>', '    <material name="mount_orange"/>', '  </visual>',
    '  <collision>', '    <geometry>', '      <box size="0.06 0.06 0.012"/>', '    </geometry>', '  </collision>',
    '</link>',
    `<joint name="${name}_joint" type="fixed">`,
    '  <origin xyz="0.03 -0.07 0.1" rpy="0 0 0"/>',
    `  <parent link="${parent}"/>`,
    `  <child link="${name}"/>`,
    '</joint>',
  ])]);
}

/** A body as a file writes it: its mass, its centre and its inertia about that centre, both along the link's axes. */
interface Body { m: number; c: number[]; I: number[][] }
const along = (I: number[]) => [[I[0], I[1], I[2]], [I[1], I[3], I[4]], [I[2], I[4], I[5]]];   // ixx ixy ixz iyy iyz izz
/** Two bodies held together: masses add up, and each inertia counts from the common centre (the parallel axes). */
function together(a: Body, b: Body): Body {
  const m = a.m + b.m, c = a.c.map((v, k) => (a.m * v + b.m * b.c[k]) / m);
  const I = a.I.map((row, i) => row.map((_, j) => [a, b].reduce((s, x) => { const d = x.c.map((v, k) => v - c[k]), dd = d[0] ** 2 + d[1] ** 2 + d[2] ** 2; return s + x.I[i][j] + x.m * ((i === j ? dd : 0) - d[i] * d[j]); }, 0)));
  return { m, c, I };
}

/**
 * A longer arm: the elbow joint (m_link2 -> m_link3) moves `d` metres further out along the link, and a plain cylinder fills the gap: it is seen,
 * it can be touched, and the link's mass, centre and inertia include it. It weighs what the arm weighs for that length, which is what a rod of
 * printed plastic weighs. The CAD mesh itself is not stretched.
 */
export function extendArm(text: string, d: number): string {
  if (!(d > 0 && d <= 0.15)) throw new Error('extend by more than 0 and at most 0.15 m');
  const root = parseXml(text);
  const j = find(root, (n) => n.tag === 'joint' && n.attrs.name === 'm_link2_Revolute-7');
  const o = j && j.children.find((c) => c.tag === 'origin');
  const link = find(root, (n) => n.tag === 'link' && n.attrs.name === 'm_link2');
  if (!o || !link) throw new Error("this is not COCO's URDF: the elbow joint m_link2_Revolute-7 is missing");
  const xyz = v3(o.attrs.xyz), len = Math.hypot(xyz[0], xyz[1], xyz[2]);
  if (!(len > 0)) throw new Error('The elbow stands in the middle of m_link2, at 0 0 0, so there is no direction in which the arm could grow.');
  const u = xyz.map((c) => c / len), out = xyz.map((c, k) => c + u[k] * d);
  const mid = xyz.map((c, k) => c + u[k] * d / 2);
  // the cylinder's z axis turned onto the link direction: about y, then about z (none when the elbow stands in the link's x-z plane, as on COCO)
  const yaw = u[1] ? Math.atan2(u[1], u[0]) : 0, pitch = Math.atan2(u[0] * Math.cos(yaw) + u[1] * Math.sin(yaw), u[2]);
  const r = 0.012, had = all(link, (n) => n.tag === 'visual' && !!n.attrs.name?.startsWith('m_link2_extension')).length, name = `m_link2_extension${had ? `_${had + 1}` : ''}`;
  const shape = [`  <origin xyz="${mid.map(fmt).join(' ')}" rpy="0 ${fmt(pitch)} ${fmt(yaw)}"/>`, '  <geometry>', `    <cylinder radius="${r}" length="${fmt(d)}"/>`, '  </geometry>'];
  const piece = [`<visual name="${name}">`, ...shape, '  <material name="extension_orange">', `    ${ORANGE}`, '  </material>', '</visual>', `<collision name="${name}_collision">`, ...shape, '</collision>'];
  const edits = [setAttr(text, o, 'xyz', out.map(fmt).join(' ')), before(text, text.lastIndexOf('</link>', link.end), piece)];
  const ine = link.children.find((c) => c.tag === 'inertial'), at = (tag: string) => ine?.children.find((c) => c.tag === tag), io = at('origin'), mass = at('mass'), it = at('inertia'), KEYS = ['ixx', 'ixy', 'ixz', 'iyy', 'iyz', 'izz'];
  if (ine && mass && it && Number(mass.attrs.value) > 0) {   // (an arm that weighs nothing gets a piece that weighs nothing)
    // the file's inertia is along its <origin>'s own axes, which rpy may turn against the link's: turned to the link's to be added up, and back to be written
    const rpy = v3(io?.attrs.rpy), R = rpy.some((v) => v !== 0) ? turned(rpy as [number, number, number]) : null;
    const spin = (M: number[][], Q: number[][]) => M.map((_, i) => M.map((__, j) => [0, 1, 2].reduce((s, a) => s + [0, 1, 2].reduce((t, b) => t + Q[i][a] * M[a][b] * Q[j][b], 0), 0)));
    const back = R && [0, 1, 2].map((i) => R.map((row) => row[i])), file = along(KEYS.map((k) => Number(it.attrs[k])));
    const own: Body = { m: Number(mass.attrs.value), c: v3(io?.attrs.xyz), I: R ? spin(file, R) : file }, m = (own.m * d) / len;
    const across = (m * (3 * r * r + d * d)) / 12, round = (m * r * r) / 2;
    const rod: Body = { m, c: mid, I: u.map((a, i) => u.map((b, j) => (i === j ? across : 0) + (round - across) * a * b)) };
    const now = together(own, rod), I = back ? spin(now.I, back) : now.I, n = (v: number) => String(+v.toPrecision(9)), xyz = now.c.map(n).join(' ');
    // (an <inertial> without <origin> stands at 0 0 0: it gets one where the new centre is)
    edits.push(setAttr(text, mass, 'value', n(now.m)), io ? setAttr(text, io, 'xyz', xyz) : { at: ine.children[0].start, end: ine.children[0].start, text: `<origin xyz="${xyz}" rpy="0 0 0"/>\n${/[ \t]*$/.exec(text.slice(0, ine.children[0].start))![0]}` });
    KEYS.forEach((k, i) => edits.push(setAttr(text, it, k, n(I[[0, 0, 0, 1, 1, 2][i]][[0, 1, 2, 1, 2, 2][i]]))));
  }
  return apply(text, edits);
}
