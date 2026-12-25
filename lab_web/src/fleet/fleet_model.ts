// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * R6.B3: the Fleet view's pure helpers (MODEL only). Nothing here computes a result:
 * every number the view shows is coco_lab's (coco_lab.mapf + coco_lab.fleet, in the worker).
 */
import { FLEET } from '../design/brush';
import type { ExperimentSpec } from '../workbench/spec';

export const FLEET_SUITE = 'multi-depot-30';
export const FLEET_WORLD = 'coco_depot_v1';
export const FLEET_ALGORITHMS = ['independent', 'prioritised', 'cbs'] as const;
export type FleetAlgorithm = typeof FLEET_ALGORITHMS[number];
export const FLEET_LABEL: Record<FleetAlgorithm, string> = {
  independent: 'Each plans alone (A*)', prioritised: 'They plan in turn (prioritised)', cbs: 'They plan together (CBS)',
};
export const FLEET_SAYS: Record<FleetAlgorithm, string> = {
  independent: 'Every COCO takes its own shortest path and ignores the others.',
  prioritised: 'The first one plans, the next one plans around it, and so on.',
  cbs: 'When two plans clash, it tries letting each of the two give way, until it has the best plan for all of them.',
};
/** One colour per robot, and always its number beside it: no four colours are safe for every kind of colour blindness. */
export const ROBOT_COLOURS = FLEET;

export interface FleetMap { width: number; height: number; resolution: number; origin: [number, number]; occupancy: string; world_to_map: [number, number]; lidar_mount?: [number, number, number] }
export interface FleetRobot { name: string; x: number; y: number; theta: number; free: boolean; contact: boolean; done?: boolean; waiting?: boolean; route?: [number, number][] }
export interface FleetState { robots: FleetRobot[]; tick: number; t: number; contacts: number; deadlock: boolean; finished: boolean; frames: string[]; plan_status?: string }
export interface FleetReplay {
  record: { status: string; success: boolean; metrics: Record<string, number | null>; chain: string; error?: string };
  frames: [number, number, number][][]; frame_dt: number; routes: Record<string, [number, number][]>; tf: string[];
}

/** The suite experiment the Fleet view runs (the Workbench's own spec form: its runs are the table's). */
export function fleetSpec(algorithms: string[], scenarios: ExperimentSpec['scenarios'] = { kind: 'suite', id: FLEET_SUITE, version: 1 }): ExperimentSpec {
  return {
    schema: 'coco.experiment.v1', title: 'Fleet: planners compared', world: FLEET_WORLD, family: 'multirobot', seed: 1,
    algorithms: algorithms.map((name) => ({ name })), scenarios, limits: { max_ticks: 6000 },
  } as ExperimentSpec;
}

/** A run's index in a plan: sweep point, then algorithm, then scenario (coco_lab.experiments.plan's order). */
export function runIndex(algorithm: number, scenario: number, nScenarios: number, point = 0, nAlgorithms = 1): number {
  return (point * nAlgorithms + algorithm) * nScenarios + scenario;
}

/** The occupancy grid as rows of booleans (true = wall), top row first (coco_lab's lab map order). */
export function decodeOccupancy(m: FleetMap): Uint8Array {
  const bin = atob(m.occupancy);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  if (out.length !== m.width * m.height) throw new Error(`occupancy has ${out.length} cells, not ${m.width * m.height}`);
  return out;
}

/** Map frame (m) to canvas pixels, y up, fitted to the canvas with a margin. */
export function mapToCanvas(m: FleetMap, w: number, h: number) {
  const mw = m.width * m.resolution, mh = m.height * m.resolution;
  const s = Math.min(w / mw, h / mh);
  const ox = (w - mw * s) / 2, oy = (h - mh * s) / 2;
  return { scale: s, x: (x: number) => ox + (x - m.origin[0]) * s, y: (y: number) => h - oy - (y - m.origin[1]) * s };
}

/** A round of the set, as its three kinds are described in coco_lab/fleet.py sample_fleet. */
export interface Round { id: string; robots: { start: [number, number, number]; goal: [number, number] }[]; features?: { mode?: string } }
export const ROUND_KINDS: [string, string][] = [['aisle', 'Meeting in one aisle'], ['swap', 'Going to where another one starts'], ['random', 'Each on a route of its own']];

/** What a run's outcome means, in words (the record's status, never re-judged). */
export const OUTCOME: Record<string, string> = { succeeded: 'All arrived', deadlock: 'Stuck', stalled: 'Stuck', budget: 'No plan in time', no_solution: 'No plan' };
export function outcomeText(status: string, metrics: Record<string, number | null>): string {
  if (status === 'succeeded') return `All arrived, the last one after ${fmt(metrics.makespan_s)} s.`;
  if (status === 'deadlock') return `${metrics.deadlocked_robots} COCOs are stuck. Each waits for another, so nobody moves.`;
  if (status === 'stalled') return `${metrics.deadlocked_robots} COCOs are stuck. Nobody got any further for 60 seconds.`;
  if (status === 'budget') return 'The planner gave up: there were too many ways to try.';
  if (status === 'no_solution') return 'The planner found no plan.';
  return status;
}

export function fmt(v: number | null | undefined, digits = 1): string {
  return v === null || v === undefined ? '-' : Number.isInteger(v) ? String(v) : v.toFixed(digits);
}

/** Teleop from held keys (COCO's teleop limits: 0.5 m/s, 1.2 rad/s); arrows or WASD. */
export function teleopFromKeys(keys: Set<string>): { linear: number; angular: number } {
  const f = keys.has('ArrowUp') || keys.has('w'), b = keys.has('ArrowDown') || keys.has('s');
  const l = keys.has('ArrowLeft') || keys.has('a'), r = keys.has('ArrowRight') || keys.has('d');
  return { linear: (f ? 0.5 : 0) - (b ? 0.5 : 0), angular: (l ? 1.2 : 0) - (r ? 1.2 : 0) };
}
