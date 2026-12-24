// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V3 (Part B, Gautham 2026-12-01): the fleet in the 3D SIM view, as RViz would draw a multi-robot graph.
 *
 * One scene on the page's dark surface, with the same map as the views from above and a 1 m grid. Per robot, in its own
 * colour: COCO's model, its footprint (the 0.22 m circle the planner keeps clear), its plan (the roadmap route still ahead)
 * and its namespaced TF frames, each with RViz's axes and name: `robot_<n>/odom` (where that robot started: its odometry's
 * origin, as in the model), `robot_<n>/base_link` and `robot_<n>/laser` (the LiDAR mount), under one `map`. Drawing only:
 * the poses come from coco_lab (MODEL); nothing here moves a robot.
 *
 * The robot meshes share one loaded model; every robot is a handful of draw calls, so four stay cheap.
 */
import * as THREE from 'three';
import { trueColours } from '../design/coco_colours';
import { newGltfLoader } from '../game/render/gltf_loader';
import { pickTier } from '../game/tier';
import { axesMesh, label, ribbon } from '../game/render/simview';
import type { FleetMap } from './fleet_model';
import { ROBOT_COLOURS } from './fleet_model';

const BASE = import.meta.env.BASE_URL;
export interface FleetRobotPose { name: string; x: number; y: number; theta: number; route?: [number, number][]; free?: boolean }

interface Drawn {
  root: THREE.Group; body: THREE.Group | null; footprint: THREE.LineLoop; plan: THREE.Mesh;
  base: THREE.Mesh; laser: THREE.Mesh; odom: THREE.Group; odomLabel: THREE.Sprite; baseLabel: THREE.Sprite;
  from?: { x: number; y: number; theta: number }; to?: { x: number; y: number; theta: number };
}

export class FleetSim3D {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(45, 1, 0.1, 400);
  private readonly drawn = new Map<string, Drawn>();
  private model: THREE.Group | null = null;
  private centre = new THREE.Vector3();
  private yaw = -Math.PI / 2; private pitch = 0.95; private dist = 26;
  private frames = 0; private since = performance.now();
  /** measured frames per second over the last second (read by the fps check) */
  fps = 0;
  /** the quality tier the page picked (the default unless the visitor set one) */
  readonly tier: ReturnType<typeof pickTier>;
  private raf = 0;
  private drag: { x: number; y: number } | null = null;
  /** While somebody drives, the wheel zooms. Otherwise it scrolls the page, as everywhere else. */
  active = false;

