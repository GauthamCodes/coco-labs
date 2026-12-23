// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: everything that lies flat on the floor in the 'day' look: painted lines and words, soft shadows, COCO's path, the
 * markers. Every pixel knows how far it is from its piece's own edge, in metres, so an edge is one pixel wide at any
 * distance and on every tier: no blur close up, no shimmer far away, and no picture to run out of pixels. A Flat is one
 * mesh, so one draw call. Presentation only (README §3 invariant 11).
 */
import * as THREE from 'three';
import { canvas, texture } from './textures';

export type XY = readonly [number, number];
type UV = readonly [number, number, number, number];
/** Room around a piece for the pixels its edge is blended over (m). */
const PAD = 0.1;
/** The corner of the lettering picture that is plain white: what a piece without words shows. */
const BLANK: XY = [0.001, 0.001];
const SHADOW = 0x12171b;
/** In place of a soft edge: a stretch of a ribbon, whose ends are round, and a ring. */
const ROUND = -1, RING = -2;

/** The site's lettering for signs (design.css --sign). A canvas does not wait for a font: load it first. */
export const SIGN = '600 104px "Barlow Condensed", "Arial Narrow", Arial, sans-serif';
/** The words painted on a floor, on one picture: where each one is (u0, v0, u1, v1) and its width per metre of height. */
export interface Letters { map: THREE.Texture; at: Map<string, { uv: UV; wide: number }> }
export function lettering(words: string[]): Letters {
  const W = 2048, row = 112, gap = 20;
  const g0 = canvas(8, 8)[1];
  g0.font = SIGN;
  let x = gap, y = 0;
  const put = [...new Set(words)].map((word) => {
    const w = Math.ceil(g0.measureText(word).width) + gap;
    if (x + w > W) { x = gap; y += row; }
    const p = { word, x, y, w };
    x += w + gap;
    return p;
  });
  const H = THREE.MathUtils.ceilPowerOfTwo(y + row + 8), [c, g] = canvas(W, H);
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#fff'; g.fillRect(0, H - 8, 8, 8);
  g.font = SIGN; g.textBaseline = 'middle';
  const at: Letters['at'] = new Map();
  for (const p of put) {
    g.fillText(p.word, p.x, p.y + row / 2 + 6);
    at.set(p.word, { uv: [(p.x - gap / 2) / W, 1 - (p.y + row) / H, (p.x + p.w - gap / 2) / W, 1 - p.y / H], wide: p.w / row });
  }
  const map = texture(c, false, false);
  map.anisotropy = 8;
  return { map, at };
}

export class Flat {
  private readonly pos: number[] = [];
  private readonly col: number[] = [];
  /** where the vertex is in its piece (m from the middle, along and across), and the piece's half length and half width */
  private readonly edge: number[] = [];
  /** how far the edge is spread (m): 0 is a sharp edge; or ROUND, or RING */
  private readonly soft: number[] = [];
  private readonly uv: number[] = [];
  private readonly index: number[] = [];
  constructor(private readonly z: number) {}

  private vertex(x: number, y: number, c: THREE.Color, alpha: number, edge: number[], soft: number, uv: XY) {
    this.pos.push(x, y, this.z); this.col.push(c.r, c.g, c.b, alpha); this.edge.push(...edge); this.soft.push(soft); this.uv.push(uv[0], uv[1]);
  }

