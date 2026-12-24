// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';

import { evidenceHref, githubSlug, LABEL_MEANING } from '../src/learn/evidence';
import { cfgFromParams } from '../src/learn/links';

describe('links to evidence and to the viewer', () => {
  it('the Arena takes only lines with a config form, at most twelve', () => {
    const q = new URLSearchParams();
    for (const c of ['map.algorithm=pose_graph', 'goal=1', '<script>=x', 'a.b=c d', 'localise.mcl.injection=augmented']) q.append('cfg', c);
    expect(cfgFromParams(q)).toEqual(['map.algorithm=pose_graph', 'localise.mcl.injection=augmented']);
    const many = new URLSearchParams();
    for (let i = 0; i < 20; i++) many.append('cfg', 'move.controller=dwa');
    expect(cfgFromParams(many)).toHaveLength(12);
  });

  it('evidence links go to the committed file, a heading to its GitHub anchor', () => {
    expect(evidenceHref('coco_lab/test/test_replan.py::test_x')).toBe('https://github.com/GauthamCodes/coco-labs/blob/main/coco_lab/test/test_replan.py');
    expect(evidenceHref('docs/RESULTS.md > COCO Lab Phase 6 — Move (Lab 5) (measured 2026-10-07)'))
      .toBe('https://github.com/GauthamCodes/coco-labs/blob/main/docs/RESULTS.md#coco-lab-phase-6--move-lab-5-measured-2026-10-07');
    expect(githubSlug('A\\* — SmacPlanner2D, and the evidence for it')).toBe('a--smacplanner2d-and-the-evidence-for-it');
  });

  it('every label a claim may have has a meaning, and none is a real-robot label', () => {
    expect(Object.keys(LABEL_MEANING).sort()).toEqual(
      ['ASSUMPTION', 'INFERENCE', 'MEASURED', 'SIMPLIFIED MODEL', 'SIMULATION RESULT', 'TESTED', 'UNRESOLVED']);
  });
});
