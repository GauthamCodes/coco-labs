// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: the recorded drives in words: which test each belongs to, its row there, its name, how it went. Everything is read
 * from what the build publishes about it (generated/casefiles/cases.json, made and checked by tools/casefiles.py); an
 * outcome that is not in there is not guessed (test/v9_recordings.test.ts goes through all of them).
 */
/** A sentence about one drive; `resolved` is its evidence as tools/casefiles.py resolved it (a RESULTS heading found), for the link. */
export interface Fact { label: string; text: string; evidence: string[]; resolved: string[] }
/** What was measured of one drive (tools/casefiles.py, result()); empty for one that is not counted. */
export interface Result { controller?: string; outcome?: string; error_code?: number | null; contact?: boolean; colour?: string; looked?: string[]; found?: string | null; recovered?: boolean; recovery_s?: number | null; duration_s?: number; off_m?: number }
export interface CaseEntry { id: string; title: string; bytes: number; void: boolean; compare: string; facts: Fact[]; result: Result; bags?: string[]; run_id?: string; metadata?: Record<string, unknown>;
  checksum?: { checked: boolean; definition?: string; sha256?: string; cited_in?: string; why?: string } }
export interface Sentence { label: string; text: string; resolved: string[] }
export interface CaseGroup { id: string; title: string; lab: number; casefiles: CaseEntry[]; members?: string[]; gaps?: string[]; explain?: Sentence[]; unresolved?: Sentence[]; results_resolved?: string[]; compare?: { what: string; url: string }; backends?: Record<string, unknown>[] }

/** It worked; it arrived only because a person walked through it, for people have no body in Gazebo; it failed; it is not counted; or it had nothing to achieve. */
export type Outcome = 'ok' | 'through' | 'not' | 'void' | 'plain';
export interface Run { id: string; test: TestId; row: string; name: string; says: string; outcome: Outcome; file: CaseEntry }

/** The tests, in the order of the page. `rows` are the lines of a test, each with its runs beside it. */
export const TESTS = [
  { id: 'lab5-move', title: 'Round a corner, and past people', says: 'Three of Nav2’s controllers on the same route, from the same start.', ok: 'It arrived', not: 'It did not',
    rows: ['Round the end of a wall, into a room', 'A person crosses', 'A person walks towards it', 'It thinks it is 3.4 metres from where it is'] },
  { id: 'lab4-search', title: 'Fetch the red one', says: 'COCO is told a colour, not a place. It looks in the four bays, picks up the rod and brings it home.', ok: 'It came home with it', not: 'It did not',
    rows: ['Each colour in its usual bay', 'The colours mixed up', 'The colours mixed up, and the rods moved', 'Another order of looking'] },
  { id: 'lab2-kidnap', title: 'Carried away', says: 'COCO is put down somewhere else without being told, and turns on the spot for three minutes.', ok: 'It worked out where it was', not: 'It did not',
    rows: ['As COCO is set up', 'With random guesses added'] },
  { id: 'lab1-runs', title: 'The path each search found', says: 'One of our searches planned the path once, and Nav2 drove it.', ok: 'It arrived', not: 'It did not', rows: ['A*', 'Dijkstra', 'Greedy best-first'] },
  { id: 'lab3-slam', title: 'Two drives to make maps from', says: 'Two ROS 2 programs each drew maps from the same laser data.', ok: '', not: '', rows: ['Two tours'] },
  { id: 'lab2-rl-tour', title: 'Counting wheel turns, with and without a gyroscope', says: 'How far off COCO is after a long drive when it only counts how far its wheels turn, and when it has a gyroscope as well.', ok: '', not: '', rows: ['One tour'] },
] as const;
export type TestId = (typeof TESTS)[number]['id'];
export const testOf = (id: string | null) => TESTS.find((t) => t.id === id);

const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);
const no = (n: string | number) => Number(n);

