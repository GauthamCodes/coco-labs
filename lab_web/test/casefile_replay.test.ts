// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * A packed Case File in the viewer (M3.3): lab_web/casefiles/<id>.mcap,
 * committed (ADR 0005), parsed by src/arena/replay_case.ts into the replay
 * the Arena plays. Nothing is computed: every pose, scan and family the
 * replay holds is one in the file.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { create, fromBinary } from '@bufbuild/protobuf';
import { describe, expect, it } from 'vitest';

import { attachScans, caseLens, isCaseFile, LASER, parseCase, readScans, SCAN_CHANNEL, scanPose } from '../src/arena/replay_case';
import { parseConverted, type ConvertedRun, type Series } from '../src/arena/replay';
import { readRun, streamCase } from '../src/schemas/mcap';
import { WorldGridSchema } from '../src/schemas/gen/coco/world/v1/world_pb';
import { TruthPoseBatchSchema } from '../src/schemas/gen/coco/truth/v1/truth_pb';
import { REPO } from './helpers';

const DIR = join(REPO, 'lab_web', 'casefiles');
const index = JSON.parse(readFileSync(join(DIR, 'index.json'), 'utf-8')) as { casefiles: { id: string; bytes: number; sha256: string }[] };
const bytes = (id: string) => new Uint8Array(readFileSync(join(DIR, `${id}.mcap`)));
// a stand-in map: the viewer is handed the map; parsing does not depend on what is in it
const grid = create(WorldGridSchema, { mapId: 'test', width: 4, height: 4, resolution: 1, originX: 0, originY: 0,
  occupancy: new Uint8Array(16), blocked: new Uint8Array(16) });

