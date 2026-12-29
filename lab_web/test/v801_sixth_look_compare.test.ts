// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1, the sixth look at Compare and Fleet: faults where the page said other than its data, or stopped working.
 * Each test reads what the page stands on, so the words and the data can only change together.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ReplayFrame } from '../src/arena/protocol';
import { sharedSeed } from '../src/compare/CompareWorkspace';
import { differing, lockstep, paneLabels } from '../src/compare/experiment_mode';
import { countNames, fitNames, methodNames } from '../src/compare/useCompare';
import { frameTime, OUTCOME, outcomeText, sideTitles } from '../src/fleet/fleet_model';
import type { RunRecord } from '../src/workbench/pool';

const LAB_WEB = join(__dirname, '..'), REPO = join(LAB_WEB, '..');
const plain = (s: string) => s.replace(/\s+/g, ' ');
const raw = (...p: string[]) => readFileSync(join(LAB_WEB, 'src', ...p), 'utf-8'), src = (...p: string[]) => plain(raw(...p));
const named = (id: string) => ({ astar: 'A*', dijkstra: 'Dijkstra' } as Record<string, string>)[id] ?? id;

describe('Compare', () => {
  it('F1: a lone method, from a one-method row of the table, becomes two before anything is asked of the worker', () => {
    expect(fitNames('global', ['astar'])).toEqual(['astar', 'dijkstra']);
    expect(fitNames('global', ['dijkstra'])).toEqual(['dijkstra', 'astar']);
    expect(fitNames('control', ['rpp'])).toEqual(['rpp', 'dwa']);
    expect(fitNames('global', ['greedy', 'bfs'])).toEqual(['greedy', 'bfs']);
    expect(countNames('global', ['astar'], 2)).toEqual(['astar', 'dijkstra']);
    expect(countNames('global', ['astar'], 4)).toEqual(['astar', 'dijkstra', 'greedy', 'weighted_astar']);
    expect(countNames('global', ['bfs', 'greedy', 'astar', 'dijkstra'], 2)).toEqual(['bfs', 'greedy']);
    expect(methodNames('global', ['astar'], 0, 'bfs')).toEqual(['bfs', 'astar']);
    expect(methodNames('global', ['astar', 'dijkstra'], 1, 'greedy')).toEqual(['astar', 'greedy']);
    for (const n of [countNames('global', ['astar'], 2), methodNames('global', ['astar'], 0, 'bfs')]) expect([2, 4]).toContain(n.length);
  });

  it('F1: a request the worker refuses at once ends the wait and says why', () => {
    const run = plain(raw('compare', 'useCompare.ts').match(/const run = [\s\S]*?\n {2}};/)![0]);
    expect(run).toMatch(/try \{[^}]*compareMany[\s\S]*compareLoop[\s\S]*\} catch \(e\) \{ setError\(\(e as Error\)\.message\); setBusy\(false\); \}/);
  });

  it('F2: a replayed drive shows the distance driven so far, and the run’s own total once it is over', () => {
    const f = (x: number, y: number, tick: number): ReplayFrame => ({ pose: [x, y, 0], truth: [x, y, 0], hash: '', tick });
    const record = (path: number) => ({ status: 'succeeded', success: true, metrics: { path_length_m: path, min_clearance_m: .3, compute_ms: 1 } }) as unknown as RunRecord;
    const h = lockstep([[f(0, 0, 1), f(3, 0, 2), f(3, 4, 3)], [f(0, 0, 1), f(1, 0, 2)]], [record(7.01), record(1.02)]);
    expect(h.map((t) => t[0].summary.path_length_m)).toEqual([0, 3, 7.01]);
    expect(h.map((t) => t[1].summary.path_length_m)).toEqual([0, 1.02, 1.02]);
    expect(h.map((t) => t[0].status)).toEqual(['running', 'running', 'succeeded']);
    expect(h[0][0].summary.success).toBeUndefined();
  });

  it('F3: two set-ups of one method are told apart by their ids, and only the settings that differ are named', () => {
    expect(paneLabels(['astar', 'dijkstra'], null, named)).toEqual(['A*', 'Dijkstra']);
    expect(paneLabels(['astar', 'astar'], [{ id: 'tight', name: 'astar', params: { inflation_radius: .3 } }, { id: 'loose', name: 'astar', params: { inflation_radius: .9 } }], named)).toEqual(['A*, tight', 'A*, loose']);
    expect(paneLabels(['astar', 'dijkstra'], [{ id: 'astar', name: 'astar', params: { r: 1 } }, { id: 'dijkstra', name: 'dijkstra', params: { r: 1 } }], named)).toEqual(['A*', 'Dijkstra']);
    expect(paneLabels(['astar', 'dijkstra'], [{ id: 'astar_wide', name: 'astar', params: { r: 2 } }, { id: 'dijkstra', name: 'dijkstra', params: { r: 1 } }], named)).toEqual(['A*, astar_wide', 'Dijkstra']);
    expect(differing([{ a: 1, b: 2 }, { a: 1, b: 3 }])).toEqual(['b']);
    expect(differing([{ a: 1 }, { a: 1 }])).toEqual([]);
  });

  it('F3: a run from the table keeps its own settings: no sliders that are not its own, no sentence that is not true of it', () => {
    const page = src('compare', 'CompareWorkspace.tsx'), hook = src('compare', 'useCompare.ts');
    expect(page).toMatch(/family !== 'localise' && !m\.table && <fieldset/);
    expect(page).toMatch(/\{!m\.table && ' What the squares cost is worked out once/);
    expect(page).toContain('These are the experiment’s own settings');
    expect(hook).toMatch(/const algos = tableAlgorithms\(plan, indices\)[^;]*; [^]*?setTable\(algos\)/);   // with a sweep, each run's own point (test/v801_leftovers.test.ts)
    expect(hook).toMatch(/const run = \([^)]*\) => \{ const c = client\.current; if \(!state\.current \|\| !c\) return; setTable\(null\); setRoute\(null\);/);
    expect(page).toMatch(/m\.table \? m\.opened!\.spec : experimentFromCompare/);
  });

  it('F4: the seed is named only where it is seed 1', () => {
    expect(sharedSeed(true)).toBe('the random numbers (seed 1)');
    expect(sharedSeed(false)).toBe('the random numbers: they share the route’s own seed');
    expect(src('compare', 'CompareWorkspace.tsx')).toContain('{sharedSeed(m.source.kind === \'live\' && !m.table)}');
  });
});

