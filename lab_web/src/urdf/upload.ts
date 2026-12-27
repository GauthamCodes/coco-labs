// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * V6.3: reading a visitor's robot: a .urdf, or a .zip with the URDF and its meshes (STL, DAE, OBJ).
 * Everything stays in this browser tab (nothing is uploaded anywhere in V6.3). Size limits are checked
 * before anything is inflated, and again on the inflated bytes. `package://pkg/path` and relative paths
 * resolve only to files inside the zip.
 */
import { unzipSync } from 'three/examples/jsm/libs/fflate.module.js';

export const LIMITS = { urdf_bytes: 2_000_000, zip_bytes: 25_000_000, inflated_bytes: 80_000_000, entries: 400, file_bytes: 30_000_000 };
export const MESH_EXT = ['.stl', '.dae', '.obj'];
const IMAGE_EXT = ['.png', '.jpg', '.jpeg'];

export interface Upload {
  name: string; urdf: string; urdfPath: string; files: Map<string, Uint8Array>; skipped: string[];
  /** other robots in the same .zip, which are not shown */
  others: string[];
  /** the names in its package.xml files: what package:// has to say for ROS to find a file */
  packages: string[];
}

export class UploadError extends Error {}

const lower = (s: string) => s.toLowerCase();
const ext = (s: string) => { const m = /\.[^./]+$/.exec(lower(s)); return m ? m[0] : ''; };

const expand = (path: string) => { const f = path.split('/').pop()!; return `xacro ${f} > ${f.replace(/(\.urdf)?\.xacro$/i, '.urdf')}`; };
const SDF = 'an SDF file, Gazebo\'s own format. This page reads URDF, the format of ROS';
/** A robot's text; a file that no ROS program can read says why. */
function textOf(bytes: Uint8Array, name: string): string {
  if ((bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff)) throw new UploadError(`${name} is saved as UTF-16, which some editors call Unicode, and ROS cannot read that. Save it again as UTF-8`);
  return new TextDecoder().decode(bytes);
}

export function readUpload(name: string, bytes: Uint8Array): Upload {
  if (ext(name) === '.urdf' || ext(name) === '.xml') {
    if (bytes.length > LIMITS.urdf_bytes) throw new UploadError(`the URDF is ${(bytes.length / 1e6).toFixed(1)} MB; the limit is ${LIMITS.urdf_bytes / 1e6} MB`);
    return { name, urdf: textOf(bytes, name), urdfPath: name, files: new Map(), skipped: [], others: [], packages: [] };
  }
  if (ext(name) === '.xacro') throw new UploadError(`${name} is a .xacro file, from which ROS makes the robot's file. Make it first, with ${expand(name)}`);
  if (['.sdf', '.world'].includes(ext(name))) throw new UploadError(`${name} is ${SDF}`);
  if (ext(name) !== '.zip') throw new UploadError('choose a .urdf file, or a .zip with the URDF and its meshes');
  if (bytes.length > LIMITS.zip_bytes) throw new UploadError(`the zip is ${(bytes.length / 1e6).toFixed(1)} MB; the limit is ${LIMITS.zip_bytes / 1e6} MB`);
  const skipped: string[] = [];
  let count = 0, declared = 0;
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, {
      filter: (f: { name: string; originalSize: number }) => {
        count++;
        if (count > LIMITS.entries) throw new UploadError(`the zip has more than ${LIMITS.entries} files`);
        const e = ext(f.name);
        if (f.name.endsWith('/') || f.name.split('/').some((p) => p === '..' || p.startsWith('.')) || !(e === '.urdf' || MESH_EXT.includes(e) || IMAGE_EXT.includes(e) || /(^|\/)package\.xml$/.test(f.name))) { if (!f.name.endsWith('/')) skipped.push(f.name); return false; }
        if (f.originalSize > LIMITS.file_bytes) throw new UploadError(`${f.name} is ${(f.originalSize / 1e6).toFixed(0)} MB inflated; the limit is ${LIMITS.file_bytes / 1e6} MB a file`);
        declared += f.originalSize;
        if (declared > LIMITS.inflated_bytes) throw new UploadError(`the zip inflates to more than ${LIMITS.inflated_bytes / 1e6} MB`);
        return true;
      },
    });
  } catch (e) { if (e instanceof UploadError) throw e; throw new UploadError(`the zip could not be read: ${String(e).slice(0, 120)}`); }
  const map = new Map<string, Uint8Array>();
  let total = 0;
  for (const [k, v] of Object.entries(files)) {
    total += v.length;
    if (v.length > LIMITS.file_bytes || total > LIMITS.inflated_bytes) throw new UploadError('the zip inflates past its size limit');
    map.set(k, v);
  }
  const packages: string[] = [];
  for (const [k, v] of map) if (/(^|\/)package\.xml$/.test(k)) { const m = /<name>\s*([\w-]+)\s*<\/name>/.exec(new TextDecoder().decode(v.slice(0, 100_000))); if (m) packages.push(m[1]); map.delete(k); }
  const urdfs = [...map.keys()].filter((k) => ext(k) === '.urdf');
  if (!urdfs.length) {
    const xacro = skipped.find((k) => ext(k) === '.xacro'), sdf = skipped.find((k) => ext(k) === '.sdf');
    throw new UploadError(xacro ? `the zip has no .urdf file, but ${xacro.split('/').pop()}, from which ROS makes one: ${expand(xacro)}` : sdf ? `the zip has no .urdf file. ${sdf.split('/').pop()} is ${SDF}` : 'the zip has no .urdf file');
  }
  urdfs.sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b));
  const urdfPath = urdfs[0];
  const urdfBytes = map.get(urdfPath)!;
  if (urdfBytes.length > LIMITS.urdf_bytes) throw new UploadError(`${urdfPath} is over ${LIMITS.urdf_bytes / 1e6} MB`);
  for (const k of urdfs) map.delete(k);
  return { name, urdf: textOf(urdfBytes, urdfPath), urdfPath, files: map, skipped, others: urdfs.slice(1), packages };
}

/**
 * The zip entry a URDF path names: `package://pkg/rel` (Gazebo's own way to write it is `model://pkg/rel`) -> an entry ending in `pkg/rel` (or `rel`), a relative
 * path -> relative to the URDF's folder, then by suffix. Never a URL. Null when nothing matches.
 */
export function resolveIn(files: Map<string, Uint8Array>, urdfPath: string, path: string): string | null {
  const inside = /^(?:package|model):\/\/(.*)$/.exec(path)?.[1];
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(path) && inside === undefined) return null;
  if (path.startsWith('file:') || path.startsWith('/')) return null;
  const clean = (p: string) => p.replace(/\\/g, '/').replace(/^\.\//, '');
  let candidates: string[];
  if (inside !== undefined) candidates = [inside, inside.split('/').slice(1).join('/')];
  else {
    const dir = urdfPath.includes('/') ? urdfPath.slice(0, urdfPath.lastIndexOf('/') + 1) : '';
    const parts: string[] = [];
    for (const p of (dir + clean(path)).split('/')) { if (p === '..') parts.pop(); else if (p && p !== '.') parts.push(p); }
    candidates = [parts.join('/'), clean(path)];
  }
  const keys = [...files.keys()];
  for (const c of candidates) {
    if (!c) continue;
    if (files.has(c)) return c;
    const hit = keys.filter((k) => k === c || k.endsWith('/' + c)).sort((a, b) => a.length - b.length)[0];
    if (hit) return hit;
  }
  return null;
}
