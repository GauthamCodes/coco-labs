// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: everything that lies flat on the floor in the 'day' look: painted lines and words, soft contact shadows, COCO's
 * path, the markers. Each piece knows how far every pixel is from its own edge, in metres, so the edge is one pixel
 * wide at any distance and on every tier: not blurred close up, not shimmering far away, and no texture to run out of
 * pixels. `soft` widens that edge (m): that is a shadow.
 */
import * as THREE from 'three';
import { canvas, texture } from './textures';

export type XY = readonly [number, number];
/** Room around a piece for the pixels its edge is blended over (m). */
const PAD = 0.1;
/** The corner of the lettering picture that is plain white: what a piece without words shows. */
const BLANK: [number, number] = [0.001, 0.001];

/** The words painted on a floor, on one picture: where each one is (u0, v0, u1, v1) and how wide it is per metre of height. */
export interface Letters { map: THREE.Texture; at: Map<string, { uv: [number, number, number, number]; wide: number }> }
export function lettering(words: string[]): Letters {
  const W = 2048, row = 160, gap = 24, font = '600 150px "Barlow Condensed", "Arial Narrow", Arial, sans-serif';
  const [c, g] = canvas(W, row * 8);
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#fff'; g.fillRect(0, c.height - 8, 8, 8);
  g.font = font; g.textBaseline = 'middle';
  const at: Letters['at'] = new Map();
  let x = gap, y = 0;
  for (const word of new Set(words)) {
    const w = Math.ceil(g.measureText(word).width) + gap;
    if (x + w > W) { x = gap; y += row; }
    g.fillText(word, x, y + row / 2 + 8);
    at.set(word, { uv: [(x - gap / 2) / W, 1 - (y + row) / c.height, (x + w - gap / 2) / W, 1 - y / c.height], wide: w / row });
    x += w + gap;
  }
  const map = texture(c, false, false);
  map.anisotropy = 8;
  return { map, at };
}

export class Flat {
  private readonly pos: number[] = [];
  private readonly col: number[] = [];
  private readonly edge: number[] = [];
  private readonly soft: number[] = [];
  private readonly uv: number[] = [];
  private readonly index: number[] = [];
  constructor(private readonly z: number) {}

  private vertex(x: number, y: number, c: THREE.Color, alpha: number, edge: number[], soft: number, uv: number[]) {
    this.pos.push(x, y, this.z); this.col.push(c.r, c.g, c.b, alpha); this.edge.push(...edge); this.soft.push(soft); this.uv.push(...uv);
  }

