// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: what COCO senses and knows, drawn over the world it is in (Drive's Sensors button). A dot at every hit of its
 * laser, a few of the beams that found them, and the outlines of its map on the floor. What it plans is the orange path
 * (day_view.ts): blue is what COCO knows, orange what it means to do. A forklift has dots and no outline, because it is
 * not on the map. The scan and the map are the model's, or LIVE, COCO's own; nothing here is worked out anew.
 */
import * as THREE from 'three';
import { Flat, flatMaterial, ORDER, type Ground, type XY } from '../world/flat';

/** What COCO knows. The recorded searches use blue for the same: the floor its computer has looked at. */
export const KNOWN = 0x1467d8;
/** How wide an outline of the map is, how large a dot is (m), and the least and the most it may be on the screen (CSS pixels). */
const LINE = 0.06, DOT = 0.05, LEAST = 4.5, MOST = 11;
/** One beam in so many is drawn. */
const BEAMS = 10;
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
  private readonly dots: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private readonly beams: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  private readonly ink = flatMaterial();
  private readonly map: THREE.Mesh;
  /** where the beams start: the scanner on COCO as it is drawn, which moves between two scans */
  private readonly from = { value: new THREE.Vector3() };

  constructor() {
    this.group.visible = false;
    const list = (n: number) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setDrawRange(0, 0); return g; };
    // COCO is a few centimetres from where it thinks it is, so a dot can lie inside the very thing its beam hit. For what hides it, it
    // counts as an eighth nearer; on the screen it stays where it is
    const nearer = (v: string) => v.replace('#include <project_vertex>', '#include <project_vertex>\n  vec4 nearerBy = projectionMatrix * vec4(mvPosition.xyz * 0.875, 1.0);\n  gl_Position.z = nearerBy.z / nearerBy.w * gl_Position.w;');
    const dot = new THREE.PointsMaterial({ map: disc(), size: DOT, sizeAttenuation: true, transparent: true, alphaTest: 0.4, depthWrite: false, toneMapped: false, fog: false });
    dot.onBeforeCompile = (sh) => {
      sh.vertexShader = nearer(sh.vertexShader).replace('#include <logdepthbuf_vertex>', `  gl_PointSize = clamp(gl_PointSize, ${LEAST.toFixed(1)} * size / ${DOT.toFixed(3)}, ${MOST.toFixed(1)} * size / ${DOT.toFixed(3)});\n#include <logdepthbuf_vertex>`);
    };
    dot.customProgramCacheKey = () => 'v9-hit';
    this.dots = new THREE.Points(list(HITS), dot);
    const beam = new THREE.LineBasicMaterial({ color: KNOWN, transparent: true, opacity: 0.45, depthWrite: false, toneMapped: false, fog: false });
    beam.onBeforeCompile = (sh) => {
      sh.uniforms.uFrom = this.from;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uFrom; attribute float aFrom;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed = mix(transformed, uFrom, aFrom);');
    };
    beam.customProgramCacheKey = () => 'v9-beam';
    const n = 2 * Math.ceil(HITS / BEAMS), g = list(n);
    g.setAttribute('aFrom', new THREE.BufferAttribute(new Float32Array(n).map((_, i) => 1 - (i % 2)), 1));
    this.beams = new THREE.LineSegments(g, beam);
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

  /** One scan: where COCO's scanner was, how high, and which way COCO faced. A beam that hit nothing has no dot; hits nearer to each other than a dot is wide have one. */
  scan(ranges: ArrayLike<number>, shape: ScanShape, [x, y, z]: readonly number[], heading: number, most: number) {
    const hit = this.dots.geometry.getAttribute('position') as THREE.BufferAttribute, end = this.beams.geometry.getAttribute('position') as THREE.BufferAttribute;
    const n = Math.min(ranges.length, HITS), step = (shape.max - shape.min) / Math.max(1, shape.samples - 1);
    let dots = 0, beams = 0, qx = Infinity, qy = Infinity;
    for (let i = 0; i < n; i++) {
      const r = ranges[i];
      if (!(Number.isFinite(r) && r < most)) continue;
      const a = heading + shape.min + i * step, px = x + r * Math.cos(a), py = y + r * Math.sin(a);
      if (Math.hypot(px - qx, py - qy) >= DOT) { hit.setXYZ(dots++, px, py, z); qx = px; qy = py; }
      if (i % BEAMS === 0) { end.setXYZ(beams++, x, y, z); end.setXYZ(beams++, px, py, z); }
    }
    hit.needsUpdate = end.needsUpdate = true;
    this.dots.geometry.setDrawRange(0, dots);
    this.beams.geometry.setDrawRange(0, beams);
  }

  /** Every frame: the beams leave the scanner where COCO is drawn. */
  follow(scanner: THREE.Vector3) { this.from.value.copy(scanner); }

  dispose() {
    for (const o of [this.map, this.beams, this.dots]) o.geometry.dispose();
    this.dots.material.map?.dispose();
    for (const m of [this.ink, this.beams.material, this.dots.material]) m.dispose();
  }
}

/** A blue dot with a white edge: it shows on pale concrete and on a dark forklift. */
function disc(): THREE.Texture {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = c.height = 64;
  g.beginPath(); g.arc(32, 32, 30, 0, 2 * Math.PI); g.fillStyle = '#fff'; g.fill();
  g.beginPath(); g.arc(32, 32, 20, 0, 2 * Math.PI); g.fillStyle = `#${KNOWN.toString(16).padStart(6, '0')}`; g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
