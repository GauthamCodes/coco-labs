// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * V6.3 URDF Studio: the 3D view. urdf-loader (Apache-2.0, gkjohnson) builds the robot from the text the
 * visitor can read, after checkUrdf passed it. Nothing is fetched by a robot: every mesh comes either from
 * COCO's bundled model (robot_high.glb, already shipped) or from the visitor's own upload, parsed from its
 * bytes; the loading manager rewrites any other URL to an empty data: URL, and textures are removed first.
 * The site's CSP (connect-src 'self', img-src 'self' data:) is the last line.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { ColladaLoader } from 'three/examples/jsm/loaders/ColladaLoader.js';
import URDFLoader, { type URDFRobot } from 'urdf-loader';
import type { Robot } from './model';
import { resolveIn } from './upload';
import { newGltfLoader } from '../game/render/gltf_loader';

export interface Layers { visual: boolean; collision: boolean; inertia: boolean; axes: boolean }
export type MeshSource =
  | { kind: 'coco'; glb: THREE.Object3D; origins: Map<string, { link: string; matrix: THREE.Matrix4 }> }
  | { kind: 'upload'; files: Map<string, Uint8Array>; urdfPath: string }
  | { kind: 'none' };

const BLOCKED = 'data:,';
/** A loading manager that lets nothing leave the page: only blob: and data: URLs pass. */
export function sealedManager(): THREE.LoadingManager {
  const m = new THREE.LoadingManager();
  m.setURLModifier((url) => (url.startsWith('blob:') || url.startsWith('data:') ? url : BLOCKED));
  return m;
}

/** <texture> elements removed (defence in depth: urdf-loader would load them with an image loader). */
export const withoutTextures = (text: string) => text.replace(/<texture\b[^>]*\/>|<texture\b[^>]*>[\s\S]*?<\/texture>/g, '');

let cocoGlb: Promise<THREE.Object3D> | null = null;
/** COCO's bundled model (the same file Play draws), loaded once. */
export function loadCocoGlb(): Promise<THREE.Object3D> {
  cocoGlb ??= newGltfLoader().then((l) => l.loadAsync(`${import.meta.env.BASE_URL}assets3d/robot_high.glb`)).then((g) => { g.scene.updateMatrixWorld(true); return g.scene; });
  return cocoGlb;
}

const originMatrix = (xyz: number[], rpy: number[], scale: number[]) => {
  const m = new THREE.Matrix4();
  m.compose(new THREE.Vector3(xyz[0], xyz[1], xyz[2]), new THREE.Quaternion().setFromEuler(new THREE.Euler(rpy[0], rpy[1], rpy[2], 'ZYX')), new THREE.Vector3(scale[0], scale[1], scale[2]));
  return m;
};

/**
 * For each COCO mesh file: the link it belongs to and inverse(visual origin x scale) as COCO's own URDF
 * writes them. A mesh then sits at  (edited origin x edited scale) x inverse(original) x (its place in the
 * glb): exactly the glb when nothing changed, and scaled/moved with the visitor's edit when it did.
 */
export function cocoOrigins(coco: Robot): Map<string, { link: string; matrix: THREE.Matrix4 }> {
  const out = new Map<string, { link: string; matrix: THREE.Matrix4 }>();
  for (const l of coco.links) for (const v of l.visuals) {
    if (v.geometry?.kind !== 'mesh') continue;
    out.set(v.geometry.filename, { link: l.name, matrix: originMatrix(v.origin.xyz, v.origin.rpy, v.geometry.scale).invert() });
  }
  return out;
}

const grey = new THREE.MeshStandardMaterial({ color: 0x9aa7b4, roughness: 0.7, metalness: 0.05 });

/** Uploaded meshes come with Phong/Lambert/Basic materials (Collada, OBJ) that saturate to flat white under
 *  this scene's lights; they are drawn with the same physically based shading as COCO, keeping their colour. */
