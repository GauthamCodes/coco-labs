// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * V6.3 URDF Studio: the 3D view. urdf-loader (Apache-2.0, gkjohnson) builds the robot from the text the
 * visitor can read, after checkUrdf passed it. Nothing is fetched by a robot: every mesh comes either from
 * COCO's bundled model (coco.glb, already shipped) or from the visitor's own upload, parsed from its
 * bytes; the loading manager rewrites any other URL to an empty data: URL, and textures are removed first.
 * The site's CSP (connect-src 'self', img-src 'self' data:) is the last line.
 *
 * V9: the robot stands on a floor of 10 cm squares under the same light as COCO on Home. The light stays with the
 * viewer, as if the robot were on a turntable. A frame is drawn only when something changed.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { ColladaLoader } from 'three/examples/jsm/loaders/ColladaLoader.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import URDFLoader, { type URDFRobot } from 'urdf-loader';
import { cocoFinish } from '../design/coco_finish';
import { principalAxes, type Robot } from './model';
import { forDrawing, restOf } from './sanitize';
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

let cocoGlb: Promise<THREE.Object3D> | null = null;
/** COCO's bundled model (the same file Home and Drive draw), loaded once. */
export function loadCocoGlb(): Promise<THREE.Object3D> {
  if (!cocoGlb) {
    cocoGlb = newGltfLoader().then((l) => l.loadAsync(`${import.meta.env.BASE_URL}assets3d/coco.glb`)).then((g) => { g.scene.updateMatrixWorld(true); return g.scene; });
    cocoGlb.catch(() => { cocoGlb = null; });   // the next try asks again
  }
  return cocoGlb;
}

const holdsMesh = (o: THREE.Object3D) => { let is = false; o.traverse((m) => { is ||= !!(m as THREE.Mesh).isMesh && ((m as THREE.Mesh).geometry.attributes.position?.count ?? 0) > 2; }); return is; };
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

/**
 * The colours a URDF writes are meant as they look on a screen; urdf-loader hands its numbers on as amounts of light,
 * which washes every colour out (an orange came out amber). One material each, whoever shares it.
 */
class Paint {
  private readonly done = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  of(m: THREE.Material): THREE.MeshStandardMaterial {
    let out = this.done.get(m);
    if (!out) {
      const c = (m as THREE.MeshPhongMaterial).color;
      out = new THREE.MeshStandardMaterial({ color: c ? c.clone().convertSRGBToLinear() : 0x9aa7b4, roughness: 0.7, metalness: 0.05, side: m.side, transparent: m.transparent, opacity: m.opacity });
      this.done.set(m, out);
    }
    return out;
  }
}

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

/** What the switches draw over the robot; the page shows the same colours beside their names. */
export const LAYER_COLOUR = { collision: 0x5ea8f5, inertia: 0xc3a6ff } as const;
/** ahead, left and up, in the colours every robotics tool gives them */
const AXES = [[0xff4b3e, [1, 0, 0]], [0x86e07a, [0, 1, 0]], [0x5aa5ff, [0, 0, 1]]] as const;
const NIGHT = 0x05080c, LIVE_INK = 0xf1f5f8;
/** what the chosen part gives off, so that a black tyre stands out from the other three */
const CHOSEN = 0x1f4676;
/** where the first look comes from: x forward, y left, z up */
const FROM = new THREE.Vector3(0.62, -0.72, 0.27).normalize();

/**
 * The ground a robot stands on: a blue grid to the horizon, every tenth line brighter, drawn by the graphics chip so that it stays even at any distance. Where its
 * lines come closer together than the screen can show, it is as bright as they are on average. The robot's shadow lies on it.
 */
