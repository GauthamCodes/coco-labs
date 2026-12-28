// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * The lens registry (M2.2; README 5.2 "Lenses"): one lens per family of
 * computation -- Plan, Localise, Map, Move, Decide. A lens lays out and
 * aggregates what coco_lab emitted; it never computes the algorithm. Each
 * declares:
 *
 * - the channel families it reads;
 * - its layers, each with a ROLE (computation, uncertainty, truth, world)
 *   and a palette colour; the role decides how it may be drawn (uncertainty
 *   is always translucent, truth always an outline: VISUAL_SYSTEM.md);
 * - which layers each disclosure level shows: Watch shows AT MOST TWO
 *   computation layers, Explain adds hover values and captions at key
 *   events, Inspect shows everything plus the inspector, the event log and
 *   charts (test/lens_registry.test.ts holds every lens to these rules);
 * - the metrics its Inspect charts plot (coco.metrics.values.v1 names);
 * - the Python pack its computation lives in (lazy-loaded on first use).
 */

import type { Colour } from '../render/palette';

export type LensId = 'plan' | 'localise' | 'map' | 'move' | 'decide';
export type Level = 'watch' | 'explain' | 'inspect';
export type Role = 'computation' | 'uncertainty' | 'truth' | 'world';
/** A measured gap between the model and the Stack (docs/v2/FIDELITY_v1.md, M2.9). */
export type GapId = 'lidar' | 'odometry' | 'tracking';
export const GAP_IDS: readonly GapId[] = ['lidar', 'odometry', 'tracking'];

export const LEVELS: readonly Level[] = ['watch', 'explain', 'inspect'];

export interface LayerDef {
  id: string;
  label: string;
  role: Role;
  /** The palette key of its colour (the only place colours live), or what has the scale of colours. */
  colour: Colour;
  /** What blue and red mean there. Null: the costliest square of this search, which only the search knows. */
  scale?: readonly [from: string, to: string | null];
  /** The lowest level at which it is on by default. */
  from: Level;
  /** What it shows, for the legend and the Explain-level tooltip. */
  meaning: string;
  /** What it shows when COCO's model drives (live, its recordings, a shared run), where that differs (v8.0.1). */
  inModel?: string;
}

/** A layer's meaning: a Gazebo recording's (`stack`), or the model's. */
export function layerMeaning(l: LayerDef, stack: boolean): string {
  return stack ? l.meaning : l.inModel ?? l.meaning;
}

export interface Lens {
  id: LensId;
  title: string;
  /** The robot's question this lens answers (README 7: missions are organised by them). */
  question: string;
  families: string[];
  layers: LayerDef[];
  /** coco.metrics.values.v1 metric names its Inspect charts plot. */
  charts: string[];
  /** The Python pack (lab_web/tools/arena_packs.json) its model code is in. */
  pack: string;
  /** The lowest milestone checkpoint its live computation arrives in. */
  since: string;
  /** The model gaps its lessons depend on: each shows a "model gap" chip (M2.9). */
  gaps: GapId[];
}

