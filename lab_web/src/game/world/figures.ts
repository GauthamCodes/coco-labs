// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: the Depot's forklifts and people in the 'day' look ('night' keeps build3d.ts's). Each is one mesh, made here from
 * rings of points with its colours on its corners, and carried by bones, so a person who walks costs what one who stands
 * does: two draws, the figure and the soft shadow under it.
 * Drawn in centimetres in the actor's own frame (x ahead, y left, z up) and scaled to the actor's box. That box is what
 * the model collides with, so nothing leaves it at any moment of a step (test/v9_figures.test.ts).
 * Presentation only (README §3 invariant 11).
 */
import * as THREE from 'three';
import { reducedMotion } from '../../prefs';
import type { ActorLook } from './describe';
import { Flat, flatMaterial } from './flat';
import { byHallLight } from './light';

type P = readonly [number, number, number];
type XZ = readonly [number, number];
/** A cross-section: where it is along its axis, the box it fills across it (y z, z x or x y), and how square it is (2: an oval). */
type Cut = readonly [at: number, u0: number, u1: number, v0: number, v1: number, square?: number];
/** Which bone carries a point; or two of them, and the second one's share. */
type On = number | ((p: P) => readonly [number, number, number]);
/** `open`: not closed at its first end, or at both; `loop`: joined to itself; `dish`: seen from inside; `turns`: on a wheel. */
interface Skin { on?: On; side?: number; crease?: number; open?: 'first' | 'both'; loop?: boolean; dish?: boolean; turns?: boolean }

const DEG = Math.PI / 180, TAU = Math.PI * 2;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const part = (x: number, from: number, to: number) => Math.min(1, Math.max(0, (x - from) / (to - from)));
/** The day's light gives an upright face about 0.6 of its colour. `more`: cloth that glows by day, and fresh paint. */
const paint = (hex: number, more = 1) => new THREE.Color(hex).multiplyScalar(more);

// -- shapes ---------------------------------------------------------------------------------------------------------------
const ACROSS = { x: [1, 2, 0], y: [2, 0, 1], z: [0, 1, 2] } as const;
/** `n` points round a cross-section; `side` -1 is its mirror image on the other side of the figure. */
function ring(axis: 'x' | 'y' | 'z', [at, u0, u1, v0, v1, square = 2]: Cut, n: number, side = 1): P[] {
  const [u, v, w] = ACROSS[axis], e = 2 / square;
  return Array.from({ length: n }, (_, k) => {
    const a = ((k + 0.5) / n) * TAU, c = Math.cos(a), s = Math.sin(a), p: [number, number, number] = [0, 0, 0];
    p[u] = (u0 + u1) / 2 + ((u1 - u0) / 2) * Math.sign(c) * Math.abs(c) ** e;
    p[v] = (v0 + v1) / 2 + ((v1 - v0) / 2) * Math.sign(s) * Math.abs(s) ** e;
    p[w] = at;
    p[1] *= side;
    return p;
  });
}
/** The triangles that fill a flat ring, its points in the ring's own order. */
function fill(r: P[]): number[][] {
  const n = [0, 1, 2].map((k) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length], a = (k + 1) % 3, b = (k + 2) % 3; return s + p[a] * q[b] - p[b] * q[a]; }, 0));
  const k = n.reduce((m, v, i) => (Math.abs(v) > Math.abs(n[m]) ? i : m), 0);
  return THREE.ShapeUtils.triangulateShape(r.map((p) => new THREE.Vector2(p[(k + 1) % 3], p[(k + 2) % 3])), []).map((t) => t.sort((a, b) => a - b));
}

/** A figure in the making. */
class Figure {
  private readonly at: number[] = [];
  private readonly normal: number[] = [];
  private readonly colour: number[] = [];
  private readonly bone: number[] = [];
  private readonly share: number[] = [];
  private readonly index: number[] = [];
  /** the corners of what turns: what stands about them changes, so it is not drawn on them */
  private readonly turns = new Set<number>();
  /** Where each bone has taken what it carries, while a part is made that never moves again (a forklift's driver). */
  pose: THREE.Matrix4[] | null = null;

