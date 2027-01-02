// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * R5.2: LIVE — COCO's ROS 2 stack running now (the coco-ros2 container: a Gazebo simulation,
 * never hardware), as the same ticks Play draws from the browser model.
 *
 * Two connections, by design (Gautham, 2026-11-26):
 *   - READ: foxglove_bridge, read-only (src/ros/foxglove.ts): /tf, /scan, /plan, /odom, /amcl_pose;
 *   - CONTROL: COCO's coco.v1 gateway (coco_web platform_server, remote mode, code access;
 *     src/live/client.ts): drive, STOP, set_mode and nav_goal. The browser names no ROS topic to
 *     command COCO, and every wheel command goes through cmd_vel_arbiter (README invariants 2, 3).
 *
 * What is read (the topics) and how a tick is built from it live in src/ros/live_read.ts: this
 * file names no ROS topic (README invariant 2). `LiveSource` holds the two sockets.
 */

import type { GameTick } from '../game/session';
import { FoxgloveClient, normaliseUrl, type FoxgloveFailure, type LiveGraph } from '../ros/foxglove';
import { apply, buildTick, emptyState, LIVE_TOPICS } from '../ros/live_read';
import { LiveClient } from './client';
import type { SpawnResult, Welcome } from './protocol';

/** The control gateway's URL from the bridge URL a visitor typed: the same host, the next port, /ws. */
export function gatewayUrl(bridgeUrl: string): string {
  const u = new URL(normaliseUrl(bridgeUrl));
  u.port = String(Number(u.port || (u.protocol === 'wss:' ? 443 : 80)) + 1);
  u.pathname = 'ws';                    // the URL API makes it /ws: the gateway's WebSocket route
  return u.toString();
}

export type LivePhase = 'connecting' | 'live' | 'failed' | 'closed';

/**
 * `arrived` as Play means it: once, on the tick a goal is reached. The gateway keeps reporting the last
 * goal's status (a 'succeeded' persists), and Play clears a newly set goal on every arrived tick, so
 * arrival is reported once per goal (the gateway's `sent_at`); a goal already finished when this page
 * connected is not this page's arrival. Returns the tick's arrived flag and the key to remember.
 */
export function arrivalOnce(arrived: boolean, goalKey: string | null, seen: string | null, first: boolean): { arrived: boolean; seen: string | null } {
  if (first && arrived) return { arrived: false, seen: goalKey };     // old news when we connected
  if (!arrived || goalKey === null) return { arrived: false, seen };
  if (goalKey === seen) return { arrived: false, seen };
  return { arrived: true, seen: goalKey };
}

export interface LiveSourceEvents {
  onTick(tick: GameTick, ranges: Float32Array): void;
  onPhase?(phase: LivePhase, words: string): void;
  onGraph?(g: LiveGraph): void;
  onFailure?(f: FoxgloveFailure | { kind: 'control'; detail: string }): void;
  onControl?(words: string): void;
  onStop?(latched: boolean): void;
  /** V7.2: how a spawned URDF settled */
  onSpawn?(r: SpawnResult): void;
}

