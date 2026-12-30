// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * R5.2: LIVE ticks from real ROS 2 messages (src/ros/live_read.ts; the sockets: src/live/live_source.ts): COCO's pose is the real tf
 * chain map -> odom -> base_footprint composed (nothing invented while a link is missing), velocity is
 * /odom's, the plan is Nav2's /plan, the command source is the arbiter's (via the coco.v1 gateway),
 * and a LIVE tick carries no model hash. Messages arrive as CDR, as foxglove_bridge sends them.
 */
import { describe, expect, it, vi } from 'vitest';
import { serialize } from '../src/ros/cdr';
import { apply, buildTick, emptyState, poseInMap, sourceOf } from '../src/ros/live_read';
import { arrivalOnce, gatewayUrl, LiveSource } from '../src/live/live_source';
import { quaternion } from '../src/ros/shapes';
import type { ServerFrame, Telemetry } from '../src/live/protocol';

const tf = (parent: string, child: string, x: number, y: number, yaw: number) => ({
  header: { stamp: { sec: 10, nanosec: 0 }, frame_id: parent }, child_frame_id: child,
  transform: { translation: { x, y, z: 0 }, rotation: quaternion(yaw) } });

const telemetry = (over: Partial<Telemetry['platform']> = {}, goal: Telemetry['nav']['goal'] = null): Telemetry => ({
  type: 'telemetry', seq: 1, t: 0, robot: { pose: null, frame: 'map', localised: true, velocity: null, online: true, truth: { x: 23.01, y: 6.02, yaw: 0.1 } },
  mission: null, nav: { online: true, path: [], active_source: null, goal }, sensors: {},
  platform: { pilot: null, health: 'ready', arbiter: { mode: 'teleop', active: 'teleop', online: true }, ...over },
});

