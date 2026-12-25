// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: the light of a hall, worked out once. Its lamps and its racks never move, so what falls where is computed here, by following light
 * through the same boxes the page draws (src/game/world/describe.ts), and the page only looks it up:
 *
 *   floor   what falls on each 5 cm of the floor: pools under the lamps, soft shadows under racks and pallets
 *   volume  every half metre in the air, what falls there on a surface that looks to +x, +y, +z, -x, -y or -z: for walls, racks and
 *           boxes, and for COCO, people and forklifts as they move through it
 *
 *   node tools/v10/bake_light.mjs [depot] [--quick] [--out DIR]
 *
 * Both hold the square root of the light, a byte each: fine steps where it is dark. Direct light from every lamp that is on, along its whole
 * length, and what walls, racks, loads and the floor throw back, twice. The same input gives the same bytes.
 * Presentation only (PLAN.md, invariant 11): nothing here reaches the model.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { describe } from '../../src/game/world/describe.ts';
import { HALL, lampsOf } from '../../src/game/world/lamps.ts';
import { rampParts } from '../../src/game/world/ramps.ts';

const here = dirname(fileURLToPath(import.meta.url)), web = join(here, '..', '..'), repo = join(web, '..');
export const WORLDS = { depot: 'coco_depot_v1.json', proving: 'coco_arena_v1.json' };
const { texel, voxel, top, low } = HALL, FAR = 15;
/** A world with all that stands in it. */
const whole = (file) => { const look = describe(JSON.parse(readFileSync(file, 'utf-8'))); look.parts.push(...rampParts(look)); return look; };
/** How much of the light each material throws back (its mean, linear). */
const BACK = { panel: 0.2, office: 0.3, fence: 0.14, trim: 0.08, column: 0.08, rollup: 0.3, upright: 0.1, beam: 0.25, deck: 0.14, carton: 0.28, crate: 0.24, wrap: 0.5, wood: 0.26, cabinet: 0.1, benchtop: 0.24, railing: 0.4, mesh: 0.12, ramp: 0.12, mezz: 0.1, hazard: 0.4, ceiling: 0.01 };
const FLOOR = 0.045;

