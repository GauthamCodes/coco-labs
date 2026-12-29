// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: everything that lies flat on the floor in the 'day' look: painted lines and words, soft shadows, COCO's path, the
 * markers. Every pixel knows how far it is from its piece's own edge, in metres, so an edge is one pixel wide at any
 * distance and on every tier: no blur close up, no shimmer far away, and no picture to run out of pixels. A Flat is one
 * mesh, so one draw call. Given the Ground it lies on, it follows the ramps up, over and down.
 * Presentation only (README §3 invariant 11).
 */
import * as THREE from 'three';
import { GLSL_LIGHT, LIGHT } from './light';
import { canvas, texture } from './textures';

export type XY = readonly [number, number];
type UV = readonly [number, number, number, number];
/** What a Flat lies on: how high it is at a place and how steeply it climbs there along x, and the lines it folds at. */
export interface Ground { on(x: number, y: number): readonly [height: number, climb: number]; x: readonly number[]; y: readonly number[];
  /** where a line of sight first meets the floor or something that stands on it and can be driven on (from `eye`, along `way`) */
  hit(eye: readonly [number, number, number], way: readonly [number, number, number]): XY | null }
/** Room around a piece for the pixels its edge is blended over (m); a mark needs more: far away its two pixels are wide. */
const PAD = 0.1, FAR = 0.3;
/** The corner of the lettering picture that is plain white: what a piece without words shows. */
const BLANK: XY = [0.001, 0.001];
const SHADOW = 0x000000;
/** In place of a soft edge: a stretch of a ribbon, whose ends are round, a ring, and a band. */
const ROUND = -1, RING = -2, BAND = -3;
/**
 * `rim`: a mark, never thinner than two pixels on the screen, however far away; more than 0: the dark edge under a mark, this
 * much wider than it (m), and by a pixel and a half at least. Paint has none: far lines fade, as they do on a real floor.
 */
interface Mark { rim?: number }

/**
 * The order things are drawn in, bottom to top. What lies on the floor comes after the world and before COCO, and over it a pin
 * that something hides: so none of it ever shows through COCO.
 */