  /** A skin over a row of rings, closed at its ends. An edge sharper than `crease` degrees stays an edge. */
  skin(rings: P[][], colour: THREE.Color, o: Skin = {}) {
    const n = rings[0].length, end = (rings.length - 1) * n, { on = 0, crease = 40 } = o, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    const carried = rings.flat().map((p) => (typeof on === 'number' ? [on, on, 0] as const : on(p)));
    const p = rings.flat().map((q, i) => {
      const v = new THREE.Vector3(...q), [one, two, s] = carried[i];
      return this.pose ? v.clone().applyMatrix4(this.pose[one]).lerp(v.applyMatrix4(this.pose[two]), s) : v;
    });
    const faces: number[][] = [];
    for (let k = 0; k < (o.loop ? p.length : end); k++) { const j = k % n === n - 1 ? k + 1 - n : k + 1; faces.push([k, j, (j + n) % p.length, (k + n) % p.length]); }
    if (!o.loop && !o.open) faces.push(...fill(rings[0]).map((t) => t.reverse()));
    if (!o.loop && o.open !== 'both') faces.push(...fill(rings[rings.length - 1]).map((t) => t.map((i) => i + end)));
    // its faces look outwards when the room inside comes out positive
    const middle = p.reduce((s, q) => s.add(q), new THREE.Vector3()).divideScalar(p.length);
    let room = 0;
    for (const f of faces) for (let j = 2; j < f.length; j++) room += a.subVectors(p[f[0]], middle).dot(b.subVectors(p[f[j - 1]], middle).cross(c.subVectors(p[f[j]], middle)));
    if (room < 0 !== !!o.dish) for (const f of faces) f.reverse();
    const out = faces.map((f) => f.reduce((s, i, j) => s.add(a.crossVectors(p[i], p[f[(j + 1) % f.length]])), new THREE.Vector3()).normalize());
    // a corner faces the mean way of the faces that meet at it, those beyond an edge left out
    const meet = p.map((): number[] => []), made = p.map((): number[] => []), sharp = Math.cos(crease * DEG);
    faces.forEach((f, k) => { for (const i of f) meet[i].push(k); });
    faces.forEach((f, k) => {
      const v = f.map((i) => {
        a.set(0, 0, 0);
        for (const g of meet[i]) if (out[g].dot(out[k]) > sharp) a.add(out[g]);
        a.normalize();
        const was = made[i].find((q) => Math.abs(this.normal[3 * q] - a.x) + Math.abs(this.normal[3 * q + 1] - a.y) + Math.abs(this.normal[3 * q + 2] - a.z) < 1e-3);
        if (was !== undefined) return was;
        const q = this.at.length / 3, [one, two, s] = this.pose ? [0, 0, 0] : carried[i];
        this.at.push(p[i].x, p[i].y, p[i].z); this.normal.push(a.x, a.y, a.z); this.colour.push(colour.r, colour.g, colour.b);
        this.bone.push(one, two, 0, 0); this.share.push(1 - s, s, 0, 0);
        if (o.turns) this.turns.add(q);
        made[i].push(q);
        return q;
      });
      // a face of four is cut the shorter way across: both sides of a figure are then cut alike
      if (f.length === 4 && p[f[0]].distanceTo(p[f[2]]) > p[f[1]].distanceTo(p[f[3]]) + 1e-3) v.push(v.shift()!);
      for (let j = 2; j < v.length; j++) this.index.push(v[0], v[j - 1], v[j]);
    });
  }
  /** Cross-sections along an axis, `n` points round each. */
  stack(axis: 'x' | 'y' | 'z', cuts: readonly Cut[], n: number, colour: THREE.Color, o: Skin = {}) { this.skin(cuts.map((c) => ring(axis, c, n, o.side)), colour, o); }
  /** A box, its edges cut off by `e`. */
  box([x0, x1]: XZ, [y0, y1]: XZ, [z0, z1]: XZ, colour: THREE.Color, e = 0, o: Skin = {}) {
    const flat = (z: number, i: number): P[] => (e ? [[x0 + i, y0 + i + e], [x0 + i + e, y0 + i], [x1 - i - e, y0 + i], [x1 - i, y0 + i + e], [x1 - i, y1 - i - e], [x1 - i - e, y1 - i], [x0 + i + e, y1 - i], [x0 + i, y1 - i - e]]
      : [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]).map(([x, y]) => [x, y, z]);
    this.skin(e ? [flat(z0, e), flat(z0 + e, 0), flat(z1 - e, 0), flat(z1, e)] : [flat(z0, 0), flat(z1, 0)], colour, o);
  }
  /** A round bar along a path, `r` thick or a thickness at each of its points. */
  bar(path: readonly P[], r: number | readonly number[], n: number, colour: THREE.Color, o: Skin = {}) {
    const v = path.map(([x, y, z]) => new THREE.Vector3(x, y * (o.side ?? 1), z)), up = new THREE.Vector3();
    this.skin(v.map((p, k) => {
      const way = v[Math.min(k + 1, v.length - 1)].clone().sub(v[Math.max(k - 1, 0)]).normalize();
      if (!k) up.set(Math.abs(way.z) > 0.9 ? 1 : 0, 0, Math.abs(way.z) > 0.9 ? 0 : 1);
      const a = up.clone().addScaledVector(way, -up.dot(way)).normalize(), b = way.cross(a), t = typeof r === 'number' ? r : r[k];
      up.copy(a);
      return Array.from({ length: n }, (_, i) => { const e = ((i + 0.5) / n) * TAU, q = p.clone().addScaledVector(a, t * Math.cos(e)).addScaledVector(b, t * Math.sin(e)); return [q.x, q.y, q.z] as const; });
    }), colour, { crease: 50, ...o });
  }