function standardize(root: THREE.Object3D) {
  // CAD exports often carry their own <light> and <camera> nodes (TurtleBot4's DAE files do): a light inside
  // the robot washes it out to white, so an uploaded mesh brings geometry and colour only
  const extras: THREE.Object3D[] = [];
  root.traverse((o) => { if ((o as THREE.Light).isLight || (o as THREE.Camera).isCamera) extras.push(o); });
  for (const o of extras) o.removeFromParent();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const conv = (mat: THREE.Material) => {
      if ((mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) return mat;
      const c = (mat as THREE.MeshPhongMaterial).color;
      const out = new THREE.MeshStandardMaterial({ color: c ? c.clone() : 0x9aa7b4, roughness: 0.7, metalness: 0.05, side: mat.side, transparent: mat.transparent, opacity: mat.opacity });
      mat.dispose();
      return out;
    };
    m.material = Array.isArray(m.material) ? m.material.map(conv) : conv(m.material);
  });
  return root;
}

export class UrdfView {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(40, 1, 0.005, 100);
  readonly controls: OrbitControls;
  robot: URDFRobot | null = null;
  /** mesh paths the last build could not resolve (shown to the visitor) */
  missing: string[] = [];
  private overlay = new THREE.Group();
  private highlight: THREE.Box3Helper | null = null;
  private selected: string | null = null;
  private layers: Layers = { visual: true, collision: false, inertia: false, axes: false };
  private raf = 0;
  private ro: ResizeObserver;
  private down: { x: number; y: number } | null = null;
  onPick: (link: string | null) => void = () => {};
  private disposed = false;

  constructor(private host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // white CAD parts (TurtleBot4's shell) clip to flat white without tone mapping
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.setClearColor(0x0f161d);
    host.appendChild(this.renderer.domElement);
    this.renderer.domElement.setAttribute('aria-label', 'The robot in 3D: drag to turn, scroll or pinch to zoom, click a part to select it');
    this.renderer.domElement.tabIndex = 0;
    this.camera.up.set(0, 0, 1);
    this.camera.position.set(0.55, -0.55, 0.42);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 0, 0.1);
    this.controls.enableDamping = true;
    this.scene.add(new THREE.HemisphereLight(0xdfe8f2, 0x223040, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(1, -1.4, 2); this.scene.add(sun);
    const grid = new THREE.GridHelper(2, 20, 0x3b4b5c, 0x253241); grid.rotation.x = Math.PI / 2; this.scene.add(grid);
    const world = new THREE.AxesHelper(0.12); world.name = 'world-axes'; this.scene.add(world);
    this.scene.add(this.overlay);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', (e) => { this.down = { x: e.clientX, y: e.clientY }; });
    el.addEventListener('pointerup', (e) => {
      if (!this.down || Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > 5) { this.down = null; return; }
      this.down = null;
      this.onPick(this.pick(e.clientX, e.clientY));
    });
    const loop = () => { if (this.disposed) return; this.raf = requestAnimationFrame(loop); this.controls.update(); this.updateHighlight(); this.renderer.render(this.scene, this.camera); };
    loop();
  }

  private resize() {
    const w = Math.max(1, this.host.clientWidth), h = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  /** Build the robot from validated text. Joint values carry over by name. Synchronous: every mesh is already in memory. */
  build(text: string, model: Robot, src: MeshSource): void {
    const keep = new Map<string, number>();
    if (this.robot) for (const [n, j] of Object.entries(this.robot.joints)) keep.set(n, Number(j.angle) || 0);
    this.clear();
    const manager = sealedManager();
    const loader = new URDFLoader(manager);
    loader.parseCollision = true;
    loader.packages = (pkg: string) => `package://${pkg}`;
    this.missing = [];
    loader.loadMeshCb = (path: string, _m: THREE.LoadingManager, material: THREE.Material, done: (o: THREE.Object3D, err?: Error) => void) => {
      const obj = this.mesh(path, material, src, manager);
      if (!obj) { this.missing.push(path); done(new THREE.Group()); return; }   // drawn as nothing; listed for the visitor
      done(obj);
    };
    const robot = loader.parse(withoutTextures(text));
    standardize(robot);    // URDF <material> colours come as Phong; COCO's bundled materials are already standard and pass through
    robot.traverse((o) => {
      const c = o as THREE.Object3D & { isURDFCollider?: boolean };
      if (c.isURDFCollider) c.traverse((m) => { if ((m as THREE.Mesh).isMesh) (m as THREE.Mesh).material = new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.35, depthWrite: false }); });
    });
    for (const [n, v] of keep) if (robot.joints[n]) robot.joints[n].setJointValue(v);
    this.robot = robot;
    this.scene.add(robot);
    this.buildOverlay(model);
    this.apply();
    robot.updateMatrixWorld(true);
  }