// -- the boxes, and a tree to find the one a ray meets ------------------------------------------------------------------
function tree(parts) {
  const n = parts.length, order = parts.map((_, i) => i), mid = (i, k) => (parts[i].min[k] + parts[i].max[k]) / 2, nodes = [];
  const build = (list) => {
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (const i of list) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], parts[i].min[k]); max[k] = Math.max(max[k], parts[i].max[k]); }
    const at = nodes.push({ min, max, a: -1, b: -1, list: null }) - 1;
    if (list.length <= 3) { nodes[at].list = list; return at; }
    const wide = [0, 1, 2].reduce((p, k) => (max[k] - min[k] > max[p] - min[p] ? k : p), 0), s = [...list].sort((p, q) => mid(p, wide) - mid(q, wide)), h = s.length >> 1;
    nodes[at].a = build(s.slice(0, h)); nodes[at].b = build(s.slice(h));
    return at;
  };
  build(order);
  const B = new Float64Array(nodes.length * 6), kids = new Int32Array(nodes.length * 2), leaf = [];
  nodes.forEach((q, i) => { B.set([...q.min, ...q.max], i * 6); kids[2 * i] = q.list ? -1 : q.a; kids[2 * i + 1] = q.b; leaf.push(q.list); });
  const P = new Float64Array(n * 6); parts.forEach((p, i) => P.set([...p.min, ...p.max], i * 6));
  const slope = parts.map((p) => (p.shape === 'wedge' ? (p.yaw ? -1 : 1) : 0));
  return { B, kids, leaf, P, slope };
}
const stack = new Int32Array(128);
/** The nearest box along a ray from (ox, oy, oz): its index, its distance and the axis it is met on; `any`: just whether something is there before `far`. */
const met = { i: -1, t: 0, axis: 0 };
function trace(T, ox, oy, oz, dx, dy, dz, far, any) {
  const { B, kids, leaf, P, slope } = T, ix = 1 / (dx || 1e-12), iy = 1 / (dy || 1e-12), iz = 1 / (dz || 1e-12);
  let sp = 0, best = far; stack[sp++] = 0; met.i = -1;
  while (sp) {
    const n = stack[--sp], b = n * 6;
    let u = (B[b] - ox) * ix, v = (B[b + 3] - ox) * ix, lo = u < v ? u : v, hi = u < v ? v : u;
    u = (B[b + 1] - oy) * iy; v = (B[b + 4] - oy) * iy; lo = Math.max(lo, u < v ? u : v); hi = Math.min(hi, u < v ? v : u);
    u = (B[b + 2] - oz) * iz; v = (B[b + 5] - oz) * iz; lo = Math.max(lo, u < v ? u : v); hi = Math.min(hi, u < v ? v : u);
    if (hi < Math.max(lo, 0) || lo > best) continue;
    if (kids[2 * n] >= 0) { stack[sp++] = kids[2 * n]; stack[sp++] = kids[2 * n + 1]; continue; }
    for (const i of leaf[n]) {
      const p = i * 6; let a = 0;
      let q = (P[p] - ox) * ix, r = (P[p + 3] - ox) * ix, l = q < r ? q : r, h = q < r ? r : q;
      q = (P[p + 1] - oy) * iy; r = (P[p + 4] - oy) * iy; const ly = q < r ? q : r; if (ly > l) { l = ly; a = 1; } h = Math.min(h, q < r ? r : q);
      q = (P[p + 2] - oz) * iz; r = (P[p + 5] - oz) * iz; const lz = q < r ? q : r; if (lz > l) { l = lz; a = 2; } h = Math.min(h, q < r ? r : q);
      if (h < Math.max(l, 1e-6)) continue;
      if (slope[i]) {   // a ramp: what is above its slope is air
        const run = P[p + 3] - P[p], up = (P[p + 5] - P[p + 2]) / run, over = (t) => { const x = ox + dx * t, z = oz + dz * t; return z - (slope[i] > 0 ? (x - P[p]) * up : (P[p + 3] - x) * up); };
        const f0 = over(Math.max(l, 0)), f1 = over(h);
        if (f0 > 0 && f1 > 0) continue;
        if (f0 > 0) { l = Math.max(l, 0) + ((h - Math.max(l, 0)) * f0) / (f0 - f1); a = 2; }
      }
      const t = l > 1e-6 ? l : 1e-6;
      if (t < best) { if (any) return true; best = t; met.i = i; met.t = t; met.axis = a; }
    }
  }
  return met.i >= 0;
}
const inside = (T, x, y, z) => { for (let i = 0; i < T.P.length; i += 6) if (!T.slope[i / 6] && x > T.P[i] && x < T.P[i + 3] && y > T.P[i + 1] && y < T.P[i + 4] && z > T.P[i + 2] && z < T.P[i + 5]) return true; return false; };

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const EDGE = Math.cos((HALL.beam[1] * Math.PI) / 180), CORE = Math.cos((HALL.beam[0] * Math.PI) / 180);
/**
 * What the lamps throw straight on a point, summed into `into`: on a surface looking up (`six` false), or on the six sides. `S` points along
 * each lamp, moved by a part of a step from place to place (`jit`), so that an edge is soft and not in steps.
 */
function direct(T, lamps, x, y, z, S, jit, into, six) {
  for (const l of lamps) {
    const far = Math.hypot(l.x - x, l.y - y); if (far > FAR) continue;
    if (l.z <= z) continue;
    for (let s = 0; s < S; s++) {
      const u = ((s + jit) / S - 0.5) * l.len, v = (((s * 0.618 + jit) % 1) - 0.5) * 0.3, qx = l.x + (l.along === 'x' ? u : v) - x, qy = l.y + (l.along === 'x' ? v : u) - y, qz = l.z - z, r = Math.hypot(qx, qy, qz), wx = qx / r, wy = qy / r, wz = qz / r;
      const beam = smooth(EDGE, CORE, wz); if (beam <= 0) continue;
      const e = (l.power * beam) / (r * r) / S; if (e * (six ? 1 : wz) < 1e-5) continue;
      if (trace(T, x, y, z, wx, wy, wz, r - 0.03, true)) continue;
      if (!six) { into[0] += e * wz; continue; }
      if (wx > 0) into[0] += e * wx; else into[3] -= e * wx;
      if (wy > 0) into[1] += e * wy; else into[4] -= e * wy;
      into[2] += e * wz;
    }
  }
}
const hash = (i, j) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// -- the grids -----------------------------------------------------------------------------------------------------------
export function grids(look) {
  const f = look.floor, W = Math.round((f.maxX - f.minX) / texel), H = Math.round((f.maxY - f.minY) / texel), b = look.bounds;
  return { W, H, nx: Math.round((b.maxX - b.minX) / voxel) + 1, ny: Math.round((b.maxY - b.minY) / voxel) + 1, nz: Math.round((top - low) / voxel) + 1 };
}
const where = (look, i, j, k) => [look.bounds.minX + i * voxel, look.bounds.minY + j * voxel, low + k * voxel];

