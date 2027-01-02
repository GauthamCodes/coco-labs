// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1, the fourth look at Drive's data (an independent checker ran the real glue):
 *
 * - P1: what the Plot, the telemetry strip and the Topics echo called /cmd_vel, "the commanded speed", is the speed the
 *   wheels reached: after the model's acceleration limit, and 0 when a wall stops COCO (coco_lab.arena finish_step), the
 *   same as /odom's twist. The command itself never reaches the page's frames (they are built in PlayGame.tsx, owned by
 *   another PR), so each says what it is: the measured speed, /odom's twist.
 * - P2: the Plot's distance to goal is each frame's own goal, not the goal now (nulled on arrival, or a new one).
 * - P3: carrying in free drive, the button names the nearest drop zone, since any of them takes it.
 */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { driveAction } from '../src/drive/action';
import type { GameTick, GameZone } from '../src/game/session';
import { EchoPanel, plotRows, type PanelsProps } from '../src/game/panels/Panels';
import { LEARN } from '../src/game/panels/learn';
import type { Frame } from '../src/ros/recorder';
import type { RosInfo } from '../src/ros/shapes';
import { strip, stripText } from '../src/ros/telemetry';

const frame = (over: Partial<Frame> = {}): Frame => ({ tick: 1, t: 0.1, pose: [0, 0, 0], v: 0, w: 0, source: 'teleop', tf: null, ranges: new Float32Array([1, 2]), plan: null, goal: null, teleop: [0.5, 0], arm: null, ...over });
const info = { graph: { nodes: [], topics: ['/cmd_vel', '/cmd_vel_nav', '/cmd_vel_teleop', '/odom'].map((name) => ({ name, type: 'geometry_msgs/msg/TwistStamped', publisher: 'x', subscribers: [], when: 'tick' })) },
  tf_static: { transforms: [] }, frames: [], scan: { frame_id: 'laser', angle_min: 0, angle_max: 1, range_min: 0.1, range_max: 10 } } as unknown as RosInfo;

describe('P1: the speed the pages show is the speed COCO moved at, and they say so', () => {
  it('the Plot names its rows as /odom’s twist, never as the command', () => {
    const names = plotRows(info).map((r) => r.name);
    expect(names.slice(0, 2)).toEqual(['v (/odom twist)', 'ω (/odom twist)']);
    expect(names.join(' ')).not.toContain('/cmd_vel');
    expect(LEARN.plot.text).not.toMatch(/commanded/);
    expect(LEARN.plot.text).toMatch(/\/odom/);
    expect(LEARN.plot.text).toMatch(/acceleration limit/);
  });
  it('the strip calls the speed /odom’s', () => {
    const s = strip({ v: 0, w: 0, t_world: 1, ros: { tf: { transforms: [{ header: { stamp: { sec: 0, nanosec: 0 }, frame_id: 'odom' }, child_frame_id: 'base_footprint', transform: { translation: { x: 1, y: 2, z: 0 }, rotation: { x: 0, y: 0, z: 0, w: 1 } } }] } } as never })!;
    expect(stripText(s)).toMatch(/^\/odom v /);
    expect(stripText(s)).not.toContain('/cmd_vel');
  });
  it('blocked with the stick at 0.5, the echo of /cmd_vel says it is the wheels’ speed, not the command', () => {
    const p = { echo: '/cmd_vel', onEcho: () => {}, info, frame: frame({ v: 0, w: 0, teleop: [0.5, 0] }), map: null, occupancy: null } as unknown as PanelsProps;
    const html = renderToStaticMarkup(h(EchoPanel, p));
    expect(html).toMatch(/wheels/);
    expect(html).toMatch(/\/cmd_vel_teleop/);
    const teleop = renderToStaticMarkup(h(EchoPanel, { ...p, echo: '/cmd_vel_teleop' }));
    expect(teleop).toContain('x: 0.5');
    expect(teleop).not.toMatch(/acceleration limit/);
  });
});

describe('P2: the Plot’s distance to goal is each moment’s own goal', () => {
  it('uses the frame’s goal, so arriving (no goal now) or a new goal does not redraw the past', () => {
    const dist = plotRows(info).find((r) => r.name === 'distance to goal')!;
    expect(dist.value(frame({ pose: [0, 0, 0], goal: [3, 4] }))).toBeCloseTo(5, 9);
    expect(dist.value(frame({ pose: [0, 0, 0], goal: null }))).toBeNull();
  });
});

describe('P3: carrying in free drive, the button names the nearest drop zone', () => {
  const zones: GameZone[] = [{ id: 'dock_1', role: 'drop', label: 'Dock 1', center: [0, 0], size: [2, 2] }, { id: 'dock_2', role: 'drop', label: 'Dock 2', center: [10, 0], size: [2, 2] },
    { id: 'dispatch_drop', role: 'drop', label: 'Dispatch', center: [0, 10], size: [2, 2] }, { id: 'shelf', role: 'pick', label: 'Shelf', center: [5, 5], size: [1, 1] }];
  const carrying = (pose: number[]) => ({ pose, game: { assist: { phase: 'carry', carried: 'can' } } }) as unknown as GameTick;
  const ask = (pose: number[]) => driveAction({ game: 'free', tick: carrying(pose), cands: [], zones, goal: null, sent: null, auto: false, latched: false });
  it('names the one closest to COCO', () => {
    expect(ask([8, 1, 0])).toMatchObject({ kind: 'set', why: 'Take it to Dock 2' });
    expect(ask([1, 7, 0])).toMatchObject({ kind: 'set', why: 'Take it to Dispatch' });
    expect(ask([3, 0, 0])).toMatchObject({ kind: 'set', why: 'Take it to Dock 1' });
  });
});
