// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * R1: the Workbench's runner -- a pool of Arena workers (Pyodide + coco_lab), each
 * running one experiment run at a time through arena_glue.experiment.
 *
 * Every run is a pure function of the spec and its index (coco_lab.experiments,
 * hash version 3), so which worker runs it, and in what order, never changes its
 * record: results stream in as they finish and are keyed by run index. Pause stops
 * handing out runs (those in flight finish); cancel stops at once, terminating busy
 * workers, and keeps every record already received. Nothing here computes a result.
 */
import { pyReason } from '../arena/py_error';
import { claimWarmWorker } from '../arena/worker_pool';
import { pinnedBase } from '../offline/updates';
import type { Diagnosis } from './FailureReason';
import type { ExperimentRequest, FromWorker } from '../arena/protocol';

export interface RunRecord {
  index: number; sweep_index: number; sweep: Record<string, number | string>;
  algorithm: string; name: string; scenario: string; scenario_index: number;
  status: string; success: boolean; metrics: Record<string, number | boolean | null>;
  chain: string; fail_tick: number | null; series?: number[][]; error?: string;
  record?: unknown; game_chain?: string;
}

export interface PlanInfo {
  spec: Record<string, unknown>; id: string; world_sha256: string;
  scenarios: Record<string, unknown>[]; scenario_info: Record<string, unknown>;
  sweep_points: Record<string, number | string>[]; n_runs: number;
}

export interface Progress { done: number; total: number; running: number; etaMs: number | null; paused: boolean }

type Op = ExperimentRequest['op'];

/** How many workers this device gets: its cores less one for the page, capped (phones lower). */
export function defaultPoolSize(nav: { hardwareConcurrency?: number; deviceMemory?: number } = globalThis.navigator ?? {},
  phone = false): number {
  const cores = Math.max(1, (nav.hardwareConcurrency ?? 2) - 1);
  const constrained = phone || (nav.deviceMemory !== undefined && nav.deviceMemory <= 4);
  const highCapacity = (nav.deviceMemory ?? 0) >= 8 && cores >= 11;
  const cap = constrained ? 2 : highCapacity ? 8 : 6;
  return Math.max(1, Math.min(cores, cap));
}

/** The median of the last durations (ms), for the time-left estimate. */
export function etaMs(durations: number[], remaining: number, workers: number): number | null {
  if (!durations.length || remaining <= 0) return remaining <= 0 ? 0 : null;
  const recent = durations.slice(-40).sort((a, b) => a - b);
  const mid = recent.length >> 1;
  const median = recent.length % 2 ? recent[mid] : (recent[mid - 1] + recent[mid]) / 2;
  return (median * remaining) / Math.max(1, workers);
}

/**
 * The order to run an experiment's runs in: route by route, every method in turn (QA 2026-12-29). coco_lab.experiments.plan numbers a
 * run (point × methods + method) × routes + route, so in its own order every A* run came before any Dijkstra run: the time left was
 * worked out from the quick ones only, and a stopped experiment had one method and not the other. Any count that does not
 * multiply out keeps the planner's order.
 */
export function fairOrder(points: number, methods: number, routes: number): number[] {
  const all = points * methods * routes;
  if (![points, methods, routes].every((n) => Number.isInteger(n) && n > 0)) return [...Array(Math.max(0, Math.ceil(all))).keys()];
  const out: number[] = [];
  for (let p = 0; p < points; p++) for (let r = 0; r < routes; r++) for (let m = 0; m < methods; m++) out.push((p * methods + m) * routes + r);
  return out;
}

/** That estimate in words. */
export const timeLeft = (ms: number | null) => (ms === null ? '' : ms < 1000 ? 'nearly there' : ms < 100_000 ? `about ${Math.round(ms / 1000)} s left` : `about ${Math.round(ms / 60_000)} minutes left`);

/** V10: a worker that is starting tells how much has arrived. One that says nothing for this long never will (ms). */
export const QUIET_MS = 60_000;
const NOT_LOADED = 'COCO’s model did not load. Check your connection, then start again.';

/** One run driven again, tick by tick. */
interface Trace { index: number; chain: string; status: string; ticks: (number | boolean | string)[][]; record: unknown }
interface Slot { worker: Worker; busy: boolean; ready: Promise<void>; waiting: Map<number, (m: Extract<FromWorker, { type: 'experiment_done' }>) => void>; /** give up waiting for it to start */ fail(e: Error): void }

