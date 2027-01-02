// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: what each question's runs say, in plain words. The numbers in a sentence come from answers.json, which
 * tools/v9/make_answers.py writes from the stored runs (docs/v9/data/answers/); test/v9_answers.test.ts works them out
 * again from those runs and holds every sentence to them.
 */
import { same, type Pair } from './PairChart';
import raw from './answers.json';

export interface Numbers {
  digest: string; runs: number; n: number; names: [string, string];
  /** routes where the first method's number is the smaller, and the larger, of the two */
  less: number; more: number;
  median: [number, number]; total: [number, number]; difference: number | null; p: number | null;
  ok: [number, number];
  /** only the routes that both finished, and the test on them */
  both: { n: number; median: [number, number]; p: number | null };
  /** routes that only the first, or only the second, finished, and the test on that */
  alone: { a: number; b: number; p: number | null };
  /** how long it took in a browser, when that was measured: all runs of a search question, a typical drive of the others */
  browser_s?: number;
  pairs: Pair[];
}
export const NUMBERS = raw as unknown as Record<string, Numbers>;

const N = (v: number) => Math.round(v).toLocaleString('en-US');
const times = (v: number) => (v === 1 ? 'once' : v === 2 ? 'twice' : `${v} times`);

interface Words {
  /** what the chart measures, as its title, and the unit of its numbers */
  axis: string;
  unit?: string;
  /** in the list, and the first line of the answer */
  short: (d: Numbers) => string;
  long: (d: Numbers) => string;
  /** how the columns are arranged */
  order: string;
  /** one route's two numbers, as words after each method's name */
  said: (v: number | null) => string;
  watch: string;
  difference?: boolean;
  /** under the two pictures: what each method does, as the rest of a sentence that begins with its name; what came of it there; what the drawing shows */
  is: [string, string];
  here: (v: number) => string;
  see: string;
  /** in place of the usual sentence on where the route begins and ends */
  ends?: string;
  /** the answer names the second method first */
  second?: boolean;
  /** the list's second line: what the other runs did */
  rest?: (t: Tally) => string;
  /** only runs that both methods finished can be held against each other by their numbers; a run that only one finished counts for that one */
  bothOnly?: boolean;
  /** what the runs were, in one sentence */
  tried: string;
  /** the names of the two methods when the stored label is long, or an abbreviation */
  names?: [string, string];
  /** what one column is called when it is more than a route, and what a cross on it means */
  one?: 'drive' | 'round';
  cross?: string;
  /** the first rows of the table: a typical route (the usual), all of them added up, or only those that both finished */
  rows?: 'total' | 'both';
  count?: string;
  won?: string;
  /** in place of the usual paragraph on luck */
  sure?: (d: Numbers) => string;
  /** the comparisons with ROS 2 (generated/r3/same_ends.json) that belong to this question, and what each one compares */
  ros2?: [key: string, name: string][];
  /** what this answer is about, when those recordings do not have it: said before the table that shows something else */
  notThere?: string;
  /** a second set of recordings that belongs to the same question */
  ros2Too?: string;
  /** what those comparisons do and do not say about this answer */
  agrees: (rows: Counted[]) => string;
}
/** Who did better, route by route: the method that the answer names first, the other one, or neither. Where only finished
 * runs can be compared, a route that only one method finished counts for that one, and one that neither finished for neither. */
export interface Tally { first: number; second: number; none: number }
export function tally(id: string): Tally {
  const { second, bothOnly } = WORDS[id], t = { first: 0, second: 0, none: 0 };
  for (const [, a, b, okA, okB] of NUMBERS[id].pairs) {
    const aWon = bothOnly && !okA !== !okB ? !!okA : a === null || b === null || same(a, b) || (bothOnly && !(okA && okB)) ? null : a < b;
    if (aWon === null) t.none++;
    else if (aWon === !second) t.first++;
    else t.second++;
  }
  return t;
}

export interface Counted { both: number; model_only: number; stack_only: number; n: number }

/** What the comparison leaves out: ROS 2's flat map does not have the Depot's raised floor (docs/v8.0.1/data/ros2_ends.txt). */
export const leftOut = (n: number, one: string) => (n ? `${n} more ${one}s begin or end on the Depot’s raised floor. ROS 2 steers by a flat map that does not have it, so they are not counted here.` : '');

