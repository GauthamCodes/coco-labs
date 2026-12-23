// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: what the lesson "A* against Dijkstra" says that could go wrong without anyone noticing: its question and answer,
 * where old step links land, the exercise, the numbers read off the recording, and the evidence behind each claim.
 * The course's own data (generated/course.json) and the recording decide; test/v9_lesson.test.ts holds this to them.
 */
export const LESSON = 'astar-vs-dijkstra', EXERCISE = 'm1-tune-weight';

/** The parts of the page, in order. `steps` are the six tabs this lesson used to have: their links still work. */
export const PARTS = [
  { id: 'question', title: 'The question', steps: ['predict'] },
  { id: 'watch', title: 'Watch both', steps: ['observe'] },
  { id: 'why', title: 'Why A* checks less', steps: ['explain'] },
  { id: 'bolder', title: 'Make the guess bolder', steps: ['try', 'check'] },
  { id: 'ros2', title: 'The same two in ROS 2', steps: ['ros2'] },
] as const satisfies { id: string; title: string; steps: string[] }[];
export type Part = typeof PARTS[number]['id'];

/** The part an address asks for: this page's own #part, or an old link's &step=. */
export function partAsked(search: string, hash: string): Part | null {
  const step = new URLSearchParams(search).get('step');
  return (PARTS.find((p) => hash === `#${p.id}`) ?? PARTS.find((p) => (p.steps as readonly string[]).includes(step ?? '')))?.id ?? null;
}

/** The question's options, in the course's order (p1-astar-cost), and what to say to someone who chose each. */
export const ANSWER = 2;
export const OPTIONS = [
  { says: 'A*: it heads for the goal',
    why: 'The guess changes how many squares A* checks, not how good its path is. The two paths cost exactly the same.' },
  { says: 'Dijkstra: it looks everywhere',
    why: 'Dijkstra does look at more squares, but there is no cheaper path left for it to find. The two paths cost exactly the same.' },
  { says: 'Neither: both paths cost the same',
    why: 'Neither path is cheaper than the other. What differs is how much of the floor each search has to check first.' },
  { says: 'It depends on the map',
    why: 'The two paths cost exactly the same on every map. The map could only matter if the guess were sometimes too high, and COCO’s never is.' },
];

/** What the page says about the recording (generated/v9/search_race.json); squares are [row, column] on its map. */
export const RACE = { astar: 7100, dijkstra: 33374, cost: 160.04, start: [189, 130], goal: [69, 180] } as const;
/** One square on A*'s path in that recording: its cost so far, the guess, and what the rest really costs. */
export const SQUARE = { at: [123, 138], g: 69.3, h: 68.4, rest: 90.7 } as const;

/** The three Depot routes of the exercise the reader can see, named by the zone or the side of the building they join. */
export const ROUTES = [
  { name: 'Office to south side', id: 'p1', start: [2.95, 30.95, 2.019274], goal: [17.25, 6.55], seed: 5079399688388979 },
  { name: 'South side to workshop', id: 'p2', start: [32.15, 6.85, -2.390181], goal: [5.05, 13.05], seed: 6458006874972266 },
  { name: 'Shelves to east wall', id: 'p3', start: [23.55, 23.45, -0.87119], goal: [47.05, 22.95], seed: 824286494497076 },
];
/** What COCO's model gives for Dijkstra and A* on those routes. It gives the same every time, so nobody waits for it: the test runs them again. */
export const KNOWN = {
  dijkstra: [{ metres: 36.064, squares: 44451 }, { metres: 38.83, squares: 106463 }, { metres: 24.121, squares: 82317 }],
  astar: [{ metres: 36.064, squares: 12599 }, { metres: 38.83, squares: 43535 }, { metres: 24.121, squares: 438 }],
};
/** The target: how much longer than the A* path each path may be, and how many of the squares A* checks. */
export const TARGET = { longer: 1.1, squares: 0.5 };
export const WEIGHT = { min: 1, max: 5, step: 0.1, first: 1 };
/** The course's hints, in plain words. The first costs one of the three stars, the last another. */
export const HINTS = [
  'Start at 1 and raise w a little at a time. Watch two things: how many squares it checks, and which path grows longest.',
  'A bigger w checks fewer squares, but a path can then cost up to w times the cheapest one.',
  'Below about 2.3, the four routes you don’t see still need more than half as many squares as A*. Above about 4, one path gets more than 10\u00a0% longer. Look between them.',
];

const PROPERTIES = 'coco_lab/test/test_properties.py';
const PHASE_1C = 'docs/RESULTS.md > COCO Lab Phase 1C — the real-stack hook, conformance and three real runs (measured 2026-09-29)';
const CONFORMANCE = 'docs/data/lab1c/conformance/conformance.json';
/** The evidence: the course's claim ids and labels, one plain sentence each, and the files that show it. */
export const PROOFS = {
  'astar-equals-dijkstra': { label: 'Tested', says: 'On every random map our tests try, the two paths cost the same.', at: { tests: PROPERTIES } },
  bounds: { label: 'Tested', says: 'On every random map our tests try, the path costs at most w times the cheapest one.', at: { tests: PROPERTIES, 'more tests': 'coco_lab/test/test_heuristics.py' } },
  'real-stack-50': { label: 'Measured', says: 'A* matched Dijkstra’s cost for all 50 pairs of start and goal.', at: { results: PHASE_1C, data: CONFORMANCE } },
  'smac-agrees': { label: 'Measured', says: 'SmacPlanner2D’s cost equalled ours for all 36 pairs that can be compared. In the other 14 it stopped a square or two short.', at: { results: PHASE_1C, data: CONFORMANCE } },
  'navfn-default': { label: 'Inference', says: 'That NavFn runs Dijkstra comes from reading Nav2’s source code, not from a measurement.', at: { source: 'docs/v2/r4/SOURCES.md > navfn' } },
} as const satisfies Record<string, { label: string; says: string; at: Record<string, string> }>;
export type Claim = keyof typeof PROOFS;
