// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * The Arena worker (M1.5): Pyodide + coco_lab + arena_glue.py, one Arena.
 *
 * Boot: Pyodide from `pyodideBase` -- the SELF-HOSTED copy this site ships
 * (generated/pyodide/, same origin, trimmed stdlib), or the pinned CDN for
 * comparison -- and coco_lab from arena/coco_lab.zip, sha256-checked
 * against arena/manifest.json and unpacked into the file system: no wheel,
 * no micropip, no package from Pyodide's index. Then the glue builds the
 * Arena from the World Spec's canonical JSON.
 *
 * Step: one tick per request. Plan events stream to the page WHILE the
 * search runs, in columnar batches (ADR 0001), posted with their buffers
 * transferred; the tick follows with its ranges. Nothing here computes:
 * coco_lab does (README section 3).
 */

import glueSource from './arena_glue.py?raw';
import { inTurn } from './in_turn';
import { SPEC_FILES, wallMs, type BootRequest, type FromWorker, type InputRow, type LessonRequest, type SearchColumns, type ToWorker } from './protocol';

interface PyBuf { data: ArrayBufferView & ArrayLike<number | bigint>; release(): void }
interface PyProxy {
  get(k: string | number): PyProxy & string & Uint8Array;
  getBuffer(type?: string): PyBuf;
  toJs(): unknown;
  destroy(): void;
}
interface Pyodide {
  FS: { writeFile(path: string, data: Uint8Array | string): void };
  unpackArchive(buf: Uint8Array, format: string, opts: { extractDir: string }): void;
  runPython(code: string): unknown;
  pyimport(name: string): { init: (...a: unknown[]) => PyProxy; step: (s: string) => PyProxy;
    compare: (...a: unknown[]) => string; costmap_view: (delta?: boolean) => void; game_init: (...a: unknown[]) => PyProxy; game_op: (op: string, arg: string | null) => string; level_package_op: (arg: string | null) => string; level_check_op: (arg: string | null) => string; game_prefetch: (ms: number) => boolean;
    loop_compare_begin: (request: string) => void; loop_compare_advance: () => string;
    begin: (s: string) => void; advance: (n: number) => boolean; amend: (s: string) => void; finish: () => PyProxy; play: (s: string) => string;
    experiment: (op: string, spec: string, arg: string | null) => string; experiment_world: (id: string, spec: string) => void;
    experiment_replay: (spec: string, indices: string, postBatch: (cols: PyProxy, meta: string) => void, postFrames: (side: string, frames: string) => void) => string };
}

/**
 * Events of the tick's search taken per slice (M2.0). Between slices the
 * worker yields to its event loop, so an `amend` posted by the page is seen
 * within about one slice; the plan itself does not depend on the slicing.
 */
const SLICE_EVENTS = 4096;

