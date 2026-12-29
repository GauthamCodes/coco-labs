// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * R1: experiment specs on the page side. coco_lab.experiments is the authority (a spec
 * is validated and filled by `plan` in a worker); this file only knows the shape, the
 * defaults the form starts from and the tables in meta.json (tools/r1/build_meta.py).
 */
import meta from './meta.json';

export type Family = 'planning' | 'control' | 'localisation' | 'fulltask' | 'multirobot';
export interface ParamDef { type: 'float' | 'int' | 'str' | 'list'; default: number | string | number[]; min: number | null; max: number | null; choices: (number | string)[] | null; doc: string }
export interface MetricDef { id: string; label: string; unit: string; better: 'lower' | 'higher'; test: boolean; timing: boolean }
export interface WorldDef { id: string; title: string; spec_version: string; resolution: number; origin: [number, number]; width: number; height: number; regions: Record<string, [number, number, number, number]>; sha256: string }
export interface SuiteDef { id: string; version: number; title: string; world: string; families: Family[]; n: number | null; tests: string }
export interface AlgorithmSpec { name: string; id?: string; label?: string; params?: Record<string, number | string | number[]> }
export type Scenarios =
  | { kind: 'sampled'; n: number; seed?: number; min_separation_m?: number; min_clearance_m?: number; zones?: string[] | null; stratify?: 'none' | 'zone'; require_reachable?: boolean }
  | { kind: 'suite'; id: string; version?: number }
  | { kind: 'pairs'; pairs: { id?: string; start: number[]; goal: number[] }[]; seed?: number }
  | { kind: 'rounds'; game: 'fetch_rush' | 'fetch_colour'; rounds?: { seed: number; mode: string }[]; colours?: string[] }
  | { kind: 'inline'; scenarios: Record<string, unknown>[] };
/** R6.B1: the Arena's fidelity knobs (coco_lab.experiments.fidelity_config). Every one off unless set. */
export interface Fidelity {
  lidar_dropout?: number; range_sigma?: number; odom_preset?: string; cmd_latency?: number;
  linear_accel?: number; angular_accel?: number;
}
export interface ExperimentSpec {
  schema: 'coco.experiment.v1'; title?: string; world?: string; family: Family; seed?: number;
  model?: { hash_version: number; experiment: number };
  algorithms: AlgorithmSpec[]; scenarios: Scenarios;
  sweep?: { params: { name: string; values: (number | string)[] }[] };
  limits?: { max_ticks: number }; options?: { kidnap_at_s?: number | null }; metrics?: string[];
  /** R6.B1: fidelity knobs (control, localisation); absent = all off */
  fidelity?: Fidelity;
  notes?: string; world_sha256?: string;
}

export const META = meta as unknown as {
  schema: string; model: { hash_version: number; experiment: number }; families: Family[];
  algorithms: Record<Family, string[]>; labels: Record<string, string>;
  params: Record<Family, Record<string, ParamDef>>; metrics: Record<Family, MetricDef[]>;
  statuses: Record<Family, string[]>; limits: Record<string, number>; worlds: WorldDef[]; suites: SuiteDef[]; suitesV1: SuiteDef[];
  fulltask: { fetch_rush: { world: string; seeds: number[]; modes: string[]; rules: number }; fetch_colour: { world: string; colours: string[]; rules: number } };
};

/** The three metrics each family's summaries lead with (Benchmarks; the Learn Observe step, QA 2026-12-11). */
export const KEY_METRICS: Record<Family, string[]> = {
  planning: ['expansions', 'path_length_m', 'path_cost'], control: ['time_s', 'path_length_m', 'contacts'],
  localisation: ['final_err_xy_m', 'mean_err_xy_m', 'time_s'], fulltask: ['time_to_complete_s', 'path_efficiency', 'contacts'],
  multirobot: ['makespan_s', 'soc_steps', 'deadlocked_robots'],
};

export const FAMILY_LABEL: Record<Family, string> = {
  planning: 'finding a route (planning)', control: 'following a route (control)', localisation: 'knowing where COCO is (localisation)',
  fulltask: 'the whole job (fetch and deliver)', multirobot: 'several robots at once (fleet)',
};