export const ORDER = { paint: 0.2, bay: 0.3, path: 0.5, hidden: 1, coco: 2, lines: 2, marks: 4, shadow: 5, pin: 6 };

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
  /** the corners of its pieces: x y z, the climb there; colour and alpha; `aEdge`; `aKind`; uv */
  private corners: number[][] = [];
  private index: number[] = [];
  constructor(private readonly z: number, private readonly ground?: Ground) {}

  /**
   * One corner. `edge`: where it is in its piece (m from the middle, along and across), and the piece's half length and half
   * width. `soft`: how far the edge is spread (m), 0 for a sharp one; or ROUND, RING, BAND.
   */
  private corner(x: number, y: number, c: THREE.Color, alpha: number, edge: number[], soft: number, uv: XY, rim = -1) {
    return this.corners.push([x, y, this.z, 0, c.r, c.g, c.b, alpha, ...edge, soft, rim, uv[0], uv[1]]) - 1;
  }

  /** A rectangle about (x, y), `hx` by `hy` from its middle to its edges, turned by `rot`; `fade`: from nothing at its start to `alpha` at its end. */
  rect(x: number, y: number, hx: number, hy: number, hex: number, o: Mark & { rot?: number; alpha?: number; soft?: number; uv?: UV; fade?: boolean } = {}) {
    const { rot = 0, alpha = 1, soft = 0, uv, rim } = o;
    const grow = rim === undefined ? Math.max(PAD, soft / 2) : FAR, c = Math.cos(rot), s = Math.sin(rot), color = new THREE.Color(hex);
    const [n] = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => {
      const u = i * (hx + grow), v = j * (hy + grow);
      return this.corner(x + u * c - v * s, y + u * s + v * c, color, o.fade ? alpha * (u / hx + 1) / 2 : alpha, [u, v, hx, hy], soft,
        uv ? [uv[0] + (uv[2] - uv[0]) * (u / hx + 1) / 2, uv[1] + (uv[3] - uv[1]) * (v / hy + 1) / 2] : BLANK, rim);
    });
    this.index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  /** A straight line, whole or in dashes about `dash` long with 0.6 of that between them; it begins and ends with a whole one. */
  line(a: XY, b: XY, width: number, hex: number, o: Mark & { alpha?: number; dash?: number; soft?: number } = {}) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = o.dash ? Math.max(1, Math.round((l / o.dash + 0.6) / 1.6)) : 1, h = l / (1.6 * n - 0.6) / 2;
    for (let k = 0; k < n; k++) {
      const m = (h + k * 3.2 * h) / l;
      this.rect(a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m, h, width / 2, hex, { rot: Math.atan2(b[1] - a[1], b[0] - a[0]), alpha: o.alpha, soft: o.soft, rim: o.rim });
    }
  }
  /** The outline of a rectangle, its line inside it. */
  frame([x0, y0]: XY, [x1, y1]: XY, width: number, hex: number, o: Mark & { alpha?: number } = {}) {
    const h = width / 2;
    this.line([x0, y0 + h], [x1, y0 + h], width, hex, o); this.line([x0, y1 - h], [x1, y1 - h], width, hex, o);
    this.line([x0 + h, y0 + width], [x0 + h, y1 - width], width, hex, o); this.line([x1 - h, y0 + width], [x1 - h, y1 - width], width, hex, o);
  }
  /** The light a thing standing here keeps off the floor. */
  shade(x: number, y: number, hx: number, hy: number, o: { rot?: number; alpha?: number; soft?: number; fade?: boolean } = {}) {
    const { rot, alpha = 0.6, soft = 0.5, fade } = o;
    this.rect(x, y, hx + soft * 0.15, hy + soft * 0.15, SHADOW, { rot, alpha, soft, fade });
  }
  /** A word `height` m tall, about `at` (or starting there). `narrow`: stretched along the way it is read, as on a road. */
  word(letters: Letters, text: string, at: XY, height: number, hex: number, o: { rot?: number; left?: boolean; alpha?: number; narrow?: number } = {}) {
    const w = letters.at.get(text);
    if (!w) return;
    const hx = (height * w.wide * (o.narrow ?? 1)) / 2, rot = o.rot ?? 0, shift = o.left ? hx : 0;
    this.rect(at[0] + shift * Math.cos(rot), at[1] + shift * Math.sin(rot), hx, height / 2, hex, { rot, uv: w.uv, alpha: o.alpha });
  }
  /** A ribbon along some points, its corners and ends round (each stretch has round ends of its own, one over the other). */
  ribbon(pts: readonly XY[], width: number, hex: number, o: Mark = {}) {
    const color = new THREE.Color(hex), h = width / 2, reach = h + (o.rim === undefined ? PAD : FAR);
    for (let k = 0; k + 1 < pts.length; k++) {
      const [a, b] = [pts[k], pts[k + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 1e-6) continue;
      const c = (b[0] - a[0]) / l, s = (b[1] - a[1]) / l, x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2;
      const [n] = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => {
        const u = i * (l / 2 + reach), v = j * reach;
        return this.corner(x + u * c - v * s, y + u * s + v * c, color, 1, [u, v, l / 2, h], ROUND, BLANK, o.rim);
      });
      this.index.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
  }
  /** One band along a line that turns only a little at each point, round at both ends; flatMaterial's `span` says where those are. */
  band(pts: readonly XY[], width: number, hex: number) {
    const color = new THREE.Color(hex), h = width / 2, reach = h + FAR, last = pts.length - 1;
    const way = pts.slice(1).map(([x, y], k) => { const [px, py] = pts[k], l = Math.hypot(x - px, y - py) || 1; return [(x - px) / l, (y - py) / l]; });
    let s = 0;
    pts.forEach(([x, y], k) => {
      if (k) s += Math.hypot(x - pts[k - 1][0], y - pts[k - 1][1]);
      const a = way[Math.max(0, k - 1)], b = way[Math.min(last - 1, k)], over = k === 0 ? -reach : k === last ? reach : 0;
      const m = 2 / Math.max(0.2, (a[0] + b[0]) ** 2 + (a[1] + b[1]) ** 2), nx = -(a[1] + b[1]) * m, ny = (a[0] + b[0]) * m;   // across the bend, as far as both sides need
      const [n] = [-reach, 0, reach].map((v) => this.corner(x + over * a[0] + v * nx, y + over * a[1] + v * ny, color, 1, [s + over, v, 0, h], BAND, BLANK, 0));
      if (k) for (const j of [0, 1]) this.index.push(n - 3 + j, n + j, n + j + 1, n - 3 + j, n + j + 1, n - 2 + j);
    });
  }
  /** A ring about (x, y); with radius 0 a disc, `width` across. */
  ring(x: number, y: number, radius: number, width: number, hex: number, o: Mark & { alpha?: number } = {}) {
    const color = new THREE.Color(hex), r = radius + width / 2 + (o.rim === undefined ? PAD : FAR);
    const [n] = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => this.corner(x + i * r, y + j * r, color, o.alpha ?? 1, [i * r, j * r, radius, width / 2], RING, BLANK, o.rim));
    this.index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  /** The first `part` (0 to 1) of such a ring, from the top round to the left. */
  arc(radius: number, width: number, hex: number, part: number, o: Mark = {}) {
    const n = Math.ceil(part * 60);
    this.ribbon(Array.from({ length: n + 1 }, (_, k) => { const a = Math.PI * (0.5 + (2 * part * k) / n); return [radius * Math.cos(a), radius * Math.sin(a)] as const; }), width, hex, o);
  }

  /** Cut the pieces where the ground folds, and lay each on its own face of it. */
  private lay(g: Ground) {
    const cut = (piece: number[][], axis: 0 | 1, at: number): number[][][] => {
      const d = piece.map((c) => c[axis] - at);
      if (d.every((v) => v > -1e-6) || d.every((v) => v < 1e-6)) return [piece];
      const before: number[][] = [], after: number[][] = [];
      piece.forEach((c, k) => {
        const next = (k + 1) % piece.length;
        if (d[k] <= 0) before.push([...c]);
        if (d[k] >= 0) after.push([...c]);
        if (d[k] * d[next] < 0) { const on = c.map((v, i) => v + ((piece[next][i] - v) * d[k]) / (d[k] - d[next])); before.push(on); after.push([...on]); }
      });
      return [before, after];
    };
    const flat = this.corners, index = this.index;
    this.corners = []; this.index = [];
    for (let k = 0; k < index.length; k += 3) {
      let pieces = [index.slice(k, k + 3).map((i) => [...flat[i]])];
      for (const at of g.x) pieces = pieces.flatMap((p) => cut(p, 0, at));
      for (const at of g.y) pieces = pieces.flatMap((p) => cut(p, 1, at));
      for (const p of pieces) {
        const x = p.reduce((s, c) => s + c[0], 0) / p.length, y = p.reduce((s, c) => s + c[1], 0) / p.length, [z, climb] = g.on(x, y), n = this.corners.length;
        for (const c of p) { c[2] += z + climb * (c[0] - x); c[3] = climb; this.corners.push(c); }
        for (let i = 1; i + 1 < p.length; i++) this.index.push(n, n + i, n + i + 1);
      }
    }
  }

  mesh(m: THREE.Material): THREE.Mesh {
    if (this.ground) this.lay(this.ground);
    const g = new THREE.BufferGeometry(), set = (name: string, size: number, of: (c: number[]) => number[]) => g.setAttribute(name, new THREE.Float32BufferAttribute(this.corners.flatMap(of), size));
    set('position', 3, (c) => c.slice(0, 3)); set('normal', 3, ([, , , k]) => [-k / Math.hypot(k, 1), 0, 1 / Math.hypot(k, 1)]);
    set('color', 4, (c) => c.slice(4, 8)); set('aEdge', 4, (c) => c.slice(8, 12)); set('aKind', 2, (c) => c.slice(12, 14)); set('uv', 2, (c) => c.slice(14, 16));
    g.setIndex(this.index);
    return new THREE.Mesh(g, m);
  }
}