if (!isMainThread) {
  const { file, quick } = workerData, look = whole(file), T = tree(look.parts.filter(casts)), mats = look.parts.filter(casts).map((p) => BACK[p.mat] ?? 0.2), lamps = lampsOf(look), G = grids(look), f = look.floor;
  parentPort.on('message', ({ job, from, to, given }) => {
    if (job === 'floor') {
      const out = new Float32Array((to - from) * G.W), one = [0];
      for (let j = from; j < to; j++) for (let i = 0; i < G.W; i++) { one[0] = 0; direct(T, lamps, f.minX + (i + 0.5) * texel, f.minY + (j + 0.5) * texel, 0.004, quick ? 3 : 10, hash(i, j), one, false); out[(j - from) * G.W + i] = one[0]; }
      parentPort.postMessage({ job, from, out }, [out.buffer]);
    } else if (job === 'air') {   // where a grid point lies in something, the nearest free place beside it speaks for it
      const out = new Float32Array((to - from) * 6), at = new Float32Array((to - from) * 4);
      for (let n = from; n < to; n++) {
        const i = n % G.nx, j = Math.floor(n / G.nx) % G.ny, k = Math.floor(n / (G.nx * G.ny)); let [x, y, z] = where(look, i, j, k), free = !inside(T, x, y, z) && x > look.bounds.minX && x < look.bounds.maxX && y > look.bounds.minY && y < look.bounds.maxY;
        for (let r = 1; !free && r <= 2; r++) for (const [dx, dy, dz] of ROUND) { const s = (r * voxel) / 4.5, p = [x + dx * s, y + dy * s, Math.max(0.03, z + dz * s)]; if (!inside(T, ...p) && p[0] > look.bounds.minX && p[0] < look.bounds.maxX && p[1] > look.bounds.minY && p[1] < look.bounds.maxY) { [x, y, z] = p; free = true; break; } }
        const six = [0, 0, 0, 0, 0, 0]; if (free) direct(T, lamps, x, y, z, quick ? 3 : 8, hash(n, 7), six, true);
        out.set(six, (n - from) * 6); at.set([x, y, z, free ? 1 : 0], (n - from) * 4);
      }
      parentPort.postMessage({ job, from, out, at }, [out.buffer, at.buffer]);
    } else {   // what everything around throws back at this point: a ray in each of many directions, and the light where it ends
      const { at, floor, air } = given, N = quick ? 48 : 160, out = new Float32Array((to - from) * 6), g = Math.PI * (3 - Math.sqrt(5));
      const lit = (x, y, z, axis, sign) => { // the light on a surface there, from the grid (nearest of the eight, blended)
        const u = (x - look.bounds.minX) / voxel, v = (y - look.bounds.minY) / voxel, w = Math.max(0, (z - low) / voxel), i = Math.min(G.nx - 2, Math.max(0, Math.floor(u))), j = Math.min(G.ny - 2, Math.max(0, Math.floor(v))), k = Math.min(G.nz - 2, Math.floor(w)), a = Math.min(1, Math.max(0, u - i)), b = Math.min(1, Math.max(0, v - j)), c = Math.min(1, w - k), s = axis + (sign < 0 ? 3 : 0);
        let e = 0; for (let q = 0; q < 8; q++) { const n = (k + (q >> 2)) * G.nx * G.ny + (j + ((q >> 1) & 1)) * G.nx + i + (q & 1); e += air[n * 6 + s] * (q & 1 ? a : 1 - a) * (q & 2 ? b : 1 - b) * (q & 4 ? c : 1 - c); } return e;
      };
      for (let n = from; n < to; n++) {
        if (!at[n * 4 + 3]) continue;
        const x = at[n * 4], y = at[n * 4 + 1], z = at[n * 4 + 2], turn = hash(n, 3) * 6.283, six = [0, 0, 0, 0, 0, 0];
        for (let s = 0; s < N; s++) {
          const dz = 1 - (2 * s + 1) / N, r = Math.sqrt(1 - dz * dz), dx = Math.cos(g * s + turn) * r, dy = Math.sin(g * s + turn) * r;
          const down = dz < 0 ? -z / dz : Infinity, hit = trace(T, x, y, z, dx, dy, dz, Math.min(down, 40), false); let L = 0;
          if (hit) { const a = met.axis, sg = [dx, dy, dz][a] > 0 ? -1 : 1, px = x + dx * met.t, py = y + dy * met.t, pz = z + dz * met.t, o = voxel * 0.4 * sg; L = mats[met.i] * lit(px + (a === 0 ? o : 0), py + (a === 1 ? o : 0), pz + (a === 2 ? o : 0), a, sg); }
          else if (down < 40) { const i = Math.floor((x + dx * down - f.minX) / texel), j = Math.floor((y + dy * down - f.minY) / texel); if (i >= 0 && j >= 0 && i < G.W && j < G.H) L = FLOOR * floor[j * G.W + i]; }
          if (!L) continue;
          const e = (4 * L) / N;   // the light that comes back, pi times less bright, from 4 pi / N of the sphere
          if (dx > 0) six[0] += e * dx; else six[3] -= e * dx; if (dy > 0) six[1] += e * dy; else six[4] -= e * dy; if (dz > 0) six[2] += e * dz; else six[5] -= e * dz;
        }
        out.set(six, (n - from) * 6);
      }
      parentPort.postMessage({ job, from, out }, [out.buffer]);
    }
  });
}
/** What keeps light away and throws it back: everything but the lamps themselves and lit signs. */
function casts(p) { return p.cls !== 'light' && p.mat !== 'fixture' && p.mat !== 'exit' && p.mat !== 'glass'; }
var ROUND = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0], [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1]];

