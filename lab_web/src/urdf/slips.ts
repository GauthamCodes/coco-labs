// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1: what a robot's file says and nobody reads. ROS and Gazebo leave out what they do not know, without a word, so a slip in a name shows only when a wheel
 * stands somewhere else. What they do know was asked of both (docs/v8.0.1/data/urdf_odd.txt). A warning is given only where a slip is likely: many files
 * carry elements for programs of their own.
 */
import type { Finding } from './model';
import type { XmlNode } from './xml';

/** What stands inside each element. Of each in `once` only the first is read. `attrs`: all that a small element has. */
const INSIDE: Record<string, { tags?: readonly string[]; once?: readonly string[]; attrs?: readonly string[] }> = (() => {
  const own = (...tags: string[]) => ({ tags, once: tags });
  return {
    robot: { tags: ['link', 'joint', 'material', 'gazebo', 'transmission', 'ros2_control'] },
    link: { tags: ['inertial', 'visual', 'collision'], once: ['inertial'] },
    joint: own('origin', 'parent', 'child', 'axis', 'limit', 'mimic', 'dynamics', 'calibration', 'safety_controller'),
    visual: own('origin', 'geometry', 'material'), collision: own('origin', 'geometry'), inertial: own('origin', 'mass', 'inertia'),
    geometry: { tags: ['box', 'cylinder', 'sphere', 'mesh'] },
    origin: { attrs: ['xyz', 'rpy'] }, box: { attrs: ['size'] }, cylinder: { attrs: ['radius', 'length'] }, sphere: { attrs: ['radius'] }, mesh: { attrs: ['filename', 'scale'] },
    mass: { attrs: ['value'] }, inertia: { attrs: ['ixx', 'ixy', 'ixz', 'iyy', 'iyz', 'izz'] }, parent: { attrs: ['link'] }, child: { attrs: ['link'] }, axis: { attrs: ['xyz'] },
    limit: { attrs: ['lower', 'upper', 'effort', 'velocity'] }, mimic: { attrs: ['joint', 'multiplier', 'offset'] }, dynamics: { attrs: ['damping', 'friction'] },
    safety_controller: { attrs: ['soft_lower_limit', 'soft_upper_limit', 'k_position', 'k_velocity'] }, calibration: { attrs: ['rising', 'falling'] },
  };
})();
/** Attributes of several numbers. */
export const VECTORS = ['xyz', 'rpy', 'size', 'scale', 'rgba'];
const WORDS = ['link', 'joint', 'filename'];
/** ROS cuts at spaces, and only there; a single number must end where its text ends. What stands in its way, or nothing. */
function inTheWay(n: XmlNode, keys = INSIDE[n.tag]?.attrs ?? []): string | null {
  for (const [k, v] of Object.entries(n.attrs)) {
    if (!keys.includes(k) || WORDS.includes(k)) continue;
    const many = VECTORS.includes(k), sign = many ? /\S([\t\r\n])/.exec(v) : /\S(\s)\s*$/.exec(v);
    if (sign) { const what = sign[1] === '\t' ? 'a tab' : sign[1] === ' ' ? 'a space' : 'a line break'; return many ? `in ${k} ${what} stands between or after the numbers. Only spaces may` : `in ${k} ${what} stands after the number`; }
  }
  return null;
}
/** Why ROS and Gazebo leave out a <visual>, a <collision> or an <inertial>, and take the rest of the robot; nothing for one that they read. */
export function leftOut(n: XmlNode): { why: string; line: number } | null {
  if (n.tag === 'visual') for (const m of n.children) if (m.tag === 'material' && m.attrs.name === undefined) return { why: 'its <material> has no name', line: m.line };
  const look = (x: XmlNode): { why: string; line: number } | null => { const why = x === n || x.tag === 'material' ? null : inTheWay(x); if (why) return { why, line: x.line }; const no = unread(x); for (const c of x.tag === 'material' ? [] : x.children) { const got = no.includes(c) ? null : look(c); if (got) return got; } return null; };
  return look(n);
}
/** Why ROS cannot read a <color>: the part is there without it. */
export const noColour = (n: XmlNode) => (n.tag === 'color' ? inTheWay(n, ['rgba']) : null);

