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
  };
})();
const VECTORS = ['xyz', 'rpy', 'size', 'scale'], WORDS = ['link', 'joint', 'filename'];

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
/** What ROS and Gazebo leave out of the picture, too: a second one of a kind, a name with a capital letter, a second shape in one <geometry>. */
export function unread(n: XmlNode): XmlNode[] {
  const { once = [], tags = [] } = INSIDE[n.tag] ?? {};
  if (n.tag === 'geometry') return n.children.slice(1);
  return n.children.filter((c, i) => (once.includes(c.tag) && n.children.findIndex((x) => x.tag === c.tag) !== i) || (!tags.includes(c.tag) && tags.includes(c.tag.toLowerCase())));
}

const list = (words: readonly string[]) => (words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : words[0]);

export function slips(root: XmlNode, links: ReadonlySet<string>, joints: ReadonlySet<string>, push: (f: Finding) => void): void {
  const look = (n: XmlNode, whose: string, where?: string) => {
    const own = INSIDE[n.tag];
    if (!own) return;
    if (own.attrs) {
      // (<limit> carries more in the files of some makers: there only what looks like a slip)
      const odd = Object.keys(n.attrs).filter((k) => !own.attrs!.includes(k) && !k.includes(':') && k !== 'name' && (n.tag !== 'limit' || own.attrs!.some((x) => !(x in n.attrs) && apart(k, x) <= 2)));
      if (odd.length) push({ level: 'warning', line: n.line, message: `${whose}: <${n.tag}> has no ${odd.map((k) => `"${k}"`).join(' and no ')}. ROS and Gazebo read ${list(own.attrs)}, and leave the rest out`, where });
      // ROS cuts at spaces, and only there; a single number must end where its text ends
      for (const [k, v] of Object.entries(n.attrs)) {
        if (!own.attrs.includes(k) || WORDS.includes(k)) continue;
        const many = VECTORS.includes(k), sign = many ? /\S([\t\r\n])/.exec(v) : /\S(\s)\s*$/.exec(v);
        if (!sign) continue;
        const what = sign[1] === '\t' ? 'a tab' : sign[1] === ' ' ? 'a space' : 'a line break';
        push({ level: 'error', line: n.line, message: many ? `${whose}: ROS refuses this file, because in ${k} ${what} stands between or after the numbers. Only spaces may` : `${whose}: ROS refuses this file, because in ${k} ${what} stands after the number`, where, physics: true });
        break;
      }
    }
    if (n.tag === 'geometry' && n.children.length > 1) push({ level: 'warning', line: n.children[1].line, message: `${whose} has ${n.children.length === 2 ? 'two' : n.children.length} shapes in one <geometry>: ROS and Gazebo read only the first. A second shape needs a <visual> or <collision> of its own`, where });
    for (const tag of own.once ?? []) {
      const same = n.children.filter((c) => c.tag === tag);
      if (same.length > 1 && tag !== 'material') push({ level: 'warning', line: same[1].line, message: `${whose} has ${same.length === 2 ? 'two' : same.length} <${tag}>: ROS and Gazebo read only the first, on line ${same[0].line}`, where });
    }
    for (const c of n.children) {
      const word = meant(c.tag, n.tag);
      if (word) push({ level: 'warning', line: c.line, message: `<${c.tag}> is not read by ROS or Gazebo, and what it says is lost. ${c.tag.toLowerCase() === word ? `Without a capital letter it is <${word}>` : `Is <${word}> meant?`}`, where });
      if (n.tag === 'robot' && (c.tag === 'link' || c.tag === 'joint')) look(c, `${c.tag} "${c.attrs.name ?? ''}"`, c.attrs.name);
      else if (n.tag !== 'robot') look(c, c.tag === 'visual' || c.tag === 'collision' ? `${whose} ${c.tag}` : whose, where);
    }
  };
  look(root, 'the robot');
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
