// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V3 (Part B, Gautham 2026-12-01): the fleet in the 3D SIM view, as RViz would draw a multi-robot graph.
 *
 * One scene in SIM's look (its grey background, the Map display from the same occupancy, the 1 m grid). Per robot,
 * in its own colour: COCO's model, its footprint (the 0.22 m circle the planner keeps clear), its plan (the
 * roadmap route still ahead) and its namespaced TF frames, each with RViz's axes and name: `robot_<n>/odom` (where
 * that robot started: its odometry's origin, as in the model), `robot_<n>/base_link` and `robot_<n>/laser` (the
 * LiDAR mount), under one `map`. Drawing only: the poses come from coco_lab (MODEL); nothing here moves a robot.
 *
 * The robot meshes share one loaded model; every robot is a handful of draw calls, so four stay cheap.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { TIER_PIXELS } from '../game/render/GameRenderer';
import { mapPlane } from '../game/render/rviz_costmap';
import { pickTier } from '../game/tier';
import { axesMesh, label, ribbon, SIM_BACKGROUND } from '../game/render/simview';
import type { FleetMap } from './fleet_model';
import { ROBOT_COLOURS } from './fleet_model';

const BASE = import.meta.env.BASE_URL;
export interface FleetRobotPose { name: string; x: number; y: number; theta: number; route?: [number, number][]; free?: boolean }

interface Drawn {
  root: THREE.Group; body: THREE.Group | null; footprint: THREE.LineLoop; plan: THREE.Mesh;
  base: THREE.Mesh; laser: THREE.Mesh; odom: THREE.Group; baseLabel: THREE.Sprite;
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

  constructor(readonly canvas: HTMLCanvasElement, private readonly mount: [number, number] = [-0.09, 0.0]) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    // the game's default tier on this device (as Play picks it): its pixel ratio
    this.tier = pickTier();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, TIER_PIXELS[this.tier]));
    this.scene.background = new THREE.Color(SIM_BACKGROUND);
    this.camera.up.set(0, 0, 1);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x404040, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.2); sun.position.set(10, -10, 20); this.scene.add(sun);
    const mapFrame = axesMesh(); mapFrame.scale.setScalar(1.0); this.scene.add(mapFrame);
    const mapLabel = label('map'); mapLabel.position.set(0.1, 0.1, 0.05); this.scene.add(mapLabel);
    canvas.addEventListener('pointerdown', this.down);
    window.addEventListener('pointermove', this.move);
    window.addEventListener('pointerup', this.up);
    canvas.addEventListener('wheel', this.wheel, { passive: false });
    const loop = () => { this.raf = requestAnimationFrame(loop); this.render(); };
    this.raf = requestAnimationFrame(loop);
  }

  /** The Map display (SIM's colours) and a 1 m grid over it; the camera frames the map. */
  setMap(m: FleetMap, occ: Uint8Array) {
    const plane = mapPlane(m, occ);
    this.scene.add(plane);
    const w = m.width * m.resolution, h = m.height * m.resolution;
    const grid = new THREE.GridHelper(Math.ceil(Math.max(w, h)), Math.ceil(Math.max(w, h)), 0x5a5a5a, 0x404040);
    grid.rotation.x = Math.PI / 2;
    grid.position.set(m.origin[0] + Math.ceil(Math.max(w, h)) / 2, m.origin[1] + Math.ceil(Math.max(w, h)) / 2, 0.001);
    this.scene.add(grid);
    this.centre.set(m.origin[0] + w / 2, m.origin[1] + h / 2, 0);
    this.dist = Math.max(w, h) * 0.85;
  }

  async loadModel(url = `${BASE}assets3d/robot_low.glb`) {
    const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
    const up = new THREE.Group(); up.rotation.x = Math.PI / 2; up.add(g.scene);
    this.model = up;
    for (const d of this.drawn.values()) if (!d.body) { d.body = up.clone(); d.root.add(d.body); }
  }

  /** Point the camera at one robot (Free Drive follows yours), or at the map's centre (null). */
  follow(p: { x: number; y: number } | null) {
    if (!p) return;
    this.centre.set(p.x, p.y, 0);
    // close in once; after that the visitor's own zoom stands
    if (!this.framed) { this.dist = Math.min(this.dist, 9); this.framed = true; }
  }
  private framed = false;

  /** Every robot's pose, plan and frames this frame. */
  update(robots: FleetRobotPose[], starts: Map<string, [number, number, number]>) {
    robots.forEach((r, i) => {
      let d = this.drawn.get(r.name);
      const colour = new THREE.Color(ROBOT_COLOURS[i % ROBOT_COLOURS.length]);
      if (!d) {
        const root = new THREE.Group();
        const ring = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 48 }, (_, k) => new THREE.Vector3(0.22 * Math.cos(k / 48 * 2 * Math.PI), 0.22 * Math.sin(k / 48 * 2 * Math.PI), 0.02)));
        const footprint = new THREE.LineLoop(ring, new THREE.LineBasicMaterial({ color: colour, toneMapped: false }));
        root.add(footprint);
        const base = axesMesh(); base.scale.setScalar(0.35); root.add(base);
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
        d = { root, body, footprint, plan, base, laser, odom, baseLabel };
        this.drawn.set(r.name, d);
      }
      d.root.position.set(r.x, r.y, 0);
      d.root.rotation.set(0, 0, r.theta);
      ribbon(d.plan, r.route ?? [], 0.08, 0.03);
      const s = starts.get(r.name);
      if (s) { d.odom.position.set(s[0], s[1], 0); d.odom.rotation.set(0, 0, s[2]); }
    });
  }

  private render() {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1;
    if (this.canvas.width !== Math.round(w * this.renderer.getPixelRatio())) { this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
    const c = this.centre;
    this.camera.position.set(c.x + this.dist * Math.cos(this.pitch) * Math.cos(this.yaw), c.y + this.dist * Math.cos(this.pitch) * Math.sin(this.yaw), this.dist * Math.sin(this.pitch));
    this.camera.lookAt(c);
    this.renderer.render(this.scene, this.camera);
    this.frames++;
    const now = performance.now();
    if (now - this.since >= 1000) { this.fps = this.frames * 1000 / (now - this.since); this.frames = 0; this.since = now; }
  }

  private down = (e: PointerEvent) => { this.drag = { x: e.clientX, y: e.clientY }; };
  private move = (e: PointerEvent) => {
    if (!this.drag) return;
    this.yaw -= (e.clientX - this.drag.x) * 0.008;
    this.pitch = Math.min(1.5, Math.max(0.25, this.pitch + (e.clientY - this.drag.y) * 0.006));
    this.drag = { x: e.clientX, y: e.clientY };
  };
  private up = () => { this.drag = null; };
  private wheel = (e: WheelEvent) => { e.preventDefault(); this.dist = Math.min(80, Math.max(3, this.dist * (1 + Math.sign(e.deltaY) * 0.1))); };

  dispose() {
    cancelAnimationFrame(this.raf);
    this.canvas.removeEventListener('pointerdown', this.down);
    window.removeEventListener('pointermove', this.move);
    window.removeEventListener('pointerup', this.up);
    this.canvas.removeEventListener('wheel', this.wheel);
    this.renderer.dispose();
  }
}