/** How many letters have to change to make one word of the other; two that changed places count as one. */
function apart(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i && j ? 0 : i + j)));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
/** The element that was probably meant by one that nobody knows. */
export function meant(tag: string, inside: string): string | null {
  const known = INSIDE[inside]?.tags ?? [];
  if (known.includes(tag) || tag.includes(':')) return null;
  return known.find((k) => k === tag.toLowerCase()) ?? (tag.length > 3 ? known.find((k) => apart(tag, k) <= (k.length > 5 ? 2 : 1)) : undefined) ?? null;
}
/** What ROS and Gazebo leave out of the picture, too: a second one of a kind, a name with a capital letter, a second shape in one <geometry>, a shape or a colour with numbers that they cannot read. */
export function unread(n: XmlNode): XmlNode[] {
  const { once = [], tags = [] } = INSIDE[n.tag] ?? {};
  if (n.tag === 'geometry') return n.children.slice(1);
  if (n.tag === 'material') return n.children.filter((c) => !!noColour(c));
  return n.children.filter((c, i) => (once.includes(c.tag) && n.children.findIndex((x) => x.tag === c.tag) !== i) || (!tags.includes(c.tag) && tags.includes(c.tag.toLowerCase())) || ((c.tag === 'visual' || c.tag === 'collision') && !!leftOut(c)));
}

const list = (words: readonly string[]) => (words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : words[0]);

/** A prefix like my: needs an address, xmlns:my="…". ROS's and Gazebo's readers do not ask for it; Python's do, and with them xacro and joint_state_publisher. */
function prefixes(root: XmlNode, push: (f: Finding) => void) {
  let told = false;
  const look = (n: XmlNode, known: ReadonlySet<string>) => {
    const now = new Set([...known, ...Object.keys(n.attrs).filter((k) => k.startsWith('xmlns:')).map((k) => k.slice(6))]);
    for (const name of [n.tag, ...Object.keys(n.attrs)]) {
      const [prefix, rest] = name.split(':');
      if (told || rest === undefined || now.has(prefix)) continue;
      told = true;
      push({ level: 'warning', line: n.line, message: `${name}: nothing says what ${prefix}: stands for, as xmlns:${prefix}="…" would. ROS and Gazebo let it pass, but xacro and joint_state_publisher stop there` });
    }
    n.children.forEach((c) => look(c, now));
  };
  look(root, new Set(['xml', 'xmlns']));
}

/** Sensors that Gazebo does not find where they stand, and two that share a name on one piece. `piece`: the part that a part is one with. */
export function sensorSlips(root: XmlNode, piece: (link: string) => string, joints: ReadonlyMap<string, { type: string }>, kept: ReadonlySet<string>, push: (f: Finding) => void): void {
  const only = 'Gazebo reads a sensor only inside <gazebo reference="…">, with the name of a part', seen = new Map<string, { on: string; line: number }>();
  // (ros2_control has a <sensor> of its own: only the robot itself, its parts and its joints are no place for one)
  for (const n of [root, ...root.children.filter((c) => c.tag === 'link' || c.tag === 'joint')]) for (const c of n.children) if (c.tag === 'sensor')
    push({ level: 'warning', line: c.line, message: `<sensor name="${c.attrs.name ?? ''}"> stands ${n === root ? 'by itself' : `in ${n.tag} "${n.attrs.name ?? ''}"`}. ${only}, so this one is lost` });
  for (const g of root.children) {
    if (g.tag !== 'gazebo') continue;
    const on = g.attrs.reference ?? '', held = joints.get(on)?.type === 'fixed' && !kept.has(on);
    for (const s of g.children) {
      if (s.tag !== 'sensor') continue;
      const name = s.attrs.name ?? '';
      if (!on || held) { push({ level: 'warning', line: s.line, message: `<sensor name="${name}"> ${held ? `is on "${on}", but "${on}" is a fixed joint, and Gazebo makes one piece of what it holds` : 'stands in a <gazebo> without a reference'}. ${only}, so this one is lost` }); continue; }
      const key = JSON.stringify([joints.has(on) ? `joint ${on}` : piece(on), name]), first = seen.get(key);
      if (first) push({ level: 'error', line: s.line, message: first.on === on ? `two sensors are called "${name}" on "${on}": Gazebo refuses the robot` : `two sensors are called "${name}" on "${first.on}" and "${on}", which are one piece to Gazebo: it refuses the robot`, physics: true });
      else seen.set(key, { on, line: s.line });
    }
  }
}

