// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: COCO on the pale page, lit like a product photograph, from the robot's own model
 * (assets3d/coco.glb, converted from COCO's URDF). Home turns it by hand and pulls it apart.
 *
 * The canvas is transparent: the page's own grey is the backdrop, so the two always match. Nothing here is the
 * kinematic model: it draws a shape. Frames are drawn only when something changed.
 *
 * Two extras, both true to the URDF: the dimension lines (the model's own bounding box, in metres) and the exploded
 * view (each link moved away from its parent along its own offset).
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { newGltfLoader } from '../game/render/gltf_loader';
import type { Seen } from '../home/names';
import { trueColours } from './coco_colours';

/** The camera every picture of COCO on the page uses, so a still and the live view line up. */
export const VIEW = { fov: 22, pitch: 0.3, dist: 1.36, lookY: 0.105, need: 1.15 };

/** pick_place.py's verified poses (coco_lab/arm.py POSES): shoulder, elbow. */
export const POSES = { home: [0, 0], lift: [-0.3, 0.2], up: [-1.2, -0.5] } as const;
const SHOULDER = 'm_link1_Revolute-6', ELBOW = 'm_link2_Revolute-7';
/** the dark floor under COCO, among the links that seen() tells apart */
const SHADE = 254;

export interface StageOptions {
  yaw?: number; pitch?: number; dist?: number; lookY?: number;
  /** the canvas shape (width / height) below which the camera steps back, so COCO always fits across */
  need?: number;
  pose?: readonly [number, number];
  /** dimension lines, with their numbers in this element */
  dims?: HTMLElement | null;
  shadow?: number;
  /** where COCO stands in the canvas, as fractions of its size from the middle (right, down) */
  shift?: readonly [number, number];
}

interface Part { node: THREE.Object3D; home: THREE.Vector3; away: THREE.Vector3 }

export class CocoStage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  /** the turntable: COCO, its shadow and its dimension lines turn together */
  readonly table = new THREE.Group();
  private readonly o: Required<Omit<StageOptions, 'dims'>> & { dims: HTMLElement | null };
  private joints = new Map<string, { q: THREE.Object3D; axis: THREE.Vector3 }>();
  private parts: Part[] = [];
  /** every drawn mesh, and the link it belongs to */
  private meshes = new Map<THREE.Mesh, string>();
  private dims: { line: THREE.LineSegments; text: HTMLElement; at: THREE.Vector3; kind: 'length' | 'width' | 'height'; side: number }[] = [];
  private compiling: Promise<unknown> | null = null;
  /** nothing is drawn before COCO is there */
  private ready = false;
  private raf = 0;
  private spin = 0;
  private last = 0;
  private dead = false;
  /** COCO in this pose: the dimension lines measure it (m, in COCO's frame) */
  private box = new THREE.Box3();
  private exploded = 0;
  private wantExplode = 0;
  /** turned by a person at least once */
  turned = false;
  onFrame: () => void = () => {};
  /** the browser took the graphics chip away (false), as phones do between two apps, or gave it back and COCO is drawn again (true) */
  onLive: (live: boolean) => void = () => {};
  private shade: THREE.Mesh | null = null;

  constructor(readonly canvas: HTMLCanvasElement, options: StageOptions = {}) {
    this.o = { yaw: -0.62, pitch: VIEW.pitch, dist: VIEW.dist, lookY: VIEW.lookY, need: VIEW.need, pose: POSES.home, shadow: 0.34, shift: [0, 0], dims: null, ...options };
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    canvas.addEventListener('webglcontextlost', this.lost);
    canvas.addEventListener('webglcontextrestored', this.back);   // (after three.js's own listener)
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(0x000000, 0);
    // Khronos' neutral tone map keeps a product's own colours (ACES turned the orange amber)
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.camera = new THREE.PerspectiveCamera(VIEW.fov, 1, 0.05, 10);
    const key = new THREE.DirectionalLight(0xffffff, 1.75);
    key.position.set(-0.5, 1.5, 1.15);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.radius = 5;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.002;
    Object.assign(key.shadow.camera, { left: -0.45, right: 0.45, top: 0.45, bottom: -0.45, near: 0.5, far: 3 });
    const rim = new THREE.DirectionalLight(0xe8f0f5, 1.5);
    rim.position.set(1.2, 0.9, -1.3);
    // a low light from the front left opens up the tyres' tread and the space under the arm
    const front = new THREE.DirectionalLight(0xffffff, 0.9);
    front.position.set(-0.9, 0.35, 1.3);
    this.scene.add(key, rim, front, this.table);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(3, 3).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ color: 0x14191d, opacity: this.o.shadow * 0.55 }));
    floor.receiveShadow = true;
    floor.position.y = -0.0006;
    this.scene.add(floor);
    this.table.rotation.y = this.o.yaw;
    this.resize();
  }

  /** In steps, so that the page answers in between: in one go they held an (emulated) phone for 0.45 s. */
  async load(url: string): Promise<void> {
    const file = newGltfLoader().then((l) => l.loadAsync(url));
    file.catch(() => {});   // (thrown below)
    await rest();
    if (this.dead) return;
    const room = new RoomEnvironment();
    await this.compile(room, new THREE.WebGLRenderTarget(1, 1));
    if (this.dead) return;
    this.studio(room);
    const g = (await file).scene;
    await rest();
    if (this.dead) return;
    trueColours(g);
    g.traverse((n) => {
      const m = n as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = m.receiveShadow = true;
        // one finish per part: matt rubber tyres, everything else satin (parts share a material in the file, so each gets its own)
        const mat = m.material = (m.material as THREE.MeshStandardMaterial).clone();
        const tyre = /^visual.*wheel/.test(m.name);
        mat.roughness = tyre ? 0.72 : 0.5;
        // black shows its shape only by what it reflects: more of the studio's light panels for the tyres, the LiDAR and the fingers
        if (mat.name === 'coco_black') { mat.envMap = this.scene.environment; mat.envMapIntensity = tyre ? 1.5 : 2.2; }
      }
      const u = n.userData as { joint?: string; axis?: number[] };
      if (u.joint && u.axis) this.joints.set(u.joint, { q: n, axis: new THREE.Vector3(...u.axis).normalize() });
    });
    this.collectParts(g);
    this.table.add(g);
    this.setPose(this.o.pose);
    this.table.remove(g);
    g.updateMatrixWorld(true);
    this.box.setFromObject(g, true);
    this.table.add(g);
    this.table.add(this.shade = contactShadow(this.renderer, g, this.o.shadow));
    // the dark floor under the chassis, which only seen() draws: a name cannot be read there
    const dark = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.29).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(SHADE / 255, 0, 0), toneMapped: false }));
    dark.layers.set(1);
    this.table.add(dark);
    if (this.o.dims) this.addDims(this.o.dims);
    await this.compile(this.scene);
    this.ready = true;
    this.draw();
  }

  /** The studio's light: a room, seen from its middle. It is made on the graphics chip. */
  private studio(room = new RoomEnvironment()) {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(room, 0.04).texture;
    this.scene.environmentIntensity = 0.72;
    pmrem.dispose(); room.dispose();
  }
  private lost = () => { if (this.ready) this.onLive(false); };
  /** three.js sends shapes and pictures again by itself; the light and the soft shadow were made on the chip, so they are made again. */
  private back = () => {
    const was = this.scene.environment, body = this.shade && this.table.children.find((o) => o.type !== 'Mesh' && o.type !== 'LineSegments');
    if (this.dead || !this.ready || !body) return;
    this.studio();
    this.table.remove(this.shade!);
    this.table.add(this.shade = contactShadow(this.renderer, body, this.o.shadow));
    this.scene.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m?.envMap && m.envMap === was) m.envMap = this.scene.environment; });
    this.draw();
    this.onLive(true);
  };

  /** The graphics driver compiles what `scene` is drawn with, beside the page; drawn at once, the page would wait for it. `into`: the kind of picture it is drawn into. */
  private async compile(scene: THREE.Scene, into: THREE.WebGLRenderTarget | null = null) {
    this.renderer.setRenderTarget(into);
    this.compiling = this.renderer.compileAsync(scene, this.camera);
    this.renderer.setRenderTarget(null);
    into?.dispose();
    await this.compiling;
    this.compiling = null;
  }

  setPose([shoulder, elbow]: readonly [number, number]) {
    for (const [name, v] of [[SHOULDER, shoulder], [ELBOW, elbow]] as const) {
      const j = this.joints.get(name);
      if (j) j.q.quaternion.setFromAxisAngle(j.axis, v);
    }
    this.draw();
  }

  // -- the exploded view ------------------------------------------------------------------------------------------
  private collectParts(root: THREE.Object3D) {
    const away: Record<string, [number, number, number]> = {
      wheel1: [0.05, 0, 0.14], wheel2: [-0.05, 0, 0.14], wheel3: [0.05, 0, -0.14], wheel4: [-0.05, 0, -0.14],
      m_link1: [0, 0.07, 0], m_link2: [0.03, 0.06, 0], m_link3: [0.06, 0.02, 0], grip1: [0.06, 0, 0.035], grip2: [0.06, 0, -0.035],
      lidar_link: [-0.1, 0.05, -0.05], camera_link: [0.12, 0.02, 0],
    };
    root.traverse((n) => {
      const name = (n.userData as { name?: string }).name ?? '';
      const link = /^link:(.+)$/.exec(name)?.[1];
      if (link && away[link]) this.parts.push({ node: n, home: n.position.clone(), away: new THREE.Vector3(...away[link]) });
      const of = /^visual:(.+?)(?:#?\d+)?$/.exec(name)?.[1];
      const mesh = n as THREE.Mesh, owner = (n.userData as { link?: string }).link ?? of;
      if (mesh.isMesh) this.meshes.set(mesh, owner ?? '');
    });
  }
  /** 0 = assembled, 1 = apart */
  setExplode(t: number) { this.wantExplode = Math.min(1, Math.max(0, t)); this.kick(); }
  /** the same without the movement (reduced motion, stills) */
  jumpExplode(t: number) { this.exploded = this.wantExplode = Math.min(1, Math.max(0, t)); this.draw(); }
  get apart() { return this.exploded; }
  /**
   * Which link is seen in each square (about `cell` CSS pixels) of the picture: 0 none, 1.. the links asked for, 255
   * any other, 254 the dark floor under COCO. Drawn once in flat colours into a small image, so it is exactly what a person sees.
   */
  seen(links: readonly string[], cell = 4): Seen {
    const w = Math.max(1, this.canvas.clientWidth), h = Math.max(1, this.canvas.clientHeight), cols = Math.ceil(w / cell), rows = Math.ceil(h / cell);
    const target = new THREE.WebGLRenderTarget(cols, rows), rgba = new Uint8Array(cols * rows * 4), id = new Uint8Array(cols * rows);
    const flat = new Map<number, THREE.MeshBasicMaterial>(), was = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
    for (const [mesh, link] of this.meshes) {
      const n = links.indexOf(link) + 1 || 255;
      if (!flat.has(n)) flat.set(n, new THREE.MeshBasicMaterial({ color: new THREE.Color(n / 255, 0, 0), toneMapped: false, side: THREE.DoubleSide }));
      was.set(mesh, mesh.material);
      mesh.material = flat.get(n)!;
      mesh.layers.enable(1);
    }
    this.camera.layers.set(1);
    this.renderer.setRenderTarget(target);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    this.renderer.readRenderTargetPixels(target, 0, 0, cols, rows, rgba);
    this.renderer.setRenderTarget(null);
    this.camera.layers.set(0);
    for (const [mesh, m] of was) mesh.material = m;
    flat.forEach((m) => m.dispose());
    target.dispose();
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) id[r * cols + c] = rgba[((rows - 1 - r) * cols + c) * 4];   // drawn bottom row first
    return { cols, rows, w, h, id };
  }
  private applyExplode() {
    const q = new THREE.Quaternion(), v = new THREE.Vector3();
    for (const p of this.parts) {
      // the offset is written in COCO's frame: turn it into the part's own parent frame
      p.node.parent!.getWorldQuaternion(q).invert();
      v.copy(p.away).applyQuaternion(this.table.getWorldQuaternion(new THREE.Quaternion())).applyQuaternion(q);
      p.node.position.copy(p.home).addScaledVector(v, this.exploded);
    }
  }

  // -- the dimension lines ----------------------------------------------------------------------------------------
  private addDims(host: HTMLElement) {
    const ink = new THREE.LineBasicMaterial({ color: new THREE.Color().setHex(0x4a555d, THREE.SRGBColorSpace), toneMapped: false });
    const { min, max } = this.box, size = this.box.getSize(new THREE.Vector3());
    const x0 = min.x, x1 = max.x, z = max.z, h = max.y, gap = 0.012, off = 0.052, t = 0.007, y = 0.0008;
    const make = (kind: 'length' | 'width' | 'height', side: number, pts: number[], at: THREE.Vector3, words: string) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      const line = new THREE.LineSegments(g, ink);
      const text = document.createElement('span');
      text.textContent = words;
      host.append(text);
      this.table.add(line);
      this.dims.push({ line, text, at, kind, side });
    };
    for (const s of [1, -1]) {
      const zl = s * (z + off), ze = s * (z + gap);
      make('length', s, [x0, y, zl, x1, y, zl, x0, y, ze, x0, y, zl + s * t, x1, y, ze, x1, y, zl + s * t, x0 - t, y, zl - t, x0 + t, y, zl + t, x1 - t, y, zl - t, x1 + t, y, zl + t],
        new THREE.Vector3((x0 + x1) / 2, y, zl), `${size.x.toFixed(2)} m`);
      const xe = s > 0 ? x1 : x0, xl = xe + s * off, xg = xe + s * gap;
      make('width', s, [xl, y, -z, xl, y, z, xg, y, -z, xl + s * t, y, -z, xg, y, z, xl + s * t, y, z, xl - t, y, -z - t, xl + t, y, -z + t, xl - t, y, z - t, xl + t, y, z + t],
        new THREE.Vector3(xl, y, 0), `${size.z.toFixed(2)} m`);
    }
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const x = sx > 0 ? x1 + off : x0 - off, zz = sz * (z + off);
      make('height', sx * 2 + sz, [x, 0, zz, x, h, zz, x - t, 0, zz, x + t, 0, zz, x - t, h, zz, x + t, h, zz], new THREE.Vector3(x, h / 2, zz), `${size.y.toFixed(2)} m`);
    }
  }
  private placeDims() {
    if (!this.dims.length) return;
    const w = this.canvas.clientWidth, hh = this.canvas.clientHeight;
    const cam = this.table.worldToLocal(this.camera.position.clone());
    const p = new THREE.Vector3();
    // the height sits at whichever corner is furthest to the left on screen
    let left: (typeof this.dims)[number] | null = null, lx = Infinity;
    for (const d of this.dims) if (d.kind === 'height') { const x = this.table.localToWorld(p.copy(d.at)).project(this.camera).x; if (x < lx) { lx = x; left = d; } }
    for (const d of this.dims) {
      const on = this.exploded < 0.02 && (d.kind === 'height' ? d === left : d.kind === 'length' ? Math.sign(cam.z) === d.side : Math.sign(cam.x) === d.side);
      d.line.visible = on;
      d.text.style.visibility = on ? 'visible' : 'hidden';
      if (!on) continue;
      this.table.localToWorld(p.copy(d.at)).project(this.camera);
      d.text.style.transform = `translate(-50%, -50%) translate(${((p.x + 1) / 2 * w).toFixed(1)}px, ${((1 - p.y) / 2 * hh).toFixed(1)}px)`;
    }
  }

  // -- turning ----------------------------------------------------------------------------------------------------
  get yaw() { return this.table.rotation.y; }
  turn(by: number) { this.table.rotation.y += by; this.turned = true; this.kick(); }
  /** let go: keep turning a little (rad/s) */
  fling(speed: number) { this.spin = Math.max(-6, Math.min(6, speed)); this.last = 0; this.kick(); }
  hold() { this.spin = 0; }

  // -- drawing ----------------------------------------------------------------------------------------------------
  resize() {
    const w = Math.max(1, this.canvas.clientWidth), h = Math.max(1, this.canvas.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    const fit = Math.max(1, this.o.need / this.camera.aspect);
    const d = this.o.dist * fit, p = this.o.pitch;
    this.camera.position.set(0.01, this.o.lookY + d * Math.sin(p), d * Math.cos(p));
    this.camera.lookAt(0.01, this.o.lookY, 0);
    const [sx, sy] = this.o.shift;
    if (sx || sy) this.camera.setViewOffset(w, h, -sx * w, -sy * h, w, h); else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    this.draw();
  }
  /** Move COCO in the canvas, or bring it nearer (a layout change). */
  frame(o: Pick<StageOptions, 'shift' | 'dist' | 'pitch' | 'lookY' | 'need'>) { Object.assign(this.o, o); this.resize(); }
  private kick() { if (!this.raf && !this.dead) this.raf = requestAnimationFrame(this.step); }
  private step = (now: number) => {
    this.raf = 0;
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 1 / 60;
    this.last = now;
    let more = false;
    if (Math.abs(this.spin) > 0.02) { this.table.rotation.y += this.spin * dt; this.spin *= Math.exp(-3.2 * dt); more = true; } else this.spin = 0;
    const gap = this.wantExplode - this.exploded;
    if (Math.abs(gap) > 0.001) { this.exploded += gap * (1 - Math.exp(-9 * dt)); more = true; } else this.exploded = this.wantExplode;
    this.draw();
    if (more) this.kick(); else this.last = 0;
  };
  draw() {
    if (this.dead || !this.ready) return;
    if (this.parts.length) this.applyExplode();
    this.scene.updateMatrixWorld(true);
    this.camera.updateMatrixWorld(true);
    this.placeDims();
    this.renderer.render(this.scene, this.camera);
    this.onFrame();
  }
  /** Where a point of COCO's frame (ROS axes, m) is on the canvas, in CSS pixels. */
  at(x: number, y: number, z: number): [number, number] {
    const p = this.table.localToWorld(new THREE.Vector3(x, z, -y)).project(this.camera);
    return [(p.x + 1) / 2 * this.canvas.clientWidth, (1 - p.y) / 2 * this.canvas.clientHeight];
  }
  dispose() {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    this.canvas.removeEventListener('webglcontextlost', this.lost);
    this.canvas.removeEventListener('webglcontextrestored', this.back);
    for (const d of this.dims) d.text.remove();
    const free = () => {
      this.scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); for (const k of [m.material].flat()) k?.dispose?.(); });
      this.scene.environment?.dispose();
      this.renderer.dispose();
    };
    if (this.compiling) void this.compiling.then(free); else free();   // (three.js goes on asking the materials whether their shaders are ready)
  }
}

