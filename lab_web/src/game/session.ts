// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * G1: one played session on the Arena model, in the worker.
 *
 * The page collects intents and hands them to the model as inputs; the model
 * (coco_lab, in Pyodide) decides everything. The priority is the arbiter's
 * (README §3 invariant 3): STOP > the person driving > assists and autonomy.
 * STOP is latched HERE (the page sends nothing else while latched), exactly
 * as M5's Play does; the model's own `stop` input zeroes the wheels.
 *
 * Pacing: one model tick per 0.1 s of wall time when the model keeps up; if a
 * tick takes longer, the game runs in slow motion (every timer is the model's
 * own clock, never wall time). An input is applied at once: it starts a tick
 * when none is in flight, or joins the one in flight (amend), as M5 does.
 *
 * G1.13: an ordinary tick is shown on a 0.1 s schedule, not when the worker
 * happens to finish it. Measured on the laptop (data/g113): sends kept a 100 ms
 * cadence (p95 107 ms), but each tick reached the page `step` ms after its send,
 * and a step 25-62 ms longer than the one before made a 130-168 ms gap (half of
 * all gaps exceeded 100 ms). So a tick is now sent `lead` ms before it is due
 * (the 90th percentile of recent send-to-arrival times, plus 5 ms) and, if it
 * arrives early, handed on at its due time. A tick an input starts is still
 * sent and shown at once (the schedule restarted from it until v8.0.1, D2 below), so a person's input
 * waits no longer than before. Presentation only: the model's inputs, ticks and
 * hashes are what they were.
 *
 * G2.9 (touch-to-motion on the real phone): an input sent while a tick is in flight is amended
 * into it, but the worker applies amendments only until its last look before finishing the tick
 * (the motion, scan and ROS shapes after it are one synchronous stretch, most of a step). An input
 * that arrived in that stretch waited in the worker for the next scheduled send, up to 0.1 s
 * later. Now the tick after an amendment is sent as soon as the one in flight arrives (it carries
 * any input the worker still holds), and an input with nothing in flight is sent at once, not at
 * the next 10 ms pump. Pacing only, as above.
 *
 * v8.0.1 (D2): an input may bring a tick forward by one period at most, and the time it gained
 * is given back. Before, every stick change of 0.02 or more started a tick at once and the next
 * was then due 0.1 s after it, so a person who kept steering ran the whole world up to four
 * times too fast. Now the schedule always goes on 0.1 s after the last due time (unless the
 * model fell behind), and an input starts a tick at once only from 0.1 s before its scheduled
 * one; otherwise it waits for it. STOP always passes. A first press, with nothing scheduled
 * close, still acts at once.
 */

import { SPECS } from './files';
import type { PlayPlanner } from './planners';
import { ArenaClient } from '../arena/client';
import { type FamilyMessage, type InputRow, type SpecFile, type Tick, type World } from '../arena/protocol';
import type { RosInfo, TFMessage } from '../ros/shapes';

/** owner request 2026-10-24: 'fetch_colour' -- Fetch by colour, on its own level (the Depot plus four rods) */
export type GameKind = 'fetch_rush' | 'fetch_colour' | 'rush_hour' | 'free';
export type WorldId = 'depot' | 'proving' | 'depot_colours';
export const SPEC_FOR: Record<WorldId, SpecFile> = SPECS;
/** Fetch by colour's colours (coco_lab.games.FETCH_COLOURS; a test keeps them equal) */
export type FetchColourId = 'red' | 'green' | 'blue' | 'yellow';

export interface GameObject { id: string; item: string; label: string; shape: 'cylinder' | 'box'; diameter?: number; height: number; size?: number[]; colour: string; magnetic: boolean; x: number; y: number; z: number }
export interface GameZone { id: string; role: string; label?: string; center: [number, number]; size: [number, number] }
/** G1.11: a Fetch Rush rules-2 round: start zone, orders, each order's ghost length and route, the reference clock */
export interface GameRound { region: string; label: string; orders: [string, string][]; ghost_m: number[]; routes: [number, number][][]; reference_time_s: number | null; timer_s: number | null }
/** Fetch by colour: the chosen colour, its rod and the drop zone (arena_glue game_init) */
export interface ColourInfo { colour: FetchColourId; object: string; item: string; diameter: number; drop: string; drop_label: string }
export interface GameInfo { game: string; v3: boolean; setup: Omit<InputRow, 'tick'>[]; seconds: number | null; round?: GameRound; colour?: ColourInfo; objects?: GameObject[]; zones?: GameZone[]; actors?: { id: string; actor: 'forklift' | 'walker'; footprint: [number, number]; height: number }[];
  /** G2.2: the ROS-shaped model's constants (coco_lab.ros_shapes: graph, static frames, scan) */
  ros?: RosInfo }