/** What a run's success means, per family (shown beside every success rate). */
export const SUCCESS_MEANS: Record<Family, string> = {
  planning: 'it finds a path',
  control: 'COCO arrives within 0.25 m and 0.25 rad of the goal',
  localisation: 'COCO arrives and knows where it is to within 0.5 m and 0.3 rad',
  fulltask: 'every order is delivered before the time is up',
  multirobot: 'every robot reaches its goal, with no deadlock and nobody stuck',
};

/** What the two measures of a drive that speak of walls really count (docs/v8.0.1/checks/walls.py): said wherever they stand. */
export const STOPS = 'A wall stops COCO in this model only when COCO’s middle is 11 cm away from it, so its body can be in the wall before that is counted. The least room is measured to the middle of the nearest blocked square: the true room can be up to 10 cm less.';

/** The measures whose own names only a planner's author would know. */
const PLAIN: Record<string, string> = {
  contacts: 'Times something stopped it',
  expansions: 'Squares checked (expansions)', min_clearance_m: 'Least room beside COCO’s body', makespan_s: 'Time until the last one arrives',
  makespan_steps: 'Steps until the last one arrives, as planned', soc_steps: 'Steps of all plans together',
};
/** A measure's name for a reader, and its unit when it has one ("count" and "ratio" are not units). */
export const measure = (m: MetricDef) => PLAIN[m.id] ?? m.label;
export const unitOf = (m: MetricDef) => (['', '-', 'count', 'ratio', 'cost'].includes(m.unit) ? '' : ` (${m.unit})`);

/** Three try places by chance and one drives like a car that cannot reverse: each can miss a way that is there (docs/v8.0.1/data/planners.txt). */
const CAN_MISS = ['rrt', 'rrt_star', 'prm', 'hybrid_astar'];
export const canMiss = (name: string) => CAN_MISS.includes(name);

export const label = (name: string) => META.labels[name] ?? name;
export const worldOf = (id: string | undefined) => META.worlds.find((w) => w.id === id);

/** Whether a parameter does anything for an algorithm (the model's rule, coco_lab.experiments._applies). */
export function applies(family: Family, algo: string, key: string): boolean {
  if (family === 'planning') return key !== 'heuristic_weight' || algo === 'weighted_astar';
  if (family === 'control') { const head = key.split('.')[0]; return head === 'planner' || head === 'window' || head === algo; }
  if (family === 'localisation') return key.startsWith(algo.startsWith('mcl') ? 'mcl.' : 'ekf.');
  return false;
}

/** The parameters the form shows first for a family (the rest are under "all parameters"). */
export const COMMON_PARAMS: Record<Family, string[]> = {
  planning: ['inflation_radius', 'cost_scaling_factor', 'robot_radius', 'heuristic_weight'],
  control: ['planner', 'window.inflation_radius', 'window.cost_scaling_factor', 'window.robot_radius',
    'dwa.v_max', 'dwa.sim_time', 'rpp.lookahead_dist', 'rpp.desired_linear_vel', 'mppi.batch_size', 'mppi.temperature'],
  localisation: ['mcl.particles', 'mcl.beams', 'mcl.sigma_hit', 'mcl.init', 'ekf.beams', 'ekf.sigma_hit', 'ekf.init'],
  fulltask: [],
  multirobot: [],
};

/** What a comparison of methods measures first, in words: a set of routes takes its title from it. */
export const MEASURED: Record<Family, string> = {
  planning: 'squares each method checks', control: 'time each method takes', localisation: 'how far off each method is',
  fulltask: 'time each method takes', multirobot: 'time until the last one arrives',
};

