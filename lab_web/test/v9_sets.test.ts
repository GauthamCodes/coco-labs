// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: the ready-made sets of routes, as a reader meets them. Each line of words is held to the set it describes
 * (coco_lab/benchmarks, frozen in COCO-Bench v1), every route on a map to the start, the goal and the length of its
 * scenario, and every way a run can end has words in the Studio.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ENDED } from '../src/studio/words';
import { RULE } from '../src/workbench/Leaderboard';
import { KIND, SETS } from '../src/workbench/sets';
import { META, type Family } from '../src/workbench/spec';
import { LAB_WEB, REPO } from './helpers';

interface Scenario {
  id: string; start: number[]; goal: number[]; start_zone?: string | null; pair?: string; actor_rule?: string; config?: string[]; game?: string;
  kidnap?: number[]; kidnap_at_s?: number; active?: { explore: string }; robots?: { start: number[]; goal: number[] }[]; features: Record<string, number | string>;
}
const json = (path: string) => JSON.parse(readFileSync(path, 'utf-8'));
const suite = (id: string) => json(join(REPO, 'coco_lab/coco_lab/benchmarks', `${id}.v1.json`)) as { world: string | null; families: Family[]; scenarios: Scenario[] };
const of = (id: string) => suite(id).scenarios, feature = (id: string, name: string) => of(id).map((s) => s.features[name] as number), says = (id: string) => SETS[id].says;
const ends = (s: Scenario) => JSON.stringify([s.start, s.goal]);

describe('V9: the leaderboard', () => {
  it('says how methods are placed as the ranking does it (tools/r2/leaderboard.py)', () => {
    // the first `return` is the one of its helper, which rounds a median (v8.0.1)
    const rank = /def rank\(r\):([\s\S]*?)\ndef index/.exec(readFileSync(join(REPO, 'tools/r2/leaderboard.py'), 'utf-8'))![1].split('return ').slice(2);
    const words: Record<string, RegExp> = { success_rate: /most|most often/, path_ratio: /shorter path/, time_s: /shorter time/, min_clearance_m: /more room/, expansions: /fewer squares/, final_err_xy_m: /smaller error at the end/ };
    for (const [i, fam] of ['planning', 'control', 'localisation'].entries()) {
      const by = [...rank[i].matchAll(/'(success_rate|path_ratio|time_s|min_clearance_m|expansions|final_err_xy_m)'/g)].map((m) => m[1]);
      const at = by.map((k) => RULE[fam].search(words[k]));
      expect([fam, at.every((x) => x >= 0), [...at].sort((a, b) => a - b)]).toEqual([fam, true, at]);
      expect(Object.entries(words).filter(([k, re]) => !by.includes(k) && re.test(RULE[fam])).map(([k]) => k)).toEqual([]);
    }
  });
});