  /**
   * How much light each corner misses, 0 to 1, for what stands close about it: under a helmet's brim, between the legs, by
   * the floor. The figure is put into cells, and a corner looks a few of them far, all round, away from its own face.
   */
  private shelter(): number[] {
    const C = 3.2, N = 96, full = new Uint8Array(N ** 3), { at, normal, index } = this, p = [0, 0, 0];
    const cell = () => ((p[0] / C + N / 2) | 0) * N * N + ((p[1] / C + N / 2) | 0) * N + ((p[2] / C + 12) | 0);
    for (let i = 0; i < index.length; i += 3) {
      // rows of points from a triangle's shortest edge to the corner across from it
      const t = [0, 1, 2].map((k) => 3 * index[i + k]), edge = t.map((q, k) => { const r = t[(k + 1) % 3]; return Math.hypot(at[q] - at[r], at[q + 1] - at[r + 1], at[q + 2] - at[r + 2]); });
      const least = edge.indexOf(Math.min(...edge)), [a, b, c] = [0, 1, 2].map((k) => t[(least + k) % 3]), rows = Math.ceil(Math.max(...edge) / (0.7 * C)), wide = Math.ceil(edge[least] / (0.7 * C)) || 1;
      for (let j = 0; j <= rows; j++) for (let k = 0; k <= wide; k++) { const w = j / rows, v = (k / wide) * (1 - w), u = 1 - v - w; for (let q = 0; q < 3; q++) p[q] = at[a + q] * u + at[b + q] * v + at[c + q] * w; full[cell()] = 1; }
    }
    const ways = Array.from({ length: 28 }, (_, k) => { const z = 1 - (2 * k + 1) / 28, r = Math.sqrt(1 - z * z), a = k * 2.399963; return [r * Math.cos(a), r * Math.sin(a), z]; });
    return Array.from({ length: at.length / 3 }, (_, i) => {
      let dark = 0, all = 0;
      if (this.turns.has(i)) return 0;
      for (const w of ways) {
        const up = w[0] * normal[3 * i] + w[1] * normal[3 * i + 1] + w[2] * normal[3 * i + 2];
        if (up < 0.15) continue;
        all += up;
        for (let s = 0; s < 5; s++) {
          for (let q = 0; q < 3; q++) p[q] = at[3 * i + q] + C * (1.3 * normal[3 * i + q] + (0.4 + s) * w[q]);
          if (p[2] < 0 || full[cell()]) { dark += up * (1 - s / 6); break; }
        }
      }
      return dark / all;
    });
  }
  geometry(): THREE.BufferGeometry {
    this.shelter().forEach((d, i) => { for (let q = 0; q < 3; q++) this.colour[3 * i + q] *= 1 - 0.7 * d; });
    const g = new THREE.BufferGeometry(), set = (name: string, a: number[], size: number) => g.setAttribute(name, new THREE.Float32BufferAttribute(a, size));
    set('position', this.at, 3); set('normal', this.normal, 3); set('color', this.colour, 3); set('skinWeight', this.share, 4);
    g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(this.bone, 4)).setIndex(this.index);
    return g;
  }
}

// -- a person -------------------------------------------------------------------------------------------------------------
/** A person's bones: where each turns when they stand up straight (cm), and the bone that carries it. */
const HIPS = 0, CHEST = 1, HEAD = 2, ARM = 3, FORE = 5, THIGH = 7, SHIN = 9, FOOT = 11;   // (the left one; the right one is next to it)
const JOINTS: readonly [at: P, on: number][] = [
  [[-3, 0, 90], -1], [[-3, 0, 104], HIPS], [[-2.5, 0, 148], CHEST],
  [[-3, 18.8, 137], CHEST], [[-3, -18.8, 137], CHEST], [[-3, 20, 112.5], ARM], [[-3, -20, 112.5], ARM + 1],
  [[-3, 9.2, 90], HIPS], [[-3, -9.2, 90], HIPS], [[-3, 9.2, 48.8], THIGH], [[-3, -9.2, 48.8], THIGH + 1], [[-3, 9.2, 8.8], SHIN], [[-3, -9.2, 8.8], SHIN + 1],
];
function skeleton(): THREE.Bone[] {
  const bones = JOINTS.map(() => new THREE.Bone());
  JOINTS.forEach(([[x, y, z], on], k) => { const [px, py, pz] = on < 0 ? [0, 0, 0] : JOINTS[on][0]; bones[k].position.set(x - px, y - py, z - pz); if (on >= 0) bones[on].add(bones[k]); });
  return bones;
}

interface Wearing { skin: THREE.Color; hair: THREE.Color; helmet: THREE.Color; shirt: THREE.Color }
const WHITE = paint(0xeef1f1, 1.1), WORKERS: Wearing[] = [
  { skin: paint(0xb98a68), hair: paint(0x2b2320), helmet: WHITE, shirt: paint(0x5c6b78) },
  { skin: paint(0x87593f), hair: paint(0x1c1817), helmet: paint(0xf0c93a, 1.15), shirt: paint(0x7b8288) },
], DRIVER: Wearing = { skin: paint(0xa27a5b), hair: paint(0x231d1a), helmet: WHITE, shirt: paint(0x47525c) };
const VEST = paint(0xd3e637, 1.25), BAND = paint(0xe4e8e8, 1.15), ZIP = paint(0x4b5520), TROUSERS = paint(0x4d5b6a), BOOT = paint(0x5f4f41), SOLE = paint(0x262b2e), LENS = paint(0x9db2bc);

/** The vest's cross-sections, from its hem to its collar: its two bands follow them. */
const TORSO: readonly Cut[] = [
  [81, -15.4, 9.6, -18.3, 18.3, 2.7], [82.5, -15.9, 10, -18.8, 18.8, 2.7], [92, -15.2, 9.6, -18, 18, 2.6], [100, -14.3, 9.2, -17.2, 17.2, 2.5], [110, -14.6, 9.6, -17.6, 17.6, 2.5],
  [120, -15.2, 10.2, -18.6, 18.6, 2.5], [130, -15, 9.8, -19.4, 19.4, 2.5], [136, -13.8, 8.4, -19.8, 19.8, 2.4], [139.6, -12.6, 6.9, -18.9, 18.9, 2.3], [142.4, -11.4, 5.4, -15.8, 15.8, 2.2], [145.2, -10.2, 4.2, -11.4, 11.4, 2], [147.4, -9.4, 3.6, -8, 8, 2],
];
/** The cross-section at a height between two others, `grow` outside it. */
function between(cuts: readonly Cut[], z: number, grow: number): Cut {
  const k = cuts.findIndex((c) => c[0] > z), a = cuts[k - 1], b = cuts[k], t = (z - a[0]) / (b[0] - a[0]), at = (i: number) => mix(a[i]!, b[i]!, t);
  return [z, at(1) - grow, at(2) + grow, at(3) - grow, at(4) + grow, at(5)];
}

