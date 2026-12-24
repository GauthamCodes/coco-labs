// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * V6.3: a copy of a robot that is safe to put into Gazebo, whoever wrote the file. The output keeps the robot's
 * links and joints; from every <gazebo> extension it keeps ONLY allowlisted plugins (exact system names)
 * and a few plain physics numbers. It removes every other plugin, every <sensor>, every <ros2_control>
 * block, every <texture>, and any mesh that is not one of the uploaded files. The result is checked again
 * (checkUrdf): a plugin or file outside the allowlist is an error, never a warning.
 */
import { checkUrdf, PLUGIN_ALLOWLIST } from './model';
import { parseXml, type XmlNode } from './xml';

/** Plain scalar Gazebo settings that load nothing (no file, no plugin, no script). */
const SAFE_GAZEBO_TAGS = new Set(['mu1', 'mu2', 'kp', 'kd', 'minDepth', 'maxVel', 'fdir1', 'self_collide', 'selfCollide', 'gravity', 'turnGravityOff',
  'dampingFactor', 'implicitSpringDamper', 'provideFeedback', 'stopCfm', 'stopErp', 'springStiffness', 'springReference']);

export interface Removed { what: string; line: number; why: string }
export interface Sanitized { text: string; removed: Removed[]; kept: string[] }

const SENSOR = 'this copy is for how the robot stands and falls', PROGRAM = 'a plugin is a program, and this one is unknown here';
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function serialize(n: XmlNode, indent = ''): string {
  const attrs = Object.entries(n.attrs).map(([k, v]) => ` ${k}="${esc(v)}"`).join('');
  const text = n.text.trim();
  if (!n.children.length && !text) return `${indent}<${n.tag}${attrs}/>`;
  if (!n.children.length) return `${indent}<${n.tag}${attrs}>${esc(text)}</${n.tag}>`;
  return `${indent}<${n.tag}${attrs}>\n${n.children.map((c) => serialize(c, indent + '  ')).join('\n')}\n${indent}</${n.tag}>`;
}

/**
 * @param uploaded the set of mesh paths (as written in the URDF) that resolve to an uploaded file
 * @param diffDrive true only when the robot matched the differential-drive template (the visitor marked its wheels)
 */
export function sanitizeForGazebo(text: string, uploaded: Set<string>, diffDrive = false): Sanitized {
  const root = parseXml(text);
  const removed: Removed[] = [], kept: string[] = [];
  const allowed = (f: string) => f in PLUGIN_ALLOWLIST && (f !== 'gz-sim-diff-drive-system' || diffDrive);

  const clean = (n: XmlNode, inGazebo: boolean): XmlNode | null => {
    if (n.tag === 'ros2_control') { removed.push({ what: '<ros2_control>', line: n.line, why: 'it loads motor drivers' }); return null; }
    if (n.tag === 'sensor') { removed.push({ what: `<sensor ${n.attrs.name ?? ''}>`, line: n.line, why: SENSOR }); return null; }
    if (n.tag === 'texture') { removed.push({ what: '<texture>', line: n.line, why: 'this copy has colours only' }); return null; }
    if (n.tag === 'plugin') {
      const f = n.attrs.filename ?? n.text.trim();
      if (!allowed(f)) { removed.push({ what: `<plugin ${f || '(no filename)'}>`, line: n.line, why: f === 'gz-sim-diff-drive-system' ? 'it has to know which wheels drive' : PROGRAM }); return null; }
      kept.push(f);
      // an allowlisted plugin keeps only its plain parameters: no nested element may name a file
      const params = n.children.filter((c) => !c.children.length && !/[/\\]/.test(c.text) && !/uri|file|path|script/i.test(c.tag));
      return { ...n, attrs: { filename: f, name: n.attrs.name ?? f }, children: params };
    }
    if (n.tag === 'gazebo') {
      const children = n.children.map((c) => (c.tag === 'plugin' ? clean(c, true) : SAFE_GAZEBO_TAGS.has(c.tag) && !c.children.length ? c : (removed.push(c.tag === 'sensor' ? { what: `<sensor ${c.attrs.name ?? ''}>`, line: c.line, why: SENSOR } : { what: `<${c.tag}>`, line: c.line, why: 'only plain settings for contact and springs stay' }), null)))
        .filter((c): c is XmlNode => c !== null);
      const attrs: Record<string, string> = n.attrs.reference ? { reference: n.attrs.reference } : {};
      return children.length ? { ...n, attrs, children } : null;
    }
    if (n.tag === 'mesh') {
      const f = n.attrs.filename ?? '';
      if (!uploaded.has(f)) { removed.push({ what: `mesh ${f}`, line: n.line, why: 'its file is not here' }); return null; }
    }
    if (inGazebo) return null;
    const children: XmlNode[] = [];
    for (const c of n.children) {
      const k = clean(c, false);
      if (k) children.push(k);
    }
    // namespace declarations (xmlns:xacro="http://...") load nothing, but a Gazebo copy needs none of them
    const attrs = Object.fromEntries(Object.entries(n.attrs).filter(([k]) => !k.startsWith('xmlns')));
    // a <geometry> whose only mesh was removed, then its <visual>/<collision>, would be empty: drop them
    if (n.tag === 'geometry' && !children.length) return null;
    if ((n.tag === 'visual' || n.tag === 'collision') && !children.some((c) => c.tag === 'geometry')) return null;
    return { ...n, attrs, children };
  };
  const out = clean(root, false)!;
  const result = `<?xml version="1.0"?>\n<!-- A copy for Gazebo, made by COCO Lab's URDF Studio: without sensors, motor drivers and unknown plugins. -->\n${serialize(out)}\n`;
  // the guarantee, re-checked on the output itself
  const again = checkUrdf(result).robot;
  if (!again) throw new Error('the copy for Gazebo could not be read back');
  const bad = again.plugins.filter((p) => !allowed(p.filename));
  const files = again.files.filter((f) => f.kind === 'texture' || !uploaded.has(f.path));
  if (bad.length || files.length || again.sensors.length) throw new Error(`the copy for Gazebo still names what it must leave out: ${bad.map((p) => p.filename).concat(files.map((f) => f.path)).join(', ')}`);
  return { text: result, removed, kept };
}
