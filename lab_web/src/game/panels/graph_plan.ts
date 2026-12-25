// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: the plan the data panel draws the model's nodes and topics on, like a wiring diagram: right angles, on a sheet
 * narrow enough for a phone. It only says where things go. What is connected to what comes from the model
 * (coco_lab.ros_shapes.ros_graph), and test/v9_graph_plan.test.ts holds this drawing to it.
 */
export type XY = [number, number];

export const SHEET = { w: 412, h: 498 };
/** a name in the 16 px mono type is 9.6 px a letter, with 6 px of room on either side */
export const boxSize = (name: string): XY => [9.6 * name.length + 12, 28];

export const PLACE: Record<string, XY> = {
  lidar: [64, 18], robot_state_publisher: [212, 18], map_server: [337, 62], slam_or_amcl: [172, 118], global_planner: [337, 168],
  local_controller: [172, 272], teleop: [333, 304], cmd_vel_arbiter: [172, 380], diff_drive: [172, 480],
  '/scan': [64, 62], '/tf_static': [212, 62], '/map': [337, 114], '/tf': [172, 168], '/plan': [337, 220],
  '/cmd_vel_nav': [172, 326], '/cmd_vel_teleop': [333, 344], '/cmd_vel': [172, 430], '/odom': [31, 340],
};
/** a box's left and right edge */
const left = (name: string) => PLACE[name][0] - boxSize(name)[0] / 2, right = (name: string) => PLACE[name][0] + boxSize(name)[0] / 2;

/** Each line's corners, from the edge of the box that sends to the edge of the box that receives. */
export const WIRES: Record<string, XY[]> = {
  'lidar > /scan': [[64, 32], [64, 48]],
  '/scan > slam_or_amcl': [[64, 76], [64, 110], [left('slam_or_amcl'), 110]],
  '/scan > local_controller': [[64, 76], [64, 264], [left('local_controller'), 264]],
  'robot_state_publisher > /tf_static': [[212, 32], [212, 48]],
  '/tf_static > slam_or_amcl': [[212, 76], [212, 104]],
  '/tf_static > local_controller': [[245, 76], [245, 258]],
  'map_server > /map': [[337, 76], [337, 100]],
  '/map > global_planner': [[337, 128], [337, 154]],
  'slam_or_amcl > /tf': [[172, 132], [172, 154]],
  '/tf > global_planner': [[right('/tf'), 168], [left('global_planner'), 168]],
  '/tf > local_controller': [[172, 182], [172, 258]],
  'global_planner > /plan': [[337, 182], [337, 206]],
  '/plan > local_controller': [[337, 234], [337, 272], [right('local_controller'), 272]],
  'local_controller > /cmd_vel_nav': [[172, 286], [172, 312]],
  '/cmd_vel_nav > cmd_vel_arbiter': [[172, 340], [172, 366]],
  'teleop > /cmd_vel_teleop': [[333, 318], [333, 330]],
  '/cmd_vel_teleop > cmd_vel_arbiter': [[333, 358], [333, 380], [right('cmd_vel_arbiter'), 380]],
  'cmd_vel_arbiter > /cmd_vel': [[172, 394], [172, 416]],
  '/cmd_vel > diff_drive': [[172, 444], [172, 466]],
  'diff_drive > /odom': [[left('diff_drive'), 480], [31, 480], [31, 354]],
  '/odom > slam_or_amcl': [[31, 326], [31, 126], [left('slam_or_amcl'), 126]],
  '/odom > local_controller': [[31, 326], [31, 280], [left('local_controller'), 280]],
};

/** the corners of the line between two boxes; straight from middle to middle if this plan doesn't know it */
export const wire = (from: string, to: string): XY[] => WIRES[`${from} > ${to}`] ?? [PLACE[from], PLACE[to]].filter(Boolean);
export const strokes = (line: XY[]) => line.map(([x, y], k) => `${k ? 'L' : 'M'}${x} ${y}`).join('');
/** the arrow at a line's end */
export function arrow(line: XY[]): string {
  const [x, y] = line[line.length - 1], [px, py] = line[line.length - 2], d = Math.hypot(x - px, y - py) || 1, u = (x - px) / d, v = (y - py) / d;
  return `M${x} ${y}L${x - 8 * u + 4 * v} ${y - 8 * v - 4 * u}L${x - 8 * u - 4 * v} ${y - 8 * v + 4 * u}Z`;
}
