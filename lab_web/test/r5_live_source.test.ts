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
      // refused (somebody else drives): the stick counts again at once
      live.stop(); gateway.receive({ type: 'error', id: JSON.parse(gateway.send.mock.calls.at(-1)![0]).id, code: 'driver_required', message: 'Only the driver can STOP.' });
      expect(live.drive(0.3, 0)).toBe(true);
    } finally {
      clock.mockRestore();
      live.close();
      vi.unstubAllGlobals();
    }
  });

  /** A page connected to a gateway that says what the test lets it say. */
  const wired = () => {
    const sockets: { readyState: number; onopen?: () => void; onclose?: () => void; onmessage?: (event: { data: string }) => void; send: ReturnType<typeof vi.fn> }[] = [];
    vi.stubGlobal('WebSocket', class { static readonly OPEN = 1; readyState = 1; onopen?: () => void; onclose?: () => void; onmessage?: (event: { data: string }) => void; send = vi.fn(); constructor() { sockets.push(this); } close() {} });
    const clock = vi.spyOn(performance, 'now').mockReturnValue(1000), told: boolean[] = [], said: string[] = [];
    const live = new LiveSource('ws://localhost:8765', 'CODE0000', { onTick() {}, onStop: (on) => told.push(on), onControl: (w) => said.push(w) });
    live.control.connect(); sockets[0].onopen?.();
    const seen = new Map<object, number>(), now = () => sockets.at(-1)!, get = (f: ServerFrame) => now().onmessage?.({ data: JSON.stringify(f) });
    return {
      live, told, said, sockets, at: (ms: number) => { clock.mockReturnValue(1000 + ms); },
      reports: (latched: boolean, mode = 'auto') => get(telemetry({ arbiter: { mode, active: mode, online: true }, stop: { latched, since: null, violations: 0 } })),
      /** the gateway's answer to the last STOP */
      answers: (code?: string) => { const { id } = now().send.mock.calls.map((c) => JSON.parse(c[0])).findLast((m) => m.type === 'stop'); get(code ? { type: 'error', id, code, message: code } : { type: 'ack', id, command: 'stop', ok: true }); },
      welcome: () => get({ type: 'welcome', protocol: 'coco.v1', config: {}, you: 'me' } as unknown as ServerFrame),
      /** what went out on this line since the last look */
      sent: () => { const all = now().send.mock.calls.map((c) => JSON.parse(c[0]).type as string), from = seen.get(now()) ?? 0; seen.set(now(), all.length); return all.slice(from).filter((t) => t !== 'hello' && t !== 'ping'); },
      end: () => { clock.mockRestore(); live.close(); vi.unstubAllGlobals(); },
    };
  };
  it('v8.0.1: a page that stood still for three seconds after STOP hears the thumb before it hears the gateway, and STOP still wins', () => {
    const w = wired();
    try {
      w.reports(false); w.live.drive(0.3, 0); w.live.stop(); expect(w.sent().at(-1)).toBe('stop');
      w.at(3400);                                               // the page did not get round to anything; a thumb that is still on the stick comes first
      expect(w.live.drive(0.4, 0)).toBe(false);
      for (let k = 0; k < 4; k++) { w.reports(false); expect(w.live.drive(0.3 + k / 100, 0)).toBe(false); }   // then what the gateway said meanwhile, one after the other: not yet
      w.reports(true, 'stop'); expect(w.live.drive(0.4, 0)).toBe(false);
      expect(w.sent()).toEqual([]); expect(w.told).toEqual([true]);
    } finally { w.end(); }
  });
  it('v8.0.1: on a slow line the reports that come first are from before the STOP: they do not end the wait, however many they are', () => {
    const w = wired();
    try {
      w.reports(false); w.live.stop();
      for (let ms = 200; ms <= 5200; ms += 200) { w.at(ms); w.reports(false); expect(w.live.drive(0.3, 0)).toBe(false); }   // everything comes five seconds late
      w.answers(); w.reports(true, 'stop');
      expect([w.live.latched, w.live.drive(0.3, 0)]).toEqual([true, false]);
      expect(w.sent()).toEqual(['stop']);
    } finally { w.end(); }
  });
  it('v8.0.1: a STOP that does not come on although it was answered, or is never answered, does not lock the stick for good', () => {
    const w = wired();
    try {
      w.reports(false); w.live.stop(); w.answers();
      for (let k = 0; k < 19; k++) { w.reports(false); expect(w.live.drive(0.3, 0)).toBe(false); }
      w.reports(false); expect(w.live.drive(0.3, 0)).toBe(true);
      w.live.stop(); w.at(1600); expect(w.live.trouble).toBe('stop');
      for (let k = 0; k < 69; k++) w.reports(false);
      expect(w.live.drive(0.3, 0)).toBe(false); w.reports(false); expect(w.live.drive(0.3, 0)).toBe(true); expect(w.live.trouble).toBeNull();
    } finally { w.end(); }
  });
  it('v8.0.1: STOP while the line is gone: the page can say so, nothing drives, and STOP goes out first when the gateway is back', () => {
    const w = wired();
    try {
      w.welcome(); w.reports(false); w.sent();
      w.sockets[0].readyState = 3; w.sockets[0].onclose?.();
      w.live.stop(); expect(w.sent()).toEqual([]);
      w.at(1600); expect(w.live.trouble).toBe('stop'); expect(w.live.drive(0.3, 0)).toBe(false);
      w.live.control.connect(); w.sockets[1].onopen?.(); w.welcome();
      expect(w.sent()).toEqual(['claim', 'stop']);
      w.reports(false); expect(w.live.drive(0.3, 0)).toBe(false);   // (a report from the moment it came back)
      w.answers(); w.reports(true, 'stop');
      expect([w.live.trouble, w.live.latched, w.told]).toEqual([null, true, [true]]);
    } finally { w.end(); }
  });
  it('v8.0.1: STOP pressed right after it was let go counts, and what the gateway says of the letting go does not undo it', () => {
    const w = wired();
    try {
      w.reports(false); w.live.stop(); w.answers(); w.reports(true, 'stop'); expect(w.live.releasing).toBe(false); w.sent();
      w.live.manual(); expect(w.live.releasing).toBe(true); w.at(80);
      w.live.stop(); expect(w.sent()).toEqual(['set_mode', 'stop']); expect(w.live.releasing).toBe(false);
      w.reports(true, 'stop'); w.reports(false, 'teleop');      // from before: still on, and let go
      expect(w.live.drive(0.3, 0)).toBe(false);
      w.answers(); w.reports(true, 'stop');
      expect(w.live.drive(0.3, 0)).toBe(false); expect(w.told).toEqual([true]); expect(w.live.latched).toBe(true);
      // and let go for good: what is pressed meanwhile is refused quietly, and counts once the gateway has said it
      w.live.manual(); expect([w.live.releasing, w.live.drive(0.3, 0)]).toEqual([true, false]);
      w.reports(false, 'teleop'); expect([w.live.releasing, w.live.drive(0.3, 0), w.told]).toEqual([false, true, [true, false]]);
    } finally { w.end(); }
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
