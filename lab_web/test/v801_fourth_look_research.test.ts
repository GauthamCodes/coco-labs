// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1, the fourth look at Recordings, Datasets and the answers of Research: sentences that said more, or other, than
 * their data. Each test reads what the sentence stands on, so the words and the data can only change together.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { intro, QUESTIONS, roundName } from '../src/research/Recordings';
import { runsOf, searchSays, SEARCHES, type CaseGroup, type Converted } from '../src/research/recordings';
import { size } from '../src/workbench/Datasets';
import { NUMBERS, tally, WORDS } from '../src/workbench/answers';

const LAB_WEB = join(__dirname, '..'), REPO = join(LAB_WEB, '..');
const read = (...p: string[]) => readFileSync(join(...p), 'utf-8');
const json = (...p: string[]) => JSON.parse(read(...p));
const plain = (s: string) => s.replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
const src = (p: string) => plain(read(LAB_WEB, 'src', p));
const groups = (json(LAB_WEB, 'public', 'generated', 'casefiles', 'cases.json') as { groups: CaseGroup[] }).groups, runs = runsOf(groups);
const results = read(REPO, 'docs', 'RESULTS.md');

describe('Recordings', () => {
  it('R1: the question about Nav2’s planner asks only what was compared, the cost of its path', () => {
    expect(results).toContain('Cell sequences are not compared');
    const q = QUESTIONS.find((x) => x.id === 'astar-myth')!;
    expect(q.name).toBe('Does Nav2’s planner find a path as cheap as the textbook’s?');
    expect(q.name).not.toMatch(/same path/);
  });

  it('R2: the try of B3 that is not counted says what went wrong, and that it was driven again', () => {
    const at = results.indexOf('**Void:** `B3_colours_s7_red.void-1`'), said = plain(results.slice(at, at + 600));
    expect(said).toContain('`ros2 bag record` processes from earlier runs had outlived them');
    expect(said).toContain('B3 was rerun');
    const b3 = runs.filter((r) => r.id.startsWith('lab4_b3_'));
    expect(b3.map((r) => r.outcome).sort()).toEqual(['ok', 'void']);
    expect(b3.find((r) => r.outcome === 'void')!.says).toBe('Not counted: recorders left running from earlier drives blocked the start, so COCO never set off. It was driven again.');
    expect(src('research/recordings.ts')).not.toContain('the recorder did not start');
  });

  it('R4: the tours say what was drawn from them without saying where it is', () => {
    for (const r of runs.filter((x) => x.test === 'lab3-slam')) expect(r.says, r.id).toBe('The drive itself. Two mapping programs drew maps from it.');
  });

  it('R5: each row of the maps has its round, so no two rows read the same', () => {
    const maps = groups.find((g) => g.id === 'lab3-slam')!.backends!;
    expect(new Set(maps.map((b) => b.round))).toEqual(new Set(['r1', 'r2', 'sync']));
    expect(results).toContain('(async node in rounds r1, r2; the SYNC node with the same params in round\n`sync`)');
    const rows = maps.map((b) => [b.backend, b.drive, b['loop closure'], roundName(String(b.round))].join());
    expect(new Set(rows).size).toBe(rows.length);
    expect(['r1', 'r2', 'sync'].map(roundName)).toEqual(['round 1', 'round 2', 'round 3, every scan']);
    // (beside the tour, not in a column of its own: with six the table did not fit a phone held upright)
    expect(src('research/Recordings.tsx')).toContain("{b.drive === 's1_tour' ? 'first' : 'second'}, {roundName(String(b.round))}</td>");
  });

  it('R6: the page counts recordings, and says how many are not counted', () => {
    const voids = runs.filter((r) => r.outcome === 'void');
    expect([runs.length, voids.length]).toEqual([100, 4]);
    expect(intro(runs)).toBe('100 recordings of COCO’s ROS 2 software in the Gazebo simulator, good and bad. 4 of them are not counted, because the test itself went wrong. Each mark is one recording. Open one to watch it again.');
    expect(intro(runs.filter((r) => r.outcome !== 'void'))).not.toMatch(/not counted/);
  });

  it('R8: a search worked out in the browser model says so, from the index’s own evidence class', () => {
    const index = (json(LAB_WEB, 'public', 'generated', 'v2', 'index.json') as { runs: Converted[] }).runs, of = new Map(index.map((r) => [r.id, r.evidence]));
    const model = SEARCHES.filter((s) => of.get(s.id) === 'MODEL').map((s) => s.id);
    expect(model).toEqual(['costmap_0_10m', 'arena_0_10m', 'arena_native', 'astar_open', 'dijkstra_cost_field_gz', 'weighted_astar_greedy_trap', 'bfs_no_path', 'astar_turn_trap_heading']);
    for (const s of SEARCHES) expect(searchSays(s.says, of.get(s.id)), s.id).toBe(of.get(s.id) === 'MODEL' ? `${s.says} In the browser model, not ROS 2.` : s.says);
    expect(searchSays('Our own search.', undefined)).toBe('Our own search.');
    expect(src('research/parts.tsx')).toContain('generated/v2/index.json');
    expect(src('research/Recordings.tsx')).toContain('searchSays(s.says, evidence.get(s.id))');
  });
});

describe('Datasets', () => {
  it('R3: the fixed sets say they are the browser model, as every one of their files is', () => {
    const sets = (json(LAB_WEB, 'public', 'generated', 'r1', 'datasets.json') as { datasets: { kind: string; files: { evidence: string }[] }[] }).datasets.filter((d) => d.kind === 'benchmark');
    expect(sets.length).toBeGreaterThan(0);
    for (const d of sets) for (const f of d.files) expect(f.evidence).toBe('MODEL');
    expect(src('workbench/Datasets.tsx')).toContain('in the browser model');
  });

  it('R7: a size in kB is in thousands of bytes, as on the page of a recording', () => {
    expect([size(999), size(65912), size(999_499), size(1_500_000)]).toEqual(['1 kB', '66 kB', '999 kB', '1.5 MB']);
    expect(src('workbench/Datasets.tsx')).not.toContain('1024');
  });
});

describe('The answers', () => {
  it('R9: a drive that only one method finished counts for that one', () => {
    const d = NUMBERS['corner-time'];
    expect(WORDS['corner-time'].bothOnly).toBe(true);
    expect([d.ok, [d.alone.a, d.alone.b]]).toEqual([[27, 18], [10, 1]]);
    expect(tally('corner-time')).toEqual({ first: 21, second: 6, none: 3 });
    const rest = WORDS['corner-time'].rest!(tally('corner-time'));
    expect(rest).toBe('DWA did better on 21 drives, Regulated Pure Pursuit on 6. A drive that only one of them finished counts for that one.');
    expect(src('workbench/TwoPictures.tsx')).not.toContain('One block for every run');
  });

  it('R10: the drives in ROS 2 are counted as those that can be compared', () => {
    const page = src('workbench/AnswerPage.tsx');
    expect(page).toContain('can be compared with ROS 2');
    expect(page).not.toContain('were also recorded in ROS 2');
    const gap = json(LAB_WEB, 'public', 'generated', 'r3', 'same_ends.json');
    expect([gap.control['ctrl-corners-30'].dwb.n, gap.left_out.control['ctrl-corners-30'].length]).toEqual([15, 5]);
  });
});