describe('V9: the words for each set of routes', () => {
  it('every set has a name of its own and a line of words, and nothing else does', () => {
    expect(Object.keys(SETS).sort()).toEqual(META.suitesV1.map((s) => s.id).sort());
    expect(new Set(Object.values(SETS).map((s) => s.name)).size).toBe(META.suitesV1.length);
    for (const s of META.suitesV1) { expect(s.n).toBe(of(s.id).length); for (const f of s.families) expect(KIND[f]).toBeTruthy(); }
  });

  it('a number of routes, drives or rounds in the words is the number there are', () => {
    const word: Record<string, number> = { Ten: 10 };
    for (const [id, s] of Object.entries(SETS)) {
      const [, how, what] = /(?:The same |^)(\d+|Ten) (routes|drives|times|rounds)/.exec(s.says) ?? [];
      const n = word[how] ?? Number(how);
      expect([id, id === 'ctrl-dynamic-30' ? 2 * n : n, what]).toEqual([id, of(id).length, expect.any(String)]);
    }
  });

  it('what is special about each set is so for every route in it', () => {
    expect([new Set(of('depot-nav-100').map((s) => s.start_zone)).size, says('depot-nav-100')]).toEqual([6, expect.stringContaining('six zones they start in')]);
    expect(Math.min(...feature('depot-long-50', 'path_length_m'))).toBeGreaterThanOrEqual(35);
    expect(Math.min(...feature('depot-long-50', 'zones'))).toBeGreaterThanOrEqual(3);
    expect(says('depot-long-50')).toMatch(/35 m or more, through at least three zones/);
    expect([json(join(REPO, 'worlds/coco_depot_clutter_v1.json')).kit.filter((o: { id: string; kind: string }) => o.kind === 'pallet' && /clutter/.test(o.id)).length, says('depot-clutter-50')]).toEqual([24, expect.stringContaining('24 pallets')]);
    expect(Math.min(...feature('ctrl-corners-30', 'turns'))).toBeGreaterThanOrEqual(5);
    expect(says('ctrl-corners-30')).toContain('at least five turns');
    expect(Math.min(...feature('ctrl-corridor-30', 'narrow_run_m'))).toBeGreaterThanOrEqual(4);
    expect(says('ctrl-corridor-30')).toContain('at least 4 m');
    const twice = of('ctrl-dynamic-30');
    expect([new Set(twice.map((s) => s.pair)).size, twice.filter((s) => s.actor_rule === 'yield').length]).toEqual([15, 15]);
    for (const p of new Set(twice.map((s) => s.pair))) expect(new Set(twice.filter((s) => s.pair === p).map(ends)).size).toBe(1);
  });

  it('knowing where it is: a known start, an unknown one, and being put down elsewhere', () => {
    for (const s of of('loc-track-30')) expect([s.config, s.kidnap]).toEqual([undefined, undefined]);
    for (const s of of('loc-global-20')) expect(s.config).toContain('localise.mcl.init=global');
    for (const s of of('loc-kidnap-20')) expect([s.kidnap_at_s, s.kidnap?.length]).toEqual([12, 2]);
    expect(says('loc-kidnap-20')).toContain('After 12 seconds');
    for (const [id, same] of [['loc-global-active-20', 'loc-global-20'], ['loc-kidnap-active-20', 'loc-kidnap-20']]) {
      expect(of(id).map(ends)).toEqual(of(same).map(ends));
      for (const s of of(id)) expect(s.active?.explore).toBe('rotate');
    }
  });

  it('several robots, and the whole job', () => {
    expect(new Set(of('multi-depot-30').map((s) => s.robots!.length))).toEqual(new Set([2, 3, 4]));
    const way = (r: { start: number[]; goal: number[] }) => { const [x, y] = [r.goal[0] - r.start[0], r.goal[1] - r.start[1]], d = Math.hypot(x, y); return [x / d, y / d]; };
    const against = of('multi-depot-30').filter((s) => s.robots!.some((r) => s.robots!.some((q) => { const [a, b] = [way(r), way(q)]; return a[0] * b[0] + a[1] * b[1] < -.7; })));
    expect([against.length > 15, says('multi-depot-30')]).toEqual([true, expect.stringContaining('often against each other')]);
    const jobs = of('task-fetch-10');
    expect([jobs.filter((s) => s.game === 'fetch_rush').length, jobs.filter((s) => s.game === 'fetch_colour').length]).toEqual([6, 4]);
    // that three are the same is counted in v801_sweep.test.ts and v801_sweep_boards.test.ts
    expect(says('task-fetch-10')).toBe('Ten rounds of finding something and delivering it: six deliveries of two things, and the four coloured rods. Three of the six are the same round, so there are eight different ones.');
  });
});

describe('V9: the maps of the sets', () => {
  const drawn = json(join(LAB_WEB, 'public/generated/r1/sets.json')) as { floors: Record<string, { size: number[]; origin: number[] }>; sets: Record<string, { world: string; routes: number[][][]; put_down?: number[][] }> };

  it('every set has its map, on its own floor, with one route for every scenario', () => {
    for (const { id } of META.suitesV1) {
      const s = suite(id), d = drawn.sets[id];
      expect([id, Object.keys(drawn.floors)]).toEqual([id, expect.arrayContaining([d.world])]);
      if (s.world) expect(d.world).toBe(s.world);
      if (id !== 'task-fetch-10') expect([id, d.routes.length]).toEqual([id, s.scenarios.length]);
    }
  });

  it('each line starts and ends where its scenario does, and is as long as the set says', () => {
    let moved = 0;
    for (const { id } of META.suitesV1.filter((s) => !s.families.includes('multirobot') && !s.families.includes('fulltask'))) {
      of(id).forEach((s, i) => {
        const [r] = drawn.sets[id].routes[i], cm = (p: number[]) => p.slice(0, 2).map((v) => 100 * v), a = cm(s.start), b = cm(s.goal);
        const off = Math.max(Math.hypot(r[0] - a[0], r[1] - a[1]), Math.hypot(r[r.length - 2] - b[0], r[r.length - 1] - b[1]));
        if (off > 15) moved++;                                                          // a start or goal inside something moves to the nearest free square, as in the model
        let long = 0;
        for (let k = 2; k < r.length; k += 2) long += Math.hypot(r[k] - r[k - 2], r[k + 1] - r[k - 1]);
        if (!s.kidnap) expect([id, s.id, Math.abs(long / 100 - (s.features.path_length_m as number)) < .02 * long / 100 + .1]).toEqual([id, s.id, true]);
      });
    }
    expect(moved).toBe(0);
  });

  it('where COCO is put down is where the drive says', () => {
    for (const id of ['loc-kidnap-20', 'loc-kidnap-active-20']) expect(drawn.sets[id].put_down!.map((p) => p.map(Math.round))).toEqual(of(id).map((s) => s.kidnap!.map((v) => Math.round(100 * v))));
  });
});

describe('V9: how a run ended, in the Studio', () => {
  it('every status that a run of this kind can have has words', () => {
    for (const family of ['planning', 'control', 'localisation'] as const) expect([family, META.statuses[family].filter((s) => !ENDED[family][s])]).toEqual([family, []]);
  });
});
