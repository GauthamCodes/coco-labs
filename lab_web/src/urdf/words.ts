// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9: a robot's file in plain words. The file's own names always stand beside them. */
import type { Finding, Geometry, Joint, JointType, Robot, Shape } from './model';
import { MESH_EXT } from './upload';

/** COCO's parts (test/v9_build.test.ts holds these names to where the file puts each part and to its sensors). */
const PLAIN: Record<string, string> = {
  base_footprint: 'Floor point', base_link: 'Middle of COCO', camera_optical_frame: 'Camera’s view',
  chassis_link: 'Body', wheel1: 'Front right wheel', wheel2: 'Rear right wheel', wheel3: 'Front left wheel', wheel4: 'Rear left wheel',
  m_link1: 'Arm base', m_link2: 'Upper arm', m_link3: 'Forearm', grip1: 'Right finger', grip2: 'Left finger',
  lidar_link: 'Laser scanner', camera_link: 'Depth camera', imu_link: 'Motion sensor', sensor_mount: 'Sensor plate',
};
export const isWheel = (link: string) => /^wheel[1-4]$/.test(link);
/** COCO, changed or not: the only robot whose parts have plain names and edits of their own. */
export const isCoco = (r: Robot | null) => !!r && r.links.some((l) => l.name === 'm_link2') && r.joints.some((j) => j.name === 'm_link2_Revolute-7');
export const plainName = (link: string, coco: boolean): string | null => (coco ? PLAIN[link] ?? null : null);

/** A mesh in a kind of file that this page does not read, whether or not it was in the .zip: its ending, or nothing. */
export const unread = (path: string): string => { const e = /\.[^./]+$/.exec(path.toLowerCase())?.[0] ?? ''; return MESH_EXT.includes(e) ? '' : e; };
export const READS = `${MESH_EXT.slice(0, -1).join(', ')} and ${MESH_EXT.at(-1)}`;
/** What to say when none of a robot's own shapes can be drawn. `broken`: its files are here, and hold no shape. */
export function noShape(r: Robot, broken = false): string {
  if (broken) return `The files with its shape are here, but cannot be read. ${r.links.some((l) => l.collisions.length) ? 'These are its simpler collision shapes.' : 'So there is nothing to draw.'}`;
  if (!r.links.some((l) => l.visuals.length)) return r.links.some((l) => l.collisions.length) ? 'This robot’s file gives no <visual>, so RViz and Gazebo show nothing. These are its simpler collision shapes.' : 'This robot’s file gives no shapes, so there is nothing to draw.';
  const kinds = [...new Set(r.files.filter((f) => f.kind === 'mesh').map((f) => unread(f.path)).filter(Boolean))], simple = r.links.some((l) => l.collisions.length);
  if (kinds.length) return `Its shapes are ${kinds.join(' and ')} files, and this page reads ${READS}. ${simple ? 'These are its simpler collision shapes.' : 'So there is nothing to draw.'}`;
  return simple ? 'The files with its shape are not here. These are its simpler collision shapes.' : 'The files with its shape are not here, so there is nothing to draw.';
}

/** COCO's controller works out from its own number how fast the wheels have to turn (coco_controllers.yaml). Driven in Gazebo: docs/v8.0.1/data/gazebo_edits.txt. */
const CONTROLLER = 0.0585;
export const told = (radius: number): string => (Math.abs(radius - CONTROLLER) < 5e-4 ? '' : ` In ROS 2 its controller has to know it too (wheel_radius), or COCO drives ${(radius / CONTROLLER).toFixed(2)} times as far as it is told.`);

export const HOW: Record<JointType, string> = {
  fixed: 'does not move', revolute: 'turns between two limits', continuous: 'turns freely', prismatic: 'slides between two limits', floating: 'moves freely', planar: 'moves in a plane',
};

/** Shapes that the file looks for in another package than the one that came with it: ROS goes by the name in package.xml, and finds nothing there. */
export function elsewhere(r: Robot, packages: readonly string[]): Finding[] {
  const lost = !packages.length ? [] : r.files.filter((f) => f.path.startsWith('package://') && !packages.includes(f.path.slice(10).split('/')[0])), names = [...new Set(lost.map((f) => f.path.slice(10).split('/')[0]))];
  return names.map((name) => { const of = lost.filter((f) => f.path.startsWith(`package://${name}/`)); return { level: 'warning', line: of[0].line, message: `ROS looks for ${of.length === 1 ? 'this shape' : `${of.length} shapes`} in the package "${name}", and package.xml calls this one ${packages.map((p) => `"${p}"`).join(' and ')}. This page finds ${of.length === 1 ? 'it' : 'them'} all the same` }; });
}

/** A robot's name as a file's: no space or quotation mark, so that a command can take it as it is. */
export const asFile = (name: string) => name.replace(/[^\w.-]+/g, '_').replace(/^[_.-]+|_+$/g, '') || 'robot';

const n = (v: number, digits = 1) => String(+v.toFixed(digits));
export const cm = (metres: number) => n(metres * 100, 2);
export const mass = (kg: number) => (kg < 1 ? `${+(kg * 1000).toPrecision(3)} g` : `${+kg.toPrecision(3)} kg`);
export const degrees = (rad: number) => `${n((rad * 180) / Math.PI, 0).replace('-', '−')}°`;
/** where a joint stands: an angle, or a length for one that slides */
export const place = (j: Joint, v: number) => (j.type === 'prismatic' ? `${n(v * 100)} cm` : degrees(v));

const shape = (g: Geometry | null) => {
  if (!g) return 'not given';
  if (g.kind === 'mesh') return g.filename.split('/').pop() || g.filename;
  if (g.kind === 'box') return `a box, ${g.size.map((s) => n(s * 100)).join(' × ')} cm`;
  if (g.kind === 'sphere') return `a ball, ${n(g.radius * 200)} cm across`;
  return `a cylinder, ${n(g.radius * 200)} cm across and ${n(g.length * 100)} cm long`;
};
const MANY: Record<Geometry['kind'], string> = { mesh: 'meshes', box: 'boxes', sphere: 'balls', cylinder: 'cylinders' };
/** A part's shapes: described when there is one, counted when there are more. */
export function shapes(list: Shape[]): string {
  if (list.length < 2) return list.length ? shape(list[0].geometry) : 'none';
  const count = new Map<string, number>();
  for (const s of list) { const k = s.geometry?.kind ?? 'mesh'; count.set(k, (count.get(k) ?? 0) + 1); }
  return [...count].map(([k, c]) => (c === 1 ? shape(list.find((s) => (s.geometry?.kind ?? 'mesh') === k)!.geometry) : `${c} ${MANY[k as Geometry['kind']]}`)).join(', ');
}
export const vector = (v: number[]) => v.map((x) => +x.toFixed(4)).join('  ');
export const many = (c: number, one: string, more = `${one}s`) => `${c.toLocaleString('en')} ${c === 1 ? one : more}`;