  /** A rectangle about (x, y), `hx` by `hy` from its middle to its edges, turned by `rot`. */
  rect(x: number, y: number, hx: number, hy: number, hex: number, o: { rot?: number; alpha?: number; soft?: number; uv?: [number, number, number, number] } = {}) {
    const { rot = 0, alpha = 1, soft = 0, uv } = o;
    const grow = Math.max(PAD, soft / 2), c = Math.cos(rot), s = Math.sin(rot), n = this.pos.length / 3, color = new THREE.Color(hex);
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const u = i * (hx + grow), v = j * (hy + grow);
      this.vertex(x + u * c - v * s, y + u * s + v * c, color, alpha, [u, v, hx, hy], soft,
        uv ? [uv[0] + (uv[2] - uv[0]) * (u / hx + 1) / 2, uv[1] + (uv[3] - uv[1]) * (v / hy + 1) / 2] : BLANK);
    }
    this.index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  /** A straight line, whole or dashed (`dash` painted, 0.6 of it bare). */
  line(a: XY, b: XY, width: number, hex: number, o: { alpha?: number; dash?: number } = {}) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), rot = Math.atan2(b[1] - a[1], b[0] - a[0]), step = o.dash ? o.dash * 1.6 : l;
    for (let s = 0; s < l - 1e-6; s += step) {
      const h = Math.min(o.dash ?? l, l - s) / 2, m = (s + h) / l;
      this.rect(a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m, h, width / 2, hex, { rot, alpha: o.alpha });
    }
  }
  /** The outline of a rectangle, its line inside it. */
  frame([x0, y0]: XY, [x1, y1]: XY, width: number, hex: number) {
    const h = width / 2;
    this.line([x0, y0 + h], [x1, y0 + h], width, hex); this.line([x0, y1 - h], [x1, y1 - h], width, hex);
    this.line([x0 + h, y0 + width], [x0 + h, y1 - width], width, hex); this.line([x1 - h, y0 + width], [x1 - h, y1 - width], width, hex);
  }
  /** The light a thing standing here keeps off the floor. */
  shade(x: number, y: number, hx: number, hy: number, o: { rot?: number; alpha?: number; soft?: number } = {}) {
    const { rot, alpha = 0.62, soft = 0.55 } = o;
    this.rect(x, y, hx + soft * 0.16, hy + soft * 0.16, 0x12171b, { rot, alpha, soft });
  }
  /** A word, `height` m tall, about `at` (or starting there). */
  word(letters: Letters, text: string, at: XY, height: number, hex: number, o: { rot?: number; left?: boolean } = {}) {
    const w = letters.at.get(text);
    if (!w) return;
    const hx = (height * w.wide) / 2, rot = o.rot ?? 0, shift = o.left ? hx : 0;
    this.rect(at[0] + shift * Math.cos(rot), at[1] + shift * Math.sin(rot), hx, height / 2, hex, { rot, uv: w.uv });
  }
  /** A ribbon along a route, its corners joined. `closed` joins the last point to the first. */
  ribbon(pts: XY[], width: number, hex: number, o: { alpha?: number; closed?: boolean } = {}) {
    const p = pts.filter((q, k) => k === 0 || Math.hypot(q[0] - pts[k - 1][0], q[1] - pts[k - 1][1]) > 1e-4), last = p.length - 1;
    if (last < 1) return;
    const way = (a: XY, b: XY): [number, number] => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
    const color = new THREE.Color(hex), h = width / 2, reach = h + PAD, count = o.closed ? p.length + 1 : p.length;
    const long = o.closed ? 1e6 : p.reduce((s, q, k) => s + (k ? Math.hypot(q[0] - p[k - 1][0], q[1] - p[k - 1][1]) : 0), 0);
    let s = 0;
    for (let k = 0; k < count; k++) {
      const q = p[k % p.length], back = o.closed ? p[(k + last) % p.length] : p[Math.max(0, k - 1)], next = o.closed ? p[(k + 1) % p.length] : p[Math.min(last, k + 1)];
      const a = k > 0 || o.closed ? way(back, q) : way(q, next), b = k < last || o.closed ? way(q, next) : a;
      if (k) s += Math.hypot(q[0] - p[(k - 1) % p.length][0], q[1] - p[(k - 1) % p.length][1]);
      // the corner's own direction, and how much wider the ribbon is there
      const mx = a[0] + b[0], my = a[1] + b[1], ml = Math.hypot(mx, my) || 1, wide = Math.min(2.5, 2 / ml);
      for (const side of [1, -1]) this.vertex(q[0] - (my / ml) * side * reach * wide, q[1] + (mx / ml) * side * reach * wide, color, o.alpha ?? 1, [s - long / 2, side * reach, long / 2, h], 0, BLANK);
      if (k) { const n = this.pos.length / 3 - 4; this.index.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); }
    }
  }
  /** A ring about (x, y). */
  ring(x: number, y: number, radius: number, width: number, hex: number, o: { alpha?: number; from?: number; sweep?: number } = {}) {
    const sweep = o.sweep ?? Math.PI * 2, from = o.from ?? 0, n = Math.max(3, Math.ceil(sweep * 10)), whole = o.sweep === undefined;
    this.ribbon(Array.from({ length: whole ? n : n + 1 }, (_, k) => [x + radius * Math.cos(from + (sweep * k) / n), y + radius * Math.sin(from + (sweep * k) / n)] as XY), width, hex, { alpha: o.alpha, closed: whole });
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.soft.flatMap(() => [0, 0, 1]), 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 4));
    g.setAttribute('aEdge', new THREE.Float32BufferAttribute(this.edge, 4));
    g.setAttribute('aSoft', new THREE.Float32BufferAttribute(this.soft, 1));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.index);
    return g;
  }
  mesh(m: THREE.Material): THREE.Mesh { return new THREE.Mesh(this.geometry(), m); }
}

/**
 * The material of a Flat: lit like the floor (paint, shadows), or its exact colour (COCO's path, markers). `from` hides
 * the part of a ribbon already driven: metres along it from its middle.
 */
export function flatMaterial(o: { lit?: boolean; letters?: Letters; from?: { value: number } } = {}): THREE.Material {
  const base = { vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, alphaMap: o.letters?.map ?? null };
  const m = o.lit ? new THREE.MeshLambertMaterial(base) : new THREE.MeshBasicMaterial({ ...base, toneMapped: false });
  m.onBeforeCompile = (sh) => {
    if (o.from) sh.uniforms.uFrom = o.from;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aEdge; attribute float aSoft; varying vec4 vEdge; varying float vSoft;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vEdge = aEdge; vSoft = aSoft;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vEdge; varying float vSoft;${o.from ? ' uniform float uFrom;' : ''}`)
      // how much of this pixel the piece covers, across and along
      .replace('#include <alphamap_fragment>', `#include <alphamap_fragment>
  vec2 pixel = max(fwidth(vEdge.xy), vec2(max(vSoft, 1e-5)));
  vec2 cover = clamp((vEdge.xy + vEdge.zw) / pixel + 0.5, 0.0, 1.0) - clamp((vEdge.xy - vEdge.zw) / pixel + 0.5, 0.0, 1.0);
  diffuseColor.a *= vSoft > 0.0 ? cover.x * cover.x * cover.y * cover.y : cover.x * cover.y;${o.from ? '\n  if (vEdge.x < uFrom) discard;' : ''}`);
  };
  m.customProgramCacheKey = () => `v9-flat${!!o.from}`;
  return m;
}
