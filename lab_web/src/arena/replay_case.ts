// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * A Case File in the Arena viewer (M3.3): a recording of the full ROS 2 stack
 * in Gazebo, converted by coco_lab_ros's ROS-to-event adapter
 * (docs/v2/ADAPTER.md), played through an ordinary ArenaSession. STACK:
 * nothing is computed here -- every pose, scan, path, candidate, estimate and
 * transition drawn is one the stack recorded.
 *
 * World: the Nav2 map the stack localised against (generated/casefiles/
 * world.grid.bin, written once beside the Case Files). Ticks: 0.1 s of
 * simulation time from the window's start to the last ground-truth sample;
 * the belief (the outline) is where the stack believed COCO was at each tick
 * once it had a belief, the last /amcl_pose carried along by COCO's own
 * motion (scanPose), with ground truth beside it; LiDAR is the latest
 * recorded scan at each tick, drawn from the same scanPose at the time it was
 * taken; a global path is shown from the tick it arrived.
 */

import { fromBinary } from '@bufbuild/protobuf';

import { AnnotationBatchSchema } from '../schemas/gen/coco/annotation/v1/annotation_pb';
import { CandidateBatchSchema, CommandBatchSchema, ControllerHeaderSchema } from '../schemas/gen/coco/control/v1/control_pb';
import { EstimateBatchSchema } from '../schemas/gen/coco/estimate/v1/estimate_pb';
import { MetricBatchSchema } from '../schemas/gen/coco/metrics/v1/metrics_pb';
import { MissionHeaderSchema, TransitionBatchSchema } from '../schemas/gen/coco/mission/v1/mission_pb';
import { PathBatchSchema } from '../schemas/gen/coco/plan/v1/path_pb';
import { RobotStateBatchSchema } from '../schemas/gen/coco/robot/v1/robot_pb';
import { ScanBatchSchema } from '../schemas/gen/coco/sensor/v1/scan_pb';
import { ActorPoseBatchSchema, TruthPoseBatchSchema } from '../schemas/gen/coco/truth/v1/truth_pb';
import type { WorldGrid } from '../schemas/gen/coco/world/v1/world_pb';
import type { Manifest } from '../schemas/gen/coco/envelope/v1/manifest_pb';
import type { ReadMessage } from '../schemas/mcap';
import type { FamilyMessage, Tick, World } from './protocol';
import type { ConvertedRun, Series } from './replay';
import type { TickRecord } from './session';

export const CASE_SPEC_FORMAT = 'coco_lab_ros.case_spec.v1+json';
const DT = 0.1;
type Pose = [number, number, number];
/** Where the laser sits on COCO (lidar_joint in gazebo_models/urdf/coco_robo2.xacro): every recording was made with it there. */
export const LASER: Pose = [-0.09, 0.10, 0];
/** The person in Lab 5's runs is a cylinder of this radius (coco_lab_ros/coco_lab_ros/actors.py). */
const PERSON = 0.15;

export function isCaseFile(manifest: Manifest): boolean {
  return manifest.specFormat === CASE_SPEC_FORMAT;
}

/** Which lens a Case File opens on: the computation it has most to show. */
export function caseLens(rec: ConvertedRun): 'move' | 'decide' | 'localise' | 'plan' {
  const has = (ch: string) => [...(rec.families?.values() ?? [])].some((fs) => fs.some((f) => f.channel === ch));
  if (has('coco.control.local.candidates.v1')) return 'move';
  if (has('coco.mission.fsm.transition.v1')) return 'decide';
  if (has('coco.estimate.pose.v1')) return 'localise';
  return 'plan';
}