  /** A rectangle about (x, y), `hx` by `hy` from its middle to its edges, turned by `rot`. */
  rect(x: number, y: number, hx: number, hy: number, hex: number, o: { rot?: number; alpha?: number; soft?: number; uv?: UV } = {}) {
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
  line(a: XY, b: XY, width: number, hex: number, o: { alpha?: number; dash?: number; soft?: number } = {}) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), rot = Math.atan2(b[1] - a[1], b[0] - a[0]), step = o.dash ? o.dash * 1.6 : l;
    for (let s = 0; s < l - 1e-6; s += step) {
      const h = Math.min(o.dash ?? l, l - s) / 2, m = (s + h) / l;
      this.rect(a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m, h, width / 2, hex, { rot, alpha: o.alpha, soft: o.soft });
    }
  }
  /** The outline of a rectangle, its line inside it. */
  frame([x0, y0]: XY, [x1, y1]: XY, width: number, hex: number, o: { alpha?: number } = {}) {
    const h = width / 2;
    this.line([x0, y0 + h], [x1, y0 + h], width, hex, o); this.line([x0, y1 - h], [x1, y1 - h], width, hex, o);
    this.line([x0 + h, y0 + width], [x0 + h, y1 - width], width, hex, o); this.line([x1 - h, y0 + width], [x1 - h, y1 - width], width, hex, o);
  }
  /** The light a thing standing here keeps off the floor. */
  shade(x: number, y: number, hx: number, hy: number, o: { rot?: number; alpha?: number; soft?: number } = {}) {
    const { rot, alpha = 0.6, soft = 0.5 } = o;
    this.rect(x, y, hx + soft * 0.15, hy + soft * 0.15, SHADOW, { rot, alpha, soft });
  }
  /** A word `height` m tall, about `at` (or starting there). `narrow`: stretched along the way it is read, as on a road. */
  word(letters: Letters, text: string, at: XY, height: number, hex: number, o: { rot?: number; left?: boolean; alpha?: number; narrow?: number } = {}) {
    const w = letters.at.get(text);
    if (!w) return;
    const hx = (height * w.wide * (o.narrow ?? 1)) / 2, rot = o.rot ?? 0, shift = o.left ? hx : 0;
    this.rect(at[0] + shift * Math.cos(rot), at[1] + shift * Math.sin(rot), hx, height / 2, hex, { rot, uv: w.uv, alpha: o.alpha });
  }
  /** A ribbon along a route, its corners and ends round (each stretch has round ends of its own, one over the other). */
  ribbon(pts: readonly XY[], width: number, hex: number, o: { along?: boolean } = {}) {
    const color = new THREE.Color(hex), h = width / 2, reach = h + PAD;
    let done = 0;
    for (let k = 0; k + 1 < pts.length; k++) {
      const [a, b] = [pts[k], pts[k + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = this.pos.length / 3;
      if (l < 1e-6) continue;
      const c = (b[0] - a[0]) / l, s = (b[1] - a[1]) / l, x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2;
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const u = i * (l / 2 + reach), v = j * reach;
        this.vertex(x + u * c - v * s, y + u * s + v * c, color, 1, [u, v, l / 2, h], ROUND, o.along ? [done + l / 2 + u, 0] : BLANK);
      }
      this.index.push(n, n + 1, n + 2, n, n + 2, n + 3);
      done += l;
    }
  }
  /** A ring about (x, y); with radius 0 a disc, `width` across. */
  ring(x: number, y: number, radius: number, width: number, hex: number, alpha = 1) {
    const color = new THREE.Color(hex), n = this.pos.length / 3, r = radius + width / 2 + PAD;
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) this.vertex(x + i * r, y + j * r, color, alpha, [i * r, j * r, radius, width / 2], RING, BLANK);
    this.index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  /** The first `part` (0 to 1) of such a ring, from the top round to the left. */
  arc(radius: number, width: number, hex: number, part: number) {
    const n = Math.ceil(part * 60);
    this.ribbon(Array.from({ length: n + 1 }, (_, k) => { const a = Math.PI * (0.5 + (2 * part * k) / n); return [radius * Math.cos(a), radius * Math.sin(a)] as const; }), width, hex);
  }

  mesh(m: THREE.Material): THREE.Mesh {
    const g = new THREE.BufferGeometry(), set = (name: string, a: number[], size: number) => g.setAttribute(name, new THREE.Float32BufferAttribute(a, size));
    set('position', this.pos, 3); set('normal', this.soft.flatMap(() => [0, 0, 1]), 3); set('color', this.col, 4); set('aEdge', this.edge, 4); set('aSoft', this.soft, 1); set('uv', this.uv, 2);
    g.setIndex(this.index);
    return new THREE.Mesh(g, m);
  }
}

/**
 * The material of a Flat: lit like the floor (paint, shadows), or its exact colour (COCO's path, markers). `from` hides the
 * part of a ribbon already driven (m along it; the ribbon is drawn with `along`).
 */
export function flatMaterial(o: { lit?: boolean; letters?: Letters | null; from?: { value: number } } = {}): THREE.Material {
  const base = { toneMapped: false, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, alphaMap: o.letters?.map ?? null };
  const m = o.lit ? new THREE.MeshLambertMaterial(base) : new THREE.MeshBasicMaterial(base);
  m.onBeforeCompile = (sh) => {
    if (o.from) sh.uniforms.uFrom = o.from;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aEdge; attribute float aSoft; varying vec4 vEdge; varying float vSoft; varying float vAlong;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vEdge = aEdge; vSoft = aSoft; vAlong = uv.x;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vEdge; varying float vSoft; varying float vAlong;${o.from ? ' uniform float uFrom;' : ''}`)
      // how much of this pixel the piece covers, along and across
      .replace('#include <alphamap_fragment>', `#include <alphamap_fragment>
  vec2 pixel = max(fwidth(vEdge.xy), vec2(max(vSoft, 1e-5)));
  vec2 cover = clamp((vEdge.xy + vEdge.zw) / pixel + 0.5, 0.0, 1.0) - clamp((vEdge.xy - vEdge.zw) / pixel + 0.5, 0.0, 1.0);
  if (vSoft > 0.0) cover = cover * cover * (3.0 - 2.0 * cover);
  if (vSoft < -1.5) {
    float off = length(vEdge.xy) - vEdge.z, px = max(fwidth(off), 1e-5);
    cover = vec2(clamp((off + vEdge.w) / px + 0.5, 0.0, 1.0) - clamp((off - vEdge.w) / px + 0.5, 0.0, 1.0), 1.0);
  } else if (vSoft < 0.0) {
    float off = length(vec2(max(abs(vEdge.x) - vEdge.z, 0.0), vEdge.y));
    cover = vec2(clamp((vEdge.w - off) / max(fwidth(off), 1e-5) + 0.5, 0.0, 1.0), 1.0);
  }
  diffuseColor.a *= cover.x * cover.y;${o.from ? '\n  if (vAlong < uFrom) discard;' : ''}`);
  };
  m.customProgramCacheKey = () => `v9-flat${o.from ? 1 : 0}`;
  return m;
}
