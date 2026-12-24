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
  { id: 'ros2', title: 'Both are in real robot software', steps: ['ros2'] },
] as const satisfies { id: string; title: string; steps: string[] }[];
export type Part = typeof PARTS[number]['id'];

/** The part an address asks for: this page's own #part, or an old link's &step=. */
export function partAsked(search: string, hash: string): Part | null {
  const step = new URLSearchParams(search).get('step');
  return (PARTS.find((p) => hash === `#${p.id}`) ?? PARTS.find((p) => (p.steps as readonly string[]).includes(step ?? '')))?.id ?? null;
}

/** The question's options, in the course's order (p1-astar-cost), and what to say to whoever chose each, once both searches have been watched: far below the question, so it says what they chose. */
export const ANSWER = 2;
export const OPTIONS = [
  { says: 'A*: it heads for the goal', chose: 'You chose A*.', why: 'It checks fewer squares, but its path is no cheaper.' },
  { says: 'Dijkstra: it looks everywhere', chose: 'You chose Dijkstra.', why: 'It checks more squares, but there is no cheaper path for it to find.' },
  { says: 'Neither: they cost the same', chose: 'You were right: neither.', why: 'What differs is how much of the floor each search has to check first.' },
  { says: 'It depends on the map', chose: 'You said it depends on the map.', why: 'It is the same on every map. The map could only matter if the guess were sometimes too high, and COCO’s never is.' },
];

/**
 * What the page says about the recording (generated/v9/search_race.json); squares are [row, column] on its map.
 * `seconds`: how long COCO's computer searched in each of the two runs (docs/data/lab1c/runs.json, plan_wall_s).
 */
export const RACE = { astar: 7100, dijkstra: 33374, cost: 160.04, seconds: [0.15, 0.47], start: [189, 130], goal: [69, 180] } as const;
/** Two squares of that map: one on the way, which A* checked, and one 40 squares the wrong way, which it never did. `g`: what it costs to get there. `h`: the straight line from there to the goal. */
export const SQUARES = [{ at: [123, 138], g: 69.3, h: 68.4 }, { at: [229, 130], g: 40, h: 167.6 }] as const;
/** The first picture (tools/v9/render_lesson.mjs): Dijkstra's search when it has checked every square that costs at most `reach`. */
export const PICTURE = { reach: 9, squares: 229 } as const;
/** The race's trip with the better guess of the next lesson (runs.json, `octile`). */
export const BETTER = 6118;

/** The three trips of the exercise that the reader sees, by the course's own names. */
export const TRIPS = [
  { id: 'p1', start: [2.95, 30.95, 2.019274], goal: [17.25, 6.55], seed: 5079399688388979 },
  { id: 'p2', start: [32.15, 6.85, -2.390181], goal: [5.05, 13.05], seed: 6458006874972266 },
  { id: 'p3', start: [23.55, 23.45, -0.87119], goal: [47.05, 22.95], seed: 824286494497076 },
];
/** The limits: how much longer than the A* path each path may be, and how many of the squares A* checks. */
export const LIMIT = { longer: 1.1, squares: 0.5 };
export const WEIGHT = { min: 1, max: 5, step: 0.1, first: 1 };

/**
 * The evidence: the course's claim ids and labels, and one of the files it names for each. The page's sentences say in
 * words what the label says: TESTED is "test", MEASURED "the same 50 trips", INFERENCE "its source code".
 */
export const EVIDENCE = {
  'astar-equals-dijkstra': { label: 'TESTED', at: 'coco_lab/test/test_properties.py' },
  bounds: { label: 'TESTED', at: 'coco_lab/test/test_properties.py' },
  'real-stack-50': { label: 'MEASURED', at: 'docs/RESULTS.md > COCO Lab Phase 1C — the real-stack hook, conformance and three real runs (measured 2026-09-29)' },
  'smac-agrees': { label: 'MEASURED', at: 'docs/data/lab1c/conformance/conformance.json' },
  'navfn-default': { label: 'INFERENCE', at: 'docs/v2/r4/SOURCES.md > navfn' },
} as const satisfies Record<string, { label: string; at: string }>;
export type Claim = keyof typeof EVIDENCE;
/** That the straight line is never longer than the cheapest path, on the maps of these tests. */
export const GUESS = 'coco_lab/test/test_heuristics.py';
/** The two recorded runs themselves: what each search found, how long it took, and that COCO drove its path to the goal. */
export const RUNS = 'docs/RESULTS.md > The three real runs (measured)';
