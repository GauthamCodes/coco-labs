// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * The comparison's state and its worker (G1.6, R1.7; V9 moved it out of the page unchanged). Every pane has the same map,
 * start, goal and seed. With the robot's own start it is one planning or one bounded drive for each method; with any other
 * start it replays runs of an experiment (coco_lab.experiments), so that its numbers are the ones in the results table.
 */
import { useEffect, useRef, useState } from 'react';
import { ArenaClient } from '../arena/client';
import { pyReason } from '../arena/py_error';
import { BROKEN_LINK } from '../design/Lost';
import { clearAt } from '../game/activities';
import type { CompareInflation, CompareResult, LoopFrame, ReplayFrame, World } from '../arena/protocol';
import { PlanStore } from '../arena/render/planStore';
import type { RunRecord } from '../workbench/pool';
import { META, worldId as worldOfSpec, type ExperimentSpec } from '../workbench/spec';
import { asCompareSide, C_FAMILY, type TableAlgorithm, type TablePlan, fragmentSpec, lockstep, runsLike, runsOf, scenarioSpec, tableAlgorithms, WORLD_PARAM, worldIdOf, X_FAMILY, type CompareFamily, type Source } from './experiment_mode';
import type { Costs } from './pane';

export const METHODS: Record<CompareFamily, readonly string[]> = { global: ['astar', 'dijkstra', 'greedy', 'weighted_astar', 'bfs', 'dstar_lite'], control: ['dwa', 'rpp', 'mppi'], localise: ['mcl', 'mcl_augmented', 'ekf'] };
/** What the panes begin with, two or four of them. */
const FIRST: Record<CompareFamily, readonly string[]> = { global: ['astar', 'dijkstra', 'greedy', 'weighted_astar'], control: ['dwa', 'rpp', 'mppi'], localise: ['mcl', 'ekf', 'mcl_augmented'] };   // COCO stands still where it is put down, and random guesses only help one that moves
/** Another kind of question, with as many methods as before: two, or all there are (three or four). One, from an old link, becomes two. */
export const methodsFor = (family: CompareFamily, before: number) => FIRST[family].slice(0, before > 2 ? FIRST[family].length : 2);
/** At least two (the model compares two or four): a lone method, from a one-method row of the results table, gets the first other of methodsFor (v8.0.1). */
export const fitNames = (family: CompareFamily, names: string[]) => (names.length >= 2 ? names : [...names, ...methodsFor(family, 2).filter((m) => !names.includes(m))].slice(0, 2));
/** "How many": two, or as many as FIRST has, the first two kept. */
export const countNames = (family: CompareFamily, names: string[], n: number) => {
  const kept = fitNames(family, names).slice(0, 2);
  return n > 2 ? [...kept, ...FIRST[family].filter((m) => !kept.includes(m))].slice(0, FIRST[family].length) : kept;
};
/** Pane `k` takes another method. */
export const methodNames = (family: CompareFamily, names: string[], k: number, value: string) => fitNames(family, names.map((n, i) => (i === k ? value : n)));
/** The goal they begin with, and for how long they drive. On the way to the controllers’ goal DWA gets stuck beside a wall, and Regulated Pure Pursuit arrives within the 20 seconds; the filters get 6, which are slow to work out. */
const GOAL: Record<CompareFamily, [number, number]> = { global: [2.5, 2], control: [2, -3], localise: [2.5, 2] }, STEPS = { global: 60, control: 200, localise: 60 } as const;
/** The model drives two or four at a time (coco_lab.compare_loop): of three, the first drives twice, and the fourth is not shown. */
const evenly = (names: string[]) => (names.length === 3 ? [...names, names[0]] : names);
export const KEYS = ['A', 'B', 'C', 'D'] as const;

/** G1.6: `?world=depot` compares on the COCO Depot (World Spec v3); R1.7: every shipped world (v1, v2, depot, depot_colours); `&goal=x,y` (map frame) sets the goal. */
const urlWorld = () => WORLD_PARAM[new URLSearchParams(location.search).get('world') ?? ''] ?? undefined;
/** R1.7: a run opened from the results table: its spec in the fragment, its index and failing tick in the query. `'broken'`: the
 * address carries a run (`#xexp=` or `xrun=`) that cannot be read, which the page says before it opens its own comparison (v8.0.1). */