/** A small, fast starting experiment for each family (the form opens on one). Its title says what is measured. */
export function defaultSpec(family: Family = 'planning'): ExperimentSpec {
  const base = { schema: 'coco.experiment.v1' as const, seed: 1 };
  if (family === 'planning') return { ...base, title: 'How many squares do A* and Dijkstra check?', world: 'coco_depot_v1', family,
    algorithms: [{ name: 'astar' }, { name: 'dijkstra' }], scenarios: { kind: 'sampled', n: 20, seed: 1, min_separation_m: 5 } };
  if (family === 'control') return { ...base, title: 'How long do drives with DWA and with Regulated Pure Pursuit last?', world: 'coco_arena_v1', family,
    algorithms: [{ name: 'dwa' }, { name: 'rpp' }], scenarios: { kind: 'sampled', n: 10, seed: 1, min_separation_m: 3 }, limits: { max_ticks: 1500 } };
  if (family === 'localisation') return { ...base, title: 'How far off are a particle filter and a Kalman filter?', world: 'coco_arena_v1', family,
    algorithms: [{ name: 'mcl', params: { 'mcl.particles': 60, 'mcl.beams': 12 } }, { name: 'ekf', params: { 'ekf.beams': 12 } }],
    scenarios: { kind: 'sampled', n: 6, seed: 1, min_separation_m: 3 }, limits: { max_ticks: 1200 } };
  if (family === 'multirobot') return { ...base, title: 'How long until the last robot arrives, planned alone or together?', world: 'coco_depot_v1', family,
    algorithms: [{ name: 'independent' }, { name: 'prioritised' }, { name: 'cbs' }], scenarios: { kind: 'sampled', n: 3, seed: 1 }, limits: { max_ticks: 6000 } };
  return { ...base, title: 'How long does fetching a coloured rod take, with two planners?', family, algorithms: [{ name: 'astar' }, { name: 'greedy' }],
    scenarios: { kind: 'rounds', game: 'fetch_colour', colours: ['red', 'green', 'blue', 'yellow'] } };
}

export type PlanningPreset = 'quick' | 'thorough';

export function planningPreset(size: PlanningPreset): ExperimentSpec {
  const spec = defaultSpec('planning');
  return { ...spec, scenarios: { kind: 'sampled', n: size === 'quick' ? 10 : 50,
    seed: spec.seed, min_separation_m: 5 } };
}