/** A warehouse worker standing up straight, or sitting as `f.pose` has it. `n`: how many points there are round the body. */
function person(f: Figure, w: Wearing, n: number) {
  const stands = !f.pose, m = stands ? 12 : 6;
  // a joint bends over the few centimetres round it
  const bend = (above: number, below: number, z: number, half: number): On => (p) => [above, below, part(p[2], z + half, z - half)];
  // the vest turns at the waist, and in a step its hem gives way to the thigh under it
  const waist: On = (p) => (p[2] > 96 || !stands ? [CHEST, HIPS, part(p[2], 112, 96)] : [HIPS, p[1] > 0 ? THIGH : THIGH + 1, 0.7 * part(p[2], 96, 82) * part(Math.abs(p[1]), 2, 8)]);
  f.stack('z', [[74, -8, 2.4, -3, 3], [79, -12.4, 6.6, -10, 10], [84, -14, 8, -17, 17, 2.6], [96, -13.4, 8.2, -16.4, 16.4, 2.6]], m, TROUSERS, { on: HIPS });
  // the vest: its neck is cut lower in front, to a point
  const neck = ([x, y, z]: P): P => [x, y, z - Math.max(0, x + 1) * part(z, 137, 147.4) * (1.1 + 1.3 * Math.max(0, 1 - Math.abs(y) / 5))];
  f.skin(TORSO.map((c) => ring('z', c, n).map(neck)), VEST, { on: waist, crease: 60 });
  for (const z of [96, 113]) f.stack('z', [between(TORSO, z, -0.5), between(TORSO, z + 0.2, 0.35), between(TORSO, z + 5.2, 0.35), between(TORSO, z + 5.4, -0.5)], n, BAND, { on: waist, open: 'both' });
  if (stands) f.skin(TORSO.map((c) => { const [x, , z] = neck(ring('z', c, n)[0]); return [[x + 0.6, -0.45, z], [x + 0.6, 0.45, z]]; }), ZIP, { on: waist, open: 'both' });
  f.stack('z', [[130, -10, 4, -9, 9], [142, -9.4, 3, -8, 8], [147.6, -9, 3.7, -7, 7], [148.6, -8.4, 3.3, -6.5, 6.5]].map((c) => c as unknown as Cut), m, w.shirt, { on: CHEST });
  f.stack('z', [[144, -7.4, 2.4, -5.8, 5.8], [156, -6.6, 3.4, -5.6, 5.6]], m, w.skin, { on: HEAD, open: 'both' });
  for (const [side, k] of [[1, 0], [-1, 1]]) {
    const leg = bend(THIGH + k, SHIN + k, 48.8, 5), arm = bend(ARM + k, FORE + k, 112.5, 6), hand = { on: FORE + k, side }, foot = { on: FOOT + k, side, crease: 60 };
    f.stack('z', [[88, -13, 7.6, 0.4, 17.6, 2.4], [78, -12.5, 6.6, 0.6, 17.6, 2.3], [66, -11, 5.4, 1.6, 17, 2.2], [56, -9.9, 4.4, 2.6, 16.3, 2.2], [50, -9, 4.7, 2.9, 15.7, 2.2], [46, -9.5, 3.7, 3.1, 15.6, 2.2],
      [36, -10.3, 2.8, 3.1, 15.8, 2.2], [24, -9.7, 2.9, 3.5, 15.2, 2.2], [17.5, -10.6, 4, 3, 15.6, 2.2], [14.6, -10.4, 3.6, 3.4, 15.2, 2.2], [11.4, -11.4, 4.8, 2.7, 15.9, 2.2], [10.4, -11, 4.4, 3.1, 15.5, 2.2]], m, TROUSERS, { on: leg, side, crease: 60 });
    if (stands) f.stack('z', [[57, -7.4, 1.6, 12.6, 16.7, 5], [58, -8, 2.2, 12.4, 17.3, 5], [69.4, -8.6, 2.6, 12.4, 17.9, 5], [70.4, -8, 2, 12.6, 17.3, 5]], 8, TROUSERS, { on: THIGH + k, side });
    // a boot: its sole, and what is above it from the heel to the toe
    if (stands) f.stack('x', [[-11, 6.6, 11.8, 0.7, 3.2, 5], [-10, 5.7, 12.7, 0, 3.4, 5], [-4, 5.7, 12.7, 0, 3.4, 5], [-2.6, 5.9, 12.5, 0.9, 3.4, 5], [2.6, 5.2, 13.2, 0.9, 3.4, 5], [4, 5, 13.4, 0, 3.4, 5], [9, 4.7, 13.7, 0, 3.4, 5], [13, 5.4, 13.2, 0.2, 3.4, 5], [15, 6.9, 12, 0.7, 3.4, 5], [15.8, 8, 11, 1.2, 3.2, 5]],
      m, SOLE, { ...foot, crease: 40 });
    f.stack('x', [[-10.6, 7, 11.4, 2.4, 8, 2.4], [-9.4, 6, 12.4, 2.2, 11.4, 2.6], [-5, 5.6, 12.8, 2, 14, 2.6], [0, 5.4, 13, 2, 14.4, 2.6], [3.4, 5.2, 13.2, 2, 12.6, 2.6], [7, 5, 13.4, 2, 10.2, 2.6], [11, 5.1, 13.4, 2, 9, 2.6], [14, 6.2, 12.6, 2, 7.6, 2.4], [15.4, 7.6, 11.2, 2.4, 5.8, 2.2]],
      m, BOOT, foot);
    f.stack('z', [[139.4, -5, -0.8, 16.4, 19.2], [138.4, -7.2, 1.4, 14.8, 21.4], [135.6, -8.5, 2.6, 13.8, 23.4], [131, -8.4, 2.5, 13.8, 24.3], [124, -7.9, 1.8, 14.6, 24.4], [116, -7.4, 1.4, 15.6, 24.2], [112.5, -7.5, 1.3, 15.9, 24.2],
      [108, -7, 1.6, 16.2, 24.2], [98, -6.4, 1.2, 16.9, 23.9], [90, -5.9, 0.5, 17.4, 23.4], [88.6, -5.6, 0.2, 17.7, 23.1]], m, w.shirt, { on: arm, side, crease: 60 });
    f.stack('z', [[91, -5, -0.6, 18.4, 22.3], [86.5, -5.6, 0.4, 18.6, 22.1, 2.5], [82, -5.6, 1.9, 18.6, 22, 2.7], [78, -4, 3, 18, 21.6, 2.7], [74.6, -1.6, 3.7, 17.1, 20.8, 2.5], [72.6, 0.4, 3.8, 16.6, 19.6, 2.3], [71.8, 1.4, 3, 16.9, 18.9]], m, w.skin, { ...hand, crease: 60 });
    f.bar([[0, 19.6, 87], [3, 18.5, 82.6], [4.2, 17.8, 78.6]], [1.5, 1.35, 0.9], 6, w.skin, hand);
    f.stack('y', [[6.4, 157.4, 163.4, -2.4, 1], [7.8, 156.8, 164, -2.8, 1.4], [8.5, 157.8, 163.2, -2.2, 0.8]], 8, w.skin, { on: HEAD, side });
  }
  // the head, from the chin up: its nose, its hair, its safety glasses and its helmet
  const head = { on: HEAD, crease: 60 };
  f.stack('z', [[149.2, -1, 5.4, -2.6, 2.6], [150.2, -3.5, 7.8, -4.2, 4.2], [152.5, -6, 9, -5.6, 5.6, 2.2], [156, -8, 9.2, -6.5, 6.5, 2.2], [159.5, -9.4, 9, -7.1, 7.1, 2.2], [163, -10, 8.8, -7.4, 7.4, 2.2], [167, -10.2, 9.2, -7.5, 7.5, 2.2]], n, w.skin, head);
  f.stack('z', [[156.4, 7.4, 10.9, -1.5, 1.5], [157.4, 7.4, 11.7, -1.9, 1.9], [160, 7.4, 10.7, -1.4, 1.4], [163.4, 7.4, 9.3, -1, 1]], 8, w.skin, head);
  f.stack('z', [[153.4, -8.8, -2, -6.4, 6.4], [156.5, -10, -0.8, -7.3, 7.3], [162, -10.8, 0.6, -7.9, 7.9], [167, -11, 2, -8, 8]], m, w.hair, head);
  f.skin([-104, -78, -58, -36, -12, 12, 36, 58, 78, 104].map((a) => {
    const c = Math.cos(a * DEG), s = Math.sin(a * DEG), h = Math.abs(a) > 90 ? 0.4 : 1.9;
    return [[0.6, 161.4 - h], [0.6, 161.4 + h * 0.8], [0, 161.4 + h * 0.8], [0, 161.4 - h]].map(([o, z]) => [-0.2 + (9.5 + o) * c, (7.4 + o) * s, z] as const);
  }), LENS, { on: HEAD });
  const brim = (c: Cut) => ring('z', c, n).map(([x, y, z]): P => [x, y, z + (6 - x) * 0.13]);
  f.skin([[163.6, -3, 15, -8.2, 8.2, 2.2], [164.3, -3, 15.5, -8.6, 8.6, 2.2], [165.4, -3, 13.6, -9, 9, 2.1]].map((c) => brim(c as unknown as Cut)), w.helmet, { on: HEAD });
  f.stack('z', [[164.4, -12, 11.2, -9.4, 9.4, 2.1], [166, -12.3, 11.4, -9.7, 9.7, 2.1], [169, -11.6, 10.6, -9.1, 9.1], [171.6, -9.6, 8.4, -7.4, 7.4], [173.3, -6.4, 5.2, -4.9, 4.9], [174, -2.6, 1.6, -2, 2]], n, w.helmet, head);
  if (stands) f.stack('x', [[-11.2, -1.2, 1.2, 167, 169.6, 2.6], [-8.6, -1.6, 1.6, 169, 172.8, 2.6], [-4, -1.7, 1.7, 170, 174.7, 2.6], [2.6, -1.7, 1.7, 170, 174.7, 2.6], [7.4, -1.6, 1.6, 169, 172.8, 2.6], [10.2, -1.2, 1.2, 167, 169.6, 2.6]], 8, w.helmet, head);
}

