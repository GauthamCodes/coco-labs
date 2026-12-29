// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1, two leftovers: the Move lens's hover over a person says what the key says (I10), and a run opened from the
 * results table of an experiment that varies a setting names the value that run had, not the experiment's base (F3).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { DrawContext } from '../src/arena/lens/draw';
import { HOVERS } from '../src/arena/lens/draw';
import '../src/arena/lens/move';
import { LENS_BY_ID, layerMeaning } from '../src/arena/lens/registry';
import { FamilyStore } from '../src/arena/lens/store';
import { differing, tableAlgorithms } from '../src/compare/experiment_mode';

const LAB_WEB = join(__dirname, '..');
const src = (...p: string[]) => readFileSync(join(LAB_WEB, 'src', ...p), 'utf-8').replace(/\s+/g, ' ');
const actors = LENS_BY_ID.move.layers.find((l) => l.id === 'actors')!;
const ctx = (stack: boolean | undefined) => ({ session: { families: new FamilyStore(), headers: new Map(), recordAt: () => ({ actors: [[1, 2, 0.25]] }) },
  tick: 10, on: () => true, ...(stack === undefined ? {} : { stack }) }) as unknown as DrawContext;

describe('the hover over a person says what the key says', () => {
  it('in the model: they have a body here', () => {
    for (const said of [HOVERS.move!(ctx(false), 1, 2)!, HOVERS.move!(ctx(undefined), 1, 2)!]) {
      expect(said).toContain('actor at (1.00, 2.00)');
      expect(said).toContain(layerMeaning(actors, false));
      expect(said).not.toContain('Gazebo');
    }
  });
  it('in a recording from Gazebo: they have none', () => {
    const said = HOVERS.move!(ctx(true), 1, 2)!;
    expect(said).toContain(layerMeaning(actors, true));
    expect(said).not.toContain('body radius');
  });
  it('the scene tells the hover what InspectPage tells the key: a recording whose evidence is STACK', () => {
    const scene = src('arena', 'sceneCore.ts');
    expect(scene).toContain("stackRef.current = mode === 'recording' && converted?.evidence === 'STACK'");
    expect(scene).toMatch(/HOVERS\[lensRef\.current\]\?\.\(\{[^}]*stack: stackRef\.current/);
  });
});

describe('a run from the results table of a sweep names its own point', () => {
  // plan order: sweep point, then algorithm, then scenario (coco_lab.experiments.plan)
  const plan = { spec: { family: 'planning', algorithms: [
    { id: 'a', name: 'astar', params: { inflation_radius: 0.3 } },
    { id: 'w', name: 'weighted_astar', params: { inflation_radius: 0.5, heuristic_weight: 1.5 } }] },
  scenarios: [{}, {}, {}], sweep_points: [{ inflation_radius: 0.2, heuristic_weight: 2 }, { inflation_radius: 0.4, heuristic_weight: 3 }] };

  it('takes the point of the run, where the setting applies to the method', () => {
    // run 7: point 1, astar, scenario 1; run 10: point 1, weighted_astar, scenario 1
    const got = tableAlgorithms(plan, [7, 10]);
    expect(got.map((a) => a.id)).toEqual(['a', 'w']);
    expect(got[0].params).toEqual({ inflation_radius: 0.4 });   // heuristic_weight does nothing for A*
    expect(got[1].params).toEqual({ inflation_radius: 0.4, heuristic_weight: 3 });
    expect(differing(got.map((a) => a.params))).toEqual(['heuristic_weight']);
  });
  it('without a sweep, each set-up keeps its own settings', () => {
    const got = tableAlgorithms({ ...plan, sweep_points: [{}] }, [1, 4]);
    expect(got.map((a) => a.params)).toEqual([plan.spec.algorithms[0].params, plan.spec.algorithms[1].params]);
  });
  it('Compare shows these', () => {
    const hook = src('compare', 'useCompare.ts');
    expect(hook).toContain('const algos = tableAlgorithms(plan, indices)');
    expect(hook).toContain('setTable(algos)');
  });
});