/** The world id a spec runs on (a full task's is its game's). */
export function worldId(spec: ExperimentSpec): string {
  if (spec.family === 'fulltask') {
    const g = spec.scenarios.kind === 'rounds' ? spec.scenarios.game : 'fetch_colour';
    return META.fulltask[g].world;
  }
  const sc = spec.scenarios;
  if (sc.kind === 'suite') return (sc.version === 1 ? META.suitesV1 : META.suites).find(s => s.id === sc.id)?.world ?? spec.world ?? '';
  return spec.world ?? '';
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const place = (v: unknown) => Array.isArray(v) && v.length >= 2;

/**
 * What is wrong with the shape of an experiment that somebody typed as text, or that came in a link; '' when the form can show it. What its values
 * may be is the planner's to say. (v8.0.1: only the first line was looked at, and "scenaros" for "scenarios" took the whole page away, with the text.)
 */
export function misshapen(x: unknown): string {
  if (!isObject(x) || x.schema !== 'coco.experiment.v1') return 'The text needs "schema": "coco.experiment.v1".';
  const families = Object.keys(FAMILY_LABEL);
  if (!families.includes(String(x.family))) return `"family" has to be one of ${families.join(', ')}.`;
  if (x.world !== undefined && typeof x.world !== 'string') return '"world" has to be the name of a world.';
  if (!Array.isArray(x.algorithms) || !x.algorithms.length || !x.algorithms.every((a) => isObject(a) && typeof a.name === 'string' && (a.params === undefined || isObject(a.params)))) return '"algorithms" has to be a list with at least one method, each with its "name".';
  const sc = x.scenarios;
  if (!isObject(sc)) return 'The text needs "scenarios": which routes or rounds COCO drives.';
  const kinds: Record<string, [boolean, string]> = {
    sampled: [typeof sc.n === 'number', 'of the kind sampled need "n", a number'],
    pairs: [Array.isArray(sc.pairs) && sc.pairs.every((p) => isObject(p) && place(p.start) && place(p.goal)), 'of the kind pairs need "pairs", a list of routes with a "start" and a "goal"'],
    suite: [typeof sc.id === 'string', 'of the kind suite need the "id" of a set'],
    inline: [Array.isArray(sc.scenarios), 'of the kind inline need "scenarios", a list'],
    rounds: [String(sc.game) in META.fulltask && [sc.rounds, sc.colours].every((l) => l === undefined || Array.isArray(l)), `of the kind rounds need a "game": ${Object.keys(META.fulltask).join(' or ')}`],
  }, [fits, needs] = kinds[String(sc.kind)] ?? [false, `need a "kind": ${Object.keys(kinds).join(', ')}`];
  if (!fits) return `"scenarios" ${needs}.`;
  const sweep = x.sweep ?? {}, varied = isObject(sweep) ? sweep.params ?? [] : null;
  if (!Array.isArray(varied) || !varied.every((q) => isObject(q) && typeof q.name === 'string' && Array.isArray(q.values))) return '"sweep" needs "params", a list of settings, each with its "name" and a list of "values".';
  const other = ['limits', 'options', 'fidelity'].find((k) => x[k] !== undefined && x[k] !== null && !isObject(x[k]));
  if (other) return `"${other}" has to be in curly brackets.`;
  if (x.metrics !== undefined && !Array.isArray(x.metrics)) return '"metrics" has to be a list.';
  return x.seed !== undefined && typeof x.seed !== 'number' ? '"seed" has to be a number.' : '';
}

/** What the form calls the numbers under "Make the robot less perfect" (Fidelity.tsx). */
export const KNOB_NAMES = { lidar_dropout: 'Laser beams that get lost', range_sigma: 'Noise on each laser reading', cmd_latency: 'Wheels answer late by', linear_accel: 'Speeds up by at most', angular_accel: 'Turns faster by at most' } as const;

/** The first field without a number, in a sentence; '' when there is none. The planner cannot say it: a number that is none does not travel to it (v8.0.1). */
export function empty(spec: ExperimentSpec): string {
  const none = (v: unknown): boolean => (Array.isArray(v) ? v.some(none) : typeof v === 'number' && !Number.isFinite(v)), sc = spec.scenarios.kind === 'sampled' ? spec.scenarios : undefined;
  const must: [string, unknown][] = [['How many', sc?.n], ['At least this long', sc?.min_separation_m], ['Free space around each end', sc?.min_clearance_m], ['Random seed for the routes', sc?.seed],
    ['Random seed', spec.seed], ['Stop a run after', spec.limits?.max_ticks]];
  const may: [string, unknown][] = [['Move COCO without telling it', spec.options?.kidnap_at_s], ...(Object.keys(KNOB_NAMES) as (keyof typeof KNOB_NAMES)[]).map((k): [string, unknown] => [KNOB_NAMES[k], spec.fidelity?.[k]]), ...spec.algorithms.flatMap((a) => Object.entries(a.params ?? {}))];
  const field = must.find(([, v]) => none(v)), other = may.find(([, v]) => none(v));
  // what was typed and cannot be read is said, never left out (v8.0.1: "5, 1o, 20" ran with two values, and a line with a slip in it was no route)
  const value = spec.sweep?.params?.find((q) => none(q.values)), route = spec.scenarios.kind === 'pairs' ? spec.scenarios.pairs.findIndex((q) => none([...q.start, ...q.goal])) : -1;
  return field ? `“${field[0]}” needs a number.` : route >= 0 ? `Route ${route + 1} needs four or five numbers, with commas between them.` : value ? `One of the values of ${value.name} is not a number.`
    : other ? `“${other[0]}” needs a number, or nothing.` : '';
}

/** How many runs a spec makes, from its own fields (before the worker has planned it). */
export function runCount(spec: ExperimentSpec): number {
  const sc = spec.scenarios;
  let n = 0;
  if (sc.kind === 'sampled') n = sc.n;
  else if (sc.kind === 'pairs') n = sc.pairs.length;
  else if (sc.kind === 'suite') n = (sc.version === 1 ? META.suitesV1 : META.suites).find(s => s.id === sc.id)?.n ?? 0;
  else if (sc.kind === 'inline') n = sc.scenarios.length;
  else n = sc.game === 'fetch_rush' ? (sc.rounds?.length ?? 12) : (sc.colours?.length ?? 4);
  const points = (spec.sweep?.params ?? []).reduce((acc, p) => acc * Math.max(1, p.values.length), 1);
  return n * spec.algorithms.length * points;
}

/**
 * A rough cost per run (model-seconds of work) from measured native timings
 * (docs/v2/r1/data/r12/): a planning run is cheap, a localisation run with MCL is not.
 * Used only to warn before a long experiment, never shown as a measurement.
 */
export function heavy(spec: ExperimentSpec, phone: boolean): { runs: number; warn: boolean; reason: string } {
  const runs = runCount(spec);
  const weight = { planning: 1, control: 20, localisation: 60, fulltask: 40, multirobot: 120 }[spec.family];
  const budget = phone ? 120 : 2400;
  const warn = runs * weight > budget;
  return { runs, warn, reason: warn ? `This many can take a long time${phone ? ' on a phone' : ''}. Try fewer routes first.` : '' };
}
