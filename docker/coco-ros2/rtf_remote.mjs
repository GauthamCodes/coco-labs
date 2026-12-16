// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V8.2: Gazebo's real-time factor measured from OUTSIDE the container, through the read-only topic bridge, as a
 * visitor's browser sees it. Subscribes to /clock (rosgraph_msgs/Clock, CDR) and reports, per window, the sim time
 * that passed divided by the wall time that passed on THIS machine:
 *
 *   node docker/coco-ros2/rtf_remote.mjs ws://127.0.0.1:8765 OUT.json --seconds 90 --window 15
 *   node docker/coco-ros2/rtf_remote.mjs wss://NAME-8765.app.github.dev OUT.json --seconds 240 --window 15
 *
 * Used where `gz topic -e -t /stats` cannot be reached (a Codespace has no SSH server). Checked against /stats in
 * profile_stack.sh (the same idle period, both methods; V8_STATUS.md). Network delay shifts both ends of a window by
 * about the same amount, so it cancels except for jitter; windows of 15 s keep that small. Sends nothing but the
 * subscription. Node >= 22 (a global WebSocket); no packages. Evidence class: LIVE.
 */
import { writeFileSync } from 'node:fs';

const [url, out, ...rest] = process.argv.slice(2);
const arg = (k, d) => { const i = rest.indexOf(k); return i >= 0 ? rest[i + 1] : d; };
const seconds = Number(arg('--seconds', '90'));
const windowS = Number(arg('--window', '15'));
if (!url || !out || !(seconds > 0) || !(windowS > 0)) {
  console.error('usage: rtf_remote.mjs WS_URL OUT.json [--seconds N] [--window S]');
  process.exit(2);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rec = { schema: 'coco_ros2.rtf_remote', version: 1, url_host: new URL(url).host, window_s: windowS,
  started_utc: new Date().toISOString(), clock_msgs: 0, windows: [], rtf: [], errors: [] };
let last = null;          // the newest [wall_s, sim_s]
let subId = null;

const ws = new WebSocket(url, ['foxglove.sdk.v1', 'foxglove.websocket.v1']);
ws.binaryType = 'arraybuffer';
const channels = new Map();
ws.onmessage = (ev) => {
  if (typeof ev.data === 'string') {
    let m; try { m = JSON.parse(ev.data); } catch { return; }
    if (m.op === 'advertise') for (const c of m.channels ?? []) channels.set(c.topic, c);
    return;
  }
  const dv = new DataView(ev.data);
  if (dv.getUint8(0) !== 1 || dv.getUint32(1, true) !== subId) return;
  // opcode 1: subscription id (u32), receive time (u64), then the CDR payload: 4-byte encapsulation header,
  // then builtin_interfaces/Time { int32 sec; uint32 nanosec }
  const p = 1 + 4 + 8 + 4;
  if (dv.byteLength < p + 8) return;
  last = [performance.now() / 1000, dv.getInt32(p, true) + dv.getUint32(p + 4, true) / 1e9];
  rec.clock_msgs++;
};
let code = 1;
try {
  await Promise.race([new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('could not open')); }),
    sleep(15000).then(() => { throw new Error('no connection in 15 s'); })]);
  rec.protocol = ws.protocol;
  await sleep(3000);
  const c = channels.get('/clock');
  if (!c) throw new Error('the bridge does not advertise /clock');
  subId = 1;
  ws.send(JSON.stringify({ op: 'subscribe', subscriptions: [{ id: subId, channelId: c.id }] }));
  await sleep(2000);
  if (!last) throw new Error('no /clock message in 2 s');
  const t0 = performance.now() / 1000;
  while (performance.now() / 1000 - t0 < seconds) {
    const a = last; await sleep(windowS * 1000); const b = last;
    const dw = b[0] - a[0]; const ds = b[1] - a[1];
    const w = { end_utc: new Date().toISOString(), wall_s: +dw.toFixed(3), sim_s: +ds.toFixed(3), rtf: dw > 0 ? +(ds / dw).toFixed(3) : null };
    rec.windows.push(w); rec.rtf.push(w.rtf);
  }
  code = rec.rtf.length && rec.rtf.every((r) => r !== null) ? 0 : 1;
} catch (e) { rec.errors.push(String(e.message ?? e)); }
ws.close();
writeFileSync(out, JSON.stringify(rec, null, 1) + '\n');
console.log(JSON.stringify({ rtf: rec.rtf, clock_msgs: rec.clock_msgs, errors: rec.errors }));
process.exit(code);