  private mesh(path: string, material: THREE.Material, src: MeshSource, manager: THREE.LoadingManager): THREE.Object3D | null {
    if (src.kind === 'coco') {
      const o = src.origins.get(path);
      if (!o) return null;
      const base = path.split('/').pop();
      let found: THREE.Mesh | null = null, link: THREE.Object3D | null = null;
      src.glb.traverse((m) => {
        if (found) return;
        const u = m.userData as { link?: string; source?: string };
        if ((m as THREE.Mesh).isMesh && u.link === o.link && u.source === base) found = m as THREE.Mesh;
      });
      src.glb.traverse((m) => { if (!link && (m.userData as { name?: string }).name === `link:${o.link}`) link = m; });
      if (!found || !link) return null;
      const f = found as THREE.Mesh, l = link as THREE.Object3D;
      const inLink = new THREE.Matrix4().copy(l.matrixWorld).invert().multiply(f.matrixWorld);
      const mesh = new THREE.Mesh(f.geometry, f.material);
      mesh.userData.shared = true;
      mesh.matrixAutoUpdate = false;
      mesh.matrix.copy(o.matrix).multiply(inLink);
      const wrap = new THREE.Group(); wrap.add(mesh);    // urdf-loader resets the returned object's pose; the inner mesh keeps it
      return wrap;
    }
    if (src.kind !== 'upload') return null;
    const key = resolveIn(src.files, src.urdfPath, path);
    if (!key) return null;
    const bytes = src.files.get(key)!;
    const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    const e = key.toLowerCase();
    try {
      if (e.endsWith('.stl')) return standardize(new THREE.Mesh(new STLLoader(manager).parse(ab), material ?? grey));
      if (e.endsWith('.obj')) {
        const g = new OBJLoader(manager).parse(new TextDecoder().decode(bytes));
        g.traverse((m) => { if ((m as THREE.Mesh).isMesh) (m as THREE.Mesh).material = material ?? grey; });
        return standardize(g);
      }
      if (e.endsWith('.dae')) {
        const d = new ColladaLoader(manager).parse(new TextDecoder().decode(bytes), '');
        return d?.scene ? standardize(d.scene) : null;
      }
    } catch { return null; }
    return null;
  }

  /** Inertia boxes (a uniform box with the same principal moments) and the frame axes, from the checked model. */
  private buildOverlay(model: Robot) {
    if (!this.robot) return;
    for (const l of model.links) {
      const link = this.robot.links[l.name];
      if (!link) continue;
      if (l.inertial && l.inertial.mass > 0) {
        const { ixx, iyy, izz } = l.inertial.inertia, m = l.inertial.mass;
        const d = [Math.sqrt(Math.max(0, 6 * (iyy + izz - ixx) / m)), Math.sqrt(Math.max(0, 6 * (ixx + izz - iyy) / m)), Math.sqrt(Math.max(0, 6 * (ixx + iyy - izz) / m))];
        const box = new THREE.Mesh(new THREE.BoxGeometry(Math.max(d[0], 1e-3), Math.max(d[1], 1e-3), Math.max(d[2], 1e-3)), new THREE.MeshBasicMaterial({ color: 0x7cc7ff, wireframe: true }));
        box.matrixAutoUpdate = false;
        box.matrix.copy(originMatrix(l.inertial.origin.xyz, l.inertial.origin.rpy, [1, 1, 1]));
        box.userData.layer = 'inertia';
        link.add(box);
      }
      const ax = new THREE.AxesHelper(0.04);
      ax.userData.layer = 'axes';
      (ax.material as THREE.Material).depthTest = false; ax.renderOrder = 2;
      link.add(ax);
    }
    for (const j of model.joints) {
      const joint = this.robot.joints[j.name];
      if (!joint || j.type === 'fixed') continue;
      const arrow = new THREE.ArrowHelper(new THREE.Vector3(...j.axis).normalize(), new THREE.Vector3(), 0.07, 0xffd166, 0.018, 0.01);
      arrow.userData.layer = 'axes';
      joint.add(arrow);
    }
  }

