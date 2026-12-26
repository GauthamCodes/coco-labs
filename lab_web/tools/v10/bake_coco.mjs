// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: how open each point of COCO's surface is, worked out once: of all the ways light could come from, how many are not blocked by COCO itself or
 * by the floor under it. The page multiplies the hall's light by it (src/game/render/GameRenderer.ts), so the inside of the frame, the wheel wells and the
 * joints of the arm are as dark as they would be. A wheel turns, so its points get the mean over a turn. Presentation only (it takes about twenty seconds).
 *
 *   node tools/v10/bake_coco.mjs      public/assets3d/coco.glb -> public/light/coco.open.gz: one byte per point, shape after shape in the file's own order
 *                                     (the four wheels are one shape: what holds for the first holds for all)
 */
import { cpus } from 'node:os';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const web = join(dirname(fileURLToPath(import.meta.url)), '../..'), RAYS = 72, FAR = 0.45, TURNS = 6, FLOOR = 0.35;   // FLOOR: how much the floor gives back of what falls on it, seen from COCO
async function load() {
  const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder);
  const seen = new Set(), b = readFileSync(join(web, 'public/assets3d/coco.glb')), g = await l.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ''), parts = [];
  g.scene.updateMatrixWorld(true);
  g.scene.traverse((o) => {
    if (!o.isMesh) return;
    const { position, normal } = o.geometry.attributes, n = position.count, P = new Float32Array(3 * n), N = new Float32Array(3 * n), v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld).toArray(P, 3 * i); v.fromBufferAttribute(normal, i).applyMatrix3(nm).normalize().toArray(N, 3 * i); }
    parts.push({ name: o.name, wheel: /wheel/.test(o.name), again: seen.has(o.geometry), P, N, I: Uint32Array.from(o.geometry.index.array) });
    seen.add(o.geometry);
  });
  return parts;
}
/** A tree over all triangles (up is +y in this file), and whether a ray meets one of them before `far`. */
function tree(parts) {
  const n = parts.reduce((s, p) => s + p.I.length / 3, 0), T = new Float32Array(9 * n), mid = new Float32Array(3 * n); let k = 0;
  for (const p of parts) for (let i = 0; i < p.I.length; i += 3, k++) for (let c = 0; c < 3; c++) for (let a = 0; a < 3; a++) { const v = p.P[3 * p.I[i + c] + a]; T[9 * k + 3 * c + a] = v; mid[3 * k + a] += v / 3; }
  const order = Uint32Array.from({ length: n }, (_, i) => i), B = [], kids = [], span = [];
  const build = (from, to) => {
    const at = kids.length, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; kids.push(null); span.push([from, to]);
    for (let i = from; i < to; i++) for (let c = 0; c < 9; c++) { const v = T[9 * order[i] + c], a = c % 3; if (v < lo[a]) lo[a] = v; if (v > hi[a]) hi[a] = v; }
    B.push(...lo, ...hi);
    if (to - from > 6) { const a = [0, 1, 2].reduce((p, q) => (hi[q] - lo[q] > hi[p] - lo[p] ? q : p), 0), part = order.slice(from, to).sort((p, q) => mid[3 * p + a] - mid[3 * q + a]); order.set(part, from); const m = (from + to) >> 1; kids[at] = [build(from, m), build(m, to)]; }
    return at;
  };
  build(0, n);
  const box = Float32Array.from(B), stack = new Int32Array(96);
  return (ox, oy, oz, dx, dy, dz, far) => {
    const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9); let sp = 0; stack[sp++] = 0;
    while (sp) {
      const q = stack[--sp], b = 6 * q; let u = (box[b] - ox) * ix, v = (box[b + 3] - ox) * ix, lo = Math.min(u, v), hi = Math.max(u, v);
      u = (box[b + 1] - oy) * iy; v = (box[b + 4] - oy) * iy; lo = Math.max(lo, Math.min(u, v)); hi = Math.min(hi, Math.max(u, v)); u = (box[b + 2] - oz) * iz; v = (box[b + 5] - oz) * iz; lo = Math.max(lo, Math.min(u, v)); hi = Math.min(hi, Math.max(u, v));
      if (hi < Math.max(lo, 0) || lo > far) continue;
      if (kids[q]) { stack[sp++] = kids[q][0]; stack[sp++] = kids[q][1]; continue; }
      for (let i = span[q][0]; i < span[q][1]; i++) {
        const t = 9 * order[i], e1x = T[t + 3] - T[t], e1y = T[t + 4] - T[t + 1], e1z = T[t + 5] - T[t + 2], e2x = T[t + 6] - T[t], e2y = T[t + 7] - T[t + 1], e2z = T[t + 8] - T[t + 2], px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz;
        if (Math.abs(det) < 1e-14) continue; const f = 1 / det, sx = ox - T[t], sy = oy - T[t + 1], sz = oz - T[t + 2], a = f * (sx * px + sy * py + sz * pz); if (a < 0 || a > 1) continue;
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, c = f * (dx * qx + dy * qy + dz * qz); if (c < 0 || a + c > 1) continue; const d = f * (e2x * qx + e2y * qy + e2z * qz); if (d > 1e-5 && d < far) return true;
      }
    }
    return false;
  };
}
/** Ways about +z, more of them where they count more (by the cosine). */
const WAYS = Array.from({ length: RAYS }, (_, i) => { const u = (i + 0.5) / RAYS, r = Math.sqrt(u), a = i * Math.PI * (3 - Math.sqrt(5)); return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - u)]; });

