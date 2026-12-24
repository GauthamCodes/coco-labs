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
  controllers: { label: 'SIMPLIFIED MODEL', at: 'coco_lab/coco_lab/control.py' },
  hairpin: { label: 'SIMULATION RESULT', at: 'docs/data/lab5/results.json' },
  'rpp-lookahead': { label: 'MEASURED', at: 'docs/v2/r4/SOURCES.md > rpp-lookahead' },
  'lookahead-measured': { label: 'MEASURED', at: 'coco_lab/test/test_course.py' },
  'r3-control-gap': { label: 'SIMULATION RESULT', at: 'docs/v2/r3/data/r35/README.md' },
  'dstar-work': { label: 'MEASURED', at: 'docs/data/lab5/replan_sketch_stats.json' },
  'dstar-optimal': { label: 'TESTED', at: 'coco_lab/test/test_dstarlite.py' },
  'experiment-c': { label: 'MEASURED', at: 'docs/data/lab5/replan_c.json' },
  'keepout-source': { label: 'MEASURED', at: 'docs/v2/r4/SOURCES.md > keepout' },
  'head-on': { label: 'SIMPLIFIED MODEL', at: 'docs/v2/M2_MOVE_COMPARISON.md' },
  actor: { label: 'TESTED', at: 'coco_lab_ros/test/test_lab5.py' },
  'sole-publisher': { label: 'TESTED', at: 'gazebo_models/test/test_cmd_vel_wiring.py' },
  'teleop-preempts': { label: 'TESTED', at: 'custom_teleop/test/test_cmd_vel_arbiter.py' },
  'stop-latch': { label: 'TESTED', at: 'coco_web/test/test_stop_latch.py' },
  counterexample: { label: 'TESTED', at: 'coco_lab/test/test_regionsearch.py' },
  bayes: { label: 'TESTED', at: 'coco_lab/test/test_regionsearch.py' },
  'told-only-colour': { label: 'ASSUMPTION', at: 'coco_lab/test/test_regionsearch.py' },
  'p05-matrix': { label: 'SIMULATION RESULT', at: 'docs/data/lab4/results.json' },
  kidnap: { label: 'TESTED', at: 'docs/data/lab2/sketch_rates.json' },
  'arena-kidnap-closed-loop': { label: 'SIMPLIFIED MODEL', at: 'docs/v2/data/m2/m23/arena_kidnap.json' },
  'kidnap-ab': { label: 'UNRESOLVED', at: 'docs/data/lab2/kidnap_ab.json' },
  'amcl-defaults': { label: 'MEASURED', at: 'docs/v2/r4/SOURCES.md > amcl-defaults' },
  'run15-original': { label: 'SIMULATION RESULT', at: 'docs/RESULTS.md > The one failure: run 15, and it is a localisation failure' },
  reproduction: { label: 'SIMULATION RESULT', at: 'docs/RESULTS.md > The controller matrix (measured, 54 runs)' },
  'unresolved-exact': { label: 'UNRESOLVED', at: 'docs/RESULTS.md > The controller matrix (measured, 54 runs)' },
  rep105: { label: 'MEASURED', at: 'docs/v2/r4/SOURCES.md > rep105' },
  'rosbag2-mcap': { label: 'MEASURED', at: 'docs/v2/r4/SOURCES.md > rosbag2-mcap' },
  'navfn-default': { label: 'INFERENCE', at: 'docs/v2/r4/SOURCES.md > navfn' },
} as const satisfies Record<string, { label: string; at: string }>;
export type Claim = keyof typeof EVIDENCE;
