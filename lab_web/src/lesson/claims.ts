// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: what shows that a sentence in Learn is true. For a claim of the course: its id, its label and one of the files it
 * names; the page's sentence says in words what the label says (TESTED "we test this", MEASURED "we measured"). For
 * everything else: the file. test/v9_chapters.test.ts holds the claims to generated/course.json and the files to the disk.
 */
export const EVIDENCE = {
  'astar-equals-dijkstra': { label: 'TESTED', at: 'coco_lab/test/test_properties.py' },
  bounds: { label: 'TESTED', at: 'coco_lab/test/test_properties.py' },
  'real-stack-50': { label: 'MEASURED', at: 'docs/RESULTS.md > COCO Lab Phase 1C — the real-stack hook, conformance and three real runs (measured 2026-09-29)' },
  'smac-agrees': { label: 'MEASURED', at: 'docs/data/lab1c/conformance/conformance.json' },
  's1-tour': { label: 'SIMULATION RESULT', at: 'docs/data/lab3/results.json' },
  'loop-backends': { label: 'UNRESOLVED', at: 'docs/data/lab3/results.json' },
  'slam-toolbox': { label: 'MEASURED', at: 'docs/v2/r4/SOURCES.md > slam-toolbox' },
  'occgrid-params': { label: 'TESTED', at: 'coco_lab/coco_lab/occgrid.py' },
  'inflation-formula': { label: 'MEASURED', at: 'coco_lab/coco_lab/costmap.py' },
  'inflation-defaults': { label: 'MEASURED', at: 'docs/v2/r4/SOURCES.md > inflation-defaults' },
  'cost-model': { label: 'SIMPLIFIED MODEL', at: 'coco_lab/coco_lab/templates/planner_astar.py' },
  'smac-raw': { label: 'MEASURED', at: 'docs/data/lab1c/conformance/conformance.json' },
  kidnap: { label: 'TESTED', at: 'docs/data/lab2/sketch_rates.json' },
  'arena-kidnap-closed-loop': { label: 'SIMPLIFIED MODEL', at: 'docs/v2/data/m2/m23/arena_kidnap.json' },
  'kidnap-ab': { label: 'UNRESOLVED', at: 'docs/data/lab2/kidnap_ab.json' },
  'amcl-defaults': { label: 'MEASURED', at: 'docs/v2/r4/SOURCES.md > amcl-defaults' },
  'navfn-default': { label: 'INFERENCE', at: 'docs/v2/r4/SOURCES.md > navfn' },
} as const satisfies Record<string, { label: string; at: string }>;
export type Claim = keyof typeof EVIDENCE;
