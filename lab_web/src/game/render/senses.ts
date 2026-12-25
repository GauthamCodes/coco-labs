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
const WIDE = 0.95, DOT = 0.032, LEAST = 2.2, MOST = 7, HALO = 3.4;
/** How close two drawn beams may come on the screen (CSS pixels). */
const APART = 3;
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
    // Each beam is a slice from the scanner to its hit with the beam as a line down its middle. Towards the scanner the beams come closer together than a
    // screen can show, and lines that close flicker. So there every second one fades, then every second one of those left, and so on: the lines one
    // sees keep their distance all the way in, each of them a real beam, and a faint tone stands for the others. A beam that stays longer has a wider slice,
    // so that its line has room
    const slice = new THREE.BufferGeometry(), n = 3 * HITS;
    list(n, 3, 'position', slice); list(n, 2, 'aBeam', slice);
    slice.setAttribute('aAt', new THREE.BufferAttribute(new Float32Array(2 * n).map((_, i) => { const corner = (i >> 1) % 3; return i % 2 ? (corner ? 1 : 0) : [0, -1, 1][corner]; }), 2));
    slice.setDrawRange(0, 0);
    // (not only added to what is behind it but also a little in front of it: on a grey floor, adding alone turns every colour to brown)
    const over = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, toneMapped: false, fog: false } as const;
    this.beams = new THREE.Mesh(slice, new THREE.ShaderMaterial({ ...over, side: THREE.DoubleSide, uniforms: { uFrom: this.from, uStrength: this.strength, uSharp: this.sharp },
      vertexShader: `uniform vec3 uFrom; attribute vec2 aBeam, aAt; varying vec3 vAt; varying vec2 vBeam;
void main() { vec3 at = aAt.y > 0.5 ? position : uFrom; vAt = vec3(aAt, distance(at.xy, uFrom.xy)); vBeam = aBeam; gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0); }`,
      fragmentShader: `uniform float uStrength, uSharp; varying vec3 vAt; varying vec2 vBeam;${GLSL_TURBO}
void main() {
  float q = vAt.x / max(vAt.y, 1e-4) * vBeam.y, px = fwidth(q), apart = 2.0 / px;   // where across its own share of the circle (-1 to 1 is its own), and how many pixels two beams are apart here
  float half_ = ${(WIDE / 2).toFixed(2)} * uSharp, line = clamp(half_ + 0.5 - abs(q) / px, 0.0, 1.0) * smoothstep(${(APART * 0.7).toFixed(2)}, ${(APART * 1.3).toFixed(2)}, apart * vBeam.y / uSharp);
  float tone = step(abs(q), 1.0) * 0.2 * (1.0 - smoothstep(${APART.toFixed(1)}, ${(APART * 3).toFixed(1)}, apart / uSharp));
  // vAt.z: how far from the scanner (m). Over COCO itself there is no tone, and the lines are faint
  float a = max(line * mix(0.16, 1.0, smoothstep(0.2, 0.42, vAt.z)), tone * smoothstep(0.25, 0.6, vAt.z)) * uStrength;
  gl_FragColor = vec4(turbo(near(vBeam.x)) * a * 1.12, a * 0.62);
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
    const [bg, dg] = [this.beams.geometry, this.dots.geometry], end = bg.getAttribute('position') as THREE.BufferAttribute, beam = bg.getAttribute('aBeam') as THREE.BufferAttribute, hit = dg.getAttribute('position') as THREE.BufferAttribute, off = dg.getAttribute('aRange') as THREE.BufferAttribute;
    const n = Math.min(ranges.length, HITS), step = (shape.max - shape.min) / Math.max(1, shape.samples - 1), bytes = SCAN.uScan.value.image.data as Uint8Array;
    let k = 0;
    for (let i = 0; i < n; i++) {
      const r = ranges[i], met = Number.isFinite(r) && r < most;
      bytes[4 * i] = met ? Math.min(255, (255 * r) / SCAN_FAR) : 0; bytes[4 * i + 1] = met ? 255 : 0;
      if (!met) continue;
      // how long it stays on the way in: every 32nd to the end, every 16th half as long, and so on
      const a = heading + shape.min + i * step, stays = i % 32 === 0 ? 32 : i & -i, half = (step / 2) * stays;
      hit.setXYZ(k, x + r * Math.cos(a), y + r * Math.sin(a), z); off.setX(k, r);
      for (let c = 0; c < 3; c++) { const b = a + (c === 0 ? 0 : c === 1 ? -half : half), l = r / Math.cos(half); end.setXYZ(3 * k + c, x + l * Math.cos(b), y + l * Math.sin(b), z); beam.setXY(3 * k + c, r, stays); }
      k++;
    }
    SCAN.uScan.value.needsUpdate = true;
    SCAN.uScanTurn.value.set(heading + shape.min, 1 / step, n, 0);
    for (const q of [hit, off, end, beam]) q.needsUpdate = true;
    bg.setDrawRange(0, 3 * k); dg.setDrawRange(0, k);
  }

  /** Every frame: the beams leave the scanner where COCO is drawn. `sharp`: pixels of the screen per CSS pixel. */
  follow(scanner: THREE.Vector3, sharp: number) { this.from.value.copy(scanner); this.sharp.value = sharp; SCAN.uScanFrom.value.copy(scanner); SCAN.uScanTurn.value.w = this.group.visible ? this.strength.value : 0; }

  dispose() {
    for (const o of [this.map, this.beams, this.dots]) o.geometry.dispose();
    for (const m of [this.ink, this.beams.material, this.dots.material]) m.dispose();
  }
}
