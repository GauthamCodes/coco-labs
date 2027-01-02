// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { inWords } from '../design/EvidenceLabel';
import { canMiss } from '../workbench/spec';
import type { Kind, StudioFamily } from './templates';

/** V9: the Studio's words: how a run ended, which numbers stand beside each other, and what each kind of file is asked for (docs/v2/r2/API.md, section 1). */

export const ENDED: Record<StudioFamily, Record<string, string>> = {
  planning: {
    found: 'Found a path', no_path: 'Found no path', start_blocked: 'The start is blocked', goal_blocked: 'The goal is blocked', collision: 'Its path runs into something',
    invalid_output: 'What it gave back is not a path', budget_exceeded: 'Used up the steps it may take', error: 'Stopped with an error',
  },
  control: {
    succeeded: 'COCO arrived', no_path: 'There was no path to follow', invalid_path: 'Could not follow the path', no_valid_control: 'Saw no safe way to go on', failed_to_make_progress: 'COCO got stuck',
    timeout: 'Time ran out', stopped: 'COCO was stopped', error: 'Stopped with an error',
  },
  localisation: {
    localised: 'COCO arrived and knew where it was', not_localised: 'COCO did not know where it was', timeout: 'Time ran out', no_path: 'There was no path to follow', error: 'Stopped with an error',
  },
};
/** `name`: one of COCO's own methods, some of which can miss a way that is there. */
export const ended = (family: StudioFamily, status: string, name = '') => (status === 'no_path' && canMiss(name) ? 'Found no path, but it can miss one' : ENDED[family][status] ?? status.replaceAll('_', ' '));

/** The room is from COCO's body to the nearest thing, not from its middle. */
const ROOM = 'Least room beside COCO’s body';
/** The numbers that matter first; the rest are one fold away. */
export const FIRST: Record<StudioFamily, [string, string][]> = {
  planning: [['path_length_m', 'Length of the path'], ['path_cost', 'Cost of the path'], ['expansions', 'Squares checked'], ['min_clearance_m', ROOM]],
  control: [['time_s', 'Time'], ['path_length_m', 'Distance driven'], ['contacts', 'Times something stopped it'], ['min_clearance_m', ROOM]],
  localisation: [['final_err_xy_m', 'How far off at the end'], ['mean_err_xy_m', 'How far off on average'], ['time_s', 'Time'], ['path_length_m', 'Distance driven'], ['min_clearance_m', ROOM]],
};

/** Why the starter A* and COCO's own check different numbers of squares for paths of the same cost (tests: coco_lab/test/test_independent.py). */
export const TIES = 'Both A* find a path of the same cost. Among squares that promise an equally good one, COCO’s takes the square nearer the goal first, and the starter the one nearer the start. So the starter can check more squares.';

export const ASKED: Record<Kind, [string, string]> = {
  planner: ['plan()', 'finds a path. It gets a map of what each square costs, the start and the goal, and returns a path.'],
  controller: ['control()', 'steers. Ten times a second it gets where COCO is, what the laser sees and the path, and gives back a speed and a turn.'],
  localiser: ['localise()', 'works out where COCO is. Ten times a second it gets how far the wheels say COCO has moved, what the laser sees and the map, and gives back a position.'],
};

export const GROUPS: [Kind, string][] = [['planner', 'Find a way'], ['controller', 'Steer'], ['localiser', 'Know where COCO is']];

/** What was measured in ROS 2 (r2/stack.json), in plain words; a measure that is not here shows its own name. */
const MEASURE: [RegExp, string][] = [
  [/^plans found$/, 'Paths found'],
  [/^path length, median/, 'Length of the path, the median (m)'],
  [/^vs stock Nav2/, 'Against Nav2’s own planner on the same route'],
  [/^planning time, median/, 'Time to plan, the median (s)'],
  [/^driven to the goal/, 'Drives that arrived, with this file as the planner'],
  [/^rounds completed$/, 'Rounds finished'],
  [/^legs reached$/, 'Goals reached'],
  [/^time per leg, median/, 'Time from goal to goal, the median (s)'],
  [/^pose error at each leg end/, 'How far off it thought it was at each goal (m)'],
];
export const measure = (name: string) => MEASURE.find(([of]) => of.test(name))?.[1] ?? name;
/** One of its values: "57/60" is 57 of 60, "0.232 m paired median (n=60)" the median of 60. */
export const measured = (value: string) => inWords(value).replace(/(\d+)\/(\d+)/g, '$1 of $2').replace(/\s*(?:paired )?median \(n=(\d+)(?: legs)?\)/, ', the median of $1')
  .replace(/^-(?=\d)/, '−').replace('stock Nav2 planner', 'Nav2’s own planner').replace(' (devices differ)', ': different computers').replace(/^ROS 2 error: /, 'in ROS 2: ');