/** Lets the page answer whatever came in meanwhile. */
const rest = () => new Promise<void>((go) => setTimeout(go));

/**
 * A soft contact shadow: COCO's shape seen from below, blurred, on a plane just above the floor. It is drawn once and
 * turns with COCO (an ambient shadow has no direction).
 */
function contactShadow(renderer: THREE.WebGLRenderer, subject: THREE.Object3D, strength: number): THREE.Mesh {
  const size = 0.62, px = 512, reach = 0.16;
  const cam = new THREE.OrthographicCamera(-size / 2, size / 2, size / 2, -size / 2, 0, reach);
  cam.position.y = -0.0002;
  cam.rotation.x = Math.PI / 2;
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.BasicDepthPacking });
  depth.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );', 'gl_FragColor = vec4( vec3( 0.0 ), pow( 1.0 - fragCoordZ, 1.6 ) );');
  };
  depth.side = THREE.DoubleSide;
  const scene = new THREE.Scene();
  const parent = subject.parent;
  scene.add(subject);
  scene.overrideMaterial = depth;
  const a = new THREE.WebGLRenderTarget(px, px), b = new THREE.WebGLRenderTarget(px, px);
  const was = { target: renderer.getRenderTarget(), alpha: renderer.getClearAlpha(), tone: renderer.toneMapping, shadow: renderer.shadowMap.enabled };
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = false;
  renderer.setClearAlpha(0);
  renderer.setRenderTarget(a);
  renderer.clear();
  renderer.render(scene, cam);
  const blur = new THREE.ShaderMaterial({
    uniforms: { t: { value: null }, d: { value: new THREE.Vector2() } },
    vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D t; uniform vec2 d; varying vec2 u;
      void main(){ vec4 s = vec4(0.0); float n = 0.0;
        for (int i = -12; i <= 12; i++) { float w = exp(-float(i * i) / 60.0); s += texture2D(t, u + d * float(i)) * w; n += w; }
        gl_FragColor = s / n; }`,
    depthTest: false, depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blur);
  quad.frustumCulled = false;
  const flat = new THREE.Scene();
  flat.add(quad);
  for (const k of [2.6, 1.4, 0.8]) {
    for (const [from, to, dir] of [[a, b, [k / px, 0]], [b, a, [0, k / px]]] as const) {
      blur.uniforms.t.value = from.texture;
      (blur.uniforms.d.value as THREE.Vector2).set(dir[0], dir[1]);
      renderer.setRenderTarget(to);
      renderer.clear();
      renderer.render(flat, cam);
    }
  }
  renderer.setRenderTarget(was.target);
  renderer.setClearAlpha(was.alpha);
  renderer.toneMapping = was.tone;
  renderer.shadowMap.enabled = was.shadow;
  parent?.add(subject);
  b.dispose(); blur.dispose(); quad.geometry.dispose(); depth.dispose();
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: a.texture, transparent: true, opacity: strength * 2.1, depthWrite: false, color: 0x14191d, toneMapped: false }));
  plane.scale.z = -1;
  plane.material.side = THREE.DoubleSide;
  plane.renderOrder = -1;
  plane.position.y = 0.0002;
  return plane;
}