export function parseCase(manifest: Manifest, messages: ReadMessage[], grid: WorldGrid): ConvertedRun {
  const spec = JSON.parse(new TextDecoder().decode(manifest.spec));
  const on = (ch: string) => messages.filter((m) => m.channel === ch);
  const series = (ch: string, schema: typeof TruthPoseBatchSchema | typeof RobotStateBatchSchema) => {
    const t: number[] = []; const p: Pose[] = [];
    for (const m of on(ch)) {
      const b = fromBinary(schema, m.data);
      b.tWorld.forEach((tw, i) => { t.push(tw); p.push([b.x[i], b.y[i], b.theta[i]]); });
    }
    const order = t.map((_, i) => i).sort((a, b) => t[a] - t[b]);
    return { t: order.map((i) => t[i]), p: order.map((i) => p[i]) };
  };
  const gt = series('coco.truth.pose.v1', TruthPoseBatchSchema);
  const belief = series('coco.robot.state.v1', RobotStateBatchSchema);
  // M4.7: the truth's height, pitch and roll, where the recording carries them (every row of every batch;
  // a recording made before M4.7, or without them, is planar: nothing is inferred)
  const tilt: { t: number; v: [number, number, number] }[] = [];
  let pose3d = true;
  for (const m of on('coco.truth.pose.v1')) {
    const b = fromBinary(TruthPoseBatchSchema, m.data);
    if (b.z.length !== b.tWorld.length || b.roll.length !== b.tWorld.length || b.pitch.length !== b.tWorld.length) { pose3d = false; break; }
    b.tWorld.forEach((tw, i) => tilt.push({ t: tw, v: [b.z[i], b.pitch[i], b.roll[i]] }));
  }
  tilt.sort((a, b) => a.t - b.t);
  if (!tilt.length) pose3d = false;
  if (!gt.t.length) throw new Error('a Case File with no ground truth');
  const t0 = typeof spec.adapter?.t0 === 'number' ? Math.min(spec.adapter.t0, gt.t[0]) : gt.t[0];
  // 26 recordings hold one message from long before: AMCL's last, sent again when the recorder began 45 to 50 s later. Nothing else is known of that time, so the replay
  // begins with the first true place; what came before is known at that step, and the steps keep their numbers, because links and the book name moments by them (v8.0.1)
  const first = gt.t[0] - t0 > 1 ? Math.ceil((gt.t[0] - t0) / DT - 1e-9) + 1 : 1;
  const tickOf = (t: number) => Math.max(first, Math.floor((t - t0) / DT + 1e-9) + 1);

  // the recorded scans, when the file holds them (a Case File's first part does not: D6)
  const { lidar, scans } = readScans(on(SCAN_CHANNEL));
  // the recorded global paths, by search id (1 the lab's own plan, 2 Nav2's received plan, 3 Nav2's)
  const paths: { t: number; xy: number[] }[] = [];
  for (const m of on('coco.plan.path.poses.v1')) {
    const b = fromBinary(PathBatchSchema, m.data);
    const xy: number[] = [];
    b.x.forEach((x, i) => xy.push(x, b.y[i]));
    if (xy.length) paths.push({ t: b.tWorld[0], xy });
  }
  paths.sort((a, b) => a.t - b.t);
  // `lab_actors` publishes the person's place on the map. Adapter 1 took it for a place in Gazebo's world and moved it by world_to_map once more,
  // and it was told 25 cm for a radius of 15. Its files are kept as they are and read rightly here: the laser then meets the person in every scan.
  const moved: [number, number] = spec.adapter?.version === '1' ? spec.adapter.world_to_map ?? [0, 0] : [0, 0];
  const actorRows: { id: string; t: number; x: number; y: number; r: number }[] = [];
  for (const m of on('coco.truth.actors.v1')) {
    const b = fromBinary(ActorPoseBatchSchema, m.data);
    b.tWorld.forEach((tw, i) => actorRows.push({ id: b.actorId[i], t: tw, x: b.x[i] - moved[0], y: b.y[i] - moved[1],
      r: spec.adapter?.version !== '1' && Number.isFinite(b.radius[i]) ? b.radius[i] : PERSON }));
  }
  actorRows.sort((a, b) => a.t - b.t);

  const world: World = {
    id: grid.mapId, width: grid.width, height: grid.height, resolution: grid.resolution, origin: [grid.originX, grid.originY],
    frame: 'map', start: [gt.p[0][0], gt.p[0][1], gt.p[0][2]], dt: DT, radius: 0.22, limits: {}, lidar,
    planners: [], planner: '', hash: '',
  };
  const ticks: Tick[] = [];
  const tEnd = gt.t[gt.t.length - 1];
  // the outline: the belief carried to each tick as the laser's is to each scan, so the two are drawn from one pose
  const believed = carrier({ truth: gt, belief });
  let ig = 0; let ib = -1; let ip = -1; let iact = 0;
  const actorsNow = new Map<string, [number, number, number]>();
  for (let k = first; t0 + (k - 1) * DT <= tEnd + 1e-9; k += 1) {
    const t = t0 + (k - 1) * DT;
    while (ig + 1 < gt.t.length && gt.t[ig + 1] <= t) ig += 1;
    while (ib + 1 < belief.t.length && belief.t[ib + 1] <= t) ib += 1;
    let newPath = false;
    while (ip + 1 < paths.length && paths[ip + 1].t <= t) { ip += 1; newPath = true; }
    while (iact < actorRows.length && actorRows[iact].t <= t) {
      const a = actorRows[iact];
      actorsNow.set(a.id, [a.x, a.y, a.r]);
      iact += 1;
    }
    const truth = gt.p[ig];
    const tk: Tick = { tick: k, t_world: t, pose: ib >= 0 ? believed(t) : truth, truth, v: 0, w: 0, mode: 'goal', blocked: false,
      arrived: false, hash: '', chain: '', plans: [], actors: actorsNow.size ? [...actorsNow.values()] : undefined };
    if (pose3d) tk.truth_tilt = tilt[ig]?.v;   // the same sample as `truth` (one row each)
    if (newPath) tk.path = paths[ip].xy;
    ticks.push(tk);
  }
  const poses = { truth: gt, belief }, ranges = placeScans(scans, t0, ticks, poses);

  const families = new Map<number, FamilyMessage[]>();
  const add = (tick: number, f: FamilyMessage) => (families.get(tick) ?? families.set(tick, []).get(tick)!).push(f);
  for (const m of on('coco.control.local.candidates.v1')) {
    const b = fromBinary(CandidateBatchSchema, m.data);
    const tick = tickOf(b.tWorld[0]);
    add(tick, { type: 'family', channel: 'coco.control.local.candidates.v1', tick, scalars: { cycle: Number(b.cycle), controller_id: b.controllerId },
      columns: { candidate: Float64Array.from(b.candidate), v: Float64Array.from(b.v), w: Float64Array.from(b.w), valid: b.valid,
        rejection: b.rejection, cost: Float64Array.from(b.cost), critic_scores: Float64Array.from(b.criticScores),
        traj_offset: Float64Array.from(b.trajOffset), traj_len: Float64Array.from(b.trajLen), traj_x: Float64Array.from(b.trajX),
        traj_y: Float64Array.from(b.trajY) } });
  }
  for (const m of on('coco.control.local.command.v1')) {
    const b = fromBinary(CommandBatchSchema, m.data);
    b.tWorld.forEach((tw, i) => {
      const tick = tickOf(tw);
      add(tick, { type: 'family', channel: 'coco.control.local.command.v1', tick, scalars: { controller_id: b.controllerId },
        columns: { cycle: Float64Array.from([Number(b.cycle[i])]), chosen: Float64Array.from([b.chosen[i]]), v: Float64Array.from([b.v[i]]),
          w: Float64Array.from([b.w[i]]), status: [b.status[i]], n_candidates: Float64Array.from([b.nCandidates[i]]),
          n_valid: Float64Array.from([b.nValid[i]]), lookahead_x: Float64Array.from([b.lookaheadX[i]]),
          lookahead_y: Float64Array.from([b.lookaheadY[i]]) } });
      add(tick, { type: 'family', channel: 'coco.metrics.values.v1', tick, scalars: {},
        columns: { tick: Float64Array.from([tick]), name: ['cmd_v'], value: Float64Array.from([b.v[i]]), unit: ['m/s'] } });
    });
  }
  for (const m of on('coco.estimate.pose.v1')) {
    const b = fromBinary(EstimateBatchSchema, m.data);
    b.tWorld.forEach((tw, i) => {
      const tick = tickOf(tw);
      add(tick, { type: 'family', channel: 'coco.estimate.pose.v1', tick, scalars: { estimator: b.estimator },
        columns: { x: Float64Array.from([b.x[i]]), y: Float64Array.from([b.y[i]]), theta: Float64Array.from([b.theta[i]]),
          cov_xx: Float64Array.from([b.covXx[i]]), cov_xy: Float64Array.from([b.covXy[i]]), cov_xt: Float64Array.from([b.covXt[i]]),
          cov_yy: Float64Array.from([b.covYy[i]]), cov_yt: Float64Array.from([b.covYt[i]]), cov_tt: Float64Array.from([b.covTt[i]]) } });
    });
  }
  for (const m of on('coco.mission.fsm.transition.v1')) {
    const b = fromBinary(TransitionBatchSchema, m.data);
    b.tWorld.forEach((tw, i) => {
      const tick = tickOf(tw);
      add(tick, { type: 'family', channel: 'coco.mission.fsm.transition.v1', tick, scalars: { mission_id: b.missionId },
        columns: { from_state: [b.fromState[i]], to_state: [b.toState[i]], event: [b.event[i]], reason: [b.reason[i]], result: [b.result[i]] } });
    });
  }
  for (const m of on('coco.metrics.values.v1')) {
    const b = fromBinary(MetricBatchSchema, m.data);
    b.name.forEach((nm, i) => {
      const tick = tickOf(b.tWorld[i]);
      add(tick, { type: 'family', channel: 'coco.metrics.values.v1', tick, scalars: {},
        columns: { tick: Float64Array.from([tick]), name: [nm], value: Float64Array.from([b.value[i]]), unit: [b.unit[i]] } });
    });
  }
  const headers: FamilyMessage[] = [];
  const ctl = on('coco.control.local.header.v1')[0];
  if (ctl) {
    const h = fromBinary(ControllerHeaderSchema, ctl.data);
    headers.push({ type: 'family', channel: 'coco.control.local.header.v1', header: { controller_id: h.controllerId, kind: h.kind,
      critics: h.critics, evidence: 'STACK' } });
  }
  const fsm = on('coco.mission.fsm.header.v1')[0];
  if (fsm) {
    const h = fromBinary(MissionHeaderSchema, fsm.data);
    headers.push({ type: 'family', channel: 'coco.mission.fsm.header.v1', header: { mission_id: h.missionId, states: h.states, evidence: 'STACK' } });
  }
  const notes: ConvertedRun['notes'] = [];
  for (const m of on('coco.annotation.text.v1')) {
    const b = fromBinary(AnnotationBatchSchema, m.data);
    b.text.forEach((text, i) => notes.push({ tick: tickOf(b.tWorld[i]), text: `${b.source[i]}: ${text}` }));
  }
  notes.sort((a, b) => a.tick - b.tick);
  const src = spec.source?.bag ?? (spec.source?.bags ?? []).map((x: { bag: string }) => x.bag).join(' + ');
  return {
    world, occupancy: grid.occupancy, ticks, ranges, batches: new Map(), runId: manifest.runId,
    source: manifest.provenance?.source ?? '', evidence: 'STACK', title: spec.case?.title ?? manifest.runId, notes, pose3d,
    results: null, bundle: '', families, headers, caseT0: t0, casePoses: poses,
    card: `Recorded on the full ROS 2 stack in Gazebo · ${src} · converted by ${spec.adapter?.name ?? 'the adapter'} ${spec.adapter?.version ?? ''} (${spec.adapter?.detail ?? ''} detail)`,
  };
}

