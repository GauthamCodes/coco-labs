// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

import { apply, emptyState } from './live_read';
import { deserialize, type OccupancyGridIn } from './cdr_read';
import { yawOf, type Pose } from './shapes';
import type { Channel } from './foxglove';

export const TOPIC_TYPES = {
  '/scan': 'sensor_msgs/msg/LaserScan',
  '/odom': 'nav_msgs/msg/Odometry',
  '/tf': 'tf2_msgs/msg/TFMessage',
  '/tf_static': 'tf2_msgs/msg/TFMessage',
  '/map': 'nav_msgs/msg/OccupancyGrid',
  '/plan': 'nav_msgs/msg/Path',
} as const;
export type Topic = keyof typeof TOPIC_TYPES;
export type Planar = [number, number, number];
export const topicNames = Object.keys(TOPIC_TYPES) as Topic[];
const knownTopic = (s: string): s is Topic => Object.hasOwn(TOPIC_TYPES, s);
const sameType = (a: string, b: string) => a.replace('/msg/', '/') === b.replace('/msg/', '/');
export const fromPose = (p: Pose): Planar => [p.position.x, p.position.y, yawOf(p.orientation)];

export const compose = (a: Planar, b: Planar): Planar => [
  a[0] + Math.cos(a[2]) * b[0] - Math.sin(a[2]) * b[1],
  a[1] + Math.sin(a[2]) * b[0] + Math.cos(a[2]) * b[1],
  a[2] + b[2],
];

export const inverse = ([x, y, yaw]: Planar): Planar => [
  -Math.cos(yaw) * x - Math.sin(yaw) * y,
  Math.sin(yaw) * x - Math.cos(yaw) * y,
  -yaw,
];

export class ExternalRead {
  readonly state = emptyState();
  map: OccupancyGridIn | null = null;
  private received = new Set<Topic>();
  private bad = new Set<Topic>();
  private channels = new Map<number, Channel>();

  advertise(channels: ReadonlyMap<number, Channel>) {
    this.channels = new Map(channels);
  }

  accept(topic: string, type: string, payload: Uint8Array) {
    if (!knownTopic(topic) || !sameType(type, TOPIC_TYPES[topic])) return;
    try {
      if (topic === '/map') {
        const grid = deserialize<OccupancyGridIn>(TOPIC_TYPES[topic], payload);
        const { width, height, resolution } = grid.info;
        if (width <= 0 || height <= 0 || width * height !== grid.data.length || !Number.isFinite(resolution) || resolution <= 0)
          throw new Error('Invalid occupancy grid');
        this.map = grid;
      } else apply(this.state, topic, TOPIC_TYPES[topic], payload);
      this.received.add(topic);
      this.bad.delete(topic);
    } catch {
      this.bad.add(topic);
    }
  }

  topicStatus(topic: Topic) {
    const channels = [...this.channels.values()].filter(c => c.topic === topic);
    if (!channels.length) return 'Topic not advertised';
    if (!channels.some(c => c.encoding === 'cdr' && sameType(c.schemaName, TOPIC_TYPES[topic])))
      return 'Message type or encoding differs';
    if (this.bad.has(topic)) return 'Message could not be decoded';
    return this.received.has(topic) ? 'Receiving' : 'Waiting for a message';
  }

  private edges() {
    return new Map([...this.state.tfStatic, ...this.state.tf]);
  }

  frames() {
    const names = new Set<string>();
    for (const t of this.edges().values()) {
      names.add(t.child_frame_id);
      names.add(t.header.frame_id);
    }
    return [...names].sort();
  }

  /** Latest planar transform between frames. A missing or cyclic chain produces no pose. */
  relative(target: string, source: string): Planar | null {
    if (!target || !source) return null;
    const edges = this.edges();
    const ancestors = (frame: string) => {
      const poses = new Map<string, Planar>([[frame, [0, 0, 0]]]);
      let pose: Planar = [0, 0, 0];
      for (let t = edges.get(frame); t; t = edges.get(t.header.frame_id)) {
        const parent = t.header.frame_id;
        if (!parent || poses.has(parent)) return null;
        const { translation, rotation } = t.transform;
        pose = compose([translation.x, translation.y, yawOf(rotation)], pose);
        poses.set(parent, pose);
      }
      return poses;
    };
    const a = ancestors(source);
    const b = ancestors(target);
    if (!a || !b) return null;
    for (const [parent, sourcePose] of a) {
      const targetPose = b.get(parent);
      if (targetPose) return compose(inverse(targetPose), sourcePose);
    }
    return null;
  }

  robotPose(frame: string): Planar | null {
    const odom = this.state.odom;
    if (!odom) return null;
    const fromOdom = this.relative(frame, odom.header.frame_id);
    return fromOdom && compose(fromOdom, fromPose(odom.pose.pose));
  }
}