function lab5(f: CaseEntry): Omit<Run, 'id' | 'test' | 'file'> {
  const [, route, controller, n] = /^lab5_(static_room|crossing|oncoming|mislocalised)_(dwb|mppi|rpp)_(\d)$/.exec(f.id)!, rows = TESTS[0].rows;
  const row = { static_room: rows[0], crossing: rows[1], oncoming: rows[2], mislocalised: rows[3] }[route]!, with_ = CONTROLLERS.find(([id]) => id === controller)![1];
  const { outcome, error_code: code, contact } = f.result, arrived = outcome === 'succeeded';
  const says = arrived ? (contact ? 'It arrived, but only because the person could walk through it: in Gazebo people have no body.' : 'It arrived.')
    : code === 103 ? 'Nav2 gave up at once: from where COCO believed it was, there was no path to follow.'
      : code === 104 ? 'It stood in front of the person until Nav2 lost patience.' : code === 105 ? 'It got stuck, and Nav2 gave up.' : 'It did not arrive.';
  return { row, name: `${row}, with ${with_}, run ${n}`, says, outcome: arrived ? (contact ? 'through' : 'ok') : 'not' };
}
function lab4(f: CaseEntry): Omit<Run, 'id' | 'test' | 'file'> {
  const [, set, k] = /^lab4_([abcd])(\d)/.exec(f.id)!, rows = TESTS[1].rows, row = { a: rows[0], b: rows[1], d: rows[2], c: rows[3] }[set]!, colour = f.result.colour ?? /_(red|green|blue|yellow)/.exec(f.id)![1];
  const name = `Fetch the ${colour} one, ${set.toUpperCase()}${k}`;
  if (f.void) return { row, name: `${name}, first try`, says: 'Not counted: recorders left running from earlier drives blocked the start, so COCO never set off. It was driven again.', outcome: 'void' };
  const looked = f.result.looked!.map((b) => b.replace('bay_', '')), { found } = f.result, home = f.result.outcome === 'COMPLETE';
  const where = `It looked in ${looked.length > 1 ? 'bays' : 'bay'} ${list(looked)}`;
  return { row, name, says: home ? `${where}, found it and came home.` : found ? `${where} and took it, but did not get home.` : `${where}, was told to stop there, and did not find it.`, outcome: home ? 'ok' : 'not' };
}
function lab2(f: CaseEntry): Omit<Run, 'id' | 'test' | 'file'> {
  const [, arm, k, again] = /^lab2_kidnap_(shipped|recovery)_k(\d)(_r2|_void\d)?$/.exec(f.id)!, row = TESTS[2].rows[arm === 'shipped' ? 0 : 1];
  const name = `Carried to place ${k}${arm === 'recovery' ? ', with random guesses' : ''}${again === '_r2' ? ', second time' : ''}`;
  if (f.void) return { row, name: `${name}, a try that failed`, says: 'Not counted: the test itself went wrong. It was repeated.', outcome: 'void' };
  const { recovered, recovery_s: after, off_m: off } = f.result;
  return { row, name, says: recovered ? `It knew where it was again after ${after!.toFixed(1)} seconds.` : `After three minutes it was still ${off!.toFixed(1)} metres wrong.`, outcome: recovered ? 'ok' : 'not' };
}
/** One recording in words. */
export function inWords(test: TestId, f: CaseEntry): Run {
  const at = { id: f.id, test, file: f };
  switch (test) {
    case 'lab5-move': return { ...at, ...lab5(f) };
    case 'lab4-search': return { ...at, ...lab4(f) };
    case 'lab2-kidnap': return { ...at, ...lab2(f) };
    case 'lab1-runs': {
      const which = f.id.replace('lab1_run_', ''), ok = f.result.outcome === 'succeeded';
      return { ...at, row: { astar: 'A*', dijkstra: 'Dijkstra', greedy: 'Greedy best-first' }[which]!, name: { astar: 'The path A* found', dijkstra: 'The path Dijkstra’s algorithm found', greedy: 'The path greedy best-first found' }[which]!, says: ok ? 'COCO arrived.' : 'COCO got stuck, and Nav2 gave up.', outcome: ok ? 'ok' : 'not' };
    }
    case 'lab3-slam': return { ...at, row: 'Two tours', name: f.id === 'lab3_s1_tour' ? 'First tour' : 'Second tour', says: 'The drive itself. Two mapping programs drew maps from it.', outcome: 'plain' };
    case 'lab2-rl-tour': return { ...at, row: 'One tour', name: 'A long drive', says: 'The solid COCO is where it really was. The outline is where AMCL believed it was, and AMCL was lost on this drive. '
      + 'The line of the filter with the gyroscope, as drawn here, is moved by that lost correction. Its own result, 0.078 metres off at the end, is measured from the drive’s first pose.', outcome: 'plain' };
  }
}
/** Every recording of the tests, in the order of their rows; what is not counted stands last in its row. */
export function runsOf(groups: readonly CaseGroup[]): Run[] {
  return TESTS.flatMap((t) => { const all = (groups.find((g) => g.id === t.id)?.casefiles ?? []).map((f) => inWords(t.id, f)); return t.rows.flatMap((row) => all.filter((r) => r.row === row).sort((a, b) => no(a.outcome === 'void' ? 1 : 0) - no(b.outcome === 'void' ? 1 : 0))); });
}
/** The controllers of the first test, which has three lines in each of its rows. */
export const CONTROLLERS = [['dwb', 'DWB'], ['mppi', 'MPPI'], ['rpp', 'Regulated Pure Pursuit']] as const;
export const linesOf = (test: TestId, runs: readonly Run[]): { name: string | null; runs: readonly Run[] }[] =>
  (test === 'lab5-move' ? CONTROLLERS.map(([id, name]) => ({ name, runs: runs.filter((r) => r.id.includes(`_${id}_`)) })) : [{ name: null, runs }]);

