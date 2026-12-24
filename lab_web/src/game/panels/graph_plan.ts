// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: the plan the data panel draws the model's nodes and topics on, like a wiring diagram: right angles, on a sheet
 * narrow enough for a phone. It only says where things go. What is connected to what comes from the model
 * (coco_lab.ros_shapes.ros_graph), and test/v9_graph_plan.test.ts holds this drawing to it.
 */
export type XY = [number, number];

export const SHEET = { w: 400, h: 498 };
/** a name in 15 px mono type is 9 px a letter */
export const boxSize = (name: string): XY => [9 * name.length + 14, 28];

export const PLACE: Record<string, XY> = {
  lidar: [64, 18], robot_state_publisher: [206, 18], map_server: [329, 62], slam_or_amcl: [172, 118], global_planner: [329, 168],
  local_controller: [172, 272], teleop: [324, 304], cmd_vel_arbiter: [172, 380], diff_drive: [172, 480],
  '/scan': [64, 62], '/tf_static': [206, 62], '/map': [329, 114], '/tf': [172, 168], '/plan': [329, 220],
  '/cmd_vel_nav': [172, 326], '/cmd_vel_teleop': [324, 344], '/cmd_vel': [172, 430], '/odom': [31, 340],
};

/** Each line's corners, from the edge of the box that sends to the edge of the box that receives. */
export const WIRES: Record<string, XY[]> = {
  'lidar > /scan': [[64, 32], [64, 48]],
  '/scan > slam_or_amcl': [[64, 76], [64, 110], [111, 110]],
  '/scan > local_controller': [[64, 76], [64, 264], [93, 264]],
  'robot_state_publisher > /tf_static': [[206, 32], [206, 48]],
  '/tf_static > slam_or_amcl': [[206, 76], [206, 104]],
  '/tf_static > local_controller': [[243, 76], [243, 258]],
  'map_server > /map': [[329, 76], [329, 100]],
  '/map > global_planner': [[329, 128], [329, 154]],
  'slam_or_amcl > /tf': [[172, 132], [172, 154]],
  '/tf > global_planner': [[192.5, 168], [259, 168]],
  '/tf > local_controller': [[172, 182], [172, 258]],
  'global_planner > /plan': [[329, 182], [329, 206]],
  '/plan > local_controller': [[329, 234], [329, 272], [251, 272]],
  'local_controller > /cmd_vel_nav': [[172, 286], [172, 312]],
  '/cmd_vel_nav > cmd_vel_arbiter': [[172, 340], [172, 366]],
  'teleop > /cmd_vel_teleop': [[324, 318], [324, 330]],
  '/cmd_vel_teleop > cmd_vel_arbiter': [[324, 358], [324, 380], [246.5, 380]],
  'cmd_vel_arbiter > /cmd_vel': [[172, 394], [172, 416]],
  '/cmd_vel > diff_drive': [[172, 444], [172, 466]],
  'diff_drive > /odom': [[120, 480], [31, 480], [31, 354]],
  '/odom > slam_or_amcl': [[31, 326], [31, 126], [111, 126]],
  '/odom > local_controller': [[31, 326], [31, 280], [93, 280]],
};

/** the corners of the line between two boxes; straight from middle to middle if this plan doesn't know it */
export const wire = (from: string, to: string): XY[] => WIRES[`${from} > ${to}`] ?? [PLACE[from], PLACE[to]].filter(Boolean);
export const strokes = (line: XY[]) => line.map(([x, y], k) => `${k ? 'L' : 'M'}${x} ${y}`).join('');
/** the arrow at a line's end */
export function arrow(line: XY[]): string {
  const [x, y] = line[line.length - 1], [px, py] = line[line.length - 2], d = Math.hypot(x - px, y - py) || 1, u = (x - px) / d, v = (y - py) / d;
  return `M${x} ${y}L${x - 8 * u + 4 * v} ${y - 8 * v - 4 * u}L${x - 8 * u - 4 * v} ${y - 8 * v + 4 * u}Z`;
}
