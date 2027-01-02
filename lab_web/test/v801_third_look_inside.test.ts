// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1, the third look inside COCO (?view=arena): ten faults an independent checker found in real coco_lab runs.
 * Each test names its finding (I1..I10).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { caption } from '../src/arena/lens/captions';
import { SENDS } from '../src/arena/lens/controls';
import type { DrawContext } from '../src/arena/lens/draw';
import { HOVERS } from '../src/arena/lens/draw';
import { odometryEstimators, poseEstimators } from '../src/arena/lens/localise';
import '../src/arena/lens/move';
import { LensInspector } from '../src/arena/lens/panels';
import { LENS_BY_ID, layerMeaning } from '../src/arena/lens/registry';
import { FamilyStore, type FamilyBatch } from '../src/arena/lens/store';
import { costWords, searchedWords } from '../src/arena/inspect_words';
import type { PlanInfo } from '../src/arena/protocol';
import { LAB_WEB } from './helpers';

const f64 = (...v: number[]) => new Float64Array(v);
const ctx = (store: FamilyStore, tick = 10) => ({ session: { families: store, headers: new Map(), recordAt: () => null }, tick, on: () => true }) as unknown as DrawContext;

describe('I1: the Localise lens draws only localisers', () => {
  it("a map's own poses (map:truth, the SLAM methods) are not drawn as where the filter puts COCO", () => {
    const s = new FamilyStore();
    ['map:truth', 'map:odometry', 'map:belief', 'ekf_slam', 'fastslam', 'pose_graph', 'amcl@map', 'wheel_odometry@map', 'robot_localization@odom'].forEach((e, i) =>
      s.add({ channel: 'coco.estimate.pose.v1', tick: i + 1, columns: { x: f64(0), y: f64(0), theta: f64(0) }, scalars: { estimator: e } }));
    expect(poseEstimators(ctx(s))).toEqual(['mcl', 'ekf', 'amcl@map']);
    expect(odometryEstimators(ctx(s))).toEqual(['odometry', 'wheel_odometry@map']);
  });
});

describe('I2, I3: what the controls send', () => {
  it('a false belief switches a running localiser off first, or the filter would put it right', () => {
    expect(SENDS.mislocalise()).toEqual(['localise.filter=off', 'move.belief_offset=0.0,-4.0,0.0']);
    expect(SENDS.scenario('mislocalised')).toEqual(['localise.filter=off', 'move.scenario=mislocalised']);
    expect(SENDS.scenario('crossing')).toEqual(['move.scenario=crossing']);
  });
  it('the bay of its colour can be chosen again after a bay was picked', () => {
    expect(SENDS.truth('layout')).toEqual(['mission.truth=layout']);
    expect(SENDS.truth('bay_3')).toEqual(['mission.truth=bay_3']);
  });
});

describe('I4: the square inspector says what f is, never that it is g + h', () => {
  const cell = (kind: string, g: number, h: number, f: number) => ({ kind, g, h, f });
  it('A* guesses and ranks', () => {
    const said = costWords(cell('expand', 1.41, 14.41, 15.82), 'astar');
    expect(said).toContain('guesses 14.41 more');
    expect(said).toContain('ranks it at 15.82');
    expect(said).not.toContain('in all');
  });
  it('Dijkstra and breadth-first do not guess', () => {
    const d = costWords(cell('expand', 1.41, 14.41, 1.41), 'dijkstra');
    expect(d).not.toMatch(/guess|14\.41|in all/);
    expect(d).toContain('ranks it at 1.41');
    const b = costWords(cell('push', 2.83, 12, 2), 'bfs');
    expect(b).not.toMatch(/guess|12\.00|in all/);
    expect(b).toContain('2 moves from the start');
  });
  it('greedy and weighted A* guess, but rank by their own f', () => {
    expect(costWords(cell('expand', 3, 9, 9), 'greedy')).toMatch(/guesses 9\.00 more.*ranks it at 9\.00/);
    expect(costWords(cell('expand', 3, 9, 21), 'weighted_astar')).toMatch(/guesses 9\.00 more.*ranks it at 21\.00/);
  });
  it('a square of the path has no rank: its f is only g again', () => {
    expect(costWords(cell('path', 4.24, 10, 4.24), 'dijkstra')).toBe('.');
    expect(costWords(cell('path', 4.24, 10, 4.24), 'astar')).toBe('; from there it guesses 10.00 more.');
  });
});