export const urlRun = (search = location.search, hash = location.hash): { spec: ExperimentSpec; index: number; tick: number | null } | 'broken' | null => {
  const q = new URLSearchParams(search), h = new URLSearchParams(hash.replace(/^#/, ''));
  const x = h.get('xexp'), r = q.get('xrun'), t = q.get('t');
  if (x === null && r === null) return null;
  const i = r !== null && /^\d+$/.test(r) ? Number(r) : NaN;
  if (!x || !Number.isSafeInteger(i)) return 'broken';
  try { return { spec: fragmentSpec(x), index: i, tick: t !== null && Number.isInteger(Number(t)) ? Number(t) : null }; } catch { return 'broken'; }
};
const urlGoal = (): [number, number] | null => {
  const g = (new URLSearchParams(location.search).get('goal') ?? '').split(',').map(Number);
  return g.length === 2 && g.every(Number.isFinite) && Math.abs(g[0]) < 1e4 && Math.abs(g[1]) < 1e4 ? [g[0], g[1]] : null;
};

export interface CompareData { world: World; occupancy: Uint8Array; stores: PlanStore[]; costs?: Costs; /** counts the changes of the costs */ costRevision: number }
export interface Route { id: string; start: readonly number[]; goal: readonly number[] }
const fresh = (world: World, occupancy: Uint8Array, count: number): CompareData => ({ world, occupancy, stores: Array.from({ length: count }, () => new PlanStore(world.width, world.height)), costRevision: 0 });

export function useCompare() {
  const [data, setData] = useState<CompareData>();
  const state = useRef<CompareData | undefined>(undefined), client = useRef<ArenaClient | undefined>(undefined);
  const [family, setFamily] = useState<CompareFamily>('global'), [steps, setSteps] = useState<number>(STEPS.global);
  /** the drive that is wanted now, and whether the panes show its newest step */
  const loop = useRef(0), following = useRef(true);
  const history = useRef<LoopFrame[][]>([]), replayFrames = useRef<ReplayFrame[][]>([]);
  const [loopCount, setLoopCount] = useState(0);
  const [names, setNames] = useState<string[]>(['astar', 'dijkstra']);
  const [params, setParams] = useState<CompareInflation>({ inflation_radius: .5, cost_scaling_factor: 10, robot_radius: .25 });
  const [chosen, setChosen] = useState<[number, number] | null>(urlGoal), goal = chosen ?? GOAL[family];
  const [result, setResult] = useState<CompareResult>(), [busy, setBusy] = useState(true), [error, setError] = useState('');
  const [nowhere, setNowhere] = useState(false);   // asked to put COCO down where its body has no room
  const cursorRef = useRef(0), [cursor, setCursor] = useState(0), [playing, setPlaying] = useState(false);
  const worldId = worldIdOf(urlWorld()), asked = useRef(urlRun()), broken = asked.current === 'broken', opened = useRef(broken ? null : asked.current as Exclude<ReturnType<typeof urlRun>, 'broken'>);
  const [source, setSource] = useState<Source>({ kind: 'live' }), [route, setRoute] = useState<Route | null>(null);
  /** v8.0.1: the set-ups of a run opened from the results table, pane by pane, while it is shown (its own ids and settings, not the sliders') */
  const [table, setTable] = useState<TableAlgorithm[] | null>(null);
  const suites = META.suites.filter((s) => s.world === worldId && s.families.includes(X_FAMILY[family]));

  const config = useRef({ names, params, goal, family }); config.current = { names, params, goal, family };
  const begin = (count: number) => {
    const old = state.current!, next = fresh(old.world, old.occupancy, count);
    state.current = next; setData(next); setResult(undefined); setBusy(true); setError(''); setPlaying(false); setCursor(0); history.current = []; setLoopCount(0); loop.current++; following.current = true;
  };
  const run = (nextNames = names, nextParams = params, nextGoal = goal, nextFamily = family, nextSteps = steps) => {
    const c = client.current; if (!state.current || !c) return; setTable(null); setRoute(null);
    begin(nextNames.length);
    // the client refuses some requests at once (not two or four planners): that ends the wait, and says why (v8.0.1)
    try {
      if (nextFamily === 'global') c.compareMany(nextNames, nextGoal[0], nextGoal[1], nextParams);
      else c.compareLoop({ family: nextFamily, names: evenly(nextNames), goal: nextGoal, inflation: nextParams, steps: nextSteps, hash_version: 3, id: loop.current });
    } catch (e) { setError((e as Error).message); setBusy(false); }
  };
  /** The loops' cursor: the panes draw `history` up to it. */
  const seekLoop = (value: number) => { if (state.current) { setCursor(value); setData({ ...state.current }); } };
  /** R1.7: replay experiment runs in the panes (the results table's own runs: identical numbers). */
  const replay = (spec: ExperimentSpec, indices: number[], nextFamily = family, tick: number | null = null) => {
    const c = client.current; if (!state.current || !c) return;
    begin(indices.length);
    replayFrames.current = indices.map(() => []);
    const text = JSON.stringify(spec);
    void c.experiment<{ scenarios: Route[] }>('plan', text, worldId)
      .then((plan) => { setRoute(plan.scenarios[indices[0] % plan.scenarios.length]); return c.experiment<RunRecord[]>('replay', text, worldId, indices); })
      .then((records) => {
        const d = state.current; if (!d) return;
        setResult(Object.fromEntries(records.map((r, k) => [KEYS[k], asCompareSide(r, d.world.resolution)])) as unknown as CompareResult);
        if (nextFamily === 'global') {
          d.stores.forEach((s) => s.seek(s.received));
          setCursor(Math.max(...d.stores.map((s) => s.received))); setData({ ...d });
        } else {
          history.current = lockstep(replayFrames.current, records); setLoopCount(history.current.length);
          seekLoop(tick !== null ? Math.min(tick + 1, history.current.length) : history.current.length);
        }
        setBusy(false);
      })
      .catch((e: Error) => { setError(pyReason(e.message)); setBusy(false); });
  };
  /** COCO can be put down only where its body has room; the model refuses anything else. */
  const fits = ([x, y]: [number, number]) => !state.current || clearAt(state.current.world, state.current.occupancy, x, y, .15);
  const goalOf = (f: CompareFamily) => (chosen && (f !== 'localise' || fits(chosen)) ? chosen : GOAL[f]);
  const runSource = (src: Source, nextNames = names, nextParams = params, nextFamily = family) => {
    setSource(src); setTable(null);
    if (src.kind === 'live') { setRoute(null); const nm = fitNames(nextFamily, nextNames); setNames(nm); run(nm, nextParams, goalOf(nextFamily), nextFamily); return; }
    const n = src.kind === 'suite' ? META.suites.find((s) => s.id === src.id)?.n ?? 1 : 1;
    const { spec, indices } = scenarioSpec(nextFamily, worldId, nextNames, nextParams, src, n);
    replay(spec, indices, nextFamily);
  };
  const again = (nextNames: string[], nextParams = params, nextFamily = family) => (source.kind === 'live' ? run(nextNames, nextParams, goalOf(nextFamily), nextFamily) : runSource(source, nextNames, nextParams, nextFamily));

  useEffect(() => {
    const c = new ArenaClient({
      onWorld(world, occupancy) {
        state.current = fresh(world, occupancy, config.current.names.length); setData(state.current);
        const x = opened.current;
        if (!x) { if (broken) setError(BROKEN_LINK); const cfg = config.current; c.compareMany(cfg.names, ...cfg.goal, cfg.params); return; }
        // R1.7: a run from the results table, with the runs that share its route beside it
        const fam = C_FAMILY[x.spec.family];
        if (!fam) { setError('This run cannot be shown here: only searches, controllers and ways to know the place can.'); setBusy(false); return; }
        const lost = () => { setError(BROKEN_LINK); setBusy(false); };
        if (worldOfSpec(x.spec) !== worldId) { lost(); return; }   // the address names another world than the experiment in it
        void c.experiment<TablePlan>('plan', JSON.stringify(x.spec), worldIdOf(urlWorld())).then((plan) => {
          if (x.index >= runsOf(plan)) { lost(); return; }   // no such run
          const indices = runsLike(x.index, plan.spec.algorithms.length, plan.scenarios.length);
          const algos = tableAlgorithms(plan, indices), nm = algos.map((a) => a.name);
          setFamily(fam); setNames(nm); config.current = { ...config.current, names: nm, family: fam };
          setTable(algos);
          replay(x.spec, indices, fam, x.tick);
        }).catch((e: Error) => { setError(pyReason(e.message)); setBusy(false); });
      },
      onFamily(message) {
        const d = state.current, columns = message.columns;
        if (!d || message.channel !== 'coco.costmap.layers.cells.v1' || !columns) return;
        d.costRevision += 1;
        d.costs ??= Object.fromEntries((['static', 'inflation', 'obstacle', 'combined'] as const).map((k) => [k, new Uint8Array(d.world.width * d.world.height)])) as unknown as Costs;
        for (let k = 0; k < columns.row.length; k++) {
          const i = Number(columns.row[k]) * d.world.width + Number(columns.col[k]);
          for (const key of ['static', 'inflation', 'obstacle', 'combined'] as const) d.costs[key][i] = Number(columns[key + '_cost'][k]);
        }
      },
      onLoopCompareBatch(frames, done, id) {
        if (id !== loop.current) return;
        history.current.push(...frames.map((f) => f.slice(0, config.current.names.length))); setLoopCount(history.current.length); if (following.current) seekLoop(history.current.length);
        if (!done) return;
        setBusy(false);
        const last = history.current.at(-1)!;
        setResult(Object.fromEntries(last.map((frame, i) => [KEYS[i], { planner: config.current.names[i], status: frame.status, resolution: state.current!.world.resolution, summary: frame.summary }])) as unknown as CompareResult);
      },
      onCompareBatch(meta, columns) {
        const store = state.current?.stores[KEYS.indexOf(meta.compare!)]; if (!store) return;
        if (store.searchId !== meta.search_id) store.begin(meta.search_id, meta.planner);
        store.append(columns, meta.final);
      },
      onCompareDone(done) {
        const d = state.current; if (!d) return;
        d.stores.forEach((s) => s.seek(s.received));
        setCursor(Math.max(...d.stores.map((s) => s.received))); setData({ ...d }); setResult(done); setBusy(false);
      },
      onExperimentFrames(side, frames) { replayFrames.current[KEYS.indexOf(side)] = frames; },
      onError(_stage, message) { setError(pyReason(message)); setBusy(false); },
    }, { seed: 1, hashVersion: 3, spec: urlWorld() });
    client.current = c; return () => { c.close(); client.current = undefined; };
  }, []);

  cursorRef.current = cursor;
  const end = family === 'global' ? Math.max(0, ...(data?.stores.map((s) => s.received) ?? [])) : loopCount;
  const show = (value: number) => { if (family !== 'global') { seekLoop(value); return; } state.current?.stores.forEach((s) => s.seek(Math.min(value, s.received))); setCursor(value); };
  useEffect(() => {
    if (!playing || !end) return;
    const timer = setInterval(() => {
      const next = Math.min(end, cursorRef.current + Math.max(1, Math.ceil(end / 200)));
      cursorRef.current = next; show(next);
      if (next === end) setPlaying(false);
    }, 50); return () => clearInterval(timer);
  }, [playing, end, family]);

  return {
    data, family, names, params, goal, steps, nowhere, source, setSource, route, suites, table, result, busy, error, cursor, end, playing, loopCount, worldId, opened: opened.current,
    history: history.current, runSource,
    /** the controls wait for a search or a replay; a drive that is under way can be changed at any time */
    locked: busy && (family === 'global' || source.kind !== 'live' || !data),
    play: () => { following.current = false; if (cursor === end) show(0); setPlaying(!playing); },
    seek: (value: number) => { following.current = value === end; setPlaying(false); show(value); },
    chooseFamily: (next: CompareFamily) => {
      setNowhere(false); if (next === 'localise' && chosen && !fits(chosen)) setChosen(null);
      const values = methodsFor(next, names.length), kept = source.kind !== 'suite' || META.suites.find((s) => s.id === source.id)?.families.includes(X_FAMILY[next]);
      setFamily(next); setNames(values); setSteps(STEPS[next]);
      if (source.kind === 'live' || !kept) { setSource({ kind: 'live' }); setRoute(null); run(values, params, goalOf(next), next, STEPS[next]); } else runSource(source, values, params, next);
    },
    chooseCount: (n: number) => { const next = countNames(family, names, n); setNames(next); again(next); },
    chooseMethod: (k: number, value: string) => { const next = methodNames(family, names, k, value); setNames(next); again(next); },
    chooseParam: (key: keyof CompareInflation, value: number) => {
      const next = { ...params, [key]: value };
      next.inflation_radius = Math.max(next.inflation_radius, next.robot_radius);
      const nm = fitNames(family, names); setNames(nm); setParams(next); again(nm, next);
    },
    chooseSteps: (n: number) => { const nm = fitNames(family, names); setNames(nm); setSteps(n); run(nm, params, goal, family, n); },
    chooseGoal: (xy: [number, number]) => {
      if ((busy && family === 'global') || source.kind !== 'live') return;
      const no = family === 'localise' && !fits(xy); setNowhere(no); if (no) return;
      const nm = fitNames(family, names); setNames(nm); setChosen(xy); run(nm, params, xy);
    },
  };
}
export type CompareModel = ReturnType<typeof useCompare>;