/** Searches recorded square by square (generated/v2/index.json; the same file also has 54 of the drives above, converted once more). */
export interface Converted { id: string; title: string; evidence: string; group: string }
/** A search's line, and where it was worked out when that was not ROS 2: the index's own evidence class says so, not this list. */
export const searchSays = (says: string, evidence: string | undefined) => (evidence === 'MODEL' ? `${says} In the browser model, not ROS 2.` : says);
export const SEARCHES: readonly { id: string; name: string; says: string }[] = [
  { id: 'lab1c_astar', name: 'A* on Nav2’s own map of costs', says: 'Recorded with the drive. It checked 7,100 squares.' },
  { id: 'lab1c_dijkstra', name: 'Dijkstra on the same map', says: 'Recorded with the drive. It checked 33,374 squares, for a path that costs the same.' },
  { id: 'lab1c_greedy', name: 'Greedy best-first on the same map', says: 'Recorded with the drive that got stuck.' },
  { id: 'costmap_0_10m', name: 'A* on that map, with squares of 10 cm', says: 'Our own search.' },
  { id: 'arena_0_10m', name: 'Dijkstra across the whole floor', says: 'Squares of 10 cm.' },
  { id: 'arena_native', name: 'Dijkstra across the whole floor, finer', says: 'Squares of 5 cm.' },
  { id: 'astar_open', name: 'A* on an empty floor', says: 'Small enough to follow every step.' },
  { id: 'dijkstra_cost_field_gz', name: 'Dijkstra where some floor costs more', says: 'A band of expensive floor lies in the way. The path goes through a gap in it.' },
  { id: 'weighted_astar_greedy_trap', name: 'Weighted A* at a dead end', says: 'It trusts its guess twice as much, and still finds the cheapest path here.' },
  { id: 'bfs_no_path', name: 'Breadth-first search with no way through', says: 'It looks at everything it can reach, then stops.' },
  { id: 'astar_turn_trap_heading', name: 'A* that knows which way COCO faces', says: 'Turning costs something too.' },
];