/** Two steps, as an ankle does them, at each eighth of the way: how far it is ahead of the hip and over the floor (cm), and how far the toes point up (degrees). */
const AHEAD = [10.5, 6.5, 1.5, -3.5, -7.5, -7.5, -1, 8], OVER = [0, 0, 0, 0, 0, 1.5, 3.5, 2], TOES = [9, 1, 0, -2, -14, -36, -20, 2];
/** Where a boot can touch the floor, from its ankle. */
const TREAD: readonly XZ[] = [[-8, -8.1], [-7, -8.8], [12, -8.8], [16, -8.6], [18.8, -7.6]];
/** A smooth way through eight values that come round again. */
function wave(v: readonly number[], u: number): number {
  const k = Math.floor(u * 8), t = u * 8 - k, [a, b, c, d] = [7, 0, 1, 2].map((j) => v[(k + j) % 8]);
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}
/** A person who stands (`swing` 0) or walks (1), `u` of the way through two steps. */
function walk(b: THREE.Bone[], u: number, swing: number) {
  const lead = Math.cos(u * TAU) * swing, low = 0.3 + 0.3 * swing * (1 + Math.cos(2 * u * TAU));
  b[HIPS].position.set(-5.5, 0, 90 - low);
  b[CHEST].rotation.set(0, 2 * DEG * swing, 4 * DEG * lead); b[HEAD].rotation.z = -4 * DEG * lead;   // the shoulders turn against the legs, the head does not
  for (const [k, half, side] of [[0, 0, 1], [1, 0.5, -1]]) {
    const v = (u + half) % 1, toes = wave(TOES, v) * swing * DEG, ahead = side * lead;
    b[ARM + k].rotation.y = (5 + 12 * ahead) * DEG; b[FORE + k].rotation.y = (-15 + 6 * ahead) * DEG;
    // the hip and the ankle are known: the knee is where a thigh and a shin of their lengths meet
    const x = mix(side, wave(AHEAD, v), swing), z = 90 - low + Math.min(...TREAD.map(([p, q]) => p * Math.sin(toes) + q * Math.cos(toes))) - wave(OVER, v) * swing;
    const T = 41.2, S = 40, d = Math.min(Math.hypot(x, z), T + S - 0.01), thigh = Math.atan2(x, z) + Math.acos((T * T + d * d - S * S) / (2 * T * d)), knee = Math.PI - Math.acos((T * T + S * S - d * d) / (2 * T * S));
    b[THIGH + k].rotation.set(0, -thigh, side * 5 * DEG); b[SHIN + k].rotation.y = knee; b[FOOT + k].rotation.y = thigh - knee - toes;
  }
}