/**
 * The material of a Flat: lit like the floor (paint, shadows), or its exact colour (COCO's path, markers). `span`: from where
 * to where along itself a band is drawn (m). `early`: drawn among the solid things, and blended all the same (ORDER).
 */
export function flatMaterial(o: { lit?: boolean; early?: boolean; letters?: Letters | null; span?: { value: THREE.Vector2 } } = {}): THREE.Material {
  const base = { toneMapped: !!o.lit, dithering: !!o.lit, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, alphaMap: o.letters?.map ?? null,
    side: o.span ? THREE.DoubleSide : THREE.FrontSide };   // the inner side of a tight bend lies over itself
  const m = new THREE.MeshBasicMaterial(base);
  if (o.early) Object.assign(m, { transparent: false, blending: THREE.CustomBlending, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
  m.onBeforeCompile = (sh) => {
    if (o.span) sh.uniforms.uSpan = o.span;
    if (o.lit) {   // lit like the floor it lies on, or like the air over it where it lies on a ramp
      Object.assign(sh.uniforms, LIGHT);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLie;').replace('#include <project_vertex>', '#include <project_vertex>\n  vLie = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vLie;${GLSL_LIGHT}`)
        .replace('#include <opaque_fragment>', 'outgoingLight = diffuseColor.rgb * (vLie.z > 0.03 ? airLight(vLie, vec3(0.0, 0.0, 1.0)) : floorLight(vLie.xy));\n#include <opaque_fragment>');
    }
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aEdge; attribute vec2 aKind; varying vec4 vEdge; varying vec2 vKind;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vEdge = aEdge; vKind = aKind;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vEdge; varying vec2 vKind;${o.span ? ' uniform vec2 uSpan;' : ''}
// half the width a piece is drawn at: a mark's is at least one pixel, and the dark edge under it is wider still
float wide(float w, float px) { return vKind.y < 0.0 ? w : max(w, px) + (vKind.y > 0.0 ? max(vKind.y, 1.5 * px) : 0.0); }
// how much of this pixel lies within \`w\` of what \`off\` is measured from
float within(float off, float w) { float px = max(fwidth(off), 1e-5); return clamp((wide(w, px) - off) / px + 0.5, 0.0, 1.0); }`)
      // how much of this pixel the piece covers, along and across
      .replace('#include <alphamap_fragment>', `#include <alphamap_fragment>
  float soft = vKind.x;
  if (soft < -2.5) {
    ${o.span ? 'diffuseColor.a *= within(length(vec2(max(max(uSpan.x - vEdge.x, vEdge.x - uSpan.y), 0.0), vEdge.y)), vEdge.w);' : ''}
  } else if (soft < -1.5) {
    diffuseColor.a *= within(abs(length(vEdge.xy) - vEdge.z), vEdge.w);
  } else if (soft < 0.0) {
    diffuseColor.a *= within(length(vec2(max(abs(vEdge.x) - vEdge.z, 0.0), vEdge.y)), vEdge.w);
  } else {
    vec2 px = max(fwidth(vEdge.xy), vec2(max(soft, 1e-5))), half_ = vec2(wide(vEdge.z, px.x), wide(vEdge.w, px.y));
    vec2 cover = clamp((vEdge.xy + half_) / px + 0.5, 0.0, 1.0) - clamp((vEdge.xy - half_) / px + 0.5, 0.0, 1.0);
    if (soft > 0.0) cover = cover * cover * (3.0 - 2.0 * cover);
    diffuseColor.a *= cover.x * cover.y;
  }`);
  };
  m.customProgramCacheKey = () => `v10-flat${o.span ? 1 : 0}${o.lit ? 1 : 0}`;
  return m;
}