describe('LIVE ticks', () => {
  it('composes map -> odom -> base_footprint from /tf, and waits while a link is missing', () => {
    const s = emptyState();
    apply(s, '/tf', 'tf2_msgs/msg/TFMessage', serialize('tf2_msgs/msg/TFMessage', { transforms: [tf('odom', 'base_footprint', 1, 0, Math.PI / 2)] }));
    expect(poseInMap(s)).toBeNull();                       // AMCL's map -> odom not seen yet: no pose
    expect(buildTick(s, 0)).toBeNull();
    apply(s, '/tf', 'tf2_msgs/msg/TFMessage', serialize('tf2_msgs/msg/TFMessage', { transforms: [tf('map', 'odom', 22, 6, Math.PI / 2)] }));
    const p = poseInMap(s)!;
    expect(p[0]).toBeCloseTo(22, 9);                       // 1 m along odom's x, which points along map's y
    expect(p[1]).toBeCloseTo(7, 9);
    expect(p[2]).toBeCloseTo(Math.PI, 9);
  });

  it('builds a tick: /odom velocity, Nav2 /plan, the arbiter source, no model hash', () => {
    const s = emptyState();
    apply(s, '/tf', 'tf2_msgs/msg/TFMessage', serialize('tf2_msgs/msg/TFMessage', { transforms: [tf('map', 'odom', 0, 0, 0), tf('odom', 'base_footprint', 23, 6, 0)] }));
    apply(s, '/odom', 'nav_msgs/msg/Odometry', serialize('nav_msgs/msg/Odometry', {
      header: { stamp: { sec: 12, nanosec: 500000000 }, frame_id: 'odom' }, child_frame_id: 'base_footprint',
      pose: { pose: { position: { x: 23, y: 6, z: 0 }, orientation: quaternion(0) }, covariance: new Array(36).fill(0) },
      twist: { twist: { linear: { x: 0.15, y: 0, z: 0 }, angular: { x: 0, y: 0, z: -0.2 } }, covariance: new Array(36).fill(0) } }));
    apply(s, '/plan', 'nav_msgs/msg/Path', serialize('nav_msgs/msg/Path', { header: { stamp: { sec: 12, nanosec: 0 }, frame_id: 'map' },
      poses: [[23, 6], [24, 6]].map(([x, y]) => ({ header: { stamp: { sec: 12, nanosec: 0 }, frame_id: 'map' }, pose: { position: { x, y, z: 0 }, orientation: quaternion(0) } })) }));
    s.telemetry = telemetry({}, { x: 24, y: 6, sent_at: 1, status: 'executing' });
    const t = buildTick(s, 7)!;
    expect(t.pose).toEqual([23, 6, 0]);
    expect(t.v).toBe(0.15); expect(t.w).toBe(-0.2);
    expect(t.t_world).toBeCloseTo(12.5, 9);
    expect(t.plans).toHaveLength(1);
    expect(t.plans[0].waypoints).toEqual([[23, 6], [24, 6]]);
    expect(t.plans[0].goal).toEqual([24, 6]);
    expect(t.plans[0].status).toBe('found');                 // the model's planner vocabulary: a path exists
    expect(t.plans[0].summary.nav_status).toBe('executing');   // Nav2's goal verdict
    expect(t.arrived).toBe(false);
    expect(t.source).toBe('teleop');
    expect(t.truth).toEqual([23.01, 6.02, 0.1]);         // Gazebo's truth, as the gateway reports it
    expect(t.hash).toBe(''); expect(t.chain).toBe('');   // not a model step
    expect(t.ros?.tf.transforms.map((x) => x.child_frame_id)).toEqual(['odom', 'base_footprint']);
  });

  it('reads the command source from the arbiter, STOP first', () => {
    expect(sourceOf(telemetry({ stop: { latched: true, since: 1, violations: 0 } }))).toBe('stop');
    expect(sourceOf(telemetry({ arbiter: { mode: 'nav', active: 'nav', online: true } }))).toBe('planner');
    expect(sourceOf(telemetry({ arbiter: { mode: 'idle', active: 'idle', online: true } }))).toBe('idle');
    expect(sourceOf(null)).toBeUndefined();
  });

  it('decodes /scan into a typed array of ranges', () => {
    const s = emptyState();
    apply(s, '/scan', 'sensor_msgs/msg/LaserScan', serialize('sensor_msgs/msg/LaserScan', {
      header: { stamp: { sec: 1, nanosec: 0 }, frame_id: 'lidar_link' }, angle_min: -2.0944, angle_max: 2.0944, angle_increment: 0.00874,
      time_increment: 0, scan_time: 0, range_min: 0.15, range_max: 12, ranges: [1.5, 2.25, Infinity], intensities: [] }));
    expect(Array.from(s.scan!.ranges)).toEqual([1.5, 2.25, Infinity]);
    expect(s.scan!.header.frame_id).toBe('lidar_link');
  });

  it('reports arrival once per goal, and not for a goal that finished before connecting', () => {
    expect(arrivalOnce(true, '100', null, true)).toEqual({ arrived: false, seen: '100' });     // old news
    expect(arrivalOnce(true, '100', '100', false)).toEqual({ arrived: false, seen: '100' });  // still the old goal
    expect(arrivalOnce(false, '200', '100', false)).toEqual({ arrived: false, seen: '100' }); // a new goal, driving
    expect(arrivalOnce(true, '200', '100', false)).toEqual({ arrived: true, seen: '200' });   // reached: once
    expect(arrivalOnce(true, '200', '200', false)).toEqual({ arrived: false, seen: '200' });  // not again
  });

  it('reports STOP and release only when gateway telemetry confirms the state', () => {
    const sockets: Gateway[] = [];
    class Gateway {
      static readonly OPEN = 1;
      readonly readyState = Gateway.OPEN;
      onmessage?: (event: { data: string }) => void;
      constructor() { sockets.push(this); }
      send = vi.fn();
      close() {}
      receive(frame: ServerFrame) { this.onmessage?.({ data: JSON.stringify(frame) }); }
    }
    vi.stubGlobal('WebSocket', Gateway);
    const onStop = vi.fn();
    const onControl = vi.fn();
    const live = new LiveSource('ws://localhost:8765', '', { onTick() {}, onStop, onControl });
    try {
      live.control.connect();
      const gateway = sockets[0];
      live.stop();
      expect(JSON.parse(gateway.send.mock.calls[0][0])).toMatchObject({ type: 'stop' });
      gateway.receive({ type: 'error', id: 1, code: 'not_driver', message: 'Only the driver can stop.' });
      expect(onControl).toHaveBeenCalledOnce();
      expect(live.latched).toBe(false);
      expect(onStop).not.toHaveBeenCalled();

      gateway.receive(telemetry({ stop: { latched: true, since: 1, violations: 0 } }));
      expect(live.latched).toBe(true);
      expect(onStop).toHaveBeenLastCalledWith(true);
      live.manual();
      expect(JSON.parse(gateway.send.mock.calls[1][0])).toMatchObject({ type: 'set_mode', mode: 'teleop' });
      expect(live.latched).toBe(true);
      expect(onStop).toHaveBeenCalledOnce();

      gateway.receive(telemetry({ stop: { latched: false, since: null, violations: 0 } }));
      expect(live.latched).toBe(false);
      expect(onStop.mock.calls).toEqual([[true], [false]]);
    } finally {
      live.close();
      vi.unstubAllGlobals();
    }
  });

  it('QA 2026-12-12: ignores drive while STOP is latched, so a drive key never releases STOP', () => {
    const sockets: Gateway[] = [];
    class Gateway {
      static readonly OPEN = 1;
      readonly readyState = Gateway.OPEN;
      onmessage?: (event: { data: string }) => void;
      constructor() { sockets.push(this); }
      send = vi.fn();
      close() {}
      receive(frame: ServerFrame) { this.onmessage?.({ data: JSON.stringify(frame) }); }
    }
    vi.stubGlobal('WebSocket', Gateway);
    const live = new LiveSource('ws://localhost:8765', '', { onTick() {} });
    try {
      live.control.connect();
      const gateway = sockets[0];
      gateway.receive(telemetry({ stop: { latched: true, since: 1, violations: 0 } }));
      expect(live.drive(0.5, 0)).toBe(false);
      expect(gateway.send).not.toHaveBeenCalled();            // neither set_mode (which would release STOP) nor drive
      gateway.receive(telemetry({ stop: { latched: false, since: null, violations: 0 } }));
      expect(live.drive(0.5, 0)).toBe(true);
      const sent = gateway.send.mock.calls.map((c) => JSON.parse(c[0]).type);
      expect(sent).toContain('drive');
    } finally {
      live.close();
      vi.unstubAllGlobals();
    }
  });

  it('V10: STOP wins from the press on: until the gateway says that it is on, neither the stick, a goal nor a key undoes it', () => {
    const sockets: Gateway[] = [];
    class Gateway {
      static readonly OPEN = 1;
      readonly readyState = Gateway.OPEN;
      onmessage?: (event: { data: string }) => void;
      constructor() { sockets.push(this); }
      send = vi.fn();
      close() {}
      receive(frame: ServerFrame) { this.onmessage?.({ data: JSON.stringify(frame) }); }
    }
    vi.stubGlobal('WebSocket', Gateway);
    const live = new LiveSource('ws://localhost:8765', '', { onTick() {} }), clock = vi.spyOn(performance, 'now'), at = (ms: number) => { clock.mockReturnValue(1000 + ms); };
    try {
      at(0); live.control.connect();
      const gateway = sockets[0], sent = () => { const types = gateway.send.mock.calls.map((c) => JSON.parse(c[0]).type); gateway.send.mockClear(); return types; };
      const says = (latched: boolean, mode: string) => gateway.receive(telemetry({ arbiter: { mode, active: mode, online: true }, stop: { latched, since: null, violations: 0 } }));
      says(false, 'auto'); sent();                              // Nav2 drives, a thumb goes for the stick
      live.stop();
      expect(sent()).toEqual(['stop']);
      at(150); says(false, 'auto');                             // a report from before the STOP
      expect(live.drive(0.3, 0)).toBe(false); live.goal(1, 2); live.manual();
      expect(sent()).toEqual([]);                               // choosing a mode would have released it
      at(350); says(true, 'stop');
      expect(live.drive(0.3, 0)).toBe(false);
      expect(sent()).toEqual([]);
      live.manual();                                            // the hold that lets go of STOP
      expect(sent()).toEqual(['set_mode']);
      at(550); says(false, 'teleop');
      expect(live.drive(0.3, 0)).toBe(true);
      expect(sent()).toEqual(['drive']);
      // it never comes on (somebody else drives): after two seconds of the gateway's reports the stick counts again
      live.stop();
      for (let ms = 750; ms <= 2350; ms += 200) { at(ms); says(false, 'teleop'); expect(live.drive(0.3, 0)).toBe(false); }
      at(2550); says(false, 'teleop'); expect(live.drive(0.3, 0)).toBe(true);
    } finally {
      clock.mockRestore();
      live.close();
      vi.unstubAllGlobals();
    }
  });

  it('v8.0.1: a page that stood still for three seconds after STOP hears the thumb before it hears the gateway, and STOP still wins', () => {
    const sockets: { onmessage?: (event: { data: string }) => void; send: ReturnType<typeof vi.fn> }[] = [];
    vi.stubGlobal('WebSocket', class { static readonly OPEN = 1; readonly readyState = 1; onmessage?: (event: { data: string }) => void; send = vi.fn(); constructor() { sockets.push(this); } close() {} });
    const live = new LiveSource('ws://localhost:8765', '', { onTick() {} }), clock = vi.spyOn(performance, 'now');
    try {
      clock.mockReturnValue(1000); live.control.connect();
      const says = (latched: boolean, mode: string) => sockets[0].onmessage?.({ data: JSON.stringify(telemetry({ arbiter: { mode, active: mode, online: true }, stop: { latched, since: null, violations: 0 } })) });
      says(false, 'auto'); live.drive(0.3, 0); live.stop(); sockets[0].send.mockClear();
      clock.mockReturnValue(4400);                              // the page did not get round to anything for 3.4 s; a thumb that is still on the stick comes first
      expect(live.drive(0.4, 0)).toBe(false);
      for (let k = 0; k < 4; k++) { says(false, 'auto'); expect(live.drive(0.3 + k / 100, 0)).toBe(false); }   // then what the gateway said meanwhile, one after the other: not yet
      says(true, 'stop'); expect(live.drive(0.4, 0)).toBe(false);   // and that it is on
      expect(sockets[0].send).not.toHaveBeenCalled();
    } finally {
      clock.mockRestore();
      live.close();
      vi.unstubAllGlobals();
    }
  });

  it('V9: goes LIVE only once the gateway has said whether STOP is on and has taken the code; without that, after a second', () => {
    vi.useFakeTimers();
    vi.stubGlobal('WebSocket', class { static readonly OPEN = 1; readonly readyState = 1; binaryType = ''; send = vi.fn(); close() {} });
    const report = (driver_id: string | null) => telemetry({ stop: { latched: true, since: 1, violations: 0 }, control: { access: 'code', driver: !!driver_id, driver_id } as never });
    const open = (code: string) => {
      const said: object[] = [];
      const live: LiveSource = new LiveSource('ws://localhost:8765', code, { onTick() {}, onPhase: (ph) => { if (ph === 'live') said.push({ latched: live.latched, driving: live.driving }); } });
      live.connect();
      live.welcome = { type: 'welcome', protocol: 'coco.v1', commands: [], limits: {} as never, you: 'c1' };
      apply(live.state, '/tf', 'tf2_msgs/msg/TFMessage', serialize('tf2_msgs/msg/TFMessage', { transforms: [tf('map', 'odom', 0, 0, 0), tf('odom', 'base_footprint', 23, 6, 0)] }));
      const hear = (t: Telemetry) => { live.state.telemetry = t; live.latched = !!t.platform.stop?.latched; };
      return { live, said, hear };
    };
    try {
      const a = open('CODE');
      vi.advanceTimersByTime(300); expect(a.said).toEqual([]);                      // the pose is known, STOP is not
      a.hear(report(null)); vi.advanceTimersByTime(200); expect(a.said).toEqual([]);   // the code is not taken yet
      a.hear(report('c1')); vi.advanceTimersByTime(100); expect(a.said).toEqual([{ latched: true, driving: true }]);
      const b = open('');                                                            // no code: only watching
      b.hear(report('c9')); vi.advanceTimersByTime(100); expect(b.said).toEqual([{ latched: true, driving: false }]);
      const c = open('WRONG');
      c.hear(report('c9')); vi.advanceTimersByTime(900); expect(c.said).toEqual([]);
      vi.advanceTimersByTime(300); expect(c.said).toEqual([{ latched: true, driving: false }]);
      a.live.close(); b.live.close(); c.live.close();
    } finally { vi.unstubAllGlobals(); vi.useRealTimers(); }
  });

  it('finds the gateway beside the bridge: same host, next port, /ws', () => {
    expect(gatewayUrl('ws://localhost:8765')).toBe('ws://localhost:8766/ws');
    expect(gatewayUrl('127.0.0.1:9000')).toBe('ws://127.0.0.1:9001/ws');
  });
});

describe('V9: who is driving', () => {
  const live = (code: string, control?: object, you?: string) => {
    const l = new LiveSource('ws://localhost:8765', code, { onTick() {} });
    if (you) l.welcome = { type: 'welcome', protocol: 'coco.v1', commands: [], limits: {} as never, you };
    if (control) l.state.telemetry = { platform: { control } } as never;
    return l.driving;
  };
  it('is what the gateway says, by this connection\'s own id', () => {
    expect(live('CODE', { access: 'code', driver: true, driver_id: 'c1' }, 'c1')).toBe(true);
    expect(live('CODE', { access: 'code', driver: true, driver_id: 'c2' }, 'c1')).toBe(false);   // someone else holds it
    expect(live('CODE', { access: 'code', driver: false, driver_id: null }, 'c1')).toBe(false);  // the code was refused
    expect(live('', { access: 'open' }, 'c1')).toBe(true);                                       // a local gateway without a code
  });
  it('before the gateway has said so, only a page that sent a code may think it drives', () => {
    expect(live('CODE')).toBe(true);
    expect(live('')).toBe(false);
  });
});
