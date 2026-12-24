// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V7.2: a small robot to spawn in a LIVE Gazebo when a visitor has no URDF of their own: a 30 x 20 cm box on two
 * wheels, primitive shapes only (the gateway refuses meshes, plugins and file references), every link with mass
 * and inertia so Gazebo's physics treats it as a body. The same cart docker/coco-ros2/gw_probe.mjs spawns in CI.
 */
const wheel = (n: string, y: number) =>
  `<link name="${n}"><inertial><mass value="0.2"/><inertia ixx="0.0002" iyy="0.0002" izz="0.0003" ixy="0" ixz="0" iyz="0"/></inertial>`
  + '<visual><geometry><cylinder radius="0.06" length="0.03"/></geometry></visual>'
  + '<collision><geometry><cylinder radius="0.06" length="0.03"/></geometry></collision></link>'
  + `<joint name="${n}_j" type="continuous"><parent link="base"/><child link="${n}"/><origin xyz="0 ${y} 0" rpy="1.5708 0 0"/><axis xyz="0 0 1"/></joint>`;

export const SAMPLE_CART = '<robot name="cart"><link name="base"><inertial><mass value="2"/>'
  + '<inertia ixx="0.02" iyy="0.03" izz="0.04" ixy="0" ixz="0" iyz="0"/></inertial>'
  + '<visual><geometry><box size="0.30 0.20 0.08"/></geometry></visual>'
  + '<collision><geometry><box size="0.30 0.20 0.08"/></geometry></collision></link>'
  + wheel('wheel_l', 0.13) + wheel('wheel_r', -0.13) + '</robot>';

/** What became of a robot put into Gazebo (the gateway's spawn_result), as a visitor reads it. */
export function spawnWords(r: { ok: boolean; name: string; verdict?: string; tilt_deg?: number | null; z_m?: number | null; settle_s?: number; detail?: string }): string {
  const own = r.name.replace(/^visitor_/, ''), it = /^cart(_\d+)?$/.test(own) ? 'The cart' : `“${own}”`;   // the gateway puts visitor_ before a name, and a number behind a second one
  if (!r.ok) return `${it} was not created: ${r.detail ?? 'Gazebo said no'}`;
  const by = r.tilt_deg ? ` by ${r.tilt_deg}°` : '';
  const how = r.verdict === 'upright' ? `stands upright${by && `, tilted${by}`}` : r.verdict === 'leaning' ? `leans${by}` : r.verdict === 'tipped' ? 'has tipped over' : null;
  return how ? `${it} is in Gazebo. After ${r.settle_s ?? 3} seconds it ${how}.` : `${it} is in Gazebo, but Gazebo did not say how it stands.`;
}
