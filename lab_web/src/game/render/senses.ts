// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: what COCO senses and knows, drawn over the world it is in. Every beam of its laser and every hit, in the colour of the distance it
 * measured (design/turbo.ts; the page shows the scale), and the outlines of its map on the floor. A forklift has hits and no outline,
 * because it is not on the map. The scan and the map are the model's, or LIVE, COCO's own; nothing here is worked out anew.
 */
import * as THREE from 'three';
import { GLSL_TURBO } from '../../design/turbo';
import { Flat, flatMaterial, ORDER, type Ground, type XY } from '../world/flat';
import { GLOW, SCAN, SCAN_FAR } from '../world/light';

/** What COCO knows: its map. */
export const KNOWN = 0x2f7dff;
/** How wide an outline of the map is (m). */
const LINE = 0.04;
/** How wide a beam is (pixels); how large a hit is (m), the least and the most it may be on the screen (CSS pixels), and how far its glow goes (times its size). */
const WIDE = 0.92, DOT = 0.032, LEAST = 2.2, MOST = 7, HALO = 3.4;
const HITS = 1024;

export interface ScanShape { min: number; max: number; samples: number }
export interface Grid { width: number; height: number; resolution: number; origin: [number, number] }

/**
 * The outlines of a map: where an occupied square (1) meets a free one (0), as straight lines just outside it. The lines
 * of a wall one after another are one line.
 */
export function outlines(map: Grid, occ: ArrayLike<number>, out = LINE / 2): [XY, XY][] {
  const { width: W, height: H, resolution: r, origin: [ox, oy] } = map, lines: [XY, XY][] = [];
  const at = (row: number, col: number) => (row < 0 || col < 0 || row >= H || col >= W ? -1 : occ[row * W + col]);
  /** `n` rows of `len` squares: `full` says whether the square at (row, i) is occupied and its neighbour on that side free */
  const run = (n: number, len: number, full: (row: number, i: number) => boolean, line: (row: number, from: number, to: number) => [XY, XY]) => {
    for (let row = 0; row < n; row++) for (let i = 0, from = -1; i <= len; i++) {
      const on = i < len && full(row, i);
      if (on && from < 0) from = i;
      if (!on && from >= 0) { lines.push(line(row, from, i)); from = -1; }
    }
  };
  for (const s of [-1, 1]) {   // row 0 is the map's top: a square's far side is one row up
    run(H, W, (row, c) => at(row, c) === 1 && at(row + s, c) === 0, (row, a, b) => { const y = oy + (H - row - (s > 0 ? 1 : 0)) * r - s * out; return [[ox + a * r - out, y], [ox + b * r + out, y]]; });
    run(W, H, (col, row) => at(row, col) === 1 && at(row, col + s) === 0, (col, a, b) => { const x = ox + (col + (s > 0 ? 1 : 0)) * r + s * out; return [[x, oy + (H - a) * r + out], [x, oy + (H - b) * r - out]]; });
  }
  return lines;
}

export class Senses {
  /** in the map's frame */
  readonly group = new THREE.Group();
  private readonly beams: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly dots: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly ink = flatMaterial();
  private readonly map: THREE.Mesh;
  /** where the beams start: the scanner on COCO as it is drawn, which moves between two scans */
  private readonly from = { value: new THREE.Vector3() };
  /** how strongly it is drawn, 0 to 1 */
  readonly strength = { value: 1 };
  private readonly sharp = { value: 1 };