if (!isMainThread) {
  const parts = await load(), hits = tree(parts), { of, w: mine, n: shares } = workerData;
  for (const k of of) {
    const p = parts[k], n = p.P.length / 3, sum = new Float64Array(n), share = new Float64Array(n), turns = p.wheel ? TURNS : 1, box = p.wheel ? [0, 1].map((a) => { let lo = 1e9, hi = -1e9; for (let i = a; i < p.P.length; i += 3) { lo = Math.min(lo, p.P[i]); hi = Math.max(hi, p.P[i]); } return (lo + hi) / 2; }) : [0, 0];
    /** How open the surface is at a place on it. */
    const open = (px, py, pz, mx, my, mz, turn) => {
      const c = Math.cos(turn), s = Math.sin(turn), x = px - box[0], y = py - box[1], nx = mx * c - my * s, ny = mx * s + my * c, nz = mz;
      const ox = box[0] + x * c - y * s + nx * 4e-4, oy = box[1] + x * s + y * c + ny * 4e-4, oz = pz + nz * 4e-4, up = Math.abs(nz) < 0.9 ? [0, 0, 1] : [1, 0, 0];
      const ax = up[1] * nz - up[2] * ny, ay = up[2] * nx - up[0] * nz, az = up[0] * ny - up[1] * nx, l = Math.hypot(ax, ay, az), bx = (ny * az - nz * ay) / l, by = (nz * ax - nx * az) / l, bz = (nx * ay - ny * ax) / l;
      let e = 0;
      for (const [u, v, w] of WAYS) {
        const dx = (ax / l) * u + bx * v + nx * w, dy = (ay / l) * u + by * v + ny * w, dz = (az / l) * u + bz * v + nz * w, floor = dy < 0 ? -Math.max(0, oy) / dy : Infinity;
        if (!hits(ox, oy, oz, dx, dy, dz, Math.min(FAR, floor))) e += floor < FAR ? FLOOR : 1;
      }
      return e / RAYS;
    };
    // places all over each triangle, more on a large one; what is found there goes to its three corners, more to the near ones: so a corner stands for the surface about it
    for (let i = 3 * mine; i < p.I.length; i += 3 * shares) {
      const [a, b, c] = [p.I[i], p.I[i + 1], p.I[i + 2]].map((v) => [0, 1, 2].map((q) => p.P[3 * v + q]).concat([0, 1, 2].map((q) => p.N[3 * v + q]))), ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2, places = Math.max(1, Math.min(60, Math.round(area / 1.5e-5)));
      for (let q = 0; q < places; q++) {
        let u = (0.5 + q * 0.7548776662) % 1, v = (0.5 + q * 0.5698402910) % 1; if (u + v > 1) { u = 1 - u; v = 1 - v; } if (places === 1) u = v = 1 / 3;
        const w = [1 - u - v, u, v], at = a.map((_, d) => a[d] * w[0] + b[d] * w[1] + c[d] * w[2]), nl = Math.hypot(at[3], at[4], at[5]) || 1;
        let e = 0; for (let t = 0; t < turns; t++) e += open(at[0], at[1], at[2], at[3] / nl, at[4] / nl, at[5] / nl, ((t + (i % 7) / 7) * 2 * Math.PI) / turns);
        for (let d = 0; d < 3; d++) { sum[p.I[i + d]] += (w[d] * e * area) / turns / places; share[p.I[i + d]] += (w[d] * area) / places; }
      }
    }
    parentPort.postMessage({ k, sum, share });
  }
} else {
  const t = performance.now(), parts = await load(), done = [], n = Math.max(2, cpus().length - 4), sorted = parts.map((_, i) => i).filter((i) => !parts[i].again).sort((a, b) => parts[b].P.length - parts[a].P.length);
  const add = parts.map((p) => [new Float64Array(p.P.length / 3), new Float64Array(p.P.length / 3)]);
  await Promise.all(Array.from({ length: n }, (_, w) => new Promise((ok, no) => { const x = new Worker(fileURLToPath(import.meta.url), { workerData: { of: sorted, w, n } }); x.on('message', ({ k, sum, share }) => { for (let i = 0; i < sum.length; i++) { add[k][0][i] += sum[i]; add[k][1][i] += share[i]; } }); x.on('error', no); x.on('exit', ok); })));
  for (const k of sorted) done[k] = Uint8Array.from(add[k][0], (v, i) => Math.round(255 * (add[k][1][i] ? v / add[k][1][i] : 0)));
  const all = Buffer.concat(done.filter(Boolean)), z = gzipSync(all, { level: 9 }), mean = (a) => (a.reduce((s, v) => s + v, 0) / a.length / 255).toFixed(2);
  writeFileSync(join(web, 'public/light/coco.open.gz'), z);
  console.log(parts.flatMap((p, k) => (done[k] ? [`${p.name} ${mean(done[k])}`] : [])).join(', '), '|', all.length, 'points,', z.length, 'bytes,', ((performance.now() - t) / 1000).toFixed(1), 's');
}