export interface AssistState { phase: string; target: string | null; carried: string | null; want: string; reason: string; attempt: number }
export interface FetchState { t: number; seconds: number; over: boolean; order: [string, string] | null; k: number; orders: number; deliveries: number; contacts: number; ghost: number | null; colour?: FetchColourId }
/** G2 rules 5: AUTO's reaction to the actors (coco_lab.games.ActorAvoid.view); `waypoints` on a re-plan's tick */
export interface AvoidState { state: 'clear' | 'waiting' | 'go' | 'replanned' | 'blocked' | 'backing'; actor: string; replans: number; replanned: number; waypoints?: [number, number][] }
export interface GameBlock { assist?: AssistState; objects?: [string, number, number, number, string][]; actors?: [string, number, number, number][]; clearance?: number; fetch?: FetchState;
  rush?: { over: boolean; order: [string, string]; contacts: number; elapsed_s: number };
  /** G2 rules 5: the actors stopped for COCO this tick, and AUTO's reaction */
  actors_held?: string[]; avoid?: AvoidState }
/** G2.2: `ros.tf` -- the model's dynamic frames this tick, as coco_lab.ros_shapes.tf built them */
export type GameTick = Tick & { game?: GameBlock; tilt?: [number, number, number]; ros?: { tf: TFMessage } };
export interface Candidate { object_id: string; item: string; reason: string; rank: number; seen_by: string; dist: number; approach_x: number | null; approach_y: number | null }

export interface SessionEvents {
  onWorld(world: World & { game: GameInfo }, occupancy: Uint8Array): void;
  onTick(tick: GameTick, ranges: Float32Array): void;
  onError(stage: string, message: string): void;
  onStage?(stage: string): void;
  /** a model family batch (Grasp Assist's arm state, candidates and stages) */
  onFamily?(msg: FamilyMessage): void;
}

/** V10: where COCO is set down before the first tick, and how many ticks have gone by when somebody first sees the world (stage.ts) */
export interface FirstStep { x: number; y: number; theta: number; ticks: number }

const STEP_MS = 100;
/** the lead never exceeds this (ms): a step slower than it is simply shown late */
const MAX_LEAD_MS = 80;

export class GameSession {
  readonly client: ArenaClient;
  world: (World & { game: GameInfo }) | null = null;
  private queue: Omit<InputRow, 'tick'>[] = [];
  private inFlight = false;
  private last = 0;
  private timer = 0;
  private sentAt = 0;
  /** G1.13: when the next ordinary tick is due on screen (ms); its step is sent `lead` ms before */
  private due = 0;
  /** whether the tick in flight was started by an input (shown on arrival) */
  private immediate = false;
  /** G2.9: an input was amended into the tick in flight: send the next tick as soon as it arrives */
  private kick = false;
  /** D2: a STOP is waiting to go: it is sent at once, whatever the schedule */
  private stopNow = false;
  /** the last send-to-arrival times (ms), for the lead */
  private latencies: number[] = [];
  /** a tick that arrived before it was due, and its timer */
  private held: { tick: GameTick; ranges: Float32Array; timer: number } | null = null;
  private ev: SessionEvents;
  /** G1.13: called as each tick is handed to the game (timing harnesses only) */
  presentHook: ((tick: GameTick, at: number) => void) | null = null;
  paused = true;
  latched = false;
  /** the last teleop sent (normalised), so a held stick is not re-sent every tick */
  private sent: [number, number] = [0, 0];
  lastTick: GameTick | null = null;
  ticks = 0;
  /** V10: a round's clock and its forklifts begin with the driver, as the race's do: after its first picture the model waits until somebody does something */
  waits: boolean;

