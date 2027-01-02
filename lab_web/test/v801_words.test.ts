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

  it('what Learn says about ROS 2: only routes that its flat map has', () => {
    const of = (file: string) => readFileSync(join(REPO, 'lab_web/src/lesson', file), 'utf-8').replace(/<[^>]+>/g, '');
    const gap = JSON.parse(data('ros2_same_ends.json')) as Record<'planning' | 'control' | 'localisation', Record<string, Record<string, { n: number; confusion: Record<string, number> }>>>;
    const add = (family: 'planning' | 'control' | 'localisation', key: string) => Object.values(gap[family]).reduce((t, s) => ({ n: t.n + s[key].n, here: t.here + s[key].confusion.both + s[key].confusion.model_only, there: t.there + s[key].confusion.both + s[key].confusion.stack_only }), { n: 0, here: 0, there: 0 });
    const [rpp, dwb, mppi] = ['rpp', 'dwb', 'mppi'].map((k) => add('control', k)), a = add('planning', 'user_compute_path_to_pose'), amcl = add('localisation', 'amcl:mcl'), pf = add('localisation', 'pf:mcl');
    expect(rpp.there).toBe(rpp.n);
    expect(of('Follow.tsx')).toContain(`We gave both the same ${rpp.n} drives, in the browser and in Gazebo. With pure pursuit COCO arrived ${rpp.here} times in the browser and ${rpp.there} times in Gazebo. With DWA it arrived ${dwb.here} times in the browser, and with Nav2’s DWB ${dwb.there} times in Gazebo. With MPPI it was ${mppi.here} and ${mppi.there}. In Gazebo each was driven three times, and it counts when COCO arrived at least twice.`);
    expect([a.here, a.there, amcl.there, pf.there]).toEqual([a.n, a.n, amcl.n, amcl.n]);
    expect(of('write_pages.tsx')).toContain(`In a later test the same program found a path on all ${a.n} routes that the map has, here and in ROS 2.`);
    expect(of('write_pages.tsx')).toContain(`We tried both on 20 drives. Five of them begin or end on a floor that ROS 2’s map leaves out. On the other ${amcl.n} COCO reached the goal with either.`);
    const r2 = data('ros2_ends.txt');
    expect(r2).toContain('On the other 14: the A* starter 42 of 42, Nav2\'s own planner 42 of 42');
    expect(r2).toContain('Of the other 3 ended at the goal: the A* starter 3, Lazy Theta* 0, Lazy Theta* again 0');
    expect(of('write_pages.tsx').split('On the other 14 it found a path. COCO drove three of those, and reached the goal each time.').length).toBe(3);
    // Lazy Theta* in Gazebo: five routes, one of them without any path; two have an end on the raised floor
    const theta = Object.entries((JSON.parse(readFileSync(join(REPO, 'docs/v2/r3/data/a1/costs_summary.json'), 'utf-8')) as { planners: Record<string, { scenarios: Record<string, { status: string; plans: number }> }> }).planners.coco_user_theta_star.scenarios);
    expect([theta.length, theta.filter(([, r]) => r.status === 'SUCCEEDED').length, theta.filter(([, r]) => !r.plans).map(([id]) => id)]).toEqual([5, 0, ['s041']]);
    expect(r2).toMatch(/s041, s061/); expect(theta.filter(([id]) => ['s041', 's061'].includes(id))).toHaveLength(2);
    expect(of('write_pages.tsx')).toContain('In Gazebo we let COCO drive five routes with it, and it finished none. Two of those routes begin or end on a floor that ROS 2’s map leaves out. On the other three its paths led right past something');
  });

  it('what counts as a touch, and how much less room there can be', () => {
    const drives = data('walls.jsonl').trim().split('\n').map((l) => JSON.parse(l) as { name: string; same: boolean; contacts: number; said_room: number; room: number; room_drawn?: number });
    expect(drives.length === 1480 && drives.every((d) => d.same)).toBe(true);
    // the waypoint driver's body is in a wall in most of its drives; of the methods that look out, only DWA's touches a square of the map, and no drawn wall
    const within = (name: string) => drives.filter((d) => d.name === name && d.room < 0);
    expect(within('builtin').length).toBeGreaterThan(300);
    expect([within('rpp').length, within('dwa').length, within('mppi').length]).toEqual([0, 4, 0]);
    expect(within('dwa').every((d) => d.room > -.02 && d.room_drawn! > 0)).toBe(true);
    const most = Math.max(...drives.filter((d) => d.room < 0.7).map((d) => d.said_room - d.room));
    expect(most).toBeLessThanOrEqual(0.1 + 1e-9); expect(most).toBeGreaterThan(0.09);
    expect(STOPS).toMatch(/middle is 11 cm away.*up to 10 cm less/);
  });
});