  setLayers(l: Layers) { this.layers = l; this.apply(); }
  private apply() {
    if (!this.robot) return;
    this.robot.traverse((o) => {
      const c = o as THREE.Object3D & { isURDFVisual?: boolean; isURDFCollider?: boolean };
      if (c.isURDFVisual) c.visible = this.layers.visual;
      if (c.isURDFCollider) c.visible = this.layers.collision;
      if (o.userData.layer === 'inertia') o.visible = this.layers.inertia;
      if (o.userData.layer === 'axes') o.visible = this.layers.axes;
    });
  }

  setJoint(name: string, v: number) { this.robot?.joints[name]?.setJointValue(v); }
  jointValue(name: string): number { return Number(this.robot?.joints[name]?.angle ?? 0); }

  select(link: string | null) { this.selected = link; this.updateHighlight(); }
  private updateHighlight() {
    if (this.highlight) { this.scene.remove(this.highlight); this.highlight.geometry.dispose(); this.highlight = null; }
    const link = this.selected && this.robot?.links[this.selected];
    if (!link) return;
    const box = new THREE.Box3();
    link.updateMatrixWorld(true);
    for (const c of link.children) {
      const k = c as THREE.Object3D & { isURDFVisual?: boolean; isURDFCollider?: boolean };
      if ((k.isURDFVisual && this.layers.visual) || (k.isURDFCollider && this.layers.collision)) box.expandByObject(k);
    }
    if (box.isEmpty()) { const p = new THREE.Vector3().setFromMatrixPosition(link.matrixWorld); box.setFromCenterAndSize(p, new THREE.Vector3(0.03, 0.03, 0.03)); }
    this.highlight = new THREE.Box3Helper(box, new THREE.Color(0xffd166));
    this.scene.add(this.highlight);
  }

  private pick(cx: number, cy: number): string | null {
    if (!this.robot) return null;
    const r = this.renderer.domElement.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), this.camera);
    const hits = ray.intersectObject(this.robot, true).filter((h) => { let o: THREE.Object3D | null = h.object; while (o) { if (!o.visible) return false; o = o.parent; } return (h.object as THREE.Mesh).isMesh && !h.object.userData.layer; });
    for (const h of hits) {
      let o: THREE.Object3D | null = h.object;
      while (o && !(o as THREE.Object3D & { isURDFLink?: boolean }).isURDFLink) o = o.parent;
      if (o) return (o as THREE.Object3D & { urdfName: string }).urdfName;
    }
    return null;
  }

  /** Point the camera at the whole robot. */
  frame() {
    if (!this.robot) return;
    // only what is drawn: hidden collision meshes and inertia boxes must not widen the view
    const box = new THREE.Box3();
    this.robot.updateMatrixWorld(true);
    this.robot.traverseVisible((o) => { if ((o as THREE.Mesh).isMesh && !o.userData.layer) box.expandByObject(o); });
    if (box.isEmpty()) return;
    const c = box.getCenter(new THREE.Vector3()), s = Math.max(0.15, box.getSize(new THREE.Vector3()).length());
    this.controls.target.copy(c);
    this.camera.position.copy(c).add(new THREE.Vector3(0.95, -1.05, 0.75).multiplyScalar(s));
    this.camera.near = s / 200; this.camera.far = s * 50; this.camera.updateProjectionMatrix();
  }

  private clear() {
    if (!this.robot) return;
    this.scene.remove(this.robot);
    this.robot.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || m.userData.shared) return;
      m.geometry?.dispose();
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) mat?.dispose?.();
    });
    this.robot = null;
  }

  /** what the drawn meshes are made of (for checks): material type, colour, emissive, and whether normals exist */
  materialSummary(): Record<string, number> {
    const out: Record<string, number> = {};
    this.robot?.traverseVisible((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || o.userData.layer) return;
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
        const s = mat as THREE.MeshStandardMaterial;
        const k = `${mat.type} color=${s.color?.getHexString()} emissive=${s.emissive?.getHexString()} normals=${!!m.geometry.attributes.normal}`;
        out[k] = (out[k] ?? 0) + 1;
      }
    });
    return out;
  }

  /** a PNG of the current view (for the download button and screenshots) */
  png(): string { this.renderer.render(this.scene, this.camera); return this.renderer.domElement.toDataURL('image/png'); }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.clear();
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