export class ExperimentPool {
  private slots: Slot[] = [];
  private nextId = 1;
  constructor(readonly size: number = defaultPoolSize(), private readonly makeWorker: () => Worker = () => claimWarmWorker(true),
    private readonly base: string = pinnedBase()) {}

  private spawn(): Slot {
    const worker = this.makeWorker();
    const waiting = new Map<number, (m: Extract<FromWorker, { type: 'experiment_done' }>) => void>();
    let failed: (e: Error) => void = () => {};
    const ready = new Promise<void>((resolve, reject) => {
      failed = reject;
      let quiet: ReturnType<typeof setTimeout> | undefined, starting = true;
      const heard = () => { clearTimeout(quiet); if (starting) quiet = setTimeout(() => reject(new Error(NOT_LOADED)), QUIET_MS); };
      const over = () => { starting = false; clearTimeout(quiet); };
      heard();
      worker.addEventListener('message', (ev: MessageEvent<FromWorker>) => {
        const m = ev.data;
        heard();
        if (m.type === 'mark' && m.name === 'model_warm') { over(); resolve(); }
        else if (m.type === 'mark' && m.name === 'model_warm_failed') { over(); reject(new Error(NOT_LOADED)); }
        else if (m.type === 'experiment_done') { waiting.get(m.id)?.(m); waiting.delete(m.id); }
      });
    });
    const slot: Slot = { worker, busy: false, ready, waiting, fail: (e) => failed(e) };
    // a worker that did not start, or that broke, never answers again: the next request gets a new one
    ready.catch(() => { worker.terminate(); this.slots = this.slots.filter((s) => s !== slot); });
    worker.addEventListener('error', (e) => {
      const err = new Error(e.message || 'COCO’s model did not load. Load this page again.');
      failed(err);
      this.slots = this.slots.filter((s) => s !== slot);
      for (const [id, done] of waiting) done({ type: 'experiment_done', id, error: err.message });
      waiting.clear();
    });
    worker.postMessage({ type: 'warm', pyodideBase: `${this.base}generated/pyodide/`, assetsBase: `${this.base}generated/`,
      seed: 1, planner: 'astar', batchSize: 2048, hashVersion: 3 });
    return slot;
  }

  private ensure(n: number): Slot[] {
    while (this.slots.length < n) this.slots.push(this.spawn());
    return this.slots.slice(0, n);
  }

  /** One request on one slot; resolves with the glue's JSON answer or rejects with its error. */
  private async ask(slot: Slot, op: Op, spec: string, world: string, arg?: string): Promise<{ result: string; ms: number }> {
    await slot.ready;
    const id = this.nextId++;
    const reply = new Promise<Extract<FromWorker, { type: 'experiment_done' }>>((resolve) => slot.waiting.set(id, resolve));
    slot.worker.postMessage({ type: 'experiment', id, op, spec, world, arg } satisfies ExperimentRequest);
    const m = await reply;
    // a refusal from Python comes as its whole traceback: the visitor reads its last line, the reason (the frames go to the console)
    if (m.error !== undefined || m.result === undefined) { const why = pyReason(m.error ?? 'no answer'); if (why !== m.error && m.error) console.warn(m.error); throw new Error(why); }
    return { result: m.result, ms: m.ms ?? 0 };
  }

  /** Validate the spec on one worker while the other workers start their interpreters. */
  async plan(spec: string, world: string, anticipatedRuns = 1): Promise<PlanInfo> {
    const workers = Math.max(1, Math.min(this.size, Math.floor(anticipatedRuns) || 1));
    return JSON.parse((await this.ask(this.ensure(workers)[0], 'plan', spec, world)).result) as PlanInfo;
  }

  async summary(spec: string, world: string, records: RunRecord[]): Promise<Record<string, unknown>> {
    return JSON.parse((await this.ask(this.ensure(1)[0], 'summary', spec, world, JSON.stringify(records))).result);
  }

  async exportFiles(spec: string, world: string, records: RunRecord[], host: Record<string, unknown>): Promise<Record<string, string>> {
    return JSON.parse((await this.ask(this.ensure(1)[0], 'export', spec, world, JSON.stringify({ records, host }))).result);
  }