  constructor() {
    this.group.visible = false;
    const list = (n: number, each: number, name: string, g = new THREE.BufferGeometry()) => g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(n * each), each).setUsage(THREE.DynamicDrawUsage));
    const glow = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false };
    // Each beam is a slice from the scanner to its hit, as wide as the angle to the next beam, with the beam as a line down its middle. A line
    // thinner than the pixels between two of them becomes an even tone, so near the scanner, where hundreds meet, nothing flickers
    const slice = new THREE.BufferGeometry(), n = 3 * HITS;
    list(n, 3, 'position', slice); list(n, 1, 'aRange', slice);
    slice.setAttribute('aAt', new THREE.BufferAttribute(new Float32Array(2 * n).map((_, i) => { const corner = (i >> 1) % 3; return i % 2 ? (corner ? 1 : 0) : [0, -1, 1][corner]; }), 2));
    slice.setDrawRange(0, 0);
    this.beams = new THREE.Mesh(slice, new THREE.ShaderMaterial({ ...glow, side: THREE.DoubleSide, uniforms: { uFrom: this.from, uStrength: this.strength },
      vertexShader: `uniform vec3 uFrom; attribute float aRange; attribute vec2 aAt; varying vec2 vAt; varying float vRange;
void main() { vAt = aAt; vRange = aRange; gl_Position = projectionMatrix * modelViewMatrix * vec4(aAt.y > 0.5 ? position : uFrom, 1.0); }`,
      fragmentShader: `uniform float uStrength; varying vec2 vAt; varying float vRange;${GLSL_TURBO}
void main() {
  float u = vAt.x / max(vAt.y, 1e-4), px = fwidth(u);              // where across its slice, -1 to 1, and how much of that a pixel is
  float line = clamp(${(WIDE / 2 + 0.5).toFixed(2)} - abs(u) / px, 0.0, 1.0), tone = min(${(WIDE / 2).toFixed(2)} * px, 0.4);
  float a = mix(line, tone, smoothstep(0.75, 1.25, px)) * mix(0.24, 1.0, smoothstep(0.0, 0.9, vAt.y));
  gl_FragColor = vec4(turbo(near(vRange)) * a * uStrength * 0.7, 1.0);
}` }));
    // COCO is a few centimetres from where it thinks it is, so a hit can lie inside the very thing its beam met. For what hides it, it counts
    // as an eighth nearer; on the screen it stays where it is
    const hits = new THREE.BufferGeometry();
    list(HITS, 3, 'position', hits); list(HITS, 1, 'aRange', hits); hits.setDrawRange(0, 0);
    this.dots = new THREE.Points(hits, new THREE.ShaderMaterial({ ...glow, uniforms: { uStrength: this.strength, uSharp: this.sharp, uFocal: GLOW },
      vertexShader: `uniform float uSharp, uFocal; attribute float aRange; varying float vRange;
void main() {
  vRange = aRange; vec4 at = modelViewMatrix * vec4(position, 1.0), nearer = projectionMatrix * vec4(at.xyz * 0.875, 1.0);
  gl_Position = projectionMatrix * at; gl_Position.z = nearer.z / nearer.w * gl_Position.w;
  gl_PointSize = ${HALO.toFixed(1)} * clamp(${DOT.toFixed(3)} * uFocal / gl_Position.w, ${LEAST.toFixed(1)} * uSharp, ${MOST.toFixed(1)} * uSharp);
}`,
      fragmentShader: `uniform float uStrength; varying float vRange;${GLSL_TURBO}
void main() {
  float r = 2.0 * length(gl_PointCoord - 0.5) * ${HALO.toFixed(1)}, core = clamp((1.0 - r) * 4.0 + 0.5, 0.0, 1.0), halo = pow(max(0.0, 1.0 - r / ${HALO.toFixed(1)}), 2.5) * 0.36;
  vec3 c = turbo(near(vRange)); gl_FragColor = vec4((mix(c, vec3(1.0), 0.28) * core + c * halo) * uStrength, 1.0);
}` }));
    this.map = new Flat(0).mesh(this.ink);
    this.map.renderOrder = ORDER.lines; this.beams.renderOrder = ORDER.marks; this.dots.renderOrder = ORDER.pin;
    for (const o of [this.map, this.beams, this.dots]) { o.frustumCulled = false; this.group.add(o); }
  }

  /** COCO's map, as outlines on whatever it lies on. */
  setMap(map: Grid, occ: ArrayLike<number>, ground: Ground) {
    const f = new Flat(0.006, ground);
    for (const [a, b] of outlines(map, occ)) f.line(a, b, LINE, KNOWN);
    this.map.geometry.dispose();
    this.map.geometry = f.mesh(this.ink).geometry;
  }

  /** One scan, every beam of it: where COCO's scanner was, how high, and which way COCO faced. A beam that came back from nothing is not drawn. */
  scan(ranges: ArrayLike<number>, shape: ScanShape, [x, y, z]: readonly number[], heading: number, most: number) {
    const [bg, dg] = [this.beams.geometry, this.dots.geometry], end = bg.getAttribute('position') as THREE.BufferAttribute, far = bg.getAttribute('aRange') as THREE.BufferAttribute, hit = dg.getAttribute('position') as THREE.BufferAttribute, off = dg.getAttribute('aRange') as THREE.BufferAttribute;
    const n = Math.min(ranges.length, HITS), step = (shape.max - shape.min) / Math.max(1, shape.samples - 1);
    let k = 0;
    for (let i = 0; i < n; i++) {
      const r = ranges[i];
      if (!(Number.isFinite(r) && r < most)) continue;
      const a = heading + shape.min + i * step;
      hit.setXYZ(k, x + r * Math.cos(a), y + r * Math.sin(a), z); off.setX(k, r);
      for (let c = 0; c < 3; c++) { const b = a + (c - 1.5) * (c ? step : 0), l = r / Math.cos(step / 2); end.setXYZ(3 * k + c, x + l * Math.cos(b), y + l * Math.sin(b), z); far.setX(3 * k + c, r); }
      k++;
    }
    const bytes = SCAN.uScan.value.image.data as Uint8Array;
    for (let i = 0; i < n; i++) { const r = ranges[i], met = Number.isFinite(r) && r < most; bytes[4 * i] = met ? Math.min(255, (255 * r) / SCAN_FAR) : 0; bytes[4 * i + 1] = met ? 255 : 0; }
    SCAN.uScan.value.needsUpdate = true;
    SCAN.uScanTurn.value.set(heading + shape.min, 1 / step, n, 0);
    for (const q of [hit, off, end, far]) q.needsUpdate = true;
    bg.setDrawRange(0, 3 * k); dg.setDrawRange(0, k);
  }

  /** Every frame: the beams leave the scanner where COCO is drawn. `sharp`: pixels of the screen per CSS pixel. */
  follow(scanner: THREE.Vector3, sharp: number) { this.from.value.copy(scanner); this.sharp.value = sharp; SCAN.uScanFrom.value.copy(scanner); SCAN.uScanTurn.value.w = this.group.visible ? this.strength.value : 0; }

  dispose() {
    for (const o of [this.map, this.beams, this.dots]) o.geometry.dispose();
    for (const m of [this.ink, this.beams.material, this.dots.material]) m.dispose();
  }
}