export function slips(root: XmlNode, links: ReadonlySet<string>, joints: ReadonlySet<string>, push: (f: Finding) => void): void {
  const look = (n: XmlNode, whose: string, where?: string, inJoint = false, still = false) => {
    const own = INSIDE[n.tag];
    if (!own || (still && n.tag === 'axis')) return;   // nobody reads the axis of a joint that is fixed
    if (own.attrs) {
      // (some of a joint's elements carry more in the files of some makers: there only what looks like a slip)
      const odd = Object.keys(n.attrs).filter((k) => !own.attrs!.includes(k) && !k.includes(':') && k !== 'name' && (!['limit', 'calibration', 'safety_controller'].includes(n.tag) || own.attrs!.some((x) => !(x in n.attrs) && apart(k, x) <= 2)));
      if (odd.length) push({ level: 'warning', line: n.line, message: `${whose}: <${n.tag}> has no ${odd.map((k) => `"${k}"`).join(' and no ')}. ROS and Gazebo read ${list(own.attrs)}, and leave the rest out`, where });
      // in a joint a number that ROS cannot read costs the whole robot, in a part only what it stands in
      const why = inJoint && inTheWay(n);
      if (why) push({ level: 'error', line: n.line, message: `${whose}: ROS refuses this file, because ${why}`, where, physics: true });
    }
    const lost = ['visual', 'collision', 'inertial'].includes(n.tag) ? leftOut(n) : null;
    if (lost) push({ level: 'warning', line: lost.line, message: `${whose.replace(/ (visual|collision)$/, '')}: ROS and Gazebo leave out ${n.tag === 'inertial' ? 'its mass and inertia' : `this ${n.tag}`}, because ${lost.why}`, where });
    if (n.tag === 'geometry' && n.children.length > 1) push({ level: 'warning', line: n.children[1].line, message: `${whose} has ${n.children.length === 2 ? 'two' : n.children.length} shapes in one <geometry>: ROS and Gazebo read only the first. A second shape needs a <visual> or <collision> of its own`, where });
    for (const tag of own.once ?? []) {
      const same = n.children.filter((c) => c.tag === tag);
      if (same.length > 1 && tag !== 'material') push({ level: 'warning', line: same[1].line, message: `${whose} has ${same.length === 2 ? 'two' : same.length} <${tag}>: ROS and Gazebo read only the first, on line ${same[0].line}`, where });
    }
    const second = inJoint ? unread(n) : [];   // of two only the first is read: what is wrong with the other costs nothing
    for (const c of n.children) {
      const word = meant(c.tag, n.tag);
      if (word) push({ level: 'warning', line: c.line, message: `<${c.tag}> is not read by ROS or Gazebo, and what it says is lost. ${c.tag.toLowerCase() === word ? `Without a capital letter it is <${word}>` : `Is <${word}> meant?`}`, where });
      if (n.tag === 'robot' && (c.tag === 'link' || c.tag === 'joint')) look(c, `${c.tag} "${c.attrs.name ?? ''}"`, c.attrs.name, c.tag === 'joint', c.tag === 'joint' && ['fixed', 'floating'].includes(c.attrs.type ?? ''));
      else if (n.tag !== 'robot' && !second.includes(c)) look(c, c.tag === 'visual' || c.tag === 'collision' ? `${whose} ${c.tag}` : whose, where, inJoint, still);
    }
  };
  look(root, 'the robot');
  prefixes(root, push);
  // names that other blocks take from the robot
  const joint = (name: string, says: string, line: number) => { if (name && !joints.has(name)) push({ level: 'warning', line, message: `${says} names "${name}", and there is no joint of that name` }); };
  const nobody: XmlNode[] = [];
  for (const g of root.children) {
    const about = g.attrs.reference;
    if (g.tag === 'gazebo' && about && !links.has(about) && !joints.has(about)) nobody.push(g);
    if (g.tag === 'gazebo') for (const p of g.children) if (p.tag === 'plugin') for (const c of p.children) if (/^(left|right)_joint$|^joint_name$/.test(c.tag)) joint(c.text.trim(), `<${c.tag}>`, c.line);
    if (g.tag === 'ros2_control') for (const c of g.children) if (c.tag === 'joint') joint(c.attrs.name ?? '', '<ros2_control>', c.line);
  }
  if (nobody.length) push({ level: 'warning', line: nobody[0].line, message: `<gazebo reference="${nobody[0].attrs.reference}">: there is no part or joint of that name, so Gazebo leaves this out${nobody.length > 1 ? `. The same goes for ${nobody.length - 1} more, ${nobody.length === 2 ? 'on line' : 'the next on line'} ${nobody[1].line}` : ''}` });
}
