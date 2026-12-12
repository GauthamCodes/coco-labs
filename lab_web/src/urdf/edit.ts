// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * V6.3: text tools for the Studio's editor. A readable layout (COCO's expanded URDF holds whole elements
 * on one line), a line diff (what you changed from COCO), the share-link codec, and the three guided
 * edits on COCO: the wheel radius, a sensor mount, a longer arm link. Each edit changes the XML text the
 * visitor can read, and nothing else; the 3D view re-reads that text. Pure.
 */
import { deflateSync, inflateSync, strFromU8, strToU8 } from 'three/examples/jsm/libs/fflate.module.js';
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

/** The URDF in a link fragment (#urdf=1.<deflate, base64url>): it stays in the link, never sent to a server. */
export function encodeShare(text: string): string { return `1.${b64url(deflateSync(strToU8(text), { level: 9 }))}`; }
export function decodeShare(token: string): string {
  if (!token.startsWith('1.')) throw new Error('this link was made by a newer Studio (unknown format)');
  const raw = unb64url(token.slice(2));
  if (raw.length > SHARE_MAX_INFLATED) throw new Error('the link is too long');
  const out = inflateSync(raw, { out: undefined });
  if (out.length > SHARE_MAX_INFLATED) throw new Error('the link inflates past 2 MB');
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
const fmt = (v: number) => String(+v.toPrecision(6));
const v3 = (s: string | undefined) => (s ?? '0 0 0').trim().split(/\s+/).map(Number);

export const COCO_WHEEL_RADIUS = 0.0585;
const WHEELS = ['wheel1', 'wheel2', 'wheel3', 'wheel4'];

/**
 * COCO's wheel radius: the four collision cylinders, the wheel meshes (scaled to match), each wheel's
 * inertia (solid cylinder, as COCO's file says: izz = m r^2 / 2, ixx = iyy = m (3 r^2 + w^2) / 12), and
 * the base raised by the change so the wheels still touch the ground (base_footprint_joint z).
 */
export function setWheelRadius(text: string, r: number): string {
  if (!(r >= 0.03 && r <= 0.12)) throw new Error('choose a radius between 0.03 and 0.12 m');
  const root = parseXml(text), edits: Edit[] = [];
  let r0: number | null = null;
  for (const w of WHEELS) {
    const link = find(root, (n) => n.tag === 'link' && n.attrs.name === w);
    if (!link) throw new Error(`this is not COCO's URDF: link "${w}" is missing`);
    const cyl = find(link, (n) => n.tag === 'cylinder');
    if (!cyl) throw new Error(`link "${w}" has no cylinder collision`);
    const old = Number(cyl.attrs.radius);
    r0 ??= old;
    edits.push(setAttr(text, cyl, 'radius', fmt(r)));
    const k = r / old;
    const vis = find(link, (n) => n.tag === 'visual');
    const mesh = vis && find(vis, (n) => n.tag === 'mesh');
    if (mesh) edits.push(setAttr(text, mesh, 'scale', v3(mesh.attrs.scale ?? '1 1 1').map((s) => fmt(s * k)).join(' ')));
    const vo = vis && vis.children.find((c) => c.tag === 'origin');
    if (vo) edits.push(setAttr(text, vo, 'xyz', v3(vo.attrs.xyz).map((s) => fmt(s * k)).join(' ')));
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
  const bo = bj && bj.children.find((c) => c.tag === 'origin');
  if (bo && r0 !== null) { const xyz = v3(bo.attrs.xyz); xyz[2] += r - r0; edits.push(setAttr(text, bo, 'xyz', xyz.map(fmt).join(' '))); }
  return apply(text, edits);
}

/** A sensor mount: a small plate on a fixed joint above the base (a link with inertia, visual and collision). */
export function addSensorMount(text: string, name = 'sensor_mount'): string {
  const root = parseXml(text);
  if (find(root, (n) => n.tag === 'link' && n.attrs.name === name)) throw new Error(`a link named "${name}" already exists`);
  const parent = find(root, (n) => n.tag === 'link' && n.attrs.name === 'base_link') ? 'base_link' : root.children.find((c) => c.tag === 'link')?.attrs.name;
  if (!parent) throw new Error('the robot has no link to mount on');
  const block = `
  <!-- guided edit: a sensor mount -->
  <link name="${name}">
    <inertial><origin xyz="0 0 0" rpy="0 0 0"/><mass value="0.05"/><inertia ixx="1.7e-05" ixy="0" ixz="0" iyy="1.7e-05" iyz="0" izz="3.0e-05"/></inertial>
    <visual><origin xyz="0 0 0" rpy="0 0 0"/><geometry><box size="0.06 0.06 0.012"/></geometry><material name="mount_orange"><color rgba="1 0.48 0.1 1"/></material></visual>
    <collision><origin xyz="0 0 0" rpy="0 0 0"/><geometry><box size="0.06 0.06 0.012"/></geometry></collision>
  </link>
  <joint name="${name}_joint" type="fixed">
    <origin xyz="0.02 0.10 0.21" rpy="0 0 0"/>
    <parent link="${parent}"/>
    <child link="${name}"/>
  </joint>
`;
  const end = text.lastIndexOf('</robot>');
  return text.slice(0, end) + block + text.slice(end);
}

/**
 * A longer arm: the elbow joint (m_link2 -> m_link3) moves `d` metres further out along the link, and a
 * plain cylinder fills the gap so it can be seen. The CAD mesh itself is not stretched.
 */
export function extendArm(text: string, d: number): string {
  if (!(d > 0 && d <= 0.15)) throw new Error('extend by more than 0 and at most 0.15 m');
  const root = parseXml(text);
  const j = find(root, (n) => n.tag === 'joint' && n.attrs.name === 'm_link2_Revolute-7');
  const o = j && j.children.find((c) => c.tag === 'origin');
  const link = find(root, (n) => n.tag === 'link' && n.attrs.name === 'm_link2');
  if (!o || !link) throw new Error("this is not COCO's URDF: the elbow joint m_link2_Revolute-7 is missing");
  const xyz = v3(o.attrs.xyz), len = Math.hypot(xyz[0], xyz[1], xyz[2]);
  const u = xyz.map((c) => c / len), out = xyz.map((c, k) => c + u[k] * d);
  const mid = xyz.map((c, k) => c + u[k] * d / 2);
  const pitch = Math.atan2(u[0], u[2]);   // the cylinder's z axis turned onto the link direction (in its x-z plane)
  const vis = `<visual name="m_link2_extension"><origin xyz="${mid.map(fmt).join(' ')}" rpy="0 ${fmt(pitch)} 0"/><geometry><cylinder radius="0.012" length="${fmt(d)}"/></geometry><material name="extension_orange"><color rgba="1 0.48 0.1 1"/></material></visual>`;
  const close = text.lastIndexOf('</link>', link.end);
  return apply(text, [setAttr(text, o, 'xyz', out.map(fmt).join(' ')), { at: close, end: close, text: vis }]);
}
