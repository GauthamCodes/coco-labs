// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { defaultSpec, type ExperimentSpec, type Family } from './spec';

interface Question {
  id: string;
  question: string;
  measure: string;
  metric: string;
  spec: ExperimentSpec;
}

function benchmark(id: string, question: string, measure: string, metric: string, family: Family,
  suite: string, algorithms: ExperimentSpec['algorithms'], world = 'coco_depot_v1'): Question {
  return { id, question, measure, metric, spec: {
    ...defaultSpec(family), title: question, world, algorithms, scenarios: { kind: 'suite', id: suite, version: 1 },
  } };
}

export const QUESTIONS: readonly Question[] = [
  { id: 'depot-search', question: 'Does A* check fewer places than Dijkstra?',
    measure: 'Map cells checked before the search ends', metric: 'expansions',
    // Keep the same spec and digest as the V3 Workbench experiment.
    spec: { ...defaultSpec('planning'), scenarios: { kind: 'suite', id: 'depot-nav-100' } } },
  benchmark('narrow-search', 'Does A* check fewer places in narrow aisles?',
    'Map cells checked before the search ends', 'expansions', 'planning', 'depot-narrow-30',
    [{ name: 'astar' }, { name: 'dijkstra' }]),
  benchmark('search-cost', 'Do A* and Dijkstra find paths with the same cost?',
    'Path cost combines distance and how close the route passes to obstacles', 'path_cost', 'planning', 'arena-nav-50',
    [{ name: 'astar' }, { name: 'dijkstra' }], 'coco_arena_v1'),
  benchmark('any-angle', 'Does Theta* find shorter paths than A*?',
    'Length of the route in metres', 'path_length_m', 'planning', 'depot-narrow-30',
    [{ name: 'theta_star' }, { name: 'astar' }]),
  benchmark('forklift-contacts', 'Which steering method makes fewer contacts near forklifts?',
    'Number of contacts per drive on the moving-obstacle course', 'contacts', 'control', 'ctrl-dynamic-30',
    [{ name: 'dwa' }, { name: 'rpp' }]),
  benchmark('corner-time', 'How long do drives last around corners?',
    'Simulated time in seconds, including drives that end early or time out', 'time_s', 'control', 'ctrl-corners-30',
    [{ name: 'dwa' }, { name: 'rpp' }]),
  benchmark('position-error', 'Which position estimate stays closer to the true position?',
    'Mean position error in metres', 'mean_err_xy_m', 'localisation', 'loc-track-30',
    defaultSpec('localisation').algorithms),
  benchmark('fleet-deadlocks', 'Do more robots get stuck when they plan alone?',
    'Number of robots in a deadlock per run', 'deadlocked_robots', 'multirobot', 'multi-depot-30',
    [{ name: 'independent' }, { name: 'cbs' }]),
];

export const questionFor = (id: string | null) => QUESTIONS.find(q => q.id === id) ?? QUESTIONS[0];
