// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** v8.0.1: sentences that say how good COCO's own methods are, held to what was measured with code of its own (docs/v8.0.1/data). */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { STOPS } from '../src/workbench/spec';
import { REPO } from './helpers';

const data = (name: string) => readFileSync(join(REPO, 'docs/v8.0.1/data', name), 'utf-8');

describe('what the pages say about COCO’s own methods', () => {
  it('how often COCO is really inside the oval of each filter', () => {
    const f = JSON.parse(data('filters.json')) as { estimates: number; inside_oval_mcl: number; inside_oval_ekf: number }, says = readFileSync(join(REPO, 'lab_web/src/arena/lens/registry.ts'), 'utf-8');
    expect(f.estimates).toBeGreaterThan(3000);
    expect(says).toContain(`it was ${Math.round(100 * f.inside_oval_mcl)} with the particle filter, and only ${Math.round(100 * f.inside_oval_ekf)} with the Kalman filter`);
  });

  it('what counts as a touch, and how much less room there can be', () => {
    const drives = data('walls.jsonl').trim().split('\n').map((l) => JSON.parse(l) as { name: string; same: boolean; contacts: number; said_room: number; room: number });
    expect(drives.length === 740 && drives.every((d) => d.same)).toBe(true);
    // the body is in a wall in most drives of the waypoint driver, and on the boards without moving things nothing was counted
    expect(drives.filter((d) => d.name === 'builtin' && d.room < 0).length).toBeGreaterThan(300);
    const most = Math.max(...drives.filter((d) => d.room < 0.7).map((d) => d.said_room - d.room));
    expect(most).toBeLessThanOrEqual(0.1); expect(most).toBeGreaterThan(0.09);
    expect(STOPS).toMatch(/middle is 11 cm away.*up to 10 cm less/);
  });
});
