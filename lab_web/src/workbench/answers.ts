// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: what each question's runs say, in plain words. The numbers in a sentence come from answers.json, which
 * tools/v9/make_answers.py writes from the stored runs (docs/v9/data/answers/); test/v9_answers.test.ts works them out
 * again from those runs and holds every sentence to them.
 */
import type { Pair } from './PairChart';
import raw from './answers.json';

export interface Numbers {
  digest: string; runs: number; n: number; names: [string, string];
  /** routes where the first method's number is the smaller, and the larger, of the two */
  less: number; more: number;
  median: [number, number]; difference: number | null; p: number | null;
  ok: [number, number]; pairs: Pair[];
}
export const NUMBERS = raw as unknown as Record<string, Numbers>;

const N = (v: number) => Math.round(v).toLocaleString('en-US');

interface Words {
  /** what the chart measures, as its title */
  axis: string;
  /** in the list, and the first line of the answer */
  short: (d: Numbers) => string;
  long: (d: Numbers) => string;
  /** how the columns are arranged */
  order: string;
  /** one route's two numbers, as words after each method's name */
  said: (v: number | null) => string;
  watch: string;
  difference?: boolean;
  /** what the runs were, in one sentence */
  tried: string;
  /** the names of the two methods when the stored label is long */
  names?: [string, string];
  /** the comparisons with ROS 2 (generated/r3/gap.json) that belong to this question, and what each one compares */
  ros2?: [key: string, name: string][];
}

export const WORDS: Record<string, Words> = {
  'depot-search': {
    axis: 'Places on the map checked',
    short: (d) => `Yes, on all ${d.less} routes.`,
    long: (d) => `On a typical route across the Depot, A* checked ${N(d.median[0])} places on the map before it reached the goal. Dijkstra checked ${N(d.median[1])}.`,
    order: 'from the quickest search for Dijkstra to the longest',
    said: (v) => `${N(v!)} places`,
    watch: 'Watch both searches',
    tried: '100 routes across the Depot, COCO’s warehouse, at least 5 metres long, with starts spread over all six zones.',
    ros2: [['user_compute_path_to_pose', 'The same A* program, here and as a ROS 2 node'], ['compute_path_to_pose@NavFn+snapped', 'Dijkstra here, Nav2’s NavFn planner there']],
  },
  'narrow-search': {
    axis: 'Places on the map checked',
    short: (d) => `Yes, on all ${d.less} routes.`,
    long: (d) => `These routes thread the workshop’s maze or cross the aisles between the racks. On a typical one, A* checked ${N(d.median[0])} places on the map and Dijkstra ${N(d.median[1])}.`,
    order: 'from the quickest search for Dijkstra to the longest',
    said: (v) => `${N(v!)} places`,
    watch: 'Watch both searches',
    tried: '30 routes through the tightest parts of the Depot: 15 in the workshop’s maze, 15 across the rack aisles.',
    ros2: [['user_compute_path_to_pose', 'The same A* program, here and as a ROS 2 node'], ['compute_path_to_pose@NavFn+snapped', 'Dijkstra here, Nav2’s NavFn planner there']],
  },
  'search-cost': {
    axis: 'Cost of the path',
    short: (d) => `Yes, on all ${d.n - d.less - d.more} routes.`,
    long: () => 'A path’s cost is its length, plus extra where it runs close to a wall. The two may choose different paths, but neither ever found a cheaper one than the other.',
    order: 'from the cheapest path to the dearest',
    said: (v) => `cost ${v!.toFixed(1)}`,
    watch: 'Watch both searches',
    tried: '50 routes on the Proving Ground, COCO’s small test floor, at least 3 metres long.',
  },
  'any-angle': {
    axis: 'Metres that Theta* saves',
    short: (d) => `On ${d.less} of ${d.n} routes, by a little.`,
    long: (d) => `A* steps from square to square, so its path zigzags. Theta* may cut straight across them. On a typical route that saves ${(-d.difference!).toFixed(1)} of ${N(d.median[1])} metres.`,
    order: 'from the most metres saved to the least',
    said: (v) => `${v!.toFixed(1)} m`,
    watch: 'Watch both searches',
    difference: true,
    names: ['Theta*', 'A*'],
    tried: '30 routes through the tightest parts of the Depot: 15 in the workshop’s maze, 15 across the rack aisles.',
  },
};

/** How often a difference this clear would come up if the two were really the same: the paired test's p, in words. */
export function chance(p: number): string {
  if (p < 1e-9) return 'less than once in a billion tries';
  if (p < 1e-6) return 'less than once in a million tries';
  if (p < 1e-3) return 'less than once in a thousand tries';
  if (p < .05) return `about once in ${N(1 / p)} tries`;
  return `about ${Math.round(p * 100)} times in a hundred tries`;
}