/** The two LIVE connections and a 10 Hz tick, as Play's session would give them. */
export class LiveSource {
  readonly state = emptyState();
  readonly bridge: FoxgloveClient;
  readonly control: LiveClient;
  welcome: Welcome | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private k = 0;
  private waited = 0;
  lastTick: GameTick | null = null;
  latched = false;
  /**
   * V10: STOP as this page asked for it last, until the gateway has said that it is on. Choosing a mode is what releases STOP there, so a thumb that is still on the stick, a goal or a key
   * would undo it meanwhile. v8.0.1: the gateway's own answer to this very STOP counts, not a clock: a page may stand still for seconds and a line may be slow, and then the reports it
   * reads are from before the STOP. `id`: null while no line is there; then it goes out as soon as one is. `after`: reports that are newer than it. (The gateway reports five times a second.)
   */
  private asked: { id: number | null; at: number; answered: boolean; heard: number; after: number } | null = null;
  private get stopping() { return this.latched || this.asked !== null; }
  /** This page has let go of STOP, and the gateway has not reported it yet: what is pressed from now on counts, a new STOP before all. */
  private letGo = -Infinity;
  get releasing() { return this.latched && performance.now() - this.letGo < 3000; }
  /** when the bridge last sent anything of COCO's */
  private heard = -Infinity;
  /** What the visitor has to know while COCO does not answer: 'stop': a STOP of this page has no answer; 'line': for four seconds nothing has come from COCO's gateway, or nothing from its ROS 2 topics. */
  get trouble(): 'stop' | 'line' | null {
    if (this.asked && !this.asked.answered && performance.now() - this.asked.at > 1500) return 'stop';
    return this.k > 0 && (this.control.state !== 'open' || performance.now() - this.heard > 4000) ? 'line' : null;
  }
  /** the stick as last set: coco_web zeroes a driver whose drive frames stop (its dead-man), so it is re-sent at 10 Hz */
  private held: [number, number] = [0, 0];
  private arrivedFor: string | null = null;

  /** `gateway`: V6.5's hosted session gives the control gateway's URL itself (the broker's proxy), not the next port */
  constructor(readonly url: string, private code: string, private ev: LiveSourceEvents, gateway?: string) {
    this.bridge = new FoxgloveClient(normaliseUrl(url), {
      onOpen: () => ev.onPhase?.('connecting', 'connected to the bridge; waiting for COCO\'s pose'),
      onMessage: (topic, type, payload) => {
        this.heard = performance.now();
        try { apply(this.state, topic, type, payload); } catch (e) { ev.onControl?.(`could not decode ${topic}: ${String(e)}`); }
      },
      onTime: (ns) => { this.state.clockNs = ns; },
      onGraph: (g) => ev.onGraph?.(g),
      onFailure: (f) => { this.stopTimer(); ev.onFailure?.(f); ev.onPhase?.('failed', f.detail); },
    });
    this.control = new LiveClient(gateway ?? gatewayUrl(url), {
      onWelcome: (w) => {
        this.welcome = w;
        if (w.protocol !== 'coco.v1') ev.onFailure?.({ kind: 'control', detail: `the gateway speaks ${w.protocol}, not coco.v1` });
        if (this.code) this.control.send({ type: 'claim', code: this.code });
        if (this.asked) this.stop();   // the line was gone when STOP was pressed, or went before the answer came
      },
      onTelemetry: (t) => {
        this.state.telemetry = t;
        const latched = !!t.platform.stop?.latched, q = this.asked;
        if (q) {
          // a report from before the answer says nothing about this STOP, unless it says that a STOP is on that was not (without any answer at all: for ten seconds of reports)
          if (!q.answered && !(latched && !this.latched) && ++q.heard <= 50) return;
          if (!latched && ++q.after < 20) return;
          this.asked = null;
        }
        if (this.latched === latched) return;
        this.latched = latched; this.letGo = -Infinity;
        this.ev.onStop?.(latched);
      },
      onAck: (id) => { if (this.asked && id === this.asked.id) this.asked.answered = true; },
      onError: (code, message, id) => { if (this.asked && id !== null && id === this.asked.id) this.asked = null; ev.onControl?.(`${code}: ${message}`); },   // (refused: whoever only watches cannot stop COCO)
      onSpawn: (r) => ev.onSpawn?.(r),
    });
  }

  /**
   * V7.2: spawn a primitive-shape URDF in Gazebo, 1.5 m ahead of COCO (map frame, from the stack's own pose).
   * The gateway checks it (no meshes, plugins or file references) and answers with spawn_result.
   */
  spawn(urdf: string, name: string): boolean {
    const p = this.lastTick?.pose;
    if (!p) return false;
    const [x, y, yaw] = [p[0], p[1], p[2]];
    this.control.send({ type: 'spawn_urdf', urdf, name, x: x + 1.5 * Math.cos(yaw), y: y + 1.5 * Math.sin(yaw) });
    return true;
  }