describe('Fleet', () => {
  it('F5: coco_lab.fleet no longer says that the room rule keeps every two bodies apart', () => {
    const py = plain(readFileSync(join(REPO, 'coco_lab', 'coco_lab', 'fleet.py'), 'utf-8'));
    expect(py).not.toContain('in adjacent cells keep 0.16 m apart');
    expect(py).toContain('It does not keep every two bodies apart');
  });

  it('F6: the same planner on both sides has two titles, and the table has no two columns with one key', () => {
    expect(sideTitles(['cbs', 'cbs'])).toEqual(['They plan together (CBS) (1)', 'They plan together (CBS) (2)']);
    expect(sideTitles(['independent', 'cbs'])).toEqual(['Each plans alone (A*)', 'They plan together (CBS)']);
    const page = src('fleet', 'FleetApp.tsx');
    expect(page).not.toMatch(/key=\{d\.title\}/);
  });

  it('F7: frame k of a replay is the pose after tick 2k+1, so the clock says (2k+1)·0.1 s', () => {
    expect([0, 1, 2, 10].map((k) => frameTime(k, .2))).toEqual([.1, .3, .5, 2.1].map((t) => expect.closeTo(t, 9)));
    expect(src('fleet', 'FleetApp.tsx')).toContain('frameTime(turn.current, dt)');
  });

  it('F7: every way a fleet run can end has its words', () => {
    for (const s of ['succeeded', 'deadlock', 'stalled', 'timeout', 'no_solution', 'budget', 'unreachable', 'blocked', 'error']) {
      expect(OUTCOME[s], s).toBeTruthy();
      expect(outcomeText(s, { makespan_s: 1, deadlocked_robots: 2 }), s).not.toBe(s);
    }
    expect(outcomeText('timeout', {})).toBe('Not everybody arrived before the run’s time was up.');
  });
});