// -- a forklift -----------------------------------------------------------------------------------------------------------
const YELLOW = paint(0xecc22e, 1.2), IRON = paint(0x363e44), TYRE = paint(0x2f3538), RIM = paint(0xc3cacd), MAST = paint(0x4f5a61), RAIL = paint(0x75818a), STEEL = paint(0xa9b2b6), GUARD = paint(0xaab4ba, 1.1), SEAT = paint(0x2b3135);
const AMBER = paint(0xffc52e, 1.2), LAMP = paint(0xf4f6f6, 1.3), RED = paint(0xb92a26);

/** A side view (x, z) with corners rounded by their third number. */
const rounded = (c: readonly (readonly [number, number, number?])[]): XZ[] => c.flatMap(([x, z, r], i) => {
  if (!r) return [[x, z] as const];
  const k = r > 5 ? 3 : 2, [px, pz] = c[(i + c.length - 1) % c.length], [qx, qz] = c[(i + 1) % c.length], a = r / Math.hypot(px - x, pz - z), b = r / Math.hypot(qx - x, qz - z);
  return Array.from({ length: k + 1 }, (_, j) => { const t = j / k, u = (1 - t) ** 2 * a, v = t * t * b; return [x + (px - x) * u + (qx - x) * v, z + (pz - z) * u + (qz - z) * v] as const; });
});
/** Part of a circle, `n` stretches of it (degrees, up from straight ahead). */
const arc = (x: number, z: number, r: number, from: number, to: number, n: number): XZ[] =>
  Array.from({ length: n + 1 }, (_, k) => { const a = mix(from, to, k / n) * DEG; return [x + r * Math.cos(a), z + r * Math.sin(a)] as const; });
/** A side view, smaller by `d` all round. */
function inset(c: XZ[], d: number): XZ[] {
  if (!d) return c;
  const turn = Math.sign(c.reduce((s, [x, z], i) => { const [u, w] = c[(i + 1) % c.length]; return s + x * w - u * z; }, 0));
  return c.map(([x, z], i) => {
    const [px, pz] = c[(i + c.length - 1) % c.length], [qx, qz] = c[(i + 1) % c.length], a = Math.hypot(x - px, z - pz), b = Math.hypot(qx - x, qz - z);
    const nx = -(z - pz) / a - (qz - z) / b, nz = (x - px) / a + (qx - x) / b, l = nx * nx + nz * nz;
    return [x + (2 * nx * d * turn) / l, z + (2 * nz * d * turn) / l];
  });
}
/** A solid with that side view from y0 to y1, its edges cut off by `e`. */
const plate = (side: XZ[], [y0, y1]: XZ, e: number): P[][] => [[y0, e], [y0 + e, 0], [y1 - e, 0], [y1, e]].map(([y, d]) => inset(side, d).map(([x, z]) => [x, y, z] as const));

/** The axles its wheels turn on: how far ahead of the middle, and the wheels' radius. */
const FRONT = 1, REAR = 2, AXLES: Record<number, XZ> = { [FRONT]: [2, 30], [REAR]: [-84, 22.5] };
function axles(): THREE.Bone[] {
  const b = [0, 1, 2].map(() => new THREE.Bone());
  for (const k of [FRONT, REAR]) { b[0].add(b[k]); b[k].position.set(AXLES[k][0], 0, AXLES[k][1]); }
  return b;
}
/** A wheel, from y0 to y1 on one side: a tyre, round, with lugs on its two shoulders; a dished rim and its nuts. */
function wheel(f: Figure, on: number, y0: number, y1: number, side: number) {
  const [x, r] = AXLES[on], w = y1 - y0, rim = r * 0.6, lugs = on === FRONT ? 12 : 10, o = { on, turns: true };
  const at = (y: number, q: number, a: number): P => [x + q * Math.sin(a), y * side, r + q * Math.cos(a)];
  const tyre = (y: number, q: number, lug = 0): P[] => Array.from({ length: 4 * lugs }, (_, i) => at(y, q - (i % 4 === 3 ? lug * r : 0), ((i >> 2) + [0, 0.34, 0.68, 0.84][i % 4]) * (TAU / lugs)));
  f.skin([tyre(y1 - w * 0.05, rim), tyre(y1, r * 0.8), tyre(y1 - w * 0.07, r * 0.965, 0.05), tyre((y0 + y1) / 2, r), tyre(y0, r * 0.95)], TYRE, { ...o, crease: 25, open: 'first' });
  f.stack('y', [[y1 - w * 0.03, 1], [y1 - w * 0.26, 0.66], [y1 - w * 0.1, 0.5]].map(([y, q]) => [y, r - rim * q, r + rim * q, x - rim * q, x + rim * q] as const), 20, RIM, { ...o, side, crease: 30, open: 'first', dish: true });
  for (let k = 0; k < 5; k++) f.skin([[0, 1, 2, 3, 4, 5].map((j) => { const [nx, ny, nz] = at(y1 - w * 0.08, rim * 0.33, (k / 5) * TAU), a = (j / 6) * TAU; return [nx + rim * 0.08 * Math.cos(a), ny, nz + rim * 0.08 * Math.sin(a)] as const; })], MAST, o);
}