  constructor(world: WorldId, readonly game: GameKind, readonly seed: number, ev: SessionEvents,
    readonly mode: 'phone' | 'full' = 'phone', readonly planner: PlayPlanner = 'astar', readonly colour: FetchColourId = 'red',
    /** R5.5: a world-editor level (its World Spec as JSON) instead of `world`'s shipped file */
    specJson?: string, private readonly from: FirstStep | null = null) {
    this.ev = ev;
    this.waits = game !== 'free';
    this.client = new ArenaClient({
      onWorld: (w, occ) => { this.world = w as World & { game: GameInfo }; ev.onWorld(this.world, occ); },
      onTick: (t, ranges) => this.arrived(t as GameTick, ranges),
      onError: (stage, m) => { this.inFlight = false; ev.onError(stage, m); },
      onFamily: (msg) => ev.onFamily?.(msg),
    }, { ahead: true /* Home makes one before anybody drives; PlayGame says when somebody does */, hashVersion: 3, seed: 1, ...(specJson ? { specJson } : { spec: SPEC_FOR[world] }), game: { game, arg: game === 'fetch_rush' ? seed : game === 'fetch_colour' ? colour : game === 'rush_hour' ? 'aisle_to_dispatch' : 0, ...(game === 'fetch_rush' ? { mode } : {}) } });
  }

  whenReady() { return this.client.whenReady(); }
  /** V10: who hears of it from here on: a drive that Home has made ready is handed to the page that drives */
  listen(ev: SessionEvents) { this.ev = ev; }
  /** V10: ticks still to go by unseen: the worker runs them one straight after the other, in one request */
  private unseen = 0;
  /** what somebody asked for while those went by: it joins the first tick that is shown, so that its answer (a path, a STOP) is seen */
  private early: Omit<InputRow, 'tick'>[] = [];
  private begun = false;

  /** Start ticking (the setup inputs go on the first tick). */
  start() {
    if (!this.world) return;
    if (!this.begun) {
      this.begun = true;
      const asked = this.queue.splice(0), f = this.from;   // (what was pressed before the model was there comes after its setup)
      if (f) { this.queue.push({ kind: 'kidnap', x: f.x, y: f.y, theta: f.theta, has_theta: true } as Omit<InputRow, 'tick'>); this.unseen = f.ticks - 1; }
      this.queue.push(...this.world.game.setup);
      // the AUTO planner (src/game/planners.ts): A* is the model's own default and sends nothing,
      // so an A* session is byte-identical to before; another is the run's first input, on record
      if (this.planner !== 'astar') this.queue.push({ kind: 'planner', choice: this.planner });
      (this.unseen > 0 ? this.early : this.queue).push(...asked);
    }
    this.paused = false;
    this.last = performance.now();
    this.due = this.last;
    // a timer, not the frame loop: the model's pace must not depend on the drawing's frame rate
    clearInterval(this.timer);
    this.timer = window.setInterval(() => this.pump(), 10);
  }

  /**
   * Step when the next tick is due within `lead` ms (0.1 s of wall time per tick), or at
   * once when an input waits and its tick is due within one period (D2), or for a STOP.
   */
  private pump() {
    const now = performance.now();
    this.last = now;
    if (this.paused || (this.waits && this.ticks > 0 && !this.queue.length)) return;
    if (this.inFlight || this.held && !this.queue.length) return;
    if ((this.queue.length || this.kick) && (this.stopNow || now >= this.due - STEP_MS)) {
      this.flush();
      if (this.inFlight) return;   // (showing the held tick may already have sent the next)
      this.sendStep(now, true);
    } else if (now >= this.due - this.lead()) {
      this.sendStep(now, false);
    }
  }

  private sendStep(now: number, immediate: boolean) {
    this.inFlight = true;
    this.kick = false;
    this.stopNow = false;
    this.immediate = immediate;
    this.sentAt = now;
    this.client.step(this.queue.splice(0), this.unseen || 1);
  }

  /** The send lead (ms): the 90th percentile of the last 32 send-to-arrival times, plus 5 ms. */
  private lead() {
    if (!this.latencies.length) return 0;
    const s = [...this.latencies].sort((a, b) => a - b);
    return Math.min(MAX_LEAD_MS, s[Math.floor(0.9 * (s.length - 1))] + 5);
  }

  private arrived(t: GameTick, ranges: Float32Array) {
    const now = performance.now();
    this.inFlight = false;
    if (this.unseen > 0) {
      this.lastTick = t; this.ticks += this.unseen; this.unseen = 0;
      this.queue.push(...this.early.splice(0));
      this.sendStep(now, true);
      return;
    }
    this.latencies.push(now - this.sentAt);
    if (this.latencies.length > 32) this.latencies.shift();
    if (this.immediate || now >= this.due || this.paused) this.present(t, ranges, now);
    else this.held = { tick: t, ranges, timer: window.setTimeout(() => this.flush(), this.due - now) };
    this.pump();
  }