describe('I5: a search with no geometry gives lengths in squares', () => {
  const plan = { planner: 'astar', status: 'found', summary: { expansions: 812, path_length: 19.6, path_cost: 19.6 } } as unknown as PlanInfo;
  it('in metres only when the grid has a resolution', () => {
    expect(searchedWords(plan, 0.05)).toBe('A* checked 812 squares. Its path is 1.0 metres long and costs 19.6.');
    expect(searchedWords(plan, null)).toBe('A* checked 812 squares. Its path is 19.6 squares long and costs 19.6.');
  });
  it('the recorded teaching searches are flagged, still drawn at 1 m a square', async () => {
    const { parseConverted } = await import('../src/arena/replay');
    const parse = async (id: string) => parseConverted(new Uint8Array(readFileSync(join(LAB_WEB, 'public', 'generated', 'v2', `${id}.mcap`))));
    for (const id of ['astar_open', 'dijkstra_cost_field_gz', 'weighted_astar_greedy_trap', 'astar_turn_trap_heading']) {
      const run = await parse(id);
      expect(run.world.resolution, id).toBe(1);
      expect(run.world.cells, id).toBe(true);
    }
    expect((await parse('lab1c_astar')).world.cells).toBeUndefined();
  });
});

describe('I6: random guesses are said by the kind of injection', () => {
  const store = (wSlow: number, wFast: number) => {
    const s = new FamilyStore();
    s.add({ channel: 'coco.localise.particles.update.v1', tick: 5, columns: { injected: f64(15), w_slow: f64(wSlow), w_fast: f64(wFast), p_inject: f64(0.05) }, scalars: { filter_id: 'mcl' } });
    return s;
  };
  it('fixed injection adds them always; augmented when nothing fits', () => {
    expect(caption('localise', store(0, 0), 5)).toBe('It adds 15 random guesses, as it always does.');
    expect(caption('localise', store(0.012, 0.004), 5)).toBe('Nothing fits as well as it did, so COCO adds 15 random guesses in case it is lost.');
  });
});

describe('I7, I10: the key', () => {
  it('"Places it remembers" has the colour its lines are drawn in', () => {
    expect(LENS_BY_ID.map.layers.find((l) => l.id === 'graph')!.colour).toBe('graphEdge');
  });
  it('"People" says Gazebo only of a Gazebo recording', () => {
    const actors = LENS_BY_ID.move.layers.find((l) => l.id === 'actors')!;
    expect(layerMeaning(actors, true)).toMatch(/Gazebo.*no body/);
    expect(layerMeaning(actors, false)).not.toMatch(/Gazebo|no body|can drive through them/);
    expect(layerMeaning(actors, false)).toMatch(/body/);
    const path = LENS_BY_ID.plan.layers[1];
    expect(layerMeaning(path, false)).toBe(path.meaning);
  });
});

describe('I8: every number counts bays from 1', () => {
  it('as everything else does', () => {
    const s = new FamilyStore();
    const add = (channel: string, columns: FamilyBatch['columns']) => s.add({ channel, tick: 3, columns, scalars: {} });
    add('coco.decide.search.belief.v1', { region: f64(0, 1, 2, 3), probability: f64(0.1, 0.2, 0.3, 0.4) });
    add('coco.decide.search.action.v1', { region: f64(2), expected_cost: f64(4.5), reason: ['least expected metres'] });
    add('coco.decide.search.observation.v1', { region: f64(0), found: [false] });
    const html = renderToStaticMarkup(createElement(LensInspector, { lens: LENS_BY_ID.decide, store: s, tick: 3 }));
    expect(html).not.toContain('bay 0');
    for (const b of ['bay 1', 'bay 2', 'bay 3', 'bay 4']) expect(html).toContain(`<dt>${b}</dt>`);
    expect(html).toContain('<dt>chosen bay</dt><dd>3</dd>');
    expect(html).toContain('<dt>looked in bay</dt><dd>1</dd>');
  });
});

describe('I9: hovering a recorded Lab 5 drive', () => {
  it("names one of Nav2's candidates, never the chosen trajectory's NaN row", () => {
    const s = new FamilyStore();
    const cand = (id: string, v: number, cost: number) => s.add({ channel: 'coco.control.local.candidates.v1', tick: 10, scalars: { controller_id: id },
      columns: { traj_offset: f64(0), traj_len: f64(2), traj_x: f64(0, 1), traj_y: f64(0, 0), v: f64(v), w: f64(0), cost: f64(cost), rejection: [''], valid: [true], critic_scores: f64() } });
    cand('lab5_crossing_dwb_1', 0.3, 5);
    cand('lab5_crossing_dwb_1/chosen', NaN, NaN);
    const said = HOVERS.move!(ctx(s), 1, 0);
    expect(said).toContain('candidate 0: v 0.30 m/s');
    expect(said).not.toContain('NaN');
  });
});