export async function bake(name, { quick = false } = {}) {
  const file = join(repo, 'worlds', WORLDS[name]), look = whole(file), G = grids(look), n = G.nx * G.ny * G.nz, pool = Array.from({ length: Math.max(2, cpus().length - 2) }, () => new Worker(fileURLToPath(import.meta.url), { workerData: { file, quick } }));
  const run = (job, count, piece, given, take) => new Promise((ok, no) => {
    let next = 0, open = 0; const give = (w) => { if (next >= count) return; const from = next, to = Math.min(count, from + piece); next = to; open++; w.postMessage({ job, from, to, given }); };
    for (const w of pool) { w.removeAllListeners('message'); w.on('error', no); w.on('message', (m) => { take(m); open--; give(w); if (!open && next >= count) ok(); }); give(w); }
  });
  const floor = new Float32Array(G.W * G.H), air = new Float32Array(n * 6), at = new Float32Array(n * 4);
  await run('floor', G.H, 8, null, (m) => floor.set(m.out, m.from * G.W));
  await run('air', n, 800, null, (m) => { air.set(m.out, m.from * 6); at.set(m.at, m.from * 4); });
  let last = air, all = Float32Array.from(air);
  for (let round = 0; round < 2; round++) {
    const back = new Float32Array(n * 6), given = { at, floor: round ? new Float32Array(floor.length) : floor, air: last };
    await run('back', n, 500, given, (m) => back.set(m.out, m.from * 6));
    for (let i = 0; i < all.length; i++) all[i] += back[i];
    last = back;
  }
  for (const w of pool) void w.terminate();
  // a point inside something takes what its free neighbours have, so that a surface never borrows darkness from within
  let free = Uint8Array.from({ length: n }, (_, i) => at[i * 4 + 3]);
  for (let turn = 0; turn < 4; turn++) {
    const now = free.slice();
    for (let k = 0; k < G.nz; k++) for (let j = 0; j < G.ny; j++) for (let i = 0; i < G.nx; i++) {
      const p = (k * G.ny + j) * G.nx + i; if (free[p]) continue; const sum = [0, 0, 0, 0, 0, 0]; let c = 0;
      for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const a = i + dx, b = j + dy, d = k + dz; if (a < 0 || b < 0 || d < 0 || a >= G.nx || b >= G.ny || d >= G.nz) continue; const q = (d * G.ny + b) * G.nx + a; if (!free[q]) continue; c++; for (let s = 0; s < 6; s++) sum[s] += all[q * 6 + s]; }
      if (c) { for (let s = 0; s < 6; s++) all[p * 6 + s] = sum[s] / c; now[p] = 1; }
    }
    free = now;
  }
  // the floor gets what comes back, too: from the lowest layer of the grid, the light on a surface that looks up
  const up = (x, y) => { const u = (x - look.bounds.minX) / voxel, v = (y - look.bounds.minY) / voxel, i = Math.min(G.nx - 2, Math.max(0, Math.floor(u))), j = Math.min(G.ny - 2, Math.max(0, Math.floor(v))), a = Math.min(1, Math.max(0, u - i)), b = Math.min(1, Math.max(0, v - j)); let e = 0; for (let q = 0; q < 4; q++) { const p = (j + (q >> 1)) * G.nx + i + (q & 1); e += (all[p * 6 + 2] - air[p * 6 + 2]) * (q & 1 ? a : 1 - a) * (q & 2 ? b : 1 - b); } return Math.max(0, e); };
  for (let j = 0; j < G.H; j++) for (let i = 0; i < G.W; i++) floor[j * G.W + i] += up(look.floor.minX + (i + 0.5) * texel, look.floor.minY + (j + 0.5) * texel);
  return { look, G, floor, air: all };
}