  connect(): void {
    this.bridge.connect();
    this.bridge.subscribe(LIVE_TOPICS);
    this.control.connect();
    this.timer = setInterval(() => this.emit(), 100);
  }

  private emit() {
    if (this.held[0] || this.held[1]) this.control.send({ type: 'drive', linear: this.held[0], angular: this.held[1] });
    const t = buildTick(this.state, this.k);
    if (!t) return;
    // V9: whether STOP is on, and who drives, comes from the gateway, not from the bridge's topics. The page says both the moment it
    // is LIVE, so the first tick waits for a report in which this page's code has been taken, for a second at most.
    if (this.k === 0 && !(this.state.telemetry && (!this.code || this.driving)) && this.waited++ < 10) return;
    const g = this.state.telemetry?.nav.goal ?? null;
    const a = arrivalOnce(t.arrived, g ? String(g.sent_at) : null, this.arrivedFor, this.k === 0);
    t.arrived = a.arrived; this.arrivedFor = a.seen;
    this.k += 1;
    if (this.k === 1) this.ev.onPhase?.('live', 'LIVE: COCO\'s ROS 2 stack, running now (a Gazebo simulation)');
    this.lastTick = t;
    this.ev.onTick(t, this.state.scan?.ranges ?? new Float32Array(0));
  }

  private stopTimer() { if (this.timer) clearInterval(this.timer); this.timer = null; }

  /**
   * Driving: coco.v1 `drive` intents to the gateway (it publishes the arbiter's teleop input). A held
   * stick is re-sent every 100 ms by the tick timer, as coco_web's own page sends 10 Hz: its dead-man
   * zeroes the stick when frames stop (measured: one frame moved COCO 0.013 m). Starting to drive
   * picks teleop first, the explicit manual choice the gateway expects.
   */
  drive(linear: number, angular: number) {
    // QA 2026-12-12: STOP wins over teleop. While the gateway reports STOP latched, drive input is ignored, as the
    // browser model's session ignores it: the set_mode teleop below would otherwise RELEASE the latch (choosing a
    // mode is what releases it), so a drive key silently undid STOP. Releasing is release(): hold STOP.
    if (this.stopping) { this.held = [0, 0]; return false; }
    const was = this.held;
    this.held = [linear, angular];
    const moving = linear !== 0 || angular !== 0;
    if (moving && !was[0] && !was[1] && this.state.telemetry?.platform.arbiter.mode !== 'teleop') this.control.send({ type: 'set_mode', mode: 'teleop' });
    if (moving || was[0] || was[1]) this.control.send({ type: 'drive', linear, angular });
    return true;
  }
  stop() {
    const on = this.latched && !this.releasing, since = this.asked?.at ?? performance.now();
    this.held = [0, 0]; this.letGo = -Infinity;
    const id = this.control.send({ type: 'stop' });
    if (!on) this.asked = { id, at: since, answered: false, heard: 0, after: 0 };
  }
  /**
   * V9: may this page drive and STOP? The gateway names its one driver by connection; everyone else watches. Before it
   * has said so (and with a gateway too old to say), a control code means this page asked to drive.
   */
  get driving(): boolean {
    const c = this.state.telemetry?.platform?.control;
    if (!c) return !!this.code;
    return c.access === 'open' || (!!c.driver_id && c.driver_id === this.welcome?.you);
  }
  /** Picking a mode is what releases a latched STOP (coco_web stop_latch). */
  manual() { if (this.asked) return; if (this.control.send({ type: 'set_mode', mode: 'teleop' }) !== null && this.latched) this.letGo = performance.now(); }
  goal(x: number, y: number) { if (this.stopping) return; this.control.send({ type: 'set_mode', mode: 'auto' }); this.control.send({ type: 'nav_goal', x, y }); }
  claim(code: string) { this.code = code; this.control.send({ type: 'claim', code }); }

  close(): void {
    this.stopTimer();
    this.bridge.close();
    this.control.close();
    this.ev.onPhase?.('closed', 'disconnected: back to the browser model (MODEL)');
  }
}