  constructor(readonly canvas: HTMLCanvasElement, private readonly mount: [number, number] = [-0.09, 0.0]) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    // the tier Drive picks on this device; there is little to draw here, so all but the lowest get a sharp picture
    this.tier = pickTier();
    this.renderer.setPixelRatio(this.tier === 'low' ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.scene.background = new THREE.Color(0x12171b);
    this.camera.up.set(0, 0, 1);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x808890, 3));
    const sun = new THREE.DirectionalLight(0xffffff, 2.4); sun.position.set(10, -10, 20); this.scene.add(sun);
    const mapFrame = axesMesh(); mapFrame.scale.setScalar(1.0); this.scene.add(mapFrame);
    const mapLabel = label('map'); mapLabel.position.set(0.1, 0.1, 0.05); this.scene.add(mapLabel);
    canvas.addEventListener('pointerdown', this.down);
    window.addEventListener('pointermove', this.move);
    window.addEventListener('pointerup', this.up);
    canvas.addEventListener('wheel', this.wheel, { passive: false });
    this.size = new ResizeObserver(() => { this.stale = true; });
    this.size.observe(canvas);
    this.sight = new IntersectionObserver((es) => { this.seen = es[es.length - 1].isIntersecting; });
    this.sight.observe(canvas);
    const loop = () => { this.raf = requestAnimationFrame(loop); if (this.seen && (this.active || this.stale)) this.render(); };
    this.raf = requestAnimationFrame(loop);
  }

  /** V9: a picture is drawn when something has changed and somebody can see it. The planner needs the processor more. */
  private stale = true;
  private seen = true;
  private readonly size: ResizeObserver;
  private readonly sight: IntersectionObserver;

  /** The same map as in the views from above, lying flat, with a 1 m grid over it; the camera frames it. */
  setMap(picture: HTMLCanvasElement, m: FleetMap) {
    const w = m.width * m.resolution, h = m.height * m.resolution, side = Math.ceil(Math.max(w, h));
    const tex = new THREE.CanvasTexture(picture);
    tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter; tex.anisotropy = 8;
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    plane.position.set(m.origin[0] + w / 2, m.origin[1] + h / 2, 0);
    const grid = new THREE.GridHelper(side, side, 0x39444c, 0x2a343b);
    grid.rotation.x = Math.PI / 2;
    grid.position.set(m.origin[0] + side / 2, m.origin[1] + side / 2, 0.002);
    this.scene.add(plane, grid);
    this.centre.set(m.origin[0] + w / 2, m.origin[1] + h / 2, 0);
    this.dist = Math.max(w, h) * 0.85;
    this.stale = true;
  }

  async loadModel(url = `${BASE}assets3d/robot_low.glb`) {
    const g = await (await newGltfLoader()).loadAsync(url);
    trueColours(g.scene);
    const up = new THREE.Group(); up.rotation.x = Math.PI / 2; up.add(g.scene);
    this.model = up;
    for (const d of this.drawn.values()) if (!d.body) { d.body = up.clone(); d.root.add(d.body); }
    this.stale = true;
  }

  /** Keep the camera on one robot (the one you drive). Near enough to see COCO; "From above" shows them all. */
  follow(name: string) {
    this.on = name;
    if (!this.framed) { this.dist = Math.min(this.dist, 5); this.framed = true; }   // once; after that the visitor's own zoom stands
  }
  private on = '';
  private told = 0;
  private framed = false;

  /** This many robots from here on: a round with fewer takes the others off the floor, and their frames with them. */
  keep(n: number) {
    for (const [name, d] of this.drawn) {
      if (Number(name.split('_')[1]) <= n) continue;
      this.scene.remove(d.root, d.plan, d.odom);
      this.drawn.delete(name);
    }
  }

  /** Every robot's pose, plan and frames this frame. */
  update(robots: FleetRobotPose[], starts: Map<string, [number, number, number]>) {
    this.told = performance.now(); this.stale = true;
    robots.forEach((r, i) => {
      let d = this.drawn.get(r.name);
      const colour = new THREE.Color(ROBOT_COLOURS[i % ROBOT_COLOURS.length]);
      if (!d) {
        const root = new THREE.Group();
        const ring = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 48 }, (_, k) => new THREE.Vector3(0.22 * Math.cos(k / 48 * 2 * Math.PI), 0.22 * Math.sin(k / 48 * 2 * Math.PI), 0.02)));
        const footprint = new THREE.LineLoop(ring, new THREE.LineBasicMaterial({ color: colour, toneMapped: false }));
        root.add(footprint);
        const base = axesMesh(); base.scale.setScalar(0.3); root.add(base);
        const laser = axesMesh(); laser.scale.setScalar(0.18); laser.position.set(this.mount[0], this.mount[1], 0.2); root.add(laser);
        const baseLabel = label(`${r.name}/base_link`, `#${colour.getHexString()}`); baseLabel.position.set(0.25, 0.25, 0.5); root.add(baseLabel);
        const plan = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: colour, toneMapped: false, transparent: true, opacity: 0.75, depthWrite: false }));
        plan.renderOrder = 5;
        const odom = new THREE.Group();
        const oAx = axesMesh(); oAx.scale.setScalar(0.3); odom.add(oAx);
        const oLabel = label(`${r.name}/odom`, `#${colour.getHexString()}`); oLabel.position.set(0.15, -0.25, 0.05); odom.add(oLabel);
        const body = this.model ? this.model.clone() : null;
        if (body) root.add(body);
        this.scene.add(root, plan, odom);
        this.sized(baseLabel); this.sized(oLabel);
        d = { root, body, footprint, plan, base, laser, odom, odomLabel: oLabel, baseLabel };
        this.drawn.set(r.name, d);
      }
      const first = !d.to, turn = Math.atan2(Math.sin(r.theta - d.root.rotation.z), Math.cos(r.theta - d.root.rotation.z));
      d.from = first ? { x: r.x, y: r.y, theta: r.theta } : { x: d.root.position.x, y: d.root.position.y, theta: r.theta - turn };
      d.to = { x: r.x, y: r.y, theta: r.theta };
      if (first || !this.active) d.from = d.to;
      ribbon(d.plan, r.route ?? [], 0.08, 0.03);
      const s = starts.get(r.name);
      if (s) { d.odom.position.set(s[0], s[1], 0); d.odom.rotation.set(0, 0, s[2]); d.odomLabel.visible = Math.hypot(r.x - s[0], r.y - s[1]) > 1.2; }   // (at the start the two names lie on each other)
    });
  }

  private render() {
    this.stale = false;
    // the model moves in steps of 0.1 s: between two of them a robot is drawn on the line between them
    const part = Math.min(1, (performance.now() - this.told) / 100);
    for (const d of this.drawn.values()) {
      if (!d.from || !d.to) continue;
      d.root.position.set(d.from.x + part * (d.to.x - d.from.x), d.from.y + part * (d.to.y - d.from.y), 0);
      d.root.rotation.set(0, 0, d.from.theta + part * (d.to.theta - d.from.theta));
    }
    const on = this.drawn.get(this.on);
    if (on) this.centre.copy(on.root.position);
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1;
    const ratio = this.renderer.getPixelRatio();
    if (this.canvas.width !== Math.floor(w * ratio) || this.canvas.height !== Math.floor(h * ratio)) { this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
    // the names are a part of the picture's height: on a small picture they get a larger one, to stay readable
    const larger = Math.max(1, 420 / h);
    if (larger !== this.larger) { this.larger = larger; this.scene.traverse((o) => { if (o instanceof THREE.Sprite) this.sized(o); }); }
    const c = this.centre;
    this.camera.position.set(c.x + this.dist * Math.cos(this.pitch) * Math.cos(this.yaw), c.y + this.dist * Math.cos(this.pitch) * Math.sin(this.yaw), this.dist * Math.sin(this.pitch));
    this.camera.lookAt(c);
    this.renderer.render(this.scene, this.camera);
    this.frames++;
    const now = performance.now();
    if (now - this.since >= 1000) { this.fps = this.frames * 1000 / (now - this.since); this.frames = 0; this.since = now; }
  }

  private larger = 1;
  private sized(o: THREE.Sprite) { const own = (o.userData.own ??= o.scale.clone()) as THREE.Vector3; o.scale.copy(own).multiplyScalar(this.larger); }

  private down = (e: PointerEvent) => { this.drag = { x: e.clientX, y: e.clientY }; };
  private move = (e: PointerEvent) => {
    if (!this.drag) return;
    this.yaw -= (e.clientX - this.drag.x) * 0.008;
    this.pitch = Math.min(1.5, Math.max(0.25, this.pitch + (e.clientY - this.drag.y) * 0.006));
    this.drag = { x: e.clientX, y: e.clientY };
    this.stale = true;
  };
  private up = () => { this.drag = null; };
  private wheel = (e: WheelEvent) => { if (!this.active) return; e.preventDefault(); this.dist = Math.min(80, Math.max(3, this.dist * (1 + Math.sign(e.deltaY) * 0.1))); this.stale = true; };

  dispose() {
    cancelAnimationFrame(this.raf);
    this.size.disconnect(); this.sight.disconnect();
    this.canvas.removeEventListener('pointerdown', this.down);
    window.removeEventListener('pointermove', this.move);
    window.removeEventListener('pointerup', this.up);
    this.canvas.removeEventListener('wheel', this.wheel);
    this.renderer.dispose();
  }
}
