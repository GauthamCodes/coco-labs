// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/*
 * V8: drive COCO through the control gateway the way Play does, to measure the stack WHILE DRIVING
 * (Gazebo's real-time factor is read from /stats by the caller while this runs), and as the container
 * round gate (V8: a container counterpart of tools/g2/gate.sh: fresh container, every leg must succeed).
 *
 *   node docker/coco-ros2/drive_load.mjs ws://127.0.0.1:8766/ws OUT.json --container coco --teleop 75
 *   node docker/coco-ros2/drive_load.mjs ws://127.0.0.1:8766/ws OUT.json --container coco --round 2
 *   COCO_CODE=… node docker/coco-ros2/drive_load.mjs wss://NAME-8766.app.github.dev/ws OUT.json --code-env COCO_CODE --teleop 75
 *     (V8: a real Codespace, from outside; the code is read from that environment variable and never written)
 *
 * --teleop S: set_mode teleop, then drive frames at 10 Hz for S seconds (0.25 m/s, turning gently left and
 *   right), as a visitor holding W and steering. The gateway latches STOP when a driver connects; set_mode
 *   releases it, as Play's R does.
 * --round N: set_mode auto, then N rounds of four Nav2 goals through coco.v1 nav_goal, relative to COCO's
 *   AMCL pose at the start: 1.2 m ahead, then 1.0 m to the left of that, then the start, then the left point
 *   again (the first three are truth_route.mjs's legs, which CI has driven at the Depot start since R6.A3).
 *   A leg passes when Nav2 reports succeeded within 90 s. The run passes when every leg passed.
 * drive_started_utc / drive_ended_utc bound the driving itself, so a caller can take only the speed measured
 * during it (started_utc and seconds also hold the connecting and claiming).
 * Node >= 22 (a global WebSocket); no packages. Evidence class: LIVE (COCO's ROS 2 stack in Gazebo).
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const [url, out, ...rest] = process.argv.slice(2);
const arg = (k, d = null) => { const i = rest.indexOf(k); return i >= 0 ? rest[i + 1] : d; };
const container = arg('--container', 'coco');
const codeEnv = arg('--code-env', null);
const teleopS = Number(arg('--teleop', 0));
const rounds = Number(arg('--round', 0));
if (!url || !out || (!teleopS && !rounds)) {
  console.error('usage: drive_load.mjs WS_URL OUT.json --container NAME (--teleop SECONDS | --round N)');
  process.exit(2);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rec = { schema: 'coco_ros2.drive_load', version: 1, url, mode: teleopS ? 'teleop' : 'round',
  started_utc: new Date().toISOString(), telemetry_frames: 0, legs: [], errors: [] };

let last = null; let code = 1;
try {
  const controlCode = codeEnv ? (process.env[codeEnv] ?? '').trim()
    : execFileSync('docker', ['exec', container, 'cat', '/tmp/coco/control_code'], { encoding: 'utf-8' }).trim();
  if (!controlCode) throw new Error('no control code');
  const ws = new WebSocket(url);
  const acks = new Map(); let nextId = 1;
  const send = (f) => { const id = nextId++; ws.send(JSON.stringify({ ...f, id })); return id; };
  const answered = async (id, ms = 3000) => { const t0 = Date.now(); while (!acks.has(id) && Date.now() - t0 < ms) await sleep(50); return acks.get(id) ?? null; };
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = () => reject(new Error(`could not open ${url}`)); });
  ws.onmessage = (ev) => {
    if (typeof ev.data !== 'string') return;
    let m; try { m = JSON.parse(ev.data); } catch { return; }
    if (m.type === 'telemetry') { last = m; rec.telemetry_frames++; }
    else if (m.type === 'ack' || m.type === 'error') acks.set(m.id, m);
  };
  send({ type: 'hello', client: 'coco-ros2 drive_load', binary: false });
  for (let i = 0; i < 150 && !last?.robot?.pose; i++) await sleep(100);
  rec.claim = (await answered(send({ type: 'claim', code: controlCode })))?.type ?? null;
  const t0 = Date.now();
  const pose0 = last?.robot?.pose ?? null;
  rec.start_pose = pose0;

  if (teleopS) {
    rec.set_mode = (await answered(send({ type: 'set_mode', mode: 'teleop' })))?.type ?? null;
    await sleep(500);
    const p0 = last?.robot?.truth ?? last?.robot?.pose;
    let path = 0; let prev = p0;
    rec.drive_started_utc = new Date().toISOString();       // the driving itself: connecting and claiming come before it
    const tEnd = Date.now() + teleopS * 1000;
    for (let k = 0; Date.now() < tEnd; k++) {
      const angular = 0.5 * Math.sin(k / 40);               // ~25 s left-right cycle at 10 Hz
      send({ type: 'drive', linear: 0.25, angular });
      if (k % 10 === 0) {
        const p = last?.robot?.truth ?? last?.robot?.pose;
        if (p && prev) path += Math.hypot(p.x - prev.x, p.y - prev.y);
        prev = p;
      }
      await sleep(100);
    }
    rec.drive_ended_utc = new Date().toISOString();
    await answered(send({ type: 'stop' }));
    rec.teleop = { seconds: teleopS, path_m: Number(path.toFixed(3)) };
    rec.pass = rec.claim === 'ack' && rec.set_mode === 'ack' && path > 1.0;
  } else {
    rec.set_mode = (await answered(send({ type: 'set_mode', mode: 'auto' })))?.type ?? null;
    await sleep(1500);
    const p0 = last?.robot?.pose;
    if (!p0) throw new Error('no AMCL pose from the gateway');
    const c = Math.cos(p0.yaw), s = Math.sin(p0.yaw);
    const ahead = [p0.x + 1.2 * c, p0.y + 1.2 * s];
    const left = [p0.x + 1.2 * c - 1.0 * s, p0.y + 1.2 * s + 1.0 * c];
    const route = [ahead, left, [p0.x, p0.y], left];
    rec.drive_started_utc = new Date().toISOString();
    for (let r = 1; r <= rounds; r++) {
      for (const [k, [gx, gy]] of route.entries()) {
        const sent = Date.now();
        const ack = await answered(send({ type: 'nav_goal', x: gx, y: gy }));
        let status = null;
        for (let i = 0; i < 900; i++) {                     // up to 90 s per leg
          await sleep(100);
          status = last?.nav?.goal?.status ?? null;
          if (Date.now() - sent > 2000 && ['succeeded', 'aborted', 'canceled'].includes(status)) break;
        }
        const p = last?.robot?.pose;
        rec.legs.push({ round: r, leg: k + 1, goal: [gx, gy], ack: ack?.type ?? null, status,
          seconds: (Date.now() - sent) / 1000, end_error_m: p ? Math.hypot(p.x - gx, p.y - gy) : null });
        rec.drive_ended_utc = new Date().toISOString();     // the last leg's end, not the pause after it
        await sleep(1000);
      }
    }
    await answered(send({ type: 'stop' }));
    rec.legs_total = rec.legs.length;
    rec.legs_succeeded = rec.legs.filter((g) => g.status === 'succeeded').length;
    rec.pass = rec.claim === 'ack' && rec.legs_total === 4 * rounds && rec.legs_succeeded === rec.legs_total;
  }
  rec.seconds = (Date.now() - t0) / 1000;
  rec.telemetry_hz = Number((rec.telemetry_frames / rec.seconds).toFixed(2));
  ws.close();
  code = rec.pass ? 0 : 1;
} catch (e) {
  rec.errors.push(String(e?.message ?? e));
  rec.pass = false;
}
writeFileSync(out, JSON.stringify(rec, null, 1) + '\n');
console.log(JSON.stringify({ pass: rec.pass, mode: rec.mode, legs_succeeded: rec.legs_succeeded, legs_total: rec.legs_total,
  teleop: rec.teleop, telemetry_hz: rec.telemetry_hz, errors: rec.errors }));
process.exit(code);