const post = (msg: FromWorker, transfer: Transferable[] = []) =>
  (self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage(msg, transfer);
const mark = (name: string) => post({ type: 'mark', name, at: wallMs() });

const COLUMN_TYPES: Record<keyof SearchColumns, 'u64' | 'f64' | 'i32'> = {
  seq: 'u64', tick: 'u64', t_world: 'f64', kind: 'i32', row: 'i32', col: 'i32', sub: 'i32',
  g: 'f64', h: 'f64', f: 'f64', parent_row: 'i32', parent_col: 'i32', parent_sub: 'i32',
};

async function sha256(bytes: Uint8Array): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * V10: say how much has arrived of what Python and the model start from. Every file is read beside the one who asked for it, so that the browser's own
 * way of starting (and of keeping) a WebAssembly file stays as it is. The one large file is compressed on the line to about a third, the others are zips.
 */
function countArrivals() {
  const plain = self.fetch.bind(self), all = Object.entries(__RUNTIME_BYTES__).map(([name, raw]) => ({ name, raw, weight: name.endsWith('.wasm') ? 0.37 * raw : raw, got: 0 })), whole = all.reduce((s, f) => s + f.weight, 0);
  let told = 0;
  self.fetch = async (what, init) => {
    const res = await plain(what, init), f = all.find((x) => String(what instanceof Request ? what.url : what).split('?')[0].endsWith(`/${x.name}`));
    if (!f || !res.ok || !res.body) return res;
    const beside = res.clone().body!.getReader();
    void (async () => {
      for (;;) {
        const { done, value } = await beside.read();
        f.got = done ? f.raw : f.got + value.byteLength;
        const share = all.reduce((s, x) => s + (x.weight * Math.min(x.got, x.raw)) / x.raw, 0) / whole;
        if (share - told > 0.01 || share === 1) { told = share; post({ type: 'loading', share }); }
        if (done) return;
      }
    })().catch(() => { /* whoever asked for the file hears of it */ });
    return res;
  };
}

let glue: ReturnType<Pyodide['pyimport']> | null = null;
interface PackInfo { file: string; bytes: number; sha256: string; requires: string[]; modules: string[] }
interface Manifest { coco_lab_zip: { sha256: string }; packs?: Record<string, PackInfo> }
let booted: { py: Pyodide; manifest: Manifest; assetsBase: string } | null = null;
const manifests = new Map<string, Promise<Manifest>>();
const packsLoaded = new Map<string, Promise<number>>();

function getManifest(base: string): Promise<Manifest> {
  const existing = manifests.get(base);
  if (existing) return existing;
  const pending = fetch(`${base}arena/manifest.json`)
    .then((response): Promise<Manifest> => response.json());
  manifests.set(base, pending);
  void pending.catch(() => manifests.delete(base));
  return pending;
}

async function readArchive(base: string, file: string): Promise<ArrayBuffer> {
  return (await fetch(`${base}arena/${file}`)).arrayBuffer();
}

/**
 * A lens's Python pack (M2.2; tools/arena_packs.json), loaded the first
 * time it is asked for: its `requires` first, then fetched, sha256-checked
 * against the manifest, unpacked and every module imported. Resolves with
 * the milliseconds it took (0 if it was already loaded).
 */
function loadPack(name: string, downloaded?: ArrayBuffer): Promise<number> {
  const have = packsLoaded.get(name);
  if (have) return have.then(() => 0);
  const p = (async () => {
    if (!booted) throw new Error('load_pack before boot');
    const t0 = performance.now();
    const info = booted.manifest.packs?.[name];
    if (!info) throw new Error(`no pack ${name} in the manifest`);
    for (const r of info.requires) await loadPack(r);
    const buf = new Uint8Array(downloaded ?? await readArchive(booted.assetsBase, info.file));
    const digest = await sha256(buf);
    if (digest !== info.sha256) throw new Error(`${info.file} sha256 ${digest} is not the manifest's ${info.sha256}`);
    booted.py.unpackArchive(buf, 'zip', { extractDir: '/home/pyodide' });
    booted.py.runPython(`import importlib\nfor m in ${JSON.stringify(info.modules)}: importlib.import_module('coco_lab.' + m)`);
    return performance.now() - t0;
  })();
  packsLoaded.set(name, p);
  return p;
}
let onBatchFn: ((cols: PyProxy, metaJson: string) => void) | null = null;

/** Copy one Python array column out into its own transferable typed array. */
function column(cols: PyProxy, name: string): ArrayBufferView {
  const p = cols.get(name);
  const b = p.getBuffer();
  const copy = (b.data as unknown as { slice(): ArrayBufferView }).slice();
  b.release();
  p.destroy();
  return copy;
}

/** Fetch boot data while any queued warm request starts the interpreter. */
async function prepareBoot(req: BootRequest) {
  const file = Object.values(SPEC_FILES).find((name) => name === req.spec) ?? SPEC_FILES.v1;
  const spec = req.specJson || fetch(`${req.assetsBase}arena/${file}`).then((response) => response.text());
  const game = req.game && getManifest(req.assetsBase).then((manifest) => {
    const pack = manifest.packs?.game;
    if (!pack) throw new Error('no pack game in the manifest');
    return readArchive(req.assetsBase, pack.file);
  });
  return Promise.all([spec, game] as const);
}

async function boot(req: Extract<ToWorker, { type: 'boot' | 'warm' }>, prepared?: ReturnType<typeof prepareBoot>) {
  mark('worker_boot');
  // The title warms the interpreter, not an Arena. A claimed worker creates a
  // fresh Arena from this request's spec/seed/hash version using the same glue.
  if (!booted) {
    countArrivals();
    const files = Promise.all([
      getManifest(req.assetsBase),
      readArchive(req.assetsBase, 'coco_lab.zip'),
    ]);
    const runtime = import(/* @vite-ignore */ `${req.pyodideBase}pyodide.mjs`).then(async (mod) => {
      mark('pyodide_module');
      const py: Pyodide = await inTurn(() => mod.loadPyodide({ indexURL: req.pyodideBase }));
      mark('pyodide_ready');
      return py;
    });
    const [[manifest, zipBuf], py] = await Promise.all([files, runtime]);
    const zip = new Uint8Array(zipBuf);
    const digest = await sha256(zip);
    if (digest !== manifest.coco_lab_zip.sha256) {
      throw new Error(`coco_lab.zip sha256 ${digest} is not the manifest's ${manifest.coco_lab_zip.sha256}`);
    }
    py.unpackArchive(zip, 'zip', { extractDir: '/home/pyodide' });
    booted = { py, manifest, assetsBase: req.assetsBase };
    py.FS.writeFile('/home/pyodide/arena_glue.py', glueSource);
    py.runPython("import sys\nsys.path.insert(0, '/home/pyodide')");
    glue = py.pyimport('arena_glue');
    mark('coco_lab_ready');
  }
  if (req.type === 'warm') { mark('model_warm'); return; }
  if (!glue) throw new Error('Arena glue unavailable after warm-up');
  const [spec, gameArchive] = await prepared!;
  amends.length = 0;
  const onBatch = (cols: PyProxy, metaJson: string) => {
    const columns = {} as Record<string, ArrayBufferView>;
    for (const name of Object.keys(COLUMN_TYPES)) columns[name] = column(cols, name);
    cols.destroy();
    post({ type: 'plan_batch', meta: JSON.parse(metaJson), columns: columns as unknown as SearchColumns, at: wallMs() },
      Object.values(columns).map((a) => a.buffer as ArrayBuffer));
  };
  onBatchFn = onBatch;
  // M2.2: whole-loop family batches -- numeric columns transferred, the rest as JSON
  const onFamily = (numeric: PyProxy, json: string) => {
    const d = JSON.parse(json) as { channel: string; tick?: number; numeric?: string[]; plain?: Record<string, unknown[]>;
      scalars?: Record<string, number | string | boolean>; header?: Record<string, unknown> };
    if (d.header) { numeric.destroy(); post({ type: 'family', channel: d.channel, header: d.header }); return; }
    const columns: Record<string, ArrayLike<number> | ArrayLike<bigint> | boolean[] | string[]> = {};
    const buffers: ArrayBuffer[] = [];
    for (const name of d.numeric ?? []) {
      const a = column(numeric, name);
      columns[name] = a as unknown as ArrayLike<number>;
      buffers.push(a.buffer as ArrayBuffer);
    }
    numeric.destroy();
    for (const [name, v] of Object.entries(d.plain ?? {})) columns[name] = v as boolean[] | string[];
    post({ type: 'family', channel: d.channel, tick: d.tick, columns, scalars: d.scalars }, buffers);
  };
  let out: PyProxy;
  if (req.game) {
    // G1: the game's rules and Grasp Assist load first (their pack), then the game session builds the Arena
    await loadPack('game', gameArchive);
    mark('pack_game_ready');
    out = glue.game_init(spec, req.game.game, req.game.arg, req.seed, onBatch, req.batchSize, onFamily, req.hashVersion ?? 3,
      req.game.mode ?? null);
    gameMode = true;
  } else out = glue.init(spec, req.seed, req.planner, onBatch, req.batchSize, onFamily, req.hashVersion ?? 1);
  const world = JSON.parse(out.get(0) as unknown as string);
  const occ = out.get(1);
  const occupancy = (occ.toJs() as Uint8Array).slice();
  occ.destroy();
  out.destroy();
  post({ type: 'world', world, occupancy, at: wallMs() }, [occupancy.buffer]);
  mark('arena_ready');
}

// A yield to the event loop with no timer clamp (setTimeout(0) waits >= 4 ms once nested).
const yieldChannel = new MessageChannel();
const yielded: (() => void)[] = [];
yieldChannel.port1.onmessage = () => yielded.shift()?.();
const yieldNow = () => new Promise<void>((resolve) => { yielded.push(resolve); yieldChannel.port2.postMessage(0); });

/** Inputs that arrived by `amend`: they join the tick in flight, or open the next one. */
const amends: InputRow[] = [];

/** One tick of the model, from its inputs to what it reports. */
async function oneTick(inputs: InputRow[]): Promise<PyProxy> {
  if (!glue) throw new Error('step before boot');
  glue.begin(JSON.stringify([...amends.splice(0), ...inputs]));
  for (;;) {
    if (!glue.advance(SLICE_EVENTS)) { await yieldNow(); }
    else {
      // a last look: an input that arrived during the final slice still joins this tick
      await yieldNow();
      if (amends.length === 0) break;
    }
    if (amends.length) {
      try {
        glue.amend(JSON.stringify(amends.splice(0)));
      } catch (e) {
        // refused (the model said why); the tick goes on with what it had
        post({ type: 'error', stage: 'amend', message: e instanceof Error ? e.message : String(e) });
      }
    }
  }
  return glue.finish();
}

async function step(req: Extract<ToWorker, { type: 'step' }>) {
  const t0 = performance.now();
  let out = await oneTick(req.inputs);
  for (let k = 1; k < (req.ticks ?? 1); k++) { out.destroy(); out = await oneTick([]); }   // the same ticks as one by one, without the way to the page and back
  const tick = JSON.parse(out.get(0) as unknown as string);
  const r = out.get(1);
  const b = r.getBuffer('f32');
  const ranges = (b.data as Float32Array).slice();
  b.release();
  r.destroy();
  out.destroy();
  post({ type: 'tick', tick, ranges, stepMs: performance.now() - t0, at: wallMs() }, [ranges.buffer]);
}

/** M3.5: Play, after the play pack (and the packs it needs) has loaded. */
async function play(req: Extract<ToWorker, { type: 'play' }>) {
  try {
    if (!glue) throw new Error('play before boot');
    await loadPack('play');
    post({ type: 'play_done', id: req.id, result: glue.play(req.request) as string });
  } catch (e) {
    post({ type: 'play_done', id: req.id, error: e instanceof Error ? e.message : String(e) });
  }
}

/** G1: a game query; read-only (the glue's game_op changes nothing in the model). */
function gameQuery(req: Extract<ToWorker, { type: 'game' }>) {
  try {
    if (!glue) throw new Error('game query before boot');
    // R5.4: a level as a ROS 2 package needs no running game (Play and the world editor), and its own
    // pack (worldgen's SDF), loaded only now so that Play never imports it at boot
    if (req.op === 'level_package' || req.op === 'level_check') {
      const g = glue;
      void loadPack('level').then(() => post({ type: 'game_done', id: req.id, result: req.op === 'level_check' ? g.level_check_op(req.arg) : g.level_package_op(req.arg) }))
        .catch((e) => post({ type: 'game_done', id: req.id, error: e instanceof Error ? e.message : String(e) }));
      return;
    }
    post({ type: 'game_done', id: req.id, result: glue.game_op(req.op, req.arg) });
  } catch (e) {
    post({ type: 'game_done', id: req.id, error: e instanceof Error ? e.message : String(e) });
  }
}

/** R1: the World Specs registered for experiments in this worker (fetched once each). */
const experimentWorlds = new Set<string>();

/** R1: one experiment request; the experiments pack (and what it needs) loads first. */
async function experiment(req: Extract<ToWorker, { type: 'experiment' }>) {
  try {
    if (!glue || !booted) throw new Error('experiment before the interpreter is warm');
    await loadPack('experiments');
    if (req.worldSpec) {
      // R5.5: a world-editor level, given inline (the Python reader validates it); re-registered each time
      glue.experiment_world(req.world, req.worldSpec);
      experimentWorlds.add(req.world);
    } else if (!experimentWorlds.has(req.world)) {
      const file = Object.values(SPEC_FILES).find((f) => f === `${req.world}.json`);
      if (!file) throw new Error(`${req.world} is not a world this site ships`);
      glue.experiment_world(req.world, await (await fetch(`${booted.assetsBase}arena/${file}`)).text());
      experimentWorlds.add(req.world);
    }
    const t0 = performance.now();
    // R1.7: Compare's replay streams the runs' search events (the plan batches Compare already
    // draws) and each Arena run's frames, then answers with the records
    const result = req.op === 'replay'
      ? glue.experiment_replay(req.spec, req.arg ?? '[]', onBatchFn ?? ((cols: PyProxy) => cols.destroy()),
        (side: string, frames: string) => post({ type: 'experiment_frames', id: req.id, side: side as 'A', frames: JSON.parse(frames) }))
      : glue.experiment(req.op, req.spec, req.arg ?? null);
    post({ type: 'experiment_done', id: req.id, result, ms: performance.now() - t0 });
  } catch (e) {
    post({ type: 'experiment_done', id: req.id, error: e instanceof Error ? e.message : String(e) });
  }
}

/** V9: the scenes of Learn's chapters (src/lesson/model.py), and what each needs beside the model's core. */
let scenes: { run: (kind: string, options: string, spec: string) => string } | undefined;
const SCENE_PACKS: Partial<Record<LessonRequest['kind'], Parameters<typeof loadPack>[0]>> = { scans: 'map', paths: 'experiments', mud: 'play', moves: 'move', pick: 'game' };
const SCENE_SPECS: Partial<Record<LessonRequest['kind'], string>> = { wheels: SPEC_FILES.v1, laser: SPEC_FILES.v1, pick: SPEC_FILES.depot };
const specTexts = new Map<string, string>();
async function runScene(req: LessonRequest) {
  try {
    if (!booted) await boot({ type: 'warm', assetsBase: req.assetsBase, pyodideBase: req.pyodideBase,
      seed: 1, planner: 'astar', batchSize: 2048, hashVersion: 3 });
    if (!booted) throw new Error('The model did not start');
    if (!scenes) {
      const { default: source } = await import('../lesson/model.py?raw');
      booted.py.FS.writeFile('/home/pyodide/lesson_model.py', source);
      scenes = booted.py.pyimport('lesson_model') as unknown as typeof scenes;
    }
    const pack = SCENE_PACKS[req.kind], file = SCENE_SPECS[req.kind];
    if (pack) await loadPack(pack);
    if (file && !specTexts.has(file)) {
      const response = await fetch(`${req.assetsBase}arena/${file}`);
      if (!response.ok) throw new Error(`COCO’s measurements did not load (HTTP ${response.status})`);
      specTexts.set(file, await response.text());
    }
    post({ type: 'lesson_done', id: req.id, result: scenes!.run(req.kind, req.options, file ? specTexts.get(file)! : '{}') });
  } catch (error) {
    post({ type: 'lesson_done', id: req.id, error: error instanceof Error ? error.message : String(error) });
  }
}

function compare(req: Extract<ToWorker, { type: 'compare' }>) {
  if (!glue || !onBatchFn) throw new Error('compare before boot');
  const args: unknown[] = [req.a, req.b, req.x, req.y, onBatchFn, 2048];
  if (req.inflation || req.planners) args.push(req.inflation ? JSON.stringify(req.inflation) : null);
  if (req.planners) args.push(JSON.stringify(req.planners));
  const result = JSON.parse(glue.compare(...args));
  post({ type: 'compare_done', result });
}

/** The latest comparison asked for: a drive before it is not finished any more. */
let wantedLoop = 0;
async function compareLoop({ id = 0, ...req }: Extract<ToWorker, { type: 'compare_loop' }>) {
  if (!glue) throw new Error('Compare before boot');
  await loadPack('compare');
  if (id !== wantedLoop) return;
  glue.loop_compare_begin(JSON.stringify(req));
  let frames: import('./protocol').LoopFrame[][] = [];
  for (let tick = 0; tick < req.steps; tick++) {
    const row = JSON.parse(glue.loop_compare_advance()) as import('./protocol').LoopFrame[];
    frames.push(row);
    // a controller that has arrived or given up only stands there; the filters go on until the time is up
    const done = tick + 1 === req.steps || (req.family === 'control' && row.every((r) => r.status !== 'window_incomplete'));
    if (frames.length === 5 || done) {
      post({ type: 'compare_loop_batch', id, frames, done }); frames = [];
      await new Promise(resolve => setTimeout(resolve, 0));
      if (done || id !== wantedLoop) return;
    }
  }
}

/**
 * G1.12: AUTO's search, run ahead while the worker is idle (arena_glue.game_prefetch):
 * slices of at most PREFETCH_MS, yielding between them; any queued step or query goes
 * first (a step waits at most one slice). The tick that AUTO's goal opens takes the
 * same search over, so the plan -- and every hash -- is what it would have been.
 */
const PREFETCH_MS = 4;
let gameMode = false;
let inFlight = 0;
let prefetching = false;
function idlePrefetch() {
  if (!gameMode || prefetching || !glue) return;
  prefetching = true;
  void (async () => {
    try {
      while (inFlight === 0 && glue && !glue.game_prefetch(PREFETCH_MS)) await yieldNow();
    } catch (e) {
      post({ type: 'error', stage: 'prefetch', message: e instanceof Error ? e.message : String(e) });
    } finally { prefetching = false; }
  })();
}

let queue: Promise<void> = Promise.resolve();
self.onmessage = (ev: MessageEvent<ToWorker>) => {
  const req = ev.data;
  // not queued behind a step: the step in flight picks these up between slices
  if (req.type === 'amend') { amends.push(...req.inputs); return; }
  if (req.type === 'compare_loop' || req.type === 'compare' || req.type === 'experiment') wantedLoop = req.type === 'compare_loop' ? req.id ?? 0 : -1;
  // a pack loads beside the steps (its fetch overlaps them); the model never waits for it
  if (req.type === 'load_pack') {
    void queue.then(() => loadPack(req.pack))
      .then((ms) => { post({ type: 'pack_ready', pack: req.pack, ms }); mark(`pack_${req.pack}_ready`); })
      .catch((e) => post({ type: 'error', stage: 'load_pack', message: e instanceof Error ? e.message : String(e) }));
    return;
  }
  const prepared = req.type === 'boot' ? prepareBoot(req) : undefined;
  void prepared?.catch(() => {}); // Report the failure when the queued boot runs.
  inFlight++;
  queue = queue.then(async () => {
    try {
      if (req.type === 'boot' || req.type === 'warm') await boot(req, prepared);
      else if (req.type === 'compare') compare(req);
      else if (req.type === 'costmap_view') { if (!glue) throw new Error('Costmap before boot'); glue.costmap_view(!!req.delta); }
      else if (req.type === 'compare_loop') await compareLoop(req);
      else if (req.type === 'play') await play(req);
      else if (req.type === 'game') gameQuery(req);
      else if (req.type === 'experiment') await experiment(req);
      else if (req.type === 'lesson') await runScene(req);
      else await step(req);
    } catch (e) {
      if (req.type === 'warm') {
        // Optional background preparation may fail (for example offline).
        // A subsequent real boot retries normally and reports its own error.
        try { (glue as unknown as { destroy?: () => void } | null)?.destroy?.(); } catch { /* no live model exists during warming */ }
        glue = null; booted = null; mark('model_warm_failed');
      } else post({ type: 'error', stage: req.type, message: e instanceof Error ? e.message : String(e) });
    } finally {
      inFlight--;
      if (inFlight === 0) idlePrefetch();
    }
  });
};