/** The channel of the recorded LiDAR scans: what a Case File loads after its first frame (D6). */
export const SCAN_CHANNEL = 'coco.sensor.scan.lidar.v1';

/** The recorded scans in time order, and the LiDAR they describe (no samples: none recorded). */
export function readScans(messages: ReadMessage[]): { lidar: World['lidar']; scans: Scans } {
  const scans: Scans = [];
  let lidar: World['lidar'] = { samples: 0, angle_min: 0, angle_max: 0, range_max: 0, mount: LASER };
  for (const m of messages) {
    const b = fromBinary(ScanBatchSchema, m.data);
    let off = 0;
    b.count.forEach((n, i) => {
      if (!lidar.samples) {
        lidar = { samples: n, angle_min: b.angleMin[i], angle_max: b.angleMin[i] + b.angleIncrement[i] * (n - 1),
          range_max: b.rangeMax[i], mount: LASER };
      }
      scans.push({ t: b.tWorld[i], ranges: Float32Array.from(b.ranges.slice(off, off + n)) });
      off += n;
    });
  }
  scans.sort((a, b) => a.t - b.t);
  return { lidar, scans };
}

type Scans = { t: number; ranges: Float32Array }[];
/** The index of the last time at or before `at` (-1: none); `t` is sorted. */
const last = (t: number[], at: number) => { let lo = 0, hi = t.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (t[mid] <= at) lo = mid + 1; else hi = mid; } return lo - 1; };
const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Where the stack believed COCO was when a scan was taken; without a belief, where it was. A recording keeps a scan every half second and the
 * belief only when it was corrected (/amcl_pose), so the last belief before the scan is carried along by what COCO itself moved since, as the
 * count of its wheels does in the stack. A step that no wheel can make is somebody carrying COCO off, which it does not notice.
 */