/** The same 60 drives with everybody's true shape, DWA and Regulated Pure Pursuit (docs/v8.0.1/data/forklifts.jsonl). */
export const TRUE_TOUCHES = [13, 6] as const;

export const WORDS: Record<string, Words> = {
  'depot-search': {
    axis: 'Squares of the map checked',
    short: (d) => `Yes, on all ${d.less} routes.`,
    long: (d) => `On a typical route across the Depot, COCO’s warehouse, A* checked ${N(d.median[0])} squares of the map before it reached the goal. Dijkstra checked ${N(d.median[1])}. Fewer squares means less work for COCO’s computer.`,
    order: 'from the quickest search for Dijkstra to the longest',
    said: (v) => `${N(v!)} squares`,
    watch: 'Watch both searches',
    is: ['looks toward the goal first.', 'looks in every direction.'], here: (v) => `Here it checked ${N(v)} squares.`,
    see: 'The coloured squares are the ones each search checked, white is the path it found.',
    tried: '100 routes across the Depot, at least 5 metres long, with starts spread over all six zones.',
    ros2: [['user_compute_path_to_pose', 'The same A* program, here and as a ROS 2 node'], ['compute_path_to_pose@NavFn', 'Dijkstra here, Nav2’s NavFn planner there']],
    notThere: 'How many squares each search checked was not recorded there, so the answer above is only the browser model’s.',
    agrees: () => '',
  },
  'narrow-search': {
    axis: 'Squares of the map checked',
    short: (d) => `Yes, on all ${d.less} routes.`,
    long: (d) => `These routes thread the workshop’s maze or cross the aisles between the racks. On a typical one, A* checked ${N(d.median[0])} squares of the map and Dijkstra ${N(d.median[1])}.`,
    order: 'from the quickest search for Dijkstra to the longest',
    said: (v) => `${N(v!)} squares`,
    watch: 'Watch both searches',
    is: ['looks toward the goal first.', 'looks in every direction.'], here: (v) => `Here it checked ${N(v)} squares.`,
    see: 'The coloured squares are the ones each search checked, white is the path it found.',
    tried: '30 routes through the tightest parts of the Depot: 15 in the workshop’s maze, 15 across the rack aisles.',
    ros2: [['user_compute_path_to_pose', 'The same A* program, here and as a ROS 2 node'], ['compute_path_to_pose@NavFn', 'Dijkstra here, Nav2’s NavFn planner there']],
    notThere: 'How many squares each search checked was not recorded there, so the answer above is only the browser model’s.',
    agrees: () => '',
  },
  'search-cost': {
    axis: 'Cost of the path',
    short: (d) => `Yes, on all ${d.n - d.less - d.more} routes.`,
    long: () => 'A path’s cost is its length, plus extra where it runs close to a wall. The two almost always chose different paths, but neither ever found a cheaper one than the other.',
    order: 'from the cheapest path to the dearest',
    said: (v) => `cost ${v!.toFixed(1)}`,
    watch: 'Watch both searches',
    is: ['looks toward the goal first.', 'looks in every direction.'], here: (v) => `Its path costs ${v.toFixed(1)}.`,
    see: 'White is the path each search found, and the coloured squares are what it checked on the way.',
    tried: '50 routes on the Proving Ground, COCO’s small test floor, at least 3 metres long.',
    agrees: () => '',
  },
  'any-angle': {
    axis: 'Metres that Theta* saves', unit: 'metres',
    short: (d) => `On ${d.less} of ${d.n} routes, by a little.`,
    long: (d) => `A* steps from square to square, so its path zigzags. Theta* may cut straight across them. On a typical route that saves ${(-d.difference!).toFixed(1)} of ${N(d.median[1])} metres.`,
    order: 'from the most metres saved to the least',
    said: (v) => `${v!.toFixed(1)} m`,
    watch: 'Watch both searches',
    is: ['may cut straight across the squares.', 'steps from square to square.'], here: (v) => `This path is ${v.toFixed(1)} m long.`,
    see: 'White is the path each search found, and the coloured squares are what it checked on the way.',
    rest: (t) => `A* found the shorter one on the other ${t.second === 1 ? 'route' : `${t.second} routes`}.`,
    difference: true,
    names: ['Theta*', 'A*'],
    tried: '30 routes through the tightest parts of the Depot: 15 in the workshop’s maze, 15 across the rack aisles.',
    agrees: () => '',
  },
  'forklift-contacts': {
    one: 'drive', cross: 'A cross is a drive that did not arrive.',
    axis: 'Times COCO touched something',
    short: (d) => `Regulated Pure Pursuit, on ${d.more} of ${d.n} drives.`,
    long: (d) => `When the forklifts and walkers made way for COCO, neither method touched anything. When they did not, DWA touched something ${times(d.total[0])} and Regulated Pure Pursuit ${times(d.total[1])}. The browser model counts from circles around them, which reach up to 25 cm further than a forklift does. With everybody’s true shape it is ${TRUE_TOUCHES[0]} and ${TRUE_TOUCHES[1]}. Neither method is good at this: fewer than half of the drives arrived.`,
    order: 'from no contact at all to the most',
    said: (v) => (v ? `touched something ${times(v)}` : 'touched nothing'),
    watch: 'Watch both drives',
    is: ['tries out many short moves and takes the best.', 'steers for a point a little way ahead.'], here: (v) => (v ? `Here it touched something ${times(v)}.` : 'Here it touched nothing.'),
    see: 'White is where COCO drove, orange the path it was given. A red cross is where it touched something, yellow a walker or a forklift.',
    ends: 'It set off from the dot on the right. At the other dot it saw no safe way on.',
    second: true, rest: (t) => `On the other ${t.none} it made no difference.`,
    rows: 'total', count: 'Contacts', won: 'Drives that arrived',
    tried: '15 routes among moving forklifts and walkers in the Depot, each driven twice: once the others made way for COCO, once they did not. A drive could last two and a half minutes.',
    ros2: [['dwb', 'DWA here, Nav2’s DWB there'], ['rpp', 'Regulated Pure Pursuit, here and in Nav2']],
    ros2Too: 'ctrl-dynamic-30 (actors keep schedule)', notThere: 'Whether COCO touched anything was not recorded there, so the answer above is only the browser model’s.',
    agrees: (rows) => `So the browser model is too gloomy: in ROS 2 both methods ${rows.every((r) => r.both + r.stack_only === r.n) ? 'brought COCO to every one of these goals' : 'arrived more often'}.`,
  },
  'corner-time': {
    one: 'drive', cross: 'A cross is a drive that did not arrive.',
    axis: 'Seconds until COCO arrived or gave up',
    // (the bar beside it counts who arrived, too: so the line says it)
    short: (d) => `No clear winner when both arrive. But DWA arrived ${d.ok[0]} times in ${d.n}, the other one ${d.ok[1]} times.`,
    long: (d) => `On the ${d.both.n} drives that both finished, a typical one took ${d.both.median[0].toFixed(1)} seconds with DWA and ${d.both.median[1].toFixed(1)} with Regulated Pure Pursuit. But DWA finished ${d.ok[0]} of ${d.n} drives and Regulated Pure Pursuit only ${d.ok[1]}. On the others it saw no safe way to go on.`,
    order: 'from Regulated Pure Pursuit’s shortest drive to its longest',
    said: (v) => `${v!.toFixed(1)} s`,
    watch: 'Watch both drives',
    is: ['tries out many short moves and takes the best.', 'steers for a point a little way ahead.'], here: (v) => `This drive took ${v.toFixed(1)} seconds.`,
    see: 'White is where COCO drove, orange the path it was given.',
    bothOnly: true, rest: (t) => `DWA did better on ${t.first} drives, Regulated Pure Pursuit on ${t.second}. A drive that only one of them finished counts for that one.`,
    rows: 'both', count: 'Seconds', won: 'Drives that arrived',
    sure: (d) => `The small difference in time could well be luck: it would come up ${chance(d.both.p!)} if the two were really equal. How often they arrive is another matter. ${d.alone.a} drives were finished only by DWA and ${d.alone.b} only by Regulated Pure Pursuit, which would come up ${chance(d.alone.p!)} if they were equally good.`,
    tried: '30 routes across the Depot with at least five turns each. A drive could last two and a half minutes.',
    ros2: [['dwb', 'DWA here, Nav2’s DWB there'], ['rpp', 'Regulated Pure Pursuit, here and in Nav2']],
    agrees: (rows) => `So ROS 2 does not back up the second half of this answer: there ${rows.every((r) => r.both + r.stack_only === r.n) ? 'both brought COCO to every one of these goals' : 'the two arrived about equally often'}.`,
  },
  'position-error': {
    one: 'drive', cross: 'A cross is a drive that ran out of time, or ended with COCO wrong about where it was.',
    axis: 'How far off the estimate was, on average (m)', unit: 'metres',
    short: (d) => `The Kalman filter, on ${d.more} of ${d.n} drives.`,
    long: (d) => `On a typical drive it was ${N(100 * d.median[1])} cm off, and the particle filter ${N(100 * d.median[0])} cm. But this particle filter had only 60 guesses and 12 laser beams to work with. In ROS 2, COCO gives it at least 500 guesses and 60 beams.`,
    order: 'from the Kalman filter’s best drive to its worst',
    said: (v) => `${N(100 * v!)} cm off`,
    watch: 'Watch both drives',
    is: ['keeps many guesses at once.', 'keeps one best guess.'], here: (v) => `Here it was ${N(100 * v)} cm off, on average.`,
    see: 'White is where COCO drove, the dashed line where it thought it was.',
    second: true, rest: (t) => `The particle filter on the other ${t.second}.`,
    names: ['Particle filter', 'Kalman filter'], won: 'Drives that arrived, with COCO right about where it was',
    tried: '30 drives across the Depot. COCO was told where it starts and then steered by its own estimate, from a particle filter (MCL) or an extended Kalman filter (EKF), for at most two minutes.',
    ros2: [['amcl:mcl', 'Particle filter here, Nav2’s AMCL there']],
    agrees: () => 'AMCL is a particle filter too. The Kalman filter was not recorded in ROS 2, so nothing here says which is closer there.',
  },
  'fleet-deadlocks': {
    one: 'round', cross: 'A cross is a round in which robots got stuck.',
    axis: 'Robots that got stuck',
    short: (d) => `Yes, in ${d.more} of ${d.n} rounds.`,
    long: (d) => `When each robot planned its own path, ${d.total[0]} robots got stuck in those ${d.more} rounds, each waiting for the next one to move. When their paths were planned together, ${d.total[1] === 0 ? 'none did' : `${d.total[1]} did`}. The other ${d.n - d.more} rounds took exactly the same time either way.`,
    order: 'from the rounds where nobody got stuck to those where most did',
    said: (v) => (v ? `${v} robots got stuck` : 'nobody got stuck'),
    watch: 'Watch this round',
    is: [': every robot takes its shortest way.', ': their ways are made to fit.'], here: (v) => (v ? `Here ${v} robots got stuck.` : 'Here nobody got stuck.'),
    see: 'This is how the round ended. Each robot has its own colour, its path, and a ring where it has to go.', ends: '',
    second: true, rest: (t) => `In the other ${t.none} nobody got stuck.`,
    rows: 'total', count: 'Robots that got stuck', won: 'Rounds in which every robot arrived',
    names: ['Planning alone', 'Planning together'],
    tried: '30 rounds in the Depot, with two to four robots that each have their own start and goal. Alone, every robot takes its shortest way and stops when another is in front of it. Together (conflict-based search, CBS), their ways are planned so that they never block each other.',
    agrees: () => '',
  },
};

/** What the chance below means, said no more strongly than it is. */
export const luck = (p: number) => (p < .01 ? 'It is very unlikely to be luck.' : p < .05 ? 'It is unlikely to be luck.' : 'It could be luck.');
/** How often a difference this clear would come up if the two were really the same: the paired test's p, in words. */
export function chance(p: number): string {
  if (p < 1e-9) return 'less than once in a billion tries';
  if (p < 1e-6) return 'less than once in a million tries';
  if (p < 1e-3) return 'less than once in a thousand tries';
  if (p < .05) return `about once in ${N(1 / p)} tries`;
  return `about ${Math.round(p * 100)} times in a hundred tries`;
}