export const LENSES: readonly Lens[] = [
  {
    id: 'plan', title: 'Finding a path', question: 'How does COCO find a path?', pack: 'core', since: 'M1', gaps: [],
    families: ['plan.search', 'plan.incremental', 'plan.path'],
    charts: ['expansions', 'path_cost'],
    layers: [
      { id: 'frontier', label: 'Next to check', role: 'computation', colour: 'frontier', from: 'explain', meaning: 'The edge of the search: the squares it can check next.' },
      { id: 'path', label: 'Its path', role: 'computation', colour: 'path', from: 'watch', meaning: 'The path the search found.' },
      { id: 'closed', label: 'Checked', role: 'computation', colour: 'closed', from: 'watch', scale: ['0', null], meaning: 'The squares the search has checked, and what it cost to get to each, in steps.' },
      { id: 'heatmap', label: 'In what order', role: 'computation', colour: 'closed', from: 'inspect', scale: ['first', 'last'], meaning: 'The same squares, by when they were checked.' },
    ],
  },
  {
    id: 'localise', title: 'Knowing where it is', question: 'How does COCO know where it is?', pack: 'localise', since: 'M2.3', gaps: ['lidar', 'odometry'],
    families: ['estimate', 'localise.particles', 'localise.ekf'],
    charts: ['err_xy.mcl', 'err_xy.ekf', 'err_xy.odometry', 'n_eff'],
    layers: [
      { id: 'particles', label: 'Its guesses', role: 'uncertainty', colour: 'particles', from: 'watch', scale: ['0', '1, the best'], meaning: 'Places where COCO could be. The larger and redder the dot, the better it fits.' },
      { id: 'estimate', label: 'What it settles on', role: 'computation', colour: 'estimate', from: 'watch', meaning: 'Where the filter puts COCO, and which way it faces.' },
      { id: 'covariance', label: 'How sure it is', role: 'uncertainty', colour: 'covariance', from: 'explain', meaning: 'If the filter judges itself rightly, COCO is inside the oval 95 times in 100. On 50 drives we tried, it was 100 with the particle filter, and only 71 with the Kalman filter: that one is too sure of itself.' },
      { id: 'odometry', label: 'Its wheels alone', role: 'computation', colour: 'odometry', from: 'inspect', meaning: 'Where COCO would think it is if it only counted its wheels.' },
    ],
  },
  {
    id: 'map', title: 'Drawing a map', question: 'How does COCO draw a map?', pack: 'map', since: 'M2.4', gaps: ['lidar', 'odometry'],
    families: ['map.grid', 'map.slam', 'estimate'],
    charts: ['ate', 'f1'],
    layers: [
      { id: 'built_map', label: 'The map so far', role: 'computation', colour: 'mapOccupied', from: 'watch', scale: ['0 %', '100 %'], meaning: 'What COCO has drawn, and how sure it is that something stands there.' },
      { id: 'slam_pose', label: 'Where it thinks it drove', role: 'computation', colour: 'estimate', from: 'watch', meaning: 'The drive as the mapping program sees it.' },
      { id: 'landmarks', label: 'Corners it knows', role: 'uncertainty', colour: 'landmark', from: 'explain', meaning: 'Each with an oval for how sure it is. This method gets them from a perfect sensor that COCO does not have.' },
      { id: 'slam_particles', label: 'Its guesses', role: 'uncertainty', colour: 'particles', from: 'explain', scale: ['0', '1, the best'], meaning: 'Each is a whole drive, by how well it fits. Shown is where it ends.' },
      { id: 'graph', label: 'Places it remembers', role: 'computation', colour: 'graphEdge', from: 'inspect', meaning: 'The lines are the drives between them. Yellow: it recognised a place.' },
    ],
  },
  {
    id: 'move', title: 'Following the path', question: 'How does COCO follow its path without touching anything?', pack: 'move', since: 'M2.5', gaps: ['lidar', 'tracking'],
    families: ['control.local'],
    charts: ['n_valid', 'cmd_v', 'tracking_error'],
    layers: [
      { id: 'chosen', label: 'The move it chose', role: 'computation', colour: 'chosen', from: 'watch', meaning: 'What the controller does next.' },
      { id: 'candidates', label: 'Moves it considered', role: 'computation', colour: 'candidate', from: 'watch', scale: ['the dearest', 'the cheapest'], meaning: 'Each one it tried in its head, by what its controller charges for it.' },
      { id: 'rejected', label: 'Moves it rejected', role: 'computation', colour: 'rejected', from: 'explain', meaning: 'They would touch something, or leave the floor it looks at.' },
      { id: 'local_window', label: 'The floor it looks at', role: 'computation', colour: 'localWindow', from: 'explain', meaning: 'The controller takes no notice of anything outside it.' },
      { id: 'lookahead', label: 'Its aim', role: 'computation', colour: 'lookahead', from: 'inspect', meaning: 'The point on its path that it steers for.' },
      { id: 'given_path', label: 'Its path', role: 'world', colour: 'given', from: 'watch', meaning: 'The path it was given to follow.' },
      { id: 'actors', label: 'People', role: 'world', colour: 'actor', from: 'watch', meaning: 'In Gazebo they have no body: the laser sees them, but COCO can drive through them.',
        inModel: 'Here they have a body: the laser sees them, and COCO cannot drive through them.' },
    ],
  },
  {
    id: 'decide', title: 'Choosing where to look', question: 'How does COCO choose where to look?', pack: 'decide', since: 'M2.6', gaps: ['lidar', 'odometry', 'tracking'],
    families: ['decide.search', 'sensor.detect', 'mission.fsm', 'arm'],
    charts: ['expected_cost', 'p_max', 'loc_error'],
    layers: [
      { id: 'belief', label: 'How likely it is there', role: 'computation', colour: 'belief', from: 'watch', scale: ['0 %', '100 %'], meaning: 'How likely it is that the rod is in that bay.' },
      { id: 'detection', label: 'What it saw', role: 'computation', colour: 'detection', from: 'watch', meaning: 'Large where it found the rod, small where it did not.' },
      { id: 'bays', label: 'The four bays', role: 'world', colour: 'bay', from: 'explain', meaning: 'Where the rod can be.' },
    ],
  },
];

export const LENS_BY_ID = Object.fromEntries(LENSES.map((l) => [l.id, l])) as Record<LensId, Lens>;

const RANK: Record<Level, number> = { watch: 0, explain: 1, inspect: 2 };

/** The layers a lens shows by default at a level. */
export function defaultLayers(lens: Lens, level: Level): string[] {
  return lens.layers.filter((l) => RANK[l.from] <= RANK[level]).map((l) => l.id);
}

/** The Python pack a `config` input needs (its key's first part names the subsystem). */
export function packForConfig(choice: string): string {
  const head = choice.split('=')[0].split('.')[0];
  return ({ localise: 'localise', map: 'map', move: 'move', mission: 'decide', decide: 'decide' } as Record<string, string>)[head] ?? 'core';
}