  async diagnose(spec: string, world: string, record: RunRecord): Promise<Diagnosis> {
    const args = JSON.stringify({ index: record.index, chain: record.chain });
    return JSON.parse((await this.ask(this.ensure(1)[0], 'diagnosis', spec, world, args)).result);
  }

  /** R1.6: re-run the given runs, one at a time on every worker, capturing every tick (and a full task's game record), each checked against its chain. */
  async traces(spec: string, world: string, indices: number[], onDone?: (n: number) => void): Promise<Trace[]> {
    const queue = [...indices], got: Trace[] = [];
    await Promise.all(this.ensure(Math.min(this.size, Math.max(1, indices.length))).map(async (slot) => {
      for (let i = queue.shift(); i !== undefined; i = queue.shift()) {
        try { got.push(...JSON.parse((await this.ask(slot, 'trace', spec, world, JSON.stringify([i]))).result) as Trace[]); } catch (e) { queue.length = 0; throw e; }
        onDone?.(got.length);
      }
    }));
    return got.sort((a, b) => a.index - b.index);
  }

  /** R6.B3: the Fleet view's ops (one worker, so Free Drive's session stays on it). */
  async fleet<T>(op: 'fleet_map' | 'fleet_replay' | 'fleet_free_init' | 'fleet_free_step', spec: string, world: string, arg: unknown = {}): Promise<T> {
    return JSON.parse((await this.ask(this.ensure(1)[0], op, spec, world, JSON.stringify(arg))).result) as T;
  }

  async digest(spec: string, world: string, records: RunRecord[]): Promise<string> {
    return JSON.parse((await this.ask(this.ensure(1)[0], 'digest', spec, world, JSON.stringify(records))).result);
  }

  /**
   * Run the given run indices on every worker; `onRecord` sees each record as it
   * arrives (any order), `onProgress` after each. Resolves with every record
   * received, sorted by index -- all of them, or the partial set after cancel().
   */
  run(spec: string, world: string, indices: number[], hooks: { onRecord?: (r: RunRecord) => void; onProgress?: (p: Progress) => void } = {}) {
    const queue = [...indices];
    const records: RunRecord[] = [];
    const durations: number[] = [];
    let paused = false;
    let cancelled = false;
    let running = 0;
    let sleepers: (() => void)[] = [];
    const wakeAll = () => { const s = sleepers; sleepers = []; s.forEach((f) => f()); };
    const slots = this.ensure(Math.min(this.size, Math.max(1, indices.length)));
    const progress = () => hooks.onProgress?.({ done: records.length, total: indices.length, running, paused,
      etaMs: etaMs(durations, indices.length - records.length, slots.length) });
    const lane = async (slot: Slot) => {
      for (;;) {
        while (paused && !cancelled) await new Promise<void>((r) => sleepers.push(r));
        if (cancelled) return;
        const i = queue.shift();
        if (i === undefined) return;
        running++; slot.busy = true; progress();
        let answer: { result: string; ms: number };
        try {
          answer = await this.ask(slot, 'run', spec, world, JSON.stringify([i]));
        } catch (e) {
          if (cancelled) return;
          throw e;
        } finally { running--; slot.busy = false; }
        if (cancelled) return;
        for (const r of JSON.parse(answer.result) as RunRecord[]) { records.push(r); hooks.onRecord?.(r); }
        durations.push(answer.ms);
        progress();
      }
    };
    const done = Promise.all(slots.map(lane)).then(() => records.sort((a, b) => a.index - b.index));
    return {
      done,
      pause: () => { paused = true; progress(); },
      resume: () => { paused = false; wakeAll(); progress(); },
      cancel: () => {
        cancelled = true; paused = false; wakeAll();
        // busy workers stop now; their runs are dropped, every received record kept. One that is still starting has nobody to answer:
        // whoever waits for it is told, too (v8.0.1: "Stop here" did nothing for a minute, until the worker counted as lost)
        this.slots = this.slots.filter((s) => { if (s.busy) { s.worker.terminate(); s.fail(new Error('cancelled')); for (const [id, d] of s.waiting) d({ type: 'experiment_done', id, error: 'cancelled' }); } return !s.busy; });
      },
    };
  }

  close(): void { for (const s of this.slots) s.worker.terminate(); this.slots = []; }
}
