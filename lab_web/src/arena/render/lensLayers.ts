// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * The lenses' drawing vocabulary (M2.2; README 5.2 "Visual primitives"):
 * instanced points, poses, line sets, ellipses, polygons and a scalar grid,
 * drawn into the Arena's Three.js scene beside the M1 layers. Each primitive
 * belongs to one layer id (lens/registry.ts) and takes its colour from the
 * palette by key -- never a literal -- or, when each mark has a value (`Scaled`), the site's scale of colours. Uncertainty is translucent by
 * construction here (ellipses are always filled at the palette's alpha);
 * truth is never drawn by this module (the M1 renderer's dashed outline is
 * truth's only drawing).
 *
 * Geometry only: a covariance's ellipse axes are computed from the 2x2 the
 * model emitted (an eigen-decomposition for drawing), and a log-odds cell's
 * shade from its value. No algorithm runs here.
 */

import * as THREE from 'three';

import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { scaled, type Colour, type Palette } from './palette';
import { heatRgb, putHeat } from '../../design/turbo';

/** Above the M1 path (0.02), below the robot (0.05). */
const Z = 0.035;

type Obj = THREE.Mesh | THREE.LineSegments | THREE.InstancedMesh | THREE.Group;

interface Entry { obj: Obj; baseOpacity: number[]; baseTransparent: boolean[]; colour: Colour }

function materials(o: THREE.Object3D): THREE.Material[] {
  const out: THREE.Material[] = [];
  o.traverse((c) => {
    const m = (c as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(m)) out.push(...m); else if (m) out.push(m);
  });
  return out;
}

/** Half-axes and angle of the 95 % ellipse of a 2x2 covariance [[a, b], [b, c]] (chi2(2) = 5.991). */
export function ellipseAxes(a: number, b: number, c: number): [number, number, number] {
  const tr = (a + c) / 2;
  const d = Math.sqrt(Math.max(0, ((a - c) / 2) ** 2 + b * b));
  const l1 = Math.max(0, tr + d);
  const l2 = Math.max(0, tr - d);
  const ang = Math.abs(b) < 1e-15 && a >= c ? 0 : Math.atan2(l1 - a, b);
  const k = Math.sqrt(5.991);
  return [k * Math.sqrt(l1), k * Math.sqrt(l2), ang];
}

export class LensLayers {
  private entries = new Map<string, Entry>();
  private visible = new Map<string, boolean>();
  /** M4.4: told of every map-wide texture plane, so the renderer can drape it over the terrain. */
  onDecal?: (m: THREE.Mesh) => void;
  /**
   * M4.6: the height a mark at (x, y) stands at: the walkable surface in 3D on a terrain (the renderer's
   * liftAt), 0 top-down. Every primitive below puts its points there, so a lens reads on a ramp.
   */
  lift: (x: number, y: number) => number = () => 0;
  /** M4.6: in 3D, a belief over regions is a translucent column (height = probability), not a floor patch. */
  columns = false;

  constructor(private readonly scene: THREE.Scene, private palette: Palette) {}

  /** A translucency token from the palette (uncertainty layers' alphas). */
  alpha(key: 'particlesAlpha' | 'covarianceAlpha' | 'landmarkAlpha' | 'candidateAlpha' | 'rejectedAlpha' | 'beliefAlpha'): number {
    return this.palette[key];
  }

  hasVisibleData(): boolean {
    return [...this.entries.values()].some(({obj}) => obj.visible && materials(obj).some(m => m.opacity > 0));
  }

  setPalette(p: Palette) {
    this.palette = p;
    for (const [id, e] of this.entries) this.recolour(id, e);
  }

  /** A mark's colour, or white where its values colour it. */
  private ink(colour: Colour): string { return scaled(colour) ? '#FFFFFF' : this.palette[colour] as string; }

  private recolour(id: string, e: Entry) {
    if (scaled(e.colour)) { this.applyOpacity(id, e); return; }
    const c = new THREE.Color(this.ink(e.colour));
    for (const m of materials(e.obj)) {
      const mm = m as THREE.MeshBasicMaterial;
      if (!(mm as unknown as { vertexColors: boolean }).vertexColors) mm.color?.set(c);
    }
    this.applyOpacity(id, e);
  }

  private put(id: string, obj: Obj, colour: Colour) {
    this.remove(id);
    obj.position.z = Z;
    obj.renderOrder = 2;
    const e: Entry = { obj, colour, baseOpacity: materials(obj).map((m) => m.opacity), baseTransparent: materials(obj).map((m) => m.transparent) };
    this.entries.set(id, e);
    this.scene.add(obj);
    this.applyOpacity(id, e);
  }

  private applyOpacity(id: string, e: Entry) {
    materials(e.obj).forEach((m, i) => {
      m.opacity = e.baseOpacity[i] ?? 1;
      // a material drawn transparent stays so at full opacity: a texture's own alpha needs it (the built map drew unknown as black)
      m.transparent = m.opacity < 1 || (e.baseTransparent[i] ?? false);
    });
    e.obj.visible = this.visible.get(id) ?? true;
  }

  remove(id: string) {
    const e = this.entries.get(id);
    if (!e) return;
    this.scene.remove(e.obj);
    e.obj.traverse((c) => {
      (c as THREE.Mesh).geometry?.dispose();
    });
    for (const m of materials(e.obj)) m.dispose();
    this.entries.delete(id);
  }

  has(id: string): boolean {
    return this.entries.has(id);
  }

  setVisible(id: string, v: boolean) {
    this.visible.set(id, v);
    const e = this.entries.get(id);
    if (e) e.obj.visible = v;
  }

  /** Instanced discs at (x, y), radius r[i] metres (or `r0`); `value` (0 to 1) colours each on the scale. */
  points(id: string, xs: ArrayLike<number>, ys: ArrayLike<number>, colour: Colour,
    alpha: number, r0 = 0.03, r?: ArrayLike<number>, value?: ArrayLike<number>) {
    const n = xs.length;
    const mat = new THREE.MeshBasicMaterial({ color: this.ink(colour), transparent: alpha < 1, opacity: alpha, depthWrite: false });
    const mesh = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 10), mat, Math.max(1, n));
    if (scaled(colour)) { const c = new Float32Array(3 * Math.max(1, n)); for (let i = 0; i < n; i += 1) putHeat(c, i, value ? value[i] : 1); mesh.instanceColor = new THREE.InstancedBufferAttribute(c, 3); }
    const m = new THREE.Matrix4();
    for (let i = 0; i < n; i += 1) {
      const s = r ? r[i] : r0;
      m.makeScale(s, s, 1).setPosition(xs[i], ys[i], this.lift(xs[i], ys[i]));
      mesh.setMatrixAt(i, m);
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    this.put(id, mesh, colour);
  }

  /** Arrows for poses (x, y, theta), `len` metres long. */
  poses(id: string, poses: [number, number, number][], colour: Colour, len = 0.25, alpha = 1) {
    const pos: number[] = [];
    for (const [x, y, t] of poses) {
      const hx = x + len * Math.cos(t); const hy = y + len * Math.sin(t);
      const z = this.lift(x, y);
      pos.push(x, y, z, hx, hy, z);
      for (const s of [2.6, -2.6]) pos.push(hx, hy, z, hx + 0.35 * len * Math.cos(t + s), hy + 0.35 * len * Math.sin(t + s), z);
    }
    this.put(id, this.thick(pos, this.ink(colour), alpha, 2.5), colour);
  }

  /** Lines of some pixels' width, whatever the zoom (WebGL's own are always one pixel wide). */
  private thick(pos: number[], colour: string, alpha: number, width: number) {
    const g = new LineSegmentsGeometry();
    g.setPositions(pos);
    const l = new LineSegments2(g, new LineMaterial({ color: colour, linewidth: width, transparent: alpha < 1, opacity: alpha, depthWrite: false }));
    l.frustumCulled = false;
    return l;
  }

  /**
   * 95 % ellipses of 2x2 covariances, FILLED translucent (uncertainty) with
   * an outline at twice the alpha. `alpha` must be < 1: uncertainty is never solid.
   */
  ellipses(id: string, items: { x: number; y: number; cxx: number; cxy: number; cyy: number }[],
    colour: Colour, alpha: number) {
    if (!(alpha < 1)) throw new Error(`${id}: an uncertainty ellipse must be translucent (alpha ${alpha})`);
    const N = 36;
    const tri: number[] = [];
    const line: number[] = [];
    for (const e of items) {
      const [a, b, ang] = ellipseAxes(e.cxx, e.cxy, e.cyy);
      const ca = Math.cos(ang); const sa = Math.sin(ang);
      const pt = (k: number): [number, number] => {
        const u = (2 * Math.PI * k) / N;
        const px = a * Math.cos(u); const py = b * Math.sin(u);
        return [e.x + ca * px - sa * py, e.y + sa * px + ca * py];
      };
      const z = this.lift(e.x, e.y);
      for (let k = 0; k < N; k += 1) {
        const [x0, y0] = pt(k); const [x1, y1] = pt(k + 1);
        tri.push(e.x, e.y, z, x0, y0, z, x1, y1, z);
        line.push(x0, y0, z, x1, y1, z);
      }
    }
    const grp = new THREE.Group();
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.Float32BufferAttribute(tri, 3));
    grp.add(new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: this.ink(colour), transparent: true, opacity: alpha, depthWrite: false, side: THREE.DoubleSide })));
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(line, 3));
    grp.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: this.ink(colour), transparent: true, opacity: Math.min(0.95, alpha * 2) })));
    this.put(id, grp, colour);
  }

  /**
   * Line segments: `pos` = x0, y0, x1, y1, ... ; one shade per segment
   * (0..1: its place on the scale of colours), or all in the layer's colour. `width` in pixels: what matters most is thicker.
   */
  segments(id: string, pos: ArrayLike<number>, colour: Colour, alpha: number, value?: ArrayLike<number>, width = 1) {
    const n = Math.floor(pos.length / 4);
    if (width > 1) {
      const p: number[] = [];
      for (let i = 0; i < n; i += 1) { const [x0, y0, x1, y1] = [pos[4 * i], pos[4 * i + 1], pos[4 * i + 2], pos[4 * i + 3]]; p.push(x0, y0, this.lift(x0, y0), x1, y1, this.lift(x1, y1)); }
      this.put(id, this.thick(p, this.ink(colour), alpha, width), colour);
      return;
    }
    const p = new Float32Array(n * 6);
    const c = new Float32Array(n * 6);
    const fg = new THREE.Color(this.ink(colour));
    for (let i = 0; i < n; i += 1) {
      const [x0, y0, x1, y1] = [pos[4 * i], pos[4 * i + 1], pos[4 * i + 2], pos[4 * i + 3]];
      p.set([x0, y0, this.lift(x0, y0), x1, y1, this.lift(x1, y1)], 6 * i);
      if (value) for (const end of [0, 1]) putHeat(c, 2 * i + end, value[i]); else c.set([fg.r, fg.g, fg.b, fg.r, fg.g, fg.b], 6 * i);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    this.put(id, new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: alpha < 1, opacity: alpha })), colour);
  }

  /**
   * Filled polygons, each in the colour of its value (0 to 1: a belief). With
   * `columns` on (3D) and `heights` given, each is a translucent column over the surface instead,
   * `heights[i]` metres tall (README 5.3: "search beliefs are translucent columns over the bays").
   */
  polygons(id: string, polys: [number, number][][], colour: Colour, alpha: number, values: number[], heights?: number[]) {
    const grp = new THREE.Group(), ink = (i: number) => { const c = [0, 0, 0]; putHeat(c, 0, values[i]); return new THREE.Color(c[0], c[1], c[2]); };
    if (this.columns && heights) {
      polys.forEach((poly, i) => {
        const cx = poly.reduce((s, q) => s + q[0], 0) / poly.length;
        const cy = poly.reduce((s, q) => s + q[1], 0) / poly.length;
        const h = Math.max(0.02, heights[i]);
        const geo = new THREE.ExtrudeGeometry(new THREE.Shape(poly.map(([x, y]) => new THREE.Vector2(x, y))), { depth: h, bevelEnabled: false });
        const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: ink(i), transparent: true, opacity: 0.6, depthWrite: false }));
        m.position.z = this.lift(cx, cy);
        const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: ink(i) }));
        edges.position.z = m.position.z;
        grp.add(m, edges);
      });
      this.put(id, grp, colour);
      return;
    }
    polys.forEach((poly, i) => {
      const shape = new THREE.Shape(poly.map(([x, y]) => new THREE.Vector2(x, y)));
      grp.add(new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: ink(i), transparent: true, opacity: alpha, depthWrite: false })));
      const lg = new THREE.BufferGeometry().setFromPoints([...poly, poly[0]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
      grp.add(new THREE.Line(lg, new THREE.LineBasicMaterial({ color: ink(i) })));
    });
    this.put(id, grp, colour);
  }

  /**
   * A scalar grid as a texture: log-odds per cell (row 0 at the bottom
   * unless `row0IsBottom` is false), on the scale from surely free (blue) to surely a wall (red);
   * unknown (l == 0) is transparent, or the palette's `unknown` at `unknownAlpha` (a veil over what has not been seen). One plane over the map's extent.
   */
  mapTexture(id: string, width: number, height: number, resolution: number, origin: [number, number],
    logodds: ArrayLike<number>, row0IsBottom = true, unknownAlpha = 0) {
    const rgba = new Uint8Array(width * height * 4);
    const unk = new THREE.Color(this.palette.unknown);
    const hex = unk.getHex(), veil = [hex >> 16, (hex >> 8) & 255, hex & 255, Math.round(255 * unknownAlpha)];
    for (let i = 0; i < width * height; i += 1) {
      // texture rows go bottom-up; a top-down grid (a LabMap's) is flipped
      const src = row0IsBottom ? i : (height - 1 - Math.floor(i / width)) * width + (i % width);
      const l = logodds[src];
      if (l === 0) { if (unknownAlpha > 0) rgba.set(veil, i * 4); continue; }
      const p = 1 / (1 + Math.exp(-l));
      rgba.set([...heatRgb(p), Math.round(255 * Math.min(0.92, 0.2 + Math.abs(p - 0.5) * 1.5))], i * 4);
    }
    const tex = new THREE.DataTexture(rgba, width, height, THREE.RGBAFormat, THREE.UnsignedByteType);
    tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(width * resolution, height * resolution),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 1, depthWrite: false }));
    plane.position.set(origin[0] + (width * resolution) / 2, origin[1] + (height * resolution) / 2, 0);
    const grp = new THREE.Group();
    grp.add(plane);
    this.put(id, grp, 'mapOccupied');
    this.onDecal?.(plane);   // M4.4: in 3D it drapes over the terrain
  }

  ids(): string[] {
    return [...this.entries.keys()];
  }

  dispose() {
    for (const id of [...this.entries.keys()]) this.remove(id);
  }
}