function floorFor(size: number): { group: THREE.Group; square: number } {
  const square = size < 1.6 ? 0.1 : size < 16 ? 1 : 10, R = square * 260, group = new THREE.Group();
  const lines = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, uniforms: { uStep: { value: square }, uThin: { value: new THREE.Color(0x2a66b4) }, uBold: { value: new THREE.Color(0x4d92ee) } },
    vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vAt; uniform float uStep; uniform vec3 uThin, uBold;
      // how much of a line this point shows (x), and how far the grid has shrunk here (y): lines wide points of the screen wide, every metres apart
      vec2 grid(float every, float wide) { vec2 c = vAt / every, d = max(fwidth(c), vec2(1e-5)), g = abs(fract(c - 0.5) - 0.5) / d, on = 1.0 - smoothstep(vec2(wide * 0.5 - 0.4), vec2(wide * 0.5 + 0.6), g), much = clamp(wide * d, 0.0, 1.0), l = mix(on, much, smoothstep(0.18, 0.7, d));
        return vec2(max(l.x, l.y), max(d.x, d.y)); }
      void main() { vec2 thin = grid(uStep, 1.1), bold = grid(uStep * 10.0, 1.7); float far = length(vAt) / (uStep * 260.0), dim = exp(-3.2 * far) * smoothstep(1.0, 0.8, far);
        vec3 colour = mix(uThin * 0.75, uBold, bold.x); float a = max(thin.x * 0.8, bold.x) * dim; if (a < 0.004) discard; gl_FragColor = vec4(colour, a);
        #include <colorspace_fragment>
      }` });
  const grid = new THREE.Mesh(new THREE.PlaneGeometry(2 * R, 2 * R), lines);
  grid.renderOrder = -2; grid.frustumCulled = false;
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(size * 5, size * 5), new THREE.ShadowMaterial({ opacity: 0.62, depthWrite: false }));
  shade.receiveShadow = true; shade.renderOrder = -1; shade.position.z = size * 0.0006;
  group.add(shade, grid);
  return { group, square };
}

/** Three axes as thin rods, drawn over what stands before them, as robotics tools draw them. */
function frameOf(long: number): THREE.Group {
  const g = new THREE.Group(), rod = new THREE.CylinderGeometry(long * 0.02, long * 0.02, long, 10).translate(0, long / 2, 0);
  AXES.forEach(([colour, towards], k) => { const m = new THREE.Mesh(k ? rod.clone() : rod, new THREE.MeshBasicMaterial({ color: colour, toneMapped: false, depthTest: false, transparent: true, opacity: 0.95 })); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...towards)); m.renderOrder = 2; m.userData.layer = 'axes'; g.add(m); });
  g.userData.layer = 'axes';
  return g;
}

/** The corners of a box: which part is chosen, without covering it. */
function cornersOf(box: THREE.Box3): number[] {
  const { min, max } = box, s = box.getSize(new THREE.Vector3()), longest = Math.max(s.x, s.y, s.z), out: number[] = [];
  for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) {
    const arm = (span: number, edge: number, from: number) => (edge === from ? 1 : -1) * Math.min(span * 0.5, longest * 0.16);
    out.push(x, y, z, x + arm(s.x, x, min.x), y, z, x, y, z, x, y + arm(s.y, y, min.y), z, x, y, z, x, y, z + arm(s.z, z, min.z));
  }
  return out;
}

export class UrdfView {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(36, 1, 0.005, 100);
  readonly controls: OrbitControls;
  robot: URDFRobot | null = null;
  /** mesh paths the last build could not resolve (shown to the visitor) */
  missing: string[] = [];
  /** mesh paths whose file is here, but holds no shape that can be read */
  broken: string[] = [];
  /** meshes that are longer than any robot's part, with that length in metres: drawn in millimetres, most likely */
  huge: { path: string; long: number }[] = [];
  /** nothing of the robot's own shape could be drawn; its collision shapes stand in for it */
  bare = false;
  /** one square of the floor, in metres */
  square = 0.1;
  /** what the page keeps free of the robot at the picture's edges, in pixels: words lie there */
  margin = { left: 26, right: 26, top: 72, bottom: 62 };
  private readonly rig = new THREE.Group();
  private readonly key = new THREE.DirectionalLight(0xffffff, 1.75);
  private ground: THREE.Group | null = null;
  private size = 0;
  private readonly mark = new LineSegments2(new LineSegmentsGeometry(), new LineMaterial({ color: LIVE_INK, linewidth: 2, depthTest: false, transparent: true }));
  private readonly point = new THREE.AxesHelper(0.05);
  private selected: string | null = null;
  /** the chosen part's meshes with the material they had */
  private lit: [THREE.Mesh, THREE.Material][] = [];
  private layers: Layers = { visual: true, collision: false, inertia: false, axes: true };
  private raf = 0;
  private ro: ResizeObserver;
  private down: { x: number; y: number } | null = null;
  /** the visitor turned or moved the view: a new size of the window keeps it */
  private touched = false;
  onPick: (link: string | null) => void = () => {};
  /** the browser took the graphics chip away (false) or gave it back (true) */
  onLive: (live: boolean) => void = () => {};
  private disposed = false;

  constructor(private host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    // the same finish as COCO on Home: Khronos' neutral tone map keeps a part's own colour, and white CAD parts
    // (TurtleBot4's shell) do not clip to flat white
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 0.74;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setClearColor(NIGHT);
    const el = this.renderer.domElement;
    host.appendChild(el);
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', 'The robot in 3D. Drag or use the arrow keys to turn it, plus and minus to zoom; press a part to choose it.');
    el.tabIndex = 0;
    this.camera.up.set(0, 0, 1);
    this.controls = new OrbitControls(this.camera, el);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.maxPolarAngle = Math.PI * 0.94;
    // one finger turns the robot sideways and still scrolls the page; two fingers zoom and tilt
    this.controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_ROTATE };
    el.style.touchAction = 'pan-y';
    this.controls.addEventListener('change', () => this.kick());
    el.addEventListener('wheel', () => { this.touched = true; }, { passive: true });
    this.light();
    this.key.position.set(-0.5, -1.15, 1.5);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    this.key.shadow.radius = 5;
    const rim = new THREE.DirectionalLight(0xe8f0f5, 1.2); rim.position.set(1.2, 1.3, 0.9);
    const front = new THREE.DirectionalLight(0xffffff, 0.9); front.position.set(-0.9, -1.3, 0.35);
    this.rig.add(this.key, this.key.target, rim, front);
    this.mark.visible = this.point.visible = false;
    this.mark.renderOrder = 3; this.mark.frustumCulled = false;
    (this.point.material as THREE.Material).depthTest = false;
    this.scene.add(this.rig, this.mark, this.point);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    el.addEventListener('pointerdown', (e) => { this.down = { x: e.clientX, y: e.clientY }; });
    el.addEventListener('pointerup', (e) => {
      if (!this.down || Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > 5) { this.down = null; this.touched = true; return; }   // turned, not pressed
      this.down = null;
      this.onPick(this.pick(e.clientX, e.clientY));
    });
    el.addEventListener('keydown', this.keys);
    el.addEventListener('webglcontextlost', this.lost);
    el.addEventListener('webglcontextrestored', this.back);   // (after three.js's own listener)
  }

  /** What shiny and dark parts reflect: a bright room, the right way up (z). It is made on the graphics chip. */
  private light() {
    const room = new RoomEnvironment(), pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(room, 0.04).texture;
    this.scene.environmentIntensity = 0.72;
    this.scene.environmentRotation.set(Math.PI / 2, 0, 0);
    pmrem.dispose(); room.dispose();
  }
  private lost = () => this.onLive(false);
  private back = () => {
    if (this.disposed) return;
    const was = this.scene.environment;
    this.renderer.setClearColor(NIGHT);   // three.js forgets it with the old context
    this.light();
    this.scene.traverse((o) => { for (const m of [(o as THREE.Mesh).material].flat() as THREE.MeshStandardMaterial[]) if (m?.envMap && m.envMap === was) m.envMap = this.scene.environment; });
    this.kick();
    this.onLive(true);
  };

  private keys = (e: KeyboardEvent) => {
    const turn: Record<string, [number, number, number]> = { ArrowLeft: [-0.14, 0, 1], ArrowRight: [0.14, 0, 1], ArrowUp: [0, -0.1, 1], ArrowDown: [0, 0.1, 1], '+': [0, 0, 0.88], '=': [0, 0, 0.88], '-': [0, 0, 1.14] };
    const by = turn[e.key];
    if (!by || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    this.touched = true;
    const o = this.camera.position.clone().sub(this.controls.target), s = new THREE.Spherical().setFromCartesianCoords(o.x, o.z, -o.y);
    s.theta += by[0]; s.phi = Math.min(this.controls.maxPolarAngle, Math.max(0.05, s.phi + by[1])); s.radius *= by[2];
    o.setFromSpherical(s);
    this.camera.position.copy(this.controls.target).add(new THREE.Vector3(o.x, -o.z, o.y));
    this.kick();
  };

  private resize() {
    const w = Math.max(1, this.host.clientWidth), h = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    if (this.robot && !this.touched) this.frame(); else this.draw();
  }

  /** Draw a frame soon, and go on as long as the view is still coming to rest. */
  private kick() { if (!this.raf && !this.disposed) this.raf = requestAnimationFrame(this.step); }
  private step = () => { this.raf = 0; if (this.controls.update()) this.kick(); this.draw(); };
  private draw() {
    if (this.disposed) return;
    // the light comes from the viewer's side, whichever way the robot is turned
    const o = this.camera.position, t = this.controls.target;
    this.rig.rotation.z = Math.atan2(o.y - t.y, o.x - t.x) + Math.PI / 2;
    this.renderer.render(this.scene, this.camera);
  }

  /** Build the robot from validated text. Joint values carry over by name. Synchronous: every mesh is already in memory. */
  build(text: string, model: Robot, src: MeshSource): void { this.keepInSight(() => this.make(text, model, src)); this.kick(); }
  private make(text: string, model: Robot, src: MeshSource) {
    const keep = new Map<string, number>();
    if (this.robot) for (const [n, j] of Object.entries(this.robot.joints)) keep.set(n, Number(j.angle) || 0);
    this.clear();
    const manager = sealedManager();
    const loader = new URDFLoader(manager), paint = new Paint();
    loader.parseCollision = true;
    loader.packages = (pkg: string) => `package://${pkg}`;
    this.missing = []; this.broken = []; this.huge = [];
    loader.loadMeshCb = (path: string, _m: THREE.LoadingManager, material: THREE.Material, done: (o: THREE.Object3D, err?: Error) => void) => {
      const obj = this.mesh(path, paint.of(material), src, manager);
      if (!obj) this.missing.push(path); else if (!holdsMesh(obj)) this.broken.push(path);   // drawn as nothing; listed for the visitor
      done(obj && holdsMesh(obj) ? obj : new THREE.Group());
    };
    const robot = loader.parse(forDrawing(text, model));
    // boxes, cylinders and balls still have the loader's own material
    robot.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && (m.material as THREE.Material).type === 'MeshPhongMaterial') m.material = paint.of(m.material as THREE.Material); });
    robot.traverse((o) => {
      const c = o as THREE.Object3D & { isURDFCollider?: boolean; isURDFVisual?: boolean };
      if (c.isURDFVisual) c.traverse((m) => { m.castShadow = m.receiveShadow = true; });
      if (c.isURDFCollider) c.traverse((m) => { if ((m as THREE.Mesh).isMesh) (m as THREE.Mesh).material = new THREE.MeshBasicMaterial({ color: LAYER_COLOUR.collision, transparent: true, opacity: 0.4, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); });
    });
    // limits the wrong way round are swapped, as Gazebo does (the loader would hold the joint at its lower one)
    for (const j of Object.values(robot.joints)) if (j.limit && Number(j.limit.lower) > Number(j.limit.upper)) [j.limit.lower, j.limit.upper] = [j.limit.upper, j.limit.lower];
    // a joint that follows another goes where that one takes it, as in ROS: its own limits do not hold it back
    for (const j of Object.values(robot.joints)) for (const m of j.mimicJoints ?? []) (m as unknown as { ignoreLimits: boolean }).ignoreLimits = true;
    // (a floating or a planar joint has no single value: it stays where the file puts it, as ROS's robot_state_publisher has it)
    for (const j of model.joints) if (!j.mimic && robot.joints[j.name] && j.type !== 'floating' && j.type !== 'planar') robot.joints[j.name].setJointValue(keep.get(j.name) ?? restOf(j));
    // a joint that follows another stands where that one puts it, from the start
    for (const j of Object.values(robot.joints)) for (const m of j.mimicJoints ?? []) (m as unknown as { updateFromMimickedJoint(v: number): void }).updateFromMimickedJoint(Number(j.angle) || 0);
    // black and dark grey show their shape only by what they reflect: on this dark floor they get more of the room
    robot.traverse((o) => {
      const mat = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (!mat?.isMeshStandardMaterial || 0.2126 * mat.color.r + 0.7152 * mat.color.g + 0.0722 * mat.color.b > 0.07) return;
      mat.envMap = this.scene.environment;
      mat.envMapIntensity = mat.color.r > 0.02 ? 1.2 : mat.roughness > 0.71 ? 2 : 2.6;
      mat.roughness = Math.min(mat.roughness, 0.72);
    });
    this.robot = robot;
    this.scene.add(robot);
    robot.updateMatrixWorld(true);
    for (const l of model.links) robot.links[l.name]?.children.filter((c) => (c as THREE.Object3D & { isURDFVisual?: boolean }).isURDFVisual).forEach((c, i) => {
      const g = l.visuals.filter((v) => !v.lost)[i]?.geometry, long = g?.kind === 'mesh' && holdsMesh(c) ? Math.max(...new THREE.Box3().setFromObject(c).getSize(new THREE.Vector3()).toArray()) : 0;
      if (g?.kind === 'mesh' && long > 20 && !this.huge.some((x) => x.path === g.filename)) this.huge.push({ path: g.filename, long });
    });
    this.buildOverlay(model);
    this.bare = !model.links.some((l) => l.visuals.length && robot.links[l.name]?.children.some((c) => (c as THREE.Object3D & { isURDFVisual?: boolean }).isURDFVisual && holdsMesh(c)));
    this.apply();
    robot.updateMatrixWorld(true);
    this.stand();
    this.highlight();
  }

  /** The floor and the light's reach, for a robot of this size; the floor lies under its lowest point. */
  private stand() {
    const box = this.bounds();
    if (!box) return;
    const size = Math.max(0.15, box.getSize(new THREE.Vector3()).length()), low = Math.min(0, box.min.z);
    if (!this.ground || Math.abs(size / this.size - 1) > 0.3) {
      if (this.ground) this.free(this.ground);
      const { group, square } = floorFor(size);
      this.ground = group; this.square = square; this.size = size;
      this.scene.add(group);
      this.rig.scale.setScalar(size * 1.4);
      const reach = size * 0.75, cam = this.key.shadow.camera;
      Object.assign(cam, { left: -reach, right: reach, top: reach, bottom: -reach, near: size * 0.4, far: size * 5 });
      cam.updateProjectionMatrix();
      this.key.shadow.bias = -0.0004; this.key.shadow.normalBias = size * 0.004;
      this.controls.minDistance = size * 0.35; this.controls.maxDistance = size * 9;
    }
    const mid = box.getCenter(new THREE.Vector3());
    this.ground.position.set(mid.x, mid.y, low);
    // the squares stay on whole steps of the robot's own frame
    this.ground.children[1].position.set(-(mid.x % this.square), -(mid.y % this.square), 0);
    this.rig.position.set(mid.x, mid.y, low);
  }

  /** What is drawn of the robot now, without the boxes and arrows over it. */
  private bounds(): THREE.Box3 | null {
    if (!this.robot) return null;
    const box = new THREE.Box3();
    this.robot.updateMatrixWorld(true);
    this.robot.traverseVisible((o) => { if ((o as THREE.Mesh).isMesh && !o.userData.layer) box.expandByObject(o); });
    return box.isEmpty() ? null : box;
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
      const mat = cocoFinish(f, this.scene.environment), own = material as THREE.MeshStandardMaterial;
      mat.color.copy(own.color); mat.transparent = own.transparent; mat.opacity = own.opacity;   // the file's colour, which the visitor may have changed
      const mesh = new THREE.Mesh(f.geometry, mat);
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
        return d?.scene ? standardize(d.scene) : new THREE.Group();
      }
    } catch { return new THREE.Group(); }   // it is here, and cannot be read
    return null;
  }

  /** Inertia boxes (a uniform box with the same principal moments, along the body's own axes) and the frame axes, from the checked model. */
  private buildOverlay(model: Robot) {
    if (!this.robot) return;
    for (const l of model.links) {
      const link = this.robot.links[l.name];
      if (!link) continue;
      if (l.inertial && l.inertial.mass > 0) {
        const { moments: [a, b, c], axes } = principalAxes(l.inertial.inertia), m = l.inertial.mass;
        const d = [b + c - a, a + c - b, a + b - c].map((v) => Math.sqrt(Math.max(0, (6 * v) / m)));
        const box = new THREE.Mesh(new THREE.BoxGeometry(Math.max(d[0], 1e-3), Math.max(d[1], 1e-3), Math.max(d[2], 1e-3)), new THREE.MeshBasicMaterial({ color: LAYER_COLOUR.inertia, wireframe: true, toneMapped: false }));
        box.matrixAutoUpdate = false;
        const own = new THREE.Matrix4().makeBasis(...(axes.map((v) => new THREE.Vector3(...v)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3]));
        box.matrix.copy(originMatrix(l.inertial.origin.xyz, l.inertial.origin.rpy, [1, 1, 1])).multiply(own);
        box.userData.layer = 'inertia';
        link.add(box);
      }
    }
    // the frame of each part that moves, where its joint holds it, and of the part they all hang from: red ahead, green left, blue up, as the file turns them
    const big = this.bounds()?.getSize(new THREE.Vector3()).length() ?? 0.5, moving = model.joints.filter((j) => j.type !== 'fixed'), body = model.links.find((l) => l.name === 'base_link')?.name ?? model.root ?? '';
    for (const [name, long] of [[body, big * 0.27], ...moving.map((j) => [j.child, big * (j.type === 'prismatic' ? 0.05 : moving.length > 12 ? 0.07 : 0.12)] as const)] as const) {
      const link = this.robot.links[name];
      if (link) link.add(frameOf(long));
    }
  }

  /** Collision shapes are drawn when they are asked for, and when a robot has nothing else to show. */
  private get touchable() { return this.layers.collision || this.bare; }
  setLayers(l: Layers) { this.layers = l; this.apply(); this.highlight(); this.kick(); }
  private apply() {
    if (!this.robot) return;
    this.robot.traverse((o) => {
      const c = o as THREE.Object3D & { isURDFVisual?: boolean; isURDFCollider?: boolean };
      if (c.isURDFVisual) c.visible = this.layers.visual;
      if (c.isURDFCollider) c.visible = this.touchable;
      if (o.userData.layer === 'inertia') o.visible = this.layers.inertia;
      if (o.userData.layer === 'axes') o.visible = this.layers.axes;
    });
  }

  setJoint(name: string, v: number) {
    const j = this.robot?.joints[name], stops = j && (j.jointType === 'revolute' || j.jointType === 'prismatic') ? j.limit : null, to = stops ? Math.min(Number(stops.upper), Math.max(Number(stops.lower), v)) : v;
    this.keepInSight(() => { j?.setJointValue(to); });   // held here, so that a joint which follows it stops too
    this.highlight(); this.kick();
  }
  jointValue(name: string): number { return Number(this.robot?.joints[name]?.angle ?? 0); }

  select(link: string | null) { this.selected = link; this.highlight(); this.kick(); }
  /** The chosen part in a lighter colour; the corners of one that shows only its collision shape; for a part without a shape, its point with the three axes. */
  private highlight() {
    const link = this.selected && this.robot?.links[this.selected];
    this.mark.visible = this.point.visible = false;
    for (const [m, was] of this.lit) { (m.material as THREE.Material).dispose(); m.material = was; }
    this.lit = [];
    if (!link) return;
    if (this.layers.visual) for (const c of link.children) if ((c as THREE.Object3D & { isURDFVisual?: boolean }).isURDFVisual) c.traverse((o) => {
      const m = o as THREE.Mesh, was = m.material as THREE.MeshStandardMaterial | undefined;
      if (!m.isMesh || !was?.isMeshStandardMaterial) return;
      const mat = was.clone();   // other parts share the colour
      mat.emissive.setHex(CHOSEN); mat.emissiveIntensity = 1;
      m.material = mat; this.lit.push([m, was]);
    });
    const box = new THREE.Box3();
    this.robot!.updateMatrixWorld(true);
    for (const c of link.children) {
      const k = c as THREE.Object3D & { isURDFVisual?: boolean; isURDFCollider?: boolean };
      if (k.isURDFVisual || (k.isURDFCollider && this.touchable)) box.expandByObject(k, true);
    }
    if (box.isEmpty()) {
      this.point.visible = true;
      this.point.scale.setScalar(Math.max(0.6, this.size * 1.6));
      link.matrixWorld.decompose(this.point.position, this.point.quaternion, new THREE.Vector3());
      return;
    }
    if (this.lit.length) return;
    this.mark.geometry.dispose();
    this.mark.geometry = new LineSegmentsGeometry().setPositions(cornersOf(box.expandByScalar(this.size * 0.008)));
    this.mark.visible = true;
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

  /** Some of the robot's own points, where it stands now: a box around it would leave the corners empty. */
  private points(): THREE.Vector3[] {
    const points: THREE.Vector3[] = [], meshes: THREE.Mesh[] = [];
    this.robot?.updateMatrixWorld(true);
    this.robot?.traverseVisible((o) => { if ((o as THREE.Mesh).isMesh && !o.userData.layer) meshes.push(o as THREE.Mesh); });
    const each = Math.max(60, 6000 / Math.max(1, meshes.length));
    for (const m of meshes) { const at = m.geometry.attributes.position, every = Math.max(1, Math.ceil(at.count / each)); for (let i = 0; i < at.count; i += every) points.push(new THREE.Vector3().fromBufferAttribute(at, i).applyMatrix4(m.matrixWorld)); }
    return points;
  }
  /** Where they come to lie in the picture: x and y from -1 to 1. */
  private reach(points: THREE.Vector3[]) {
    const p = new THREE.Vector3(), r = { x0: 9, x1: -9, y0: 9, y1: -9 };
    this.camera.updateMatrixWorld(true);
    for (const q of points) { p.copy(q).project(this.camera); r.x0 = Math.min(r.x0, p.x); r.x1 = Math.max(r.x1, p.x); r.y0 = Math.min(r.y0, p.y); r.y1 = Math.max(r.y1, p.y); }
    return r;
  }
  /** The part of the picture that no words lie on. */
  private room() {
    const w = this.renderer.domElement.clientWidth || 1, h = this.renderer.domElement.clientHeight || 1;
    return { left: -1 + 2 * this.margin.left / w, right: 1 - 2 * this.margin.right / w, top: 1 - 2 * this.margin.top / h, low: -1 + 2 * this.margin.bottom / h };
  }
  /** An arm that is raised, or a larger wheel, moves the view back a little, if the whole robot was in sight before. A
   *  view that the visitor chose only moves back; the first one is fitted again. */
  private keepInSight(change: () => void) {
    const { left, right, top, low } = this.room(), by = 0.015;
    const whole = (points: THREE.Vector3[]) => { const r = this.reach(points); return r.x0 > left - by && r.x1 < right + by && r.y0 > low - by && r.y1 < top + by; };
    const was = !!this.robot && whole(this.points());
    change();
    if (!was) return;
    const now = this.points(), o = this.camera.position, t = this.controls.target;
    if (!this.touched && !whole(now)) { this.frame(); return; }
    for (let i = 0; i < 90 && !whole(now); i++) { o.sub(t).multiplyScalar(1.01).add(t); }
  }

  /** The view is still the one that frame() chose. */
  get first() { return !this.touched; }
  /** Look at the whole robot, as large as the view allows. */
  frame() {
    const box = this.bounds();
    if (!box || !this.robot) return;
    this.touched = false;
    const points = this.points(), { left, right: edge, top, low } = this.room(), cam = this.camera;
    const c = box.getCenter(new THREE.Vector3()), p = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3();
    let d = box.getSize(p).length() * 2.4;
    for (let i = 0; i < 8; i++) {
      cam.position.copy(c).addScaledVector(FROM, d);
      cam.near = d / 50; cam.far = d * 60; cam.updateProjectionMatrix();
      cam.lookAt(c);
      const { x0, x1, y0, y1 } = this.reach(points);
      const k = Math.max((x1 - x0) / (edge - left), (y1 - y0) / (top - low));
      cam.matrixWorld.extractBasis(right, up, p);
      const half = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * d;
      c.addScaledVector(right, ((x0 + x1) / 2 - (left + edge) / 2 * k) * half * cam.aspect).addScaledVector(up, ((y0 + y1) / 2 - (top + low) / 2 * k) * half);
      d *= k;
    }
    this.controls.target.copy(c);
    cam.position.copy(c).addScaledVector(FROM, d);
    cam.near = d / 60; cam.far = d * 60; cam.updateProjectionMatrix();
    this.controls.update();
    this.draw();
  }

  private free(root: THREE.Object3D) {
    root.removeFromParent();
    root.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); for (const mat of [m.material].flat()) mat?.dispose?.(); });
  }
  /** Take the robot away: the file that is open now has a mistake, and this is not it. */
  empty() { this.clear(); this.bare = false; this.kick(); }
  private clear() {
    if (!this.robot) return;
    this.scene.remove(this.robot);
    this.robot.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      if (!m.userData.shared) m.geometry?.dispose();
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) mat?.dispose?.();
    });
    this.robot = null;
  }

  /** where every part stands, seen from the one they all hang from: x, y, z and a quaternion (for checks) */
  poses(): Record<string, number[]> {
    const out: Record<string, number[]> = {}, m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    if (!this.robot) return out;
    this.robot.updateMatrixWorld(true);
    const root = this.robot.matrixWorld.clone().invert();
    for (const [name, link] of Object.entries(this.robot.links)) { m.multiplyMatrices(root, link.matrixWorld).decompose(p, q, s); out[name] = [...p.toArray(), ...q.toArray()]; }
    return out;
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
  png(): string { this.draw(); return this.renderer.domElement.toDataURL('image/png'); }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    const el = this.renderer.domElement;
    el.removeEventListener('keydown', this.keys);
    el.removeEventListener('webglcontextlost', this.lost);
    el.removeEventListener('webglcontextrestored', this.back);
    this.clear();
    if (this.ground) this.free(this.ground);
    this.free(this.mark); this.free(this.point);
    this.scene.environment?.dispose();
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
