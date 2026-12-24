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

/**
 * `title`: what the experiment was called when its runs were stored. Every run's hash chain carries it, so it stays the same when the
 * question is worded better; otherwise a reader who repeats the runs gets other hashes for the same numbers.
 */
function benchmark(id: string, question: string, measure: string, metric: string, family: Family,
  suite: string, algorithms: ExperimentSpec['algorithms'], { world = 'coco_depot_v1', title = question } = {}): Question {
  return { id, question, measure, metric, spec: {
    ...defaultSpec(family), title, world, algorithms, scenarios: { kind: 'suite', id: suite, version: 1 },
  } };
}

export const QUESTIONS: readonly Question[] = [
  { id: 'depot-search', question: 'Does A* check fewer squares than Dijkstra?',
    measure: 'Map cells checked before the search ends', metric: 'expansions',
    // Keep the same spec and digest as the V3 Workbench experiment, title included.
    spec: { ...defaultSpec('planning'), title: 'Is A* always faster than Dijkstra?', scenarios: { kind: 'suite', id: 'depot-nav-100' } } },
  benchmark('narrow-search', 'Does A* check fewer squares in narrow aisles?',
    'Map cells checked before the search ends', 'expansions', 'planning', 'depot-narrow-30',
    [{ name: 'astar' }, { name: 'dijkstra' }], { title: 'Does A* check fewer places in narrow aisles?' }),
  benchmark('search-cost', 'Do A* and Dijkstra find paths with the same cost?',
    'Path cost combines distance and how close the route passes to obstacles', 'path_cost', 'planning', 'arena-nav-50',
    [{ name: 'astar' }, { name: 'dijkstra' }], { world: 'coco_arena_v1' }),
  benchmark('any-angle', 'Does Theta* find shorter paths than A*?',
    'Length of the route in metres', 'path_length_m', 'planning', 'depot-narrow-30',
    [{ name: 'theta_star' }, { name: 'astar' }]),
  benchmark('forklift-contacts', 'Which steering method bumps into fewer things near forklifts?',
    'Number of contacts per drive on the moving-obstacle course', 'contacts', 'control', 'ctrl-dynamic-30',
    [{ name: 'dwa' }, { name: 'rpp' }], { title: 'Which steering method makes fewer contacts near forklifts?' }),
  benchmark('corner-time', 'Which steering method is quicker around corners?',
    'Simulated time in seconds, including drives that end early or time out', 'time_s', 'control', 'ctrl-corners-30',
    [{ name: 'dwa' }, { name: 'rpp' }], { title: 'How long do drives last around corners?' }),
  benchmark('position-error', 'Which method keeps better track of where COCO is?',
    'Mean position error in metres', 'mean_err_xy_m', 'localisation', 'loc-track-30',
    defaultSpec('localisation').algorithms, { title: 'Which position estimate stays closer to the true position?' }),
  benchmark('fleet-deadlocks', 'Do more robots get stuck when they plan alone?',
    'Number of robots in a deadlock per run', 'deadlocked_robots', 'multirobot', 'multi-depot-30',
    [{ name: 'independent' }, { name: 'cbs' }]),
];

/** The question as a reader's own experiment: called what it asks now. Only the stored runs keep their old title. */
export const ownSpec = (q: Question): ExperimentSpec => ({ ...q.spec, title: q.question });
export const questionFor = (id: string | null) => QUESTIONS.find(q => q.id === id) ?? QUESTIONS[0];
