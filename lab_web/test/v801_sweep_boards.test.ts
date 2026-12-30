// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1 sweep, the boards: what the Leaderboard and Benchmarks pages say about the sets of routes is held to the sets,
 * the rounds and the runs it describes (B3, B5, B6, B7, B9; the ranking B1 and the guide B8/B11 in lab_web/tools/).
 */
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { kept } from '../src/workbench/Benchmarks';
import { CORRECTED } from '../src/workbench/Leaderboard';
import { SETS, notDrawn } from '../src/workbench/sets';
import { LAB_WEB, REPO } from './helpers';

const src = (f: string) => readFileSync(join(LAB_WEB, 'src/workbench', f), 'utf-8');
const json = (path: string) => JSON.parse(readFileSync(join(REPO, path), 'utf-8'));

describe('v8.0.1: the Leaderboard', () => {
  it('says under the driving tables that time and the tightest gap count only the drives that arrived (B3)', () => {
    // tools/r2/leaderboard.py score(): time_s and min_clearance_m are medians over the successful records only
    const py = readFileSync(join(REPO, 'tools/r2/leaderboard.py'), 'utf-8');
    expect(py).toMatch(/out\['time_s'\] = _q\(\[r\['metrics'\]\['time_s'\] for r in ok\]\)/);
    expect(src('Leaderboard.tsx')).toMatch(/fam === 'control' && ' Time and least room count only the drives that arrived, so a method that arrives on fewer and shorter routes can look quicker\.'/);
  });
});

describe('v8.0.1: the words for the sets', () => {
  it('the corridor set promises nothing on both sides (B5)', () => {
    expect(SETS['ctrl-corridor-30']).toEqual({ name: 'Long stretches along walls', says: '30 routes with at least 4 m close to a wall or a rack.' });
    expect(Object.values(SETS).map((s) => s.name).join(' ')).not.toMatch(/passage/i);
  });

  it('the whole job says that three of its six deliveries are the same round (B6)', () => {
    const phone = json('coco_lab/coco_lab/levels/coco_depot_v1.fetch_rush.r5.json').rounds.phone as Record<string, Record<string, unknown>>;
    const same = Object.values(phone).map((r) => JSON.stringify(Object.fromEntries(Object.entries(r).filter(([k]) => k !== 'reference').sort(([a], [b]) => a.localeCompare(b)))));
    const scenarios = json('coco_lab/coco_lab/benchmarks/task-fetch-10.v1.json').scenarios as { game: string }[];
    const rush = scenarios.filter((s) => s.game === 'fetch_rush').length, distinct = new Set(same).size;
    expect([rush, same.length, distinct, distinct + scenarios.length - rush]).toEqual([6, 6, 4, 8]);
    expect(SETS['task-fetch-10'].says).toContain('Three of the six are the same round, so there are eight different ones.');
  });

  it('the maps say what they leave out: the ramps, and in the Depot the edge of the raised floor (B9)', () => {
    expect(json('worlds/coco_arena_v1.json').ramps.centres_y).toHaveLength(4);
    expect(notDrawn('coco_arena_v1')).toBe('The four ramps are not drawn; A* may not use them and goes round.');
    for (const w of ['coco_depot_v1', 'coco_depot_clutter_v1']) expect(notDrawn(w)).toMatch(/edge of the raised floor and the sides of its ramp are not drawn; A\* goes round them/);
    expect(src('sets.tsx')).toMatch(/Each line is the route A\* finds\. The brighter the line, the more routes use it\. \$\{notDrawn\(set\.world\)\}/);
  });
});

describe('v8.0.1: Kept back on the Benchmarks page (B7)', () => {
  it('promises new routes only where a method can be sent in, and says Nothing where none are kept', () => {
    const n = (id: string): number => json(`coco_lab/coco_lab/benchmarks/${id}.v1.json`).held_out.n;
    expect(src('Benchmarks.tsx')).toContain('s ? kept(s.held_out.n, boards.length > 0)');
    expect(kept(n('task-fetch-10'), false)).toBe('Nothing: these are all there are.');
    expect(json('coco_lab/coco_lab/benchmarks/multi-depot-30.v1.json').families).toEqual(['multirobot']);   // (no board, so nothing is promised)
    expect(kept(n('multi-depot-30'), false)).not.toMatch(/drawn afresh|sends in a method/);
    expect(kept(n('depot-nav-100'), true)).toMatch(/drawn afresh when somebody sends in a method/);
  });
});

describe('Theta*: what its own file says wrong is put right beside it, and the file stays as it is (Gautham, 2026-12-30)', () => {
  const file = readFileSync(new URL('../../leaderboard/submissions/depot-nav-100/theta_star/algorithm.py', import.meta.url), 'utf-8'), grid = readFileSync(new URL('../../coco_lab/coco_lab/grid.py', import.meta.url), 'utf-8');
  const stored = JSON.parse(readFileSync(new URL('../../leaderboard/results/depot-nav-100/theta_star/result.json', import.meta.url), 'utf-8'));
  it('its file has the checksum that the stored runs carry', () => {
    expect(createHash('sha256').update(file).digest('hex')).toBe(stored.entry.code_sha256);
  });
  it('it takes the mean of both squares, the grid planners the one that is entered, and the page says so', () => {
    expect(file).toContain('weight * (cost(*a) + cost(*b))'); expect(file).toContain('/ 2.0 / 252.0');
    expect(grid).toContain('edge_cost(a -> b) = base_cost(move) * (1 + cost_weight * cost[b] / cost_scale)');
    expect(file).toContain('as the grid planners price each step');   // the sentence that is wrong
    expect(CORRECTED['depot-nav-100/theta_star']).toMatch(/^It takes the mean of both squares\. .* take the square that is entered\. The comment in its file, that both do the same, is wrong\.$/);
  });
});
