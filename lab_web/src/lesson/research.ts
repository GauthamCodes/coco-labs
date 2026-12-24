// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9: experiments that a chapter points to. Research opens them ready to run, on many trips instead of the chapter's few. */
import type { ExperimentSpec } from '../workbench/spec';

export const EXPERIMENTS = {
  planners: { schema: 'coco.experiment.v1', title: 'Six planners in the Depot', world: 'coco_depot_v1', family: 'planning', seed: 1,
    algorithms: [{ name: 'astar' }, { name: 'theta_star' }, { name: 'rrt' }, { name: 'rrt_star' }, { name: 'prm' }, { name: 'hybrid_astar' }], scenarios: { kind: 'sampled', n: 5, seed: 1, min_separation_m: 5 } },
  late: { schema: 'coco.experiment.v1', title: 'Two controllers, with every command half a second late', world: 'coco_depot_v1', family: 'control', seed: 1,
    algorithms: [{ name: 'rpp' }, { name: 'dwa' }], scenarios: { kind: 'sampled', n: 10, seed: 1, min_separation_m: 3 }, limits: { max_ticks: 1500 }, fidelity: { cmd_latency: 5 } },
} as const satisfies Record<string, ExperimentSpec>;

/** Its link, as Research itself makes it (src/workbench/links.ts brings more code than a chapter needs; a test holds the two together). */
export const experimentHref = (id: keyof typeof EXPERIMENTS, base: string = import.meta.env.BASE_URL) =>
  `${base}?view=workbench&exp=${btoa(JSON.stringify(EXPERIMENTS[id])).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
