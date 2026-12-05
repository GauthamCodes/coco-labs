// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { serialize } from '../src/ros/cdr';
import { ExternalRead, TOPIC_TYPES } from '../src/ros/external_read';
import type { TransformStamped } from '../src/ros/shapes';

function transform(frame_id: string, child_frame_id: string, x = 0, y = 0, yaw = 0): TransformStamped {
  return {
    header: { frame_id, stamp: { sec: 0, nanosec: 0 } }, child_frame_id,
    transform: { translation: { x, y, z: 0 }, rotation: { x: 0, y: 0, z: Math.sin(yaw / 2), w: Math.cos(yaw / 2) } },
  };
}

describe('external ROS 2 compatibility', () => {
  it('distinguishes absent, incompatible, waiting and decoded topics', () => {
    const read = new ExternalRead();
    expect(read.topicStatus('/tf')).toBe('Topic not advertised');
    const channel = { id: 1, topic: '/tf', encoding: 'json', schemaName: TOPIC_TYPES['/tf'] };
    read.advertise(new Map([[1, channel]]));
    expect(read.topicStatus('/tf')).toBe('Message type or encoding differs');
    read.advertise(new Map([[1, { ...channel, encoding: 'cdr' }]]));
    expect(read.topicStatus('/tf')).toBe('Waiting for a message');
    read.accept('/tf', TOPIC_TYPES['/tf'], new Uint8Array());
    expect(read.topicStatus('/tf')).toBe('Message could not be decoded');
    read.accept('/tf', TOPIC_TYPES['/tf'], serialize(TOPIC_TYPES['/tf'], { transforms: [] }));
    expect(read.topicStatus('/tf')).toBe('Receiving');
  });

  it('composes non-default frame names and rotated static sensors', () => {
    const read = new ExternalRead();
    read.state.tf.set('custom_base', transform('custom_map', 'custom_base', 3, 4, Math.PI / 2));
    read.state.tfStatic.set('custom_laser', transform('custom_base', 'custom_laser', 2));
    expect(read.frames()).toEqual(['custom_base', 'custom_laser', 'custom_map']);
    const pose = read.relative('custom_map', 'custom_laser')!;
    expect(pose[0]).toBeCloseTo(3);
    expect(pose[1]).toBeCloseTo(6);
    expect(pose[2]).toBeCloseTo(Math.PI / 2);
    expect(read.relative('disconnected', 'custom_laser')).toBeNull();
  });

  it('refuses a cycle in the transform tree', () => {
    const read = new ExternalRead();
    read.state.tf.set('a', transform('b', 'a'));
    read.state.tf.set('b', transform('a', 'b'));
    expect(read.relative('a', 'b')).toBeNull();
  });
});