if (isMainThread && process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), quick = args.includes('--quick'), out = args.includes('--out') ? args[args.indexOf('--out') + 1] : join(web, 'public', 'light'), names = args.filter((a) => a in WORLDS);
  mkdirSync(out, { recursive: true });
  for (const name of names.length ? names : Object.keys(WORLDS)) {
    const t = performance.now(), { look, G, floor, air } = await bake(name, { quick }), most = (a) => { const s = Float32Array.from(a).sort(); return s[Math.floor(s.length * 0.9998)]; }, fm = most(floor), am = Math.min(HALL.most, most(air)), byte = (e, m) => Math.round(255 * Math.sqrt(Math.min(1, e / m)));
    const grey = Buffer.from(floor.map((e) => byte(e, fm))), six = Buffer.alloc(air.length);
    for (let s = 0; s < 6; s++) for (let p = 0; p < air.length / 6; p++) six[s * (air.length / 6) + p] = byte(air[p * 6 + s], am);   // one side after the other: it packs better
    const raw = join(out, `${name}.raw`); writeFileSync(raw, grey);
    // (row 0 is the south edge; a picture's first row is its top, so it is turned over)
    execFileSync(process.env.COCO_PYTHON ?? 'python3', ['-c', 'import sys\nfrom PIL import Image\nw,h=int(sys.argv[2]),int(sys.argv[3])\nImage.frombytes("L",(w,h),open(sys.argv[1],"rb").read()).transpose(Image.FLIP_TOP_BOTTOM).save(sys.argv[4],quality=88,method=6)', raw, String(G.W), String(G.H), join(out, `${name}.webp`)]);
    execFileSync('rm', [raw]);
    const vol = gzipSync(six, { level: 9 }); writeFileSync(join(out, `${name}.vol.gz`), vol);
    const list = { about: 'tools/v10/bake_light.mjs: the light of this hall, worked out once', world: WORLDS[name], floor: { w: G.W, h: G.H, most: fm }, volume: { nx: G.nx, ny: G.ny, nz: G.nz, step: voxel, low, most: am, min: [look.bounds.minX, look.bounds.minY] },
      from: createHash('sha256').update(JSON.stringify([look.parts, look.fixtures, HALL])).digest('hex') };
    writeFileSync(join(out, `${name}.json`), JSON.stringify(list) + '\n');
    console.log(name, `${G.W} x ${G.H} floor, ${G.nx} x ${G.ny} x ${G.nz} volume, ${((performance.now() - t) / 1000).toFixed(1)} s; brightest`, fm.toFixed(3), am.toFixed(3), '; KB', ...['webp', 'vol.gz', 'json'].map((e) => (readFileSync(join(out, `${name}.${e}`)).length / 1000).toFixed(0)));
  }
}