describe('a Case File in the viewer', () => {
  it('is recognised by its manifest, and is STACK', async () => {
    const run = await readRun(bytes('lab5_crossing_dwb_1'));
    expect(isCaseFile(run.manifest)).toBe(true);
    const rec = await parseConverted(bytes('lab5_crossing_dwb_1'), grid);
    expect(rec.evidence).toBe('STACK');
  });

  it('draws the robot where the stack believed it was, truth beside it, every 0.1 s', async () => {
    const run = await readRun(bytes('lab5_crossing_dwb_1'));
    const truth = run.messages.filter((m) => m.channel === 'coco.truth.pose.v1').flatMap((m) => {
      const b = fromBinary(TruthPoseBatchSchema, m.data);
      return [...b.tWorld].map((t, i) => [t, b.x[i]] as const);
    });
    const rec = await parseConverted(bytes('lab5_crossing_dwb_1'), grid);
    const dts = rec.ticks.slice(1).map((t, i) => t.t_world - rec.ticks[i].t_world);
    expect(Math.max(...dts) - Math.min(...dts)).toBeLessThan(1e-9);
    // each tick's truth is a recorded truth sample (the latest at or before it), never interpolated
    const xs = new Set(truth.map(([, x]) => x));
    expect(rec.ticks.every((t) => xs.has(t.truth![0]))).toBe(true);
  });

  it('carries the recorded scans, the controller\'s families and the global path', async () => {
    const rec = await parseConverted(bytes('lab5_crossing_dwb_1'), grid);
    expect(rec.world.lidar.samples).toBeGreaterThan(0);
    expect(rec.ranges.size).toBeGreaterThan(0);
    const channels = new Set([...rec.families!.values()].flat().map((f) => f.channel));
    expect(channels.has('coco.control.local.candidates.v1')).toBe(true);
    expect(channels.has('coco.control.local.command.v1')).toBe(true);
    expect(channels.has('coco.estimate.pose.v1')).toBe(true);
    expect(rec.ticks.some((t) => t.path && t.path.length >= 4)).toBe(true);
    expect(caseLens(rec)).toBe('move');
  });

  it('opens a Lab 4 search on the Decide lens with the mission\'s recorded transitions', async () => {
    const rec = await parseConverted(bytes('lab4_a1_fixed_red'), grid);
    const states = [...rec.families!.values()].flat().filter((f) => f.channel === 'coco.mission.fsm.transition.v1')
      .map((f) => (f.columns!.to_state as string[])[0]);
    expect(states.slice(0, 3)).toEqual(['IDLE', 'LOCALIZE', 'SELECT_SEARCH_REGION']);
    expect(states).toContain('COMPLETE');
    expect(caseLens(rec)).toBe('decide');
  });

  it('draws its first frame without the scans, then every tick shows exactly the scan it would have had (D6)', async () => {
    const id = 'lab5_crossing_dwb_1';
    const b = bytes(id);
    // what M3 drew: the whole Case File parsed at once
    const whole = await parseConverted(b, grid);
    expect(whole.ranges.size).toBeGreaterThan(0);
    // what D6 draws first: the messages before the scans, as the file arrives
    let first: ConvertedRun | null = null;
    const scans = await streamCase(new Blob([b]).stream(), (run) => { first = parseCase(run.manifest, run.messages, grid); });
    const rec = first! as ConvertedRun;
    expect(rec.world.lidar.samples).toBe(0);
    expect(rec.ranges.size).toBe(0);
    expect(rec.ticks).toEqual(whole.ticks.map(({ scan_pose: _, ...t }) => t));
    // the session as the first frame left it: every tick loaded, no scans; then the scans arrive
    const history = rec.ticks.map((t) => ({ tick: t.tick, ranges: null as Float32Array | null, scan_pose: undefined as [number, number, number] | undefined }));
    expect(attachScans(rec, { history }, scans)).toBe(true);
    expect(rec.ticks).toEqual(whole.ticks);
    expect(history.map((h) => h.scan_pose)).toEqual(whole.ticks.map((t) => t.scan_pose));
    expect(rec.world.lidar).toEqual(whole.world.lidar);
    expect([...rec.ranges.keys()]).toEqual([...whole.ranges.keys()]);
    let held: Float32Array | null = null;
    for (const h of history) {
      held = whole.ranges.get(h.tick) ?? held;
      expect(h.ranges).toEqual(held ?? new Float32Array(whole.world.lidar.samples).fill(Infinity));
    }
  });

  it('draws the laser from where it was measured, not from where COCO is by now (V9)', async () => {
    // COCO turns on the spot, one radian a second; its belief is corrected once, 0.2 m beside the truth; then somebody carries it 3 m away
    const t = Array.from({ length: 21 }, (_, i) => i / 10), truth: Series = { t, p: t.map((s) => [s > 1.45 ? 3 : 0, 0, s]) }, belief: Series = { t: [0.5], p: [[0.2, 0, 0.5]] };
    const near = (got: number[], want: number[]) => got.forEach((v, i) => expect(v).toBeCloseTo(want[i], 9));
    near(scanPose(0.75, { truth, belief: { t: [], p: [] } }), [0, 0, 0.75]);   // no belief: the truth, between two samples
    near(scanPose(1.25, { truth, belief }), [0.2, 0, 1.25]);   // the belief, turned on by what COCO turned since
    near(scanPose(2, { truth, belief }), [0.2, 0, 1.9]);   // being carried is no movement of its own: that step is left out
    // a real drive in which COCO knew its place, turning on the spot at its start: every scan stands where COCO did, as well as COCO knew it
    const rec = await parseConverted(bytes('lab5_crossing_dwb_1'), grid), { truth: was } = rec.casePoses!;
    const { scans } = readScans((await readRun(bytes('lab5_crossing_dwb_1'))).messages.filter((m) => m.channel === SCAN_CHANNEL));
    const off = scans.map(({ t: at }) => { const [x, y, h] = scanPose(at, rec.casePoses!), [tx, ty, th] = scanPose(at, { truth: was, belief: { t: [], p: [] } }); return [Math.hypot(x - tx, y - ty), Math.abs(Math.atan2(Math.sin(h - th), Math.cos(h - th)))]; });
    expect(Math.max(...off.map(([m]) => m))).toBeLessThan(0.15);
    expect(Math.max(...off.map(([, rad]) => rad))).toBeLessThan(0.13);
    expect(rec.ticks.filter((k) => rec.ranges.has(k.tick)).every((k) => k.scan_pose)).toBe(true);
  });

  it.each(['lab5_crossing_dwb_1', 'lab5_oncoming_dwb_1', 'lab5_oncoming_rpp_3'])('puts the person where the laser sees them, in every scan of %s (V9)', async (id) => {
    const rec = await parseConverted(bytes(id), grid), { lidar, scans } = readScans((await readRun(bytes(id))).messages.filter((m) => m.channel === SCAN_CHANNEL));
    expect(lidar.mount).toEqual(LASER);
    const step = (lidar.angle_max - lidar.angle_min) / (lidar.samples - 1), errors: number[] = [];
    for (const { t, ranges } of scans) {
      const person = rec.ticks[Math.round((t - rec.caseT0!) / 0.1)]?.actors?.[0]; if (!person) continue;
      const [x, y, h] = scanPose(t, { truth: rec.casePoses!.truth, belief: { t: [], p: [] } }), sx = x + LASER[0] * Math.cos(h) - LASER[1] * Math.sin(h), sy = y + LASER[0] * Math.sin(h) + LASER[1] * Math.cos(h);
      const far = Math.hypot(person[0] - sx, person[1] - sy), bearing = Math.atan2(person[1] - sy, person[0] - sx) - h, at = Math.atan2(Math.sin(bearing), Math.cos(bearing));
      if (far < 0.5 || far > 2.5 || Math.abs(at) > 2) continue;   // too near, too far, or behind COCO
      const i = Math.round((at - lidar.angle_min) / step), beams = [...ranges.slice(i - 1, i + 2)].filter(Number.isFinite);
      errors.push(Math.abs(Math.min(...beams) - (far - person[2])));
    }
    expect(errors.length).toBeGreaterThan(7);
    expect(Math.max(...errors)).toBeLessThan(0.08);
  });

  it('refuses to draw a Case File without its map', async () => {
    await expect(parseConverted(bytes('lab1_run_astar'))).rejects.toThrow(/map/);
  });

  it('every committed Case File is the one its index names', async () => {
    const { createHash } = await import('node:crypto');
    for (const e of index.casefiles) {
      const b = bytes(e.id);
      expect(b.byteLength).toBe(e.bytes);
      expect(createHash('sha256').update(b).digest('hex')).toBe(e.sha256);
    }
  });
});