export function scanPose(at: number, poses: { truth: Series; belief: Series }): Pose {
  return carrier(poses)(at);
}
/**
 * scanPose for times that mostly go forward (every tick, every scan): the carried belief is kept between calls, so a long drive with a
 * belief that is seldom corrected does not walk the same truth samples again for each tick. Each answer is exactly scanPose's: the same
 * steps, in the same order (from the belief's time, over each truth sample before `at`, to `at`).
 */
function carrier({ truth, belief }: { truth: Series; belief: Series }): (at: number) => Pose {
  const between = (time: number): Pose => {
    const i = Math.max(0, last(truth.t, time)), a = truth.p[i], b = truth.p[i + 1];
    if (!b || !(time > truth.t[i]) || carriedOff(a, b)) return a;
    const f = (time - truth.t[i]) / (truth.t[i + 1] - truth.t[i]);
    return [a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1]), a[2] + f * turn(b[2] - a[2])];
  };
  const step = (p: { x: number; y: number; h: number }, from: Pose, to: Pose) => {
    if (carriedOff(from, to)) return;
    const dx = to[0] - from[0], dy = to[1] - from[1], c = Math.cos(p.h - from[2]), n = Math.sin(p.h - from[2]);
    p.x += c * dx - n * dy; p.y += n * dx + c * dy; p.h += turn(to[2] - from[2]);
  };
  // the belief carried over every truth sample before the last time asked: from belief k, up to sample j (not yet taken), last at `from`
  let k = -1, j = 0, upTo = -Infinity, from: Pose = [0, 0, 0];
  const p = { x: 0, y: 0, h: 0 };
  return (at: number) => {
    const kk = last(belief.t, at);
    if (kk < 0) return between(at);
    if (kk !== k || at < upTo) {
      k = kk; [p.x, p.y, p.h] = belief.p[k]; from = between(belief.t[k]);
      j = last(truth.t, belief.t[k]) + 1;
    }
    upTo = at;
    while (j < truth.t.length && truth.t[j] < at) { step(p, from, truth.p[j]); from = truth.p[j]; j += 1; }
    const end = { ...p };
    step(end, from, between(at));
    return [end.x, end.y, end.h];
  };
}
/** Between two samples, 0.1 s apart, COCO drives 3 cm and turns 0.1 rad at most (0.3 m/s, 1 rad/s). */
const carriedOff = (a: Pose, b: Pose) => Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.2 || Math.abs(turn(b[2] - a[2])) > 0.6;