  /** Hand a held tick to the game now (it is due, or an input needs the next tick). */
  private flush() {
    if (!this.held) return;
    const h = this.held;
    this.held = null;
    clearTimeout(h.timer);
    this.present(h.tick, h.ranges, performance.now());
    this.pump();
  }

  private present(t: GameTick, ranges: Float32Array, now: number) {
    this.lastTick = t;
    this.ticks += 1;
    // the next tick is due 0.1 s after this one was, also after an input's tick (D2: the time an
    // input gained is given back); when the model fell behind (slow motion), 0.1 s after now
    this.due = now > this.due + STEP_MS ? now + STEP_MS : this.due + STEP_MS;
    this.immediate = false;
    this.ev.onTick(t, ranges);
    this.presentHook?.(t, now);
  }

  /** How long the tick in flight has taken so far (ms; 0 when none is in flight). */
  stepAge() { return this.inFlight ? performance.now() - this.sentAt : 0; }

  pause() { this.paused = true; }
  resume() { this.paused = false; this.last = performance.now(); this.due = this.last; }

  /** Send inputs now (they join the tick in flight, or start the next one). */
  send(rows: Omit<InputRow, 'tick'>[]) {
    if (!rows.length) return;
    if (rows.some((r) => r.kind !== 'stop')) this.waits = false;   // (STOP is no start)
    if (this.unseen > 0) { this.early.push(...rows); return; }
    if (rows.some((r) => r.kind === 'stop')) this.stopNow = true;
    if (this.inFlight) { this.client.amend(rows); this.kick = true; }
    else { this.queue.push(...rows); this.pump(); }
  }

  /** The person drives: (forward, turn) in [-1, 1], scaled to the robot's real teleop limits. */
  drive(forward: number, turn: number) {
    if (this.latched || !this.world) return;
    const f = Math.max(-1, Math.min(1, forward)), t = Math.max(-1, Math.min(1, turn));
    if (Math.abs(f - this.sent[0]) < 0.02 && Math.abs(t - this.sent[1]) < 0.02) return;
    this.sent = [f, t];
    const lim = this.world.limits as unknown as { teleop_linear: number; teleop_angular: number };
    this.send([{ kind: 'teleop', linear: f * lim.teleop_linear, angular: t * lim.teleop_angular } as Omit<InputRow, 'tick'>]);
  }

  stop() {
    this.latched = true;
    this.sent = [0, 0];
    this.send([{ kind: 'stop' } as Omit<InputRow, 'tick'>]);
  }

  release() { this.latched = false; }

  goal(x: number, y: number) {
    if (this.latched) return;
    this.sent = [0, 0];
    this.send([{ kind: 'goal', x, y } as Omit<InputRow, 'tick'>]);
  }

  /** Hand the wheels back to autonomy (the planner's last goal). */
  autonomy() { if (!this.latched) this.send([{ kind: 'autonomy' } as Omit<InputRow, 'tick'>]); }

  /** Grasp Assist: press (grab, or put down what is carried); optionally restricted to one object. */
  grasp(target?: string) {
    if (this.latched) return;
    this.sent = [0, 0];
    const rows: Omit<InputRow, 'tick'>[] = [];
    if (target) rows.push({ kind: 'config', choice: `assist.target=${target}` } as Omit<InputRow, 'tick'>);
    rows.push({ kind: 'config', choice: 'assist.grasp=go' } as Omit<InputRow, 'tick'>);
    this.send(rows);
  }

  /** Ask the worker's game glue (read-only queries; nothing in the model changes). */
  query<T>(op: 'preview' | 'auto_goal' | 'record' | 'stars' | 'ghost', arg?: unknown): Promise<T> { return this.client.game<T>(op, arg); }

  /** Take the wheels back from autonomy: a zero teleop (the person drives, standing still). */
  manual() {
    if (this.latched) return;
    this.sent = [0, 0];
    this.send([{ kind: 'teleop', linear: 0, angular: 0 } as Omit<InputRow, 'tick'>]);
  }

  close() { clearInterval(this.timer); if (this.held) clearTimeout(this.held.timer); this.client.close(); }
}
