// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V6.1: one hosted-session visitor, as the website drives the stack (coco.v1 only, no topic names).
 *
 *   node hosting/measure/visitor_load.mjs WS_URL CODE OUT.json [--seconds 120]
 *
 * Phases: hello; claim with the control code; set_mode teleop (this releases the STOP latched at
 * start-up, as Play's STOP-hold does); command-to-motion latency (drive 0.2 m/s from rest, time until
 * the gateway's telemetry reports |v| > 0.05 m/s; 5 trials); then set_mode auto and Nav2 goals that
 * alternate between the start pose and a point 1.5 m ahead, for --seconds. Records every goal's
 * outcome. Measures what one visitor makes the stack do; it reads no ROS topic itself.
 */
import { writeFileSync } from 'node:fs';

const [url, code, out, ...rest] = process.argv.slice(2);
if (!url || !code || !out) { console.error('usage: visitor_load.mjs WS_URL CODE OUT.json [--seconds N]'); process.exit(2); }
const seconds = rest.includes('--seconds') ? Number(rest[rest.indexOf('--seconds') + 1]) : 120;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rec = { schema: 'coco_hosting.visitor_load', version: 1, url, utc: new Date().toISOString(), seconds,
  claim: null, latency_ms: [], goals: [], telemetry_frames: 0, errors: [] };
let last = null;
let nextId = 1;
const acks = new Map();

const ws = new WebSocket(url);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error(`could not open ${url}`)); });
ws.onmessage = (ev) => {
  if (typeof ev.data !== 'string') return;
  let m; try { m = JSON.parse(ev.data); } catch { return; }
  if (m.type === 'telemetry') { last = m; rec.telemetry_frames++; }
  else if (m.type === 'ack' || m.type === 'error') {
    acks.set(m.id, m);
    if (m.type === 'error') rec.errors.push({ command: m.command, code: m.code, message: m.message });
  }
};
const send = (f) => { const id = nextId++; ws.send(JSON.stringify({ ...f, id })); return id; };
const answered = async (id, ms = 3000) => { const t0 = Date.now(); while (!acks.has(id) && Date.now() - t0 < ms) await sleep(20); return acks.get(id) ?? null; };
const speed = () => Math.abs(last?.robot?.velocity?.linear ?? 0);

send({ type: 'hello', client: 'coco-hosting visitor_load', binary: false });
for (let i = 0; i < 100 && !last; i++) await sleep(100);
rec.claim = (await answered(send({ type: 'claim', code })))?.type ?? null;

await answered(send({ type: 'set_mode', mode: 'teleop' }));
for (let trial = 0; trial < 5; trial++) {
  const tStop = Date.now();
  while (speed() > 0.02 && Date.now() - tStop < 5000) { send({ type: 'drive', linear: 0, angular: 0 }); await sleep(100); }
  await sleep(500);
  const t0 = performance.now();
  let lat = null;
  const keep = setInterval(() => send({ type: 'drive', linear: 0.2, angular: trial % 2 ? 0.4 : -0.4 }), 100);
  send({ type: 'drive', linear: 0.2, angular: trial % 2 ? 0.4 : -0.4 });
  while (performance.now() - t0 < 5000) { if (speed() > 0.05) { lat = performance.now() - t0; break; } await sleep(5); }
  clearInterval(keep);
  rec.latency_ms.push(lat === null ? null : Math.round(lat));
  for (let i = 0; i < 15; i++) { send({ type: 'drive', linear: 0, angular: 0 }); await sleep(100); }
}

await answered(send({ type: 'set_mode', mode: 'auto' }));
await sleep(1000);
const p = last?.robot?.pose;
const A = p ? [p.x, p.y] : null;
const B = p ? [p.x + 1.5 * Math.cos(p.yaw), p.y + 1.5 * Math.sin(p.yaw)] : null;
const tEnd = Date.now() + seconds * 1000;
let leg = 0;
while (A && Date.now() < tEnd) {
  const [gx, gy] = leg % 2 ? A : B;
  const t0 = Date.now();
  const ack = (await answered(send({ type: 'nav_goal', x: gx, y: gy })))?.type ?? null;
  let status = null;
  await sleep(1000);
  while (Date.now() - t0 < 30000 && Date.now() < tEnd) {
    status = last?.nav?.goal?.status ?? null;
    if (status && !['active', 'accepted', 'executing', 'pending'].includes(String(status).toLowerCase())) break;
    await sleep(200);
  }
  const q = last?.robot?.pose;
  rec.goals.push({ leg, ack, status, seconds: (Date.now() - t0) / 1000,
    miss_m: q ? Math.hypot(q.x - gx, q.y - gy) : null });
  leg++;
}
await answered(send({ type: 'stop' }));
ws.close();
writeFileSync(out, JSON.stringify(rec, null, 1));
console.log(JSON.stringify({ claim: rec.claim, latency_ms: rec.latency_ms, goals: rec.goals.length,
  statuses: rec.goals.map((g) => g.status), errors: rec.errors.length }));
process.exit(0);