/** Each tick's scan: the latest recorded at or before it, set on the tick it first applies to (and tick 1), and on every tick where it was measured from. */
function placeScans(scans: Scans, t0: number, ticks: Tick[], poses: { truth: Series; belief: Series }): Map<number, Float32Array> {
  const ranges = new Map<number, Float32Array>();
  let is = -1, from: Pose | undefined;
  const carried = carrier(poses);
  for (const tk of ticks) {
    const t = t0 + (tk.tick - 1) * DT;
    let newScan = false;
    while (is + 1 < scans.length && scans[is + 1].t <= t) { is += 1; newScan = true; }
    if (is < 0) continue;
    if (newScan || !from) { ranges.set(tk.tick, scans[is].ranges); from = carried(scans[is].t); }
    tk.scan_pose = from;
  }
  return ranges;
}

/**
 * Scans that arrived after the first frame (D6): onto the recording, and onto every tick
 * the session already holds -- each tick shows the latest scan at or before it, exactly
 * what it would have shown had the scans been loaded first.
 */
export function attachScans(rec: ConvertedRun, session: { history: Pick<TickRecord, 'tick' | 'ranges' | 'scan_pose'>[] },
  messages: ReadMessage[]): boolean {
  const { lidar, scans } = readScans(messages);
  if (!lidar.samples || rec.caseT0 === undefined || !rec.casePoses) return false;
  rec.world.lidar = lidar;
  rec.ranges = placeScans(scans, rec.caseT0, rec.ticks, rec.casePoses);
  const from = new Map(rec.ticks.map((t) => [t.tick, t.scan_pose]));
  let shown: Float32Array | null = null;
  for (const h of session.history) {
    shown = rec.ranges.get(h.tick) ?? shown;
    h.ranges = shown ?? new Float32Array(lidar.samples).fill(Infinity);
    h.scan_pose = from.get(h.tick);
  }
  return true;
}
