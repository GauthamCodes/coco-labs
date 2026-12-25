// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** R6.B3: the Fleet view's helpers and the multirobot family in the Workbench (MODEL only). */
import { describe, expect, it } from 'vitest';
import { decodeOccupancy, fleetSpec, mapToCanvas, outcomeText, runIndex, teleopFromKeys, type FleetMap } from '../src/fleet/fleet_model';
import { compareHrefFor } from '../src/workbench/compare_link';
import { defaultSpec, FAMILY_LABEL, heavy, META, SUCCESS_MEANS } from '../src/workbench/spec';
import { route } from '../src/landing';

describe('the multirobot family', () => {
  it('is in the Workbench tables, with its three planners and their labels', () => {
    expect(META.families).toContain('multirobot');
    expect(META.algorithms.multirobot).toEqual(['independent', 'prioritised', 'cbs']);
    expect(META.labels.cbs).toBe('CBS');
    expect(META.statuses.multirobot).toContain('deadlock');
    expect(FAMILY_LABEL.multirobot).toMatch(/fleet/i);
    expect(SUCCESS_MEANS.multirobot).toMatch(/deadlock/);
    const s = defaultSpec('multirobot');
    expect(s.family).toBe('multirobot');
    expect(s.algorithms.map((a) => a.name)).toEqual(['independent', 'prioritised', 'cbs']);
    expect(heavy(s, false).runs).toBe(9);
  });

  it("links a fleet run to the Fleet view's replay of that very run", () => {
    const spec = defaultSpec('multirobot');
    const href = compareHrefFor(spec, { index: 4, success: false, fail_tick: 12 } as never);
    expect(href).toContain('view=workbench');
    expect(href).toContain('tab=fleet');
    expect(href).toContain('xrun=4');
    expect(href).toContain('#xexp=');
    expect(route('?view=fleet', 'arena', null)).toEqual({ app: 'workbench' });   // V3: a Workbench tab
  });
});

describe('the Fleet view helpers', () => {
  it("number runs as coco_lab.experiments.plan does: algorithm, then scenario", () => {
    expect(runIndex(0, 0, 30, 0, 3)).toBe(0);
    expect(runIndex(2, 5, 30, 0, 3)).toBe(65);
    expect(runIndex(1, 29, 30, 0, 3)).toBe(59);
  });

  it('build the suite experiment the view replays', () => {
    const s = fleetSpec(['prioritised', 'cbs']);
    expect(s.family).toBe('multirobot');
    expect(s.scenarios).toEqual({ kind: 'suite', id: 'multi-depot-30', version: 1 });
  });

  it('decode the occupancy and fit the map with y up', () => {
    const m: FleetMap = { width: 2, height: 2, resolution: 1, origin: [0, 0], occupancy: btoa('\x01\x00\x00\x01'), world_to_map: [0, 0] };
    expect([...decodeOccupancy(m)]).toEqual([1, 0, 0, 1]);
    expect(() => decodeOccupancy({ ...m, width: 3 })).toThrow();
    const t = mapToCanvas(m, 200, 100);
    expect(t.scale).toBe(50);
    expect(t.y(0)).toBe(100);
    expect(t.y(2)).toBe(0);
  });

  it("say the record's outcome in words, without re-judging it", () => {
    expect(outcomeText('deadlock', { deadlocked_robots: 4 })).toMatch(/^4 COCOs are stuck\. Each waits for another/);
    expect(outcomeText('succeeded', { makespan_s: 65.8, sum_of_times_s: 239.9 })).toMatch(/65\.8 s/);
  });

  it("teleop within COCO's limits", () => {
    expect(teleopFromKeys(new Set(['ArrowUp', 'a']))).toEqual({ linear: 0.5, angular: 1.2 });
    expect(teleopFromKeys(new Set())).toEqual({ linear: 0, angular: 0 });
  });
});
