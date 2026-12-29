// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1, the ninth look at the Case Files: words that said other than the picture, links that went nowhere or to the
 * other arm, and an outline drawn from another pose than the laser. Each test reads what the page stands on.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { create } from '@bufbuild/protobuf';
import { describe, expect, it } from 'vitest';

import { parseConverted } from '../src/arena/replay';
import { scanPose } from '../src/arena/replay_case';
import { evidenceHref } from '../src/learn/evidence';
import { inWords, type CaseGroup } from '../src/research/recordings';
import { WorldGridSchema } from '../src/schemas/gen/coco/world/v1/world_pb';

const LAB_WEB = join(__dirname, '..'), REPO = join(LAB_WEB, '..');
const read = (...p: string[]) => readFileSync(join(...p), 'utf-8');
const plain = (s: string) => s.replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
const src = (...p: string[]) => plain(read(LAB_WEB, 'src', ...p));
const groups = (JSON.parse(read(LAB_WEB, 'public', 'generated', 'casefiles', 'cases.json')) as { groups: CaseGroup[] }).groups;
const entry = (id: string) => groups.flatMap((g) => g.casefiles).find((c) => c.id === id)!;
const grid = create(WorldGridSchema, { mapId: 'm', width: 1, height: 1, resolution: 1, occupancy: new Uint8Array(1), blocked: new Uint8Array(1) });
const load = (id: string) => parseConverted(new Uint8Array(readFileSync(join(LAB_WEB, 'casefiles', `${id}.mcap`))), grid);

describe('C1: the Lab 2 tour says what is drawn', () => {
  it('the solid COCO is where it was; the outline is AMCL’s belief, lost on this drive', async () => {
    const says = inWords('lab2-rl-tour', entry('lab2_rl_fidelity_1_tour')).says;
    expect(says).not.toContain('The outline is where COCO really was');
    expect(says).toContain('The solid COCO is where it really was.');
    expect(says).toContain('The outline is where AMCL believed it was, and AMCL was lost on this drive.');
    // lost: its belief is metres from the truth for most of the drive
    const rec = await load('lab2_rl_fidelity_1_tour'), b = rec.casePoses!.belief;
    expect(b.t.length).toBeGreaterThan(100);
    const off = rec.ticks.map((t) => Math.hypot(t.pose[0] - t.truth![0], t.pose[1] - t.truth![1])).sort((x, y) => x - y);
    expect(off[off.length >> 1]).toBeGreaterThan(5);
  }, 60_000);
  it('the filter’s line here moves with that lost correction; its own result is from the first pose', () => {
    const says = inWords('lab2-rl-tour', entry('lab2_rl_fidelity_1_tour')).says;
    const tour = (JSON.parse(read(REPO, 'docs', 'data', 'lab2', 'ekf_drift.json')) as { drives: { session: string; drive: string; ekf: { final_pos_err_m: number } }[] })
      .drives.find((d) => d.session === 'fidelity_1' && d.drive === 'tour')!;
    expect(tour.ekf.final_pos_err_m.toFixed(3)).toBe('0.078');
    expect(read(REPO, 'docs', 'data', 'lab2', 'an_ekf.py')).toContain('anchored to the truth at the drive\'s first tick');
    expect(says).toContain('The line of the filter with the gyroscope, as drawn here, is moved by that lost correction.');
    expect(says).toContain('Its own result, 0.078 metres off at the end, is measured from the drive’s first pose.');
  });
});

describe('C2: a fact’s evidence reaches the page resolved', () => {
  it('every fact carries resolved evidence, and the void drives’ link into a RESULTS heading', () => {
    for (const f of groups.flatMap((g) => g.casefiles).flatMap((c) => c.facts)) expect(f.resolved?.length, f.text).toBe(f.evidence.length);
    for (const id of ['lab2_kidnap_recovery_k1_void1', 'lab2_kidnap_recovery_k2_void2', 'lab2_kidnap_shipped_k1_void1', 'lab4_b3_colours_s7_red_void_1']) {
      const f = entry(id).facts[0];
      expect(f.resolved![0], id).toMatch(/^docs\/RESULTS\.md > /);
      expect(evidenceHref(f.resolved![0]), id).toMatch(/docs\/RESULTS\.md#[a-z0-9-]+$/);
    }
  });
  it('the page links the resolved evidence', () => {
    expect(src('arena', 'InspectPage.tsx')).toContain('from: f.facts[0].resolved');
  });
});

describe('C3: the model side opens with the drive’s own settings', () => {
  it('the shipped arm adds no random guesses, the recovery arm does', () => {
    for (const c of groups.find((g) => g.id === 'lab2-kidnap')!.casefiles) {
      const want = c.id.includes('_shipped_') ? 'none' : 'augmented';
      expect(c.compare.split('&').filter((x) => x.startsWith('cfg=localise.mcl.injection=')), c.id).toEqual([`cfg=localise.mcl.injection=${want}`]);
    }
  });
  it('a Lab 1 drive names its planner, and the Arena takes it from the address', () => {
    for (const p of ['astar', 'dijkstra', 'greedy']) expect(entry(`lab1_run_${p}`).compare).toContain(`&planner=${p}&`);
    const scene = src('arena', 'sceneCore.ts');
    expect(scene).toContain("const urlPlanner = isPlayPlanner(params.get('planner')) ? params.get('planner') : null;");
    expect(scene).toContain("if (urlPlanner) { setPlanner(urlPlanner); queue.current.push({ kind: 'planner', choice: urlPlanner }); }");
  });
});

describe('C4: the outline and the laser are drawn from the same pose', () => {
  for (const id of ['lab2_rl_fidelity_1_tour', 'lab2_kidnap_shipped_k1', 'lab5_mislocalised_dwb_1']) {
    it(id, async () => {
      const rec = await load(id), poses = rec.casePoses!;
      expect(poses.belief.t.length).toBeGreaterThan(0);
      let n = 0;
      for (const t of rec.ticks) {
        if (t.t_world < poses.belief.t[0]) { expect(t.pose).toEqual(t.truth); continue; }
        if (t.tick % 7 && t.tick !== rec.ticks.length) continue;
        expect(t.pose, `tick ${t.tick}`).toEqual(scanPose(t.t_world, poses));
        n += 1;
      }
      expect(n).toBeGreaterThan(10);
    }, 60_000);
  }
});

describe('C6, C7, C8: the recording’s small words, and a late laser', () => {
  const page = src('arena', 'InspectPage.tsx');
  it('C6: a checksum that was not checked says so', () => {
    expect(page).not.toContain('its own list of files');
    expect(page).toContain("{f.checksum.checked ? 'Checked against' : 'Not checked'}");
    expect(page).toContain('no committed record names this recording’s checksum');
  });
  it('C7: the laser is said to be seen from the belief only where the recording has one', () => {
    expect(page).toContain('const believed = !!m.converted?.casePoses?.belief.t.length');
    expect(page).toContain("w.id === 'lidar' && recording && !trace && believed ? FROM_BELIEF : w.meaning");
  });
  it('C8: scans that arrive after a paused open are drawn', () => {
    expect(src('arena', 'sceneCore.ts')).toMatch(/if \(attachScans\(rec, s, msgs\)\) \{ shownTick = -1;/);
  });
});