function forklift(f: Figure) {
  const cast = { crease: 32 };
  // the frame between the wheels; the driver's feet are on it
  f.box([-104, 27], [-34, 34], [16, 53], IRON);
  // the counterweight behind and the box under the seat: one casting, round at its two rear corners, with room for the rear wheels
  const body = rounded([[-118.8, 49], [-117.4, 50.4], [-119.4, 52], [-116, 100, 13], [-70, 104, 5], [-65, 89, 4], [-26, 89, 6], [-25, 44, 2], ...arc(-84, 22.5, 27, 53, 180, 8), [-118.2, 22.5, 4]]);
  f.skin([-53, -51.5, -46, -34, 34, 46, 51.5, 53].map((y) => {
    const c = part(Math.abs(y), 34, 53);
    return inset(body, Math.abs(y) === 53 ? 1.5 : 0).map(([x, z]) => [x + 11 * (1 - Math.sqrt(1 - c * c)) * part(x, -107, -117), y, z] as const);
  }), YELLOW, cast);
  for (let k = 0; k < 4; k++) f.box([-119.9, -117], [-24, 24], [57 + 6.5 * k, 60 + 6.5 * k], IRON);   // its grille
  for (const side of [1, -1]) {
    const y = (a: number, b: number): XZ => (side > 0 ? [a, b] : [-b, -a]);
    wheel(f, FRONT, 39, 59.4, side);
    wheel(f, REAR, 35, 51, side);
    // a lamp behind, slots for the motor's air, a step up to the seat, a mudguard over the front wheel
    f.box([-118.6, -114], y(24, 33), [86, 90.5], RED);
    for (const z of [62, 68, 74]) f.box([-58, -36], y(52, 53.3), [z, z + 3], IRON);
    f.box([-55, -31], y(34, 51), [27, 31], IRON);
    f.skin(plate([...arc(2, 30, 37, 24, 170, 11), ...arc(2, 30, 33.4, 170, 24, 11)], y(34, 59.4), 0.8), YELLOW, cast);
    // the guard over the driver: one bent tube on each side, from the front to the counterweight
    f.bar([[25, 41, 58], [21, 41, 100], [4, 42, 198], [0, 42, 203.6], [-6, 42, 205], [-62, 42, 205], [-68, 42, 203], [-70.5, 42, 197], [-76, 42, 98]], 2.3, 6, GUARD, { side });
    f.box([-1, 5], y(26, 37), [192, 201], IRON);
    f.box([4.8, 5.5], y(27.2, 35.8), [193.2, 199.8], LAMP);
    // the mast: two rails that slide in each other, and the cylinder that lifts
    f.box([29, 41], y(25, 32), [5, 212], MAST);
    f.box([31, 39], y(18.6, 24.4), [10, 209], RAIL);
    f.bar([[33, 12, 12], [33, 12, 132]], 3, 8, MAST, { side });
    f.bar([[33, 12, 130], [33, 12, 203]], 1.7, 6, STEEL, { side });
    // a fork: its shank against the carriage, its blade near the floor
    f.skin(plate(rounded([[46, 56], [50, 56, 1.5], [50.5, 9.5, 3], [119, 5.2, 0.8], [119.6, 3.6], [47, 3.6, 3.5]]), y(20, 32), 0.7), STEEL, cast);
  }
  for (const [z0, z1, x0, x1] of [[204, 210, 30, 40], [112, 118, 28, 31.5], [8, 15, 30, 40]]) f.box([x0, x1], [-26, 26], [z0, z1], MAST);
  // the carriage the forks hang on, and the grid that keeps a load off the mast
  for (const z of [14, 45]) f.box([41.5, 46.4], [-45, 45], [z, z + 7.5], IRON, 0.6);
  for (const y of [-43, 41]) f.box([42, 45.4], [y, y + 2], [14, 112], IRON);
  f.box([42, 45.4], [-43, 43], [110, 113], IRON);
  for (const y of [-29, -15, -1, 13, 27]) f.box([43, 44.8], [y, y + 2], [52, 111], IRON);
  for (const x of [-68, -56, -44, -32, -20, -8]) f.box([x, x + 3.4], [-42, 42], [203.6, 206.2], GUARD);   // the guard's roof
  // where the driver sits, and what they steer with
  f.skin(plate(rounded([[9, 53], [27, 53], [27, 98, 4], [15, 108, 4], [7, 100, 3]]), [-34, 34], 1.5), YELLOW, cast);
  f.skin(plate(rounded([[8, 99], [27.6, 95], [27.6, 100, 4], [15, 110, 4]]), [-32.5, 32.5], 1), IRON, cast);
  f.skin(plate(rounded([[-64, 87], [-20, 87, 2], [-19, 95, 4], [-26, 97, 3], [-58, 95, 2]]), [-24, 24], 1.4), SEAT, cast);
  f.skin(plate(rounded([[-58, 93], [-62, 141, 3], [-69, 142, 3], [-69, 93]]), [-22, 22], 1.4), SEAT, cast);
  f.bar([[8, 0, 102], [-14, 0, 119]], 2, 6, IRON);
  const steer = (a: number, r: number): P => [-15 + r * Math.sin(a) * 0.86, r * Math.cos(a), 120.6 + r * Math.sin(a) * 0.5];
  f.skin(Array.from({ length: 16 }, (_, i) => [0, 1, 2, 3].map((j) => { const b = (j / 4) * TAU, [x, y, z] = steer((i / 16) * TAU, 15.5 + 1.3 * Math.cos(b)); return [x - 0.65 * Math.sin(b), y, z + 1.1 * Math.sin(b)] as const; })), SEAT, { crease: 80, loop: true });
  for (const a of [0.2, 2.94, 4.71]) f.bar([steer(a, 15), steer(a, 0)], 0.9, 4, IRON);
  // the beacon
  f.stack('z', [[206, -65, -55, -5, 5], [209.5, -64.6, -55.4, -4.6, 4.6]], 12, IRON);
  f.stack('z', [[209.5, -64, -56, -4, 4], [214, -63.8, -56.2, -3.8, 3.8], [217.6, -62.8, -57.2, -2.8, 2.8], [219.4, -61.2, -58.8, -1.2, 1.2]], 12, AMBER, { crease: 60 });
  // the driver, sitting, hands on the wheel
  const b = skeleton();
  b[HIPS].position.set(-46, 0, 106); b[HIPS].rotation.y = -4 * DEG; b[CHEST].rotation.y = -1 * DEG; b[HEAD].rotation.y = 5 * DEG;
  for (const [side, k] of [[1, 0], [-1, 1]]) {
    b[THIGH + k].rotation.y = -80 * DEG; b[SHIN + k].rotation.y = 75 * DEG; b[FOOT + k].rotation.y = 9 * DEG;
    b[ARM + k].rotation.set(-side * 10 * DEG, -2 * DEG, 0); b[FORE + k].rotation.set(0, -72 * DEG, -side * 10 * DEG);
  }
  b[HIPS].updateMatrixWorld(true);
  f.pose = b.map((q, k) => { const [x, y, z] = JOINTS[k][0]; return q.matrixWorld.clone().multiply(new THREE.Matrix4().makeTranslation(-x, -y, -z)); });
  person(f, DRIVER, 10);
  f.pose = null;
}

// -- the two figures ------------------------------------------------------------------------------------------------------
/** What moves in a figure follows the way the figure itself has come, so one that has stopped stands still. */
class Moving extends THREE.Group {
  private readonly was = new THREE.Vector3(NaN, NaN, 0);
  private way = 0; private swing = 0; private at = 0; private moved = 0;
  constructor(private readonly move: (way: number, swing: number) => void) { super(); }
  /** three.js calls it before every picture: after the game has put the figure where it is, before its bones are read. */
  override updateMatrixWorld(force?: boolean) {
    const now = performance.now(), step = Math.hypot(this.position.x - this.was.x, this.position.y - this.was.y);
    if (step > 1e-5 && step < 0.5) { this.way += step; this.swing = Math.min(1, this.swing + step / 0.2); this.moved = now; }
    else if (now - this.moved > 120) this.swing = Math.max(0, this.swing - (now - this.at) / 250);   // it stands: both feet come down
    this.at = now;
    this.was.copy(this.position);
    this.move(this.way, this.swing);
    super.updateMatrixWorld(force);
  }
}

/** An actor drawn by day: the figure, and the light it keeps off the floor. */
export function dayFigure(a: ActorLook): THREE.Group {
  const truck = a.actor === 'forklift', f = new Figure(), box = truck ? [240, 120, 220] : [50, 50, 175], bones = truck ? axles() : skeleton();
  const move = truck ? (way: number) => { for (const k of [FRONT, REAR]) bones[k].rotation.y = ((100 * way) / AXLES[k][1]) % TAU; }
    : (way: number, swing: number) => walk(bones, (way / 1.04) % 1, swing);
  if (truck) forklift(f); else person(f, WORKERS[a.id.length % WORKERS.length], 18);   // the same person is always dressed the same
  const mesh = new THREE.SkinnedMesh(f.geometry(), byHallLight(new THREE.MeshLambertMaterial({ vertexColors: true, dithering: true }), 1.25)), size = new THREE.Group();
  size.scale.set(a.length / box[0], a.width / box[1], a.height / box[2]);
  size.add(bones[0], mesh);
  size.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones));
  mesh.castShadow = true;
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, box[2] / 2), Math.hypot(...box) / 2);
  // the first picture draws it wherever it is, so its programs are made behind the loading page and not when COCO first comes near
  mesh.frustumCulled = false;
  mesh.onAfterRender = () => { mesh.frustumCulled = true; mesh.onAfterRender = () => {}; };
  move(0, 0);
  const g = reducedMotion() ? new THREE.Group() : new Moving(move), under = new Flat(0.002);
  g.name = `actor:${a.id}`;
  const [l, w] = [a.length / 2, a.width / 2];
  if (truck) { under.shade(-0.3 * l, 0, 0.7 * l, 0.95 * w); for (const y of [-26, 26]) under.shade(0.7 * l, (y / 60) * w, 0.28 * l, 0.1 * w, { alpha: 0.4, soft: 0.2 }); }
  else { under.shade(-0.1 * l, 0, 0.6 * l, 0.7 * w, { alpha: 0.4 }); under.shade(0, 0, 0.75 * l, 0.55 * w, { alpha: 0.4, soft: 0.2 }); }
  g.add(size, under.mesh(flatMaterial({ lit: true })));
  return g;
}
