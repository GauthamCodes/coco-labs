// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * G1: the game's renderer. One WebGL context, one scene: the level's look
 * (world/build3d.ts), COCO's real model, the actors on their collision
 * bodies, the catalog objects where Grasp Assist says they are, and the
 * Robot vision overlay. Presentation only (README §3 invariant 11): it is
 * handed poses and never computes or writes model state.
 *
 * Tiers: low (no shadows, blob shadow, 1x pixels), medium (1.25x pixels, roughness detail),
 * high (real shadow, a spot-light headlight, bloom on emissives, 2x). ACES tone mapping always.
 */

import * as THREE from 'three';
import { file, HALLS, OPEN, withoutChip } from '../files';
import { newGltfLoader } from './gltf_loader';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import type { WorldLook } from '../world/describe';
import { buildActor, buildWorld, type BuiltWorld, type Tier } from '../world/build3d';
import { GameCamera, type CamMode } from './camera';
import { DAY_FOG, floorHit, ground, NIGHT, type Raised, seenFromFar, surfaces } from '../world/day';
import { byHallLight, GLOW, HallLight, lampGlow, Mirror, nearLamps, setLight } from '../world/light';
import { ORDER, SIGN } from '../world/flat';
import { DayView } from './day_view';
import { canvas as picture } from '../world/textures';
import { axesMesh, nothing, SIM_BACKGROUND, SimView } from './simview';
import type { Displays } from '../../ros/displays';
import type { RosInfo, TFMessage } from '../../ros/shapes';

/** Free a removed object's geometries and materials (V6.2 activity markers are rebuilt on change). */
function disposeTree(o: THREE.Object3D) {
  o.traverse((x) => {
    const m = x as THREE.Mesh;
    m.geometry?.dispose();
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) mat.forEach((q) => q.dispose()); else mat?.dispose();
  });
}

/** coco_lab.arm's joint names and the URDF's (coco_robo2.urdf), as M4's renderer maps them. */
const ARM_JOINTS: [string, string][] = [['joint1', 'm_link1_Revolute-6'], ['joint2', 'm_link2_Revolute-7'],
  ['finger_left', 'm_link3_Revolute-8'], ['finger_right', 'm_link3_Revolute-9']];

export const TIER_PIXELS: Record<Tier, number> = { low: 1, medium: 1.25, high: 2 };
/** V9: 'day' costs less to draw, and a phone gets that back as a sharper picture. */
const DAY_PIXELS: Record<Tier, number> = { low: 1, medium: 1.5, high: 2 };
export type Led = 'manual' | 'auto' | 'stop' | 'idle';
/** G2.2: two views of the same moment -- G1's game look, or RViz-style SIM */
export type View = 'game' | 'sim';

/**
 * G2.9: a route material that fades out nearer the camera than `near.value` metres (view depth),
 * over 0.4 m. Presentation only; one uniform shared by the routes, set every frame.
 */
export function fadeNear<M extends THREE.Material>(m: M, near: { value: number }): M {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uRouteNear = near;
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying float vRouteDepth;\nvoid main() {')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vRouteDepth = -mvPosition.z;');
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform float uRouteNear;\nvarying float vRouteDepth;\nvoid main() {')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor.a *= uRouteNear > 0.0 ? smoothstep(uRouteNear - 0.4, uRouteNear, vRouteDepth) : 1.0;');
  };
  m.customProgramCacheKey = () => 'g2.9-route-fade';
  return m;
}
/** G2.9: RViz's orbit starts this far from COCO (m): close enough that the robot model reads on a phone */
const SIM_START_DIST = 6.4;
/** G2.9: tactical's cut-away height (a fraction of every solid's height) */
const TACTICAL_CUT = 0.3;
/** G2.9: SIM lights COCO more (RViz draws a model evenly lit, on its dark background): an intensity, no recompile */
const SIM_HEMI = 1.7;
const LED_COLOUR: Record<Led, number> = { manual: 0x34d399, auto: 0x22d3ee, stop: 0xef4444, idle: 0xbfdbfe };

/** Catalog colours as drawn (a page palette, not physics). */
const OBJECT_COLOURS: Record<string, number> = {
  red: 0xd03a2f, green: 0x2f9e44, blue: 0x2f6fd0, yellow: 0xe0b020, silver: 0xb8c0cc, white: 0xe8eef2, orange: 0xf08a24, brown: 0x8a5a32,
};

interface Joint { q: THREE.Object3D; axis: THREE.Vector3 }
export interface ObjectView { id: string; shape: 'cylinder' | 'box'; diameter?: number; height: number; size?: number[]; colour: string }

/**
 * G1.11: COCO's material with a rim light -- a fresnel glow on the edges facing away from
 * the camera -- so its silhouette reads against a dark hall from the chase camera. Only
 * COCO's own (cloned) materials get it; presentation only.
 */
function withRim(mat: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const c = mat.clone();
  c.onBeforeCompile = (sh) => {
    sh.uniforms.cocoRim = { value: new THREE.Color(0x9fdcff) };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 cocoRim;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n'
        + '{ float rim = 1.0 - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0); totalEmissiveRadiance += cocoRim * pow(rim, 4.0) * 0.3; }');
  };
  c.customProgramCacheKey = () => 'coco-rim';
  return c;
}

/**
 * COCO in its own colours, by the light of the hall it is in (V10): matt rubber tyres, everything else satin; what is black shows its shape
 * only by the lamps it reflects, so it reflects more of them.
 */
function dayCoat(mesh: string, mat: THREE.MeshStandardMaterial): THREE.Material {
  const tyre = /^visual.*wheel/.test(mesh), black = mat.name === 'coco_black';
  const coat = new THREE.MeshLambertMaterial({ name: mat.name, color: mat.color, map: mat.map, dithering: true });
  coat.defines = { USE_OPEN: '' };
  return byHallLight(coat, 3, tyre ? 1.1 : black ? 2 : 0.7, tyre ? 3 : 26);
}

/** What a thing that COCO can pick up is painted with. */
const thingCoat = (color: THREE.ColorRepresentation) => byHallLight(new THREE.MeshLambertMaterial({ color, dithering: true }), 1.5, 1.2);

export class GameRenderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly cam = new GameCamera();
  tier: Tier;
  /** V10: drawn without a graphics chip */
  readonly soft: boolean;
  world: BuiltWorld | null = null;
  private composer: EffectComposer | null = null;
  private readonly robot = new THREE.Group();
  private readonly led: THREE.MeshStandardMaterial;
  private readonly ledStrip: THREE.Mesh;
  private readonly ledGlow: THREE.Sprite;
  private readonly head: THREE.SpotLight;
  private readonly cone: THREE.Mesh;
  private readonly blob: THREE.Mesh;
  private readonly key: THREE.DirectionalLight;
  private readonly hemi: THREE.HemisphereLight;
  private joints = new Map<string, Joint>();
  private wheels: { name: string; side: 0 | 1; sign: number }[] = [];
  private wheelAngle: [number, number] = [0, 0];
  private actors = new Map<string, THREE.Group>();
  private readonly dayActors = new Map<string, THREE.Group>();
  private objects = new Map<string, THREE.Mesh>();
  private readonly marker: THREE.Mesh;
  private readonly ring: THREE.Mesh;
  private readonly ringFill: THREE.Mesh;
  private readonly beam: THREE.Mesh;
  /** G2.2: GAME view's always-on robotics cues: faint LiDAR rays and hits, the footprint, TF axes */
  private readonly cues = new THREE.Group();
  private readonly rays: THREE.LineSegments;
  private readonly hits: THREE.Points;
  private readonly footprintRing: THREE.Mesh;
  view: View = 'game';
  sim: SimView | null = null;
  /** G2.9: the depth (m from the camera) in front of which the routes fade out; 0 = none (tactical) */
  private readonly routeNear = { value: 0 };
  private readonly routeProbe = new THREE.Vector3();
  private hemiGame = 1.15;
  private gameCam: CamMode = 'chase';
  private pendingRos: { info: RosInfo; map: { width: number; height: number; resolution: number; origin: [number, number] }; occ: Uint8Array } | null = null;
  private radius = 0.22;
  private readonly planLine: THREE.Mesh;
  private readonly ghostLine: THREE.Mesh;
  /** R5.3: Model vs LIVE -- the MODEL run's driven path (violet) and the LIVE robot's (amber), both views */
  private readonly modelLine: THREE.Mesh;
  private readonly liveLine: THREE.Mesh;
  private readonly ghostChevrons: THREE.InstancedMesh;
  private readonly goalPin: THREE.Group;
  private clock = 0;
  pose: [number, number, number] = [0, 0, 0];
  z = 0;
  tilt: [number, number] = [0, 0];
  speed = 0;
  wheelSpeed: [number, number] = [0, 0];
  readonly stats = { triangles: 0, draws: 0 };
  private lostContext = false;
  private ceiling = 99;
  private overheadMeshes: THREE.Object3D[] = [];
  private fogDensity = 0.02;
  private readonly fill: THREE.DirectionalLight;
  /** (null until something is drawn that needs it: the older look, or the engineer's view) */
  private environment: THREE.Texture | null = null;
  /** V9: the 'day' look's light, path and marks (null at night), and each mesh's material in either light */
  private readonly day: DayView | null;
  /** V10: the light of the hall on screen (null: a world without), and what its floor shows of it */
  private hall: HallLight | null = null;
  private mirror: Mirror | null = null;
  private readonly coats: { mesh: THREE.Mesh; night: THREE.Material; day: THREE.Material }[] = [];

  /** V9: `look` is the light the world is drawn in: 'day' on the new Drive screen, 'night' for the older games (unchanged) */
  constructor(readonly canvas: HTMLCanvasElement, tier: Tier, readonly look: 'night' | 'day' = 'night') {
    this.tier = tier;
    this.soft = look === 'day' && withoutChip();   // (then: plain edges, a coarser picture and a simple floor)
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: (tier === 'high' || look === 'day') && !this.soft, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    // G1.11: brighter, so floor, walls and racks separate (Gautham's look notes)
    this.renderer.toneMappingExposure = 1.5;
    this.renderer.info.autoReset = false;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    const { signal } = this.leaving;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lostContext = true; }, { signal });
    canvas.addEventListener('webglcontextrestored', () => { this.lostContext = false; this.restore(); }, { signal });
    this.scene.background = new THREE.Color(0x0e1116);
    // G2.7: a baked environment for reflections (Isaac Sim-inspired lighting): three.js's procedural
    // RoomEnvironment, prefiltered once at load (no image asset), kept dim for the Night Shift look.
    // Physically based materials reflect it: COCO on every tier, the world on high (build3d.ts).
    if (look === 'night') this.scene.environment = this.environment = this.room();
    this.scene.environmentIntensity = 0.25;
    this.hemi = new THREE.HemisphereLight(0xb4c2de, 0x2c333d, 1.4);
    this.hemi.position.set(0, 0, 1);
    this.key = new THREE.DirectionalLight(0xffe2bd, 1.9);
    this.key.position.set(-5, -8, 14);
    // a cool fill from the other side: vertical faces (rack uprights, walls) read against the floor
    this.fill = new THREE.DirectionalLight(0x9fc4ff, 0.75);
    this.fill.position.set(9, 12, 6);
    this.scene.add(this.hemi, this.key, this.key.target, this.fill);
    // COCO: its model loads into `robot`; the LED strip, headlight and shadow are ours
    this.led = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: LED_COLOUR.idle, emissiveIntensity: 3 });
    this.ledStrip = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.2, 0.02), this.led);
    this.ledStrip.position.set(-0.15, 0, 0.12);
    this.robot.add(this.ledStrip);
    // G1.11: the status LED as a glow the chase camera always sees (a light, never a solid)
    const glowTex = (() => { const [c, g] = picture(64, 64); const gr = g.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
    this.ledGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: LED_COLOUR.idle, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.ledGlow.scale.set(0.24, 0.24, 1);
    this.ledGlow.position.set(-0.17, 0, 0.3);
    this.robot.add(this.ledGlow);
    // G1.12: a modest headlight -- it lights the floor ahead, never washes out the screen's centre
    this.head = new THREE.SpotLight(0xfff1d6, 2.2, 5, 0.42, 0.7, 1.6);
    this.head.position.set(0.16, 0, 0.12);
    this.head.target.position.set(1.6, 0, -0.1);
    this.robot.add(this.head, this.head.target);
    // the headlight's pool on the floor: a flat, translucent fan (a light, never a solid)
    const poolTex = (() => { const [c, g] = picture(64, 128); const gr = g.createLinearGradient(0, 128, 0, 0); gr.addColorStop(0, 'rgba(255,241,214,0.4)'); gr.addColorStop(1, 'rgba(255,241,214,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 128); return new THREE.CanvasTexture(c); })();
    const fan = new THREE.BufferGeometry();
    fan.setAttribute('position', new THREE.Float32BufferAttribute([0.16, 0, 0.004, 2.4, -0.9, 0.004, 2.4, 0.9, 0.004], 3));
    fan.setAttribute('uv', new THREE.Float32BufferAttribute([0.5, 0, 0, 1, 1, 1], 2));
    this.cone = new THREE.Mesh(fan, new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.25 }));
    this.robot.add(this.cone);
    const blobTex = (() => { const [c, g] = picture(64, 64); const gr = g.createRadialGradient(32, 32, 4, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,0.65)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.55), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }));
    this.blob.position.z = 0.003;
    this.robot.add(this.blob);
    this.scene.add(this.robot);
    // the target: a ▼ marker above it, a ring around it, a ring that fills while COCO approaches
    this.marker = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.14, 4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x34d399 }));
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.2, 40), new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.85, depthWrite: false }));
    this.ringFill = new THREE.Mesh(new THREE.RingGeometry(0.21, 0.25, 40, 1, 0, 0.001), new THREE.MeshBasicMaterial({ color: 0xff7a1a, depthWrite: false }));
    // a light column over the target, so the order can be found from across the hall (a light, never a solid)
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.12, 3, 16, 1, true).rotateX(Math.PI / 2).translate(0, 0, 1.5),
      new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    for (const m of [this.marker, this.ring, this.ringFill, this.beam]) { m.visible = false; this.scene.add(m); }
    // G2.2: the robotics cues GAME view always shows, faintly: LiDAR rays and hit points (the
    // model's /scan), COCO's footprint (its radius), its base_link axes; the plan as a thin line
    this.rays = new THREE.LineSegments(nothing(), new THREE.LineBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.05, depthWrite: false }));
    this.rays.frustumCulled = false;
    this.hits = new THREE.Points(nothing(), new THREE.PointsMaterial({ color: 0xa5f8ff, size: 0.045, sizeAttenuation: true, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.hits.frustumCulled = false;
    this.footprintRing = new THREE.Mesh(new THREE.RingGeometry(0.21, 0.225, 48), new THREE.MeshBasicMaterial({ color: 0x86efac, transparent: true, opacity: 0.35, depthWrite: false }));
    this.footprintRing.position.z = 0.006;
    this.robot.add(this.footprintRing);
    const tfAxes = axesMesh(0.05);
    tfAxes.scale.setScalar(0.16);
    tfAxes.position.z = 0.0135;   // base_link above base_footprint (ros_shapes.tf_static: robot.ground_clearance)
    tfAxes.name = 'cue:base_link';
    (tfAxes.material as THREE.MeshBasicMaterial).opacity = 0.55;
    this.robot.add(tfAxes);
    this.cues.add(this.rays, this.hits);
    this.planLine = new THREE.Mesh(nothing(), fadeNear(new THREE.MeshBasicMaterial({ color: 0xf43f8e, transparent: true, opacity: 0.85, depthWrite: false }), this.routeNear));
    // G1.11: the ghost route as a thin glowing line with small chevrons along it
    this.ghostLine = new THREE.Mesh(nothing(), fadeNear(new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.38, depthWrite: false }), this.routeNear));
    const chev = new THREE.BufferGeometry();
    chev.setAttribute('position', new THREE.Float32BufferAttribute([0.04, 0, 0, -0.035, 0.045, 0, -0.02, 0, 0, 0.04, 0, 0, -0.02, 0, 0, -0.035, -0.045, 0], 3));
    this.ghostChevrons = new THREE.InstancedMesh(chev, fadeNear(new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }), this.routeNear), 400);
    this.ghostChevrons.count = 0;
    this.ghostChevrons.frustumCulled = false;
    this.scene.add(this.ghostChevrons);
    // a small pin for a goal (no flag)
    this.goalPin = new THREE.Group();
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.32, 8).rotateX(Math.PI / 2).translate(0, 0, 0.16), new THREE.MeshBasicMaterial({ color: 0xf43f8e }));
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8).translate(0, 0, 0.34), new THREE.MeshBasicMaterial({ color: 0xf43f8e }));
    this.goalPin.add(pin, head);
    this.goalPin.visible = false;
    this.modelLine = new THREE.Mesh(nothing(), new THREE.MeshBasicMaterial({ color: 0xa78bfa, transparent: true, opacity: 0.9, depthWrite: false }));
    this.liveLine = new THREE.Mesh(nothing(), new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.9, depthWrite: false }));
    this.scene.add(this.cues, this.planLine, this.ghostLine, this.goalPin, this.modelLine, this.liveLine);
    // V6.2: an activity's targets (map frame) and COCO's collision-monitor zones (robot frame)
    this.scene.add(this.activityGroup);
    this.zoneGroup.visible = false;
    this.robot.add(this.zoneGroup);
    this.day = look === 'day' ? new DayView() : null;
    if (this.day) { this.cam.day = true; this.cam.tactical.h = 8; this.scene.add(this.day.group); this.robot.add(this.day.onCoco); }
    this.applyTier(tier);
  }

  // -- V6.2: activities ---------------------------------------------------------------------------
  private readonly activityGroup = new THREE.Group();
  private readonly zoneGroup = new THREE.Group();
  private zoneFills: Record<string, THREE.Mesh> = {};
  private activityKey = '';

  /**
   * Draw an activity's targets: a parking bay (outline + heading arrow), waypoint rings (done, next,
   * later), or the collision monitor's zones about COCO (stop circle, slow and limit squares), with the
   * zone the scan is in filled. Markers only: nothing here feeds the model.
   */
  setActivity(a: { bay?: { x: number; y: number; heading: number; length: number; width: number }; points?: [number, number][]; next?: number;
    zones?: { stop: number; slow: number; limit: number }; zone?: string; done?: boolean } | null) {
    this.day?.setActivity(a, this.pose);
    const key = JSON.stringify(a ? { b: a.bay, p: a.points, n: a.next, z: !!a.zones, d: a.done } : null);
    if (key !== this.activityKey) {
      this.activityKey = key;
      for (const c of [...this.activityGroup.children]) { this.activityGroup.remove(c); disposeTree(c); }
      if (a?.bay) {
        const b = a.bay, hl = b.length / 2, hw = b.width / 2;
        const g = new THREE.Group();
        const col = a.done ? 0x34d399 : 0xff7a1a;
        const outline = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([[hl, hw], [hl, -hw], [-hl, -hw], [-hl, hw]].map(([x, y]) => new THREE.Vector3(x, y, 0.025))),
          new THREE.LineBasicMaterial({ color: col }));
        const fill = new THREE.Mesh(new THREE.PlaneGeometry(b.length, b.width).translate(0, 0, 0.02), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.16, depthWrite: false }));
        const arrow = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(hl * 0.8, 0), new THREE.Vector2(hl * 0.15, hw * 0.55), new THREE.Vector2(hl * 0.15, -hw * 0.55)])).translate(0, 0, 0.03),
          new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
        const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.2, 12, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.6),
          new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide }));
        g.add(outline, fill, arrow, beacon);
        g.position.set(b.x, b.y, 0); g.rotation.z = b.heading;
        this.activityGroup.add(g);
      }
      if (a?.points) a.points.forEach(([x, y], k) => {
        const state = k < (a.next ?? 0) ? 'done' : k === (a.next ?? 0) ? 'next' : 'later';
        const col = state === 'done' ? 0x34d399 : state === 'next' ? 0xff7a1a : 0xe2e8f0;
        const g = new THREE.Group();
        g.add(new THREE.Mesh(new THREE.TorusGeometry(0.3, state === 'next' ? 0.03 : 0.018, 8, 40).translate(0, 0, 0.03),
          new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: state === 'later' ? 0.55 : 0.95, depthWrite: false })));
        if (state === 'next') g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.0, 32, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5),
          new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide })));
        // the ring's number, as dots on its edge (1..5): readable without text
        for (let d = 0; d <= k; d++) g.add(new THREE.Mesh(new THREE.CircleGeometry(0.035, 12).translate(-0.12 + d * 0.06, -0.42, 0.03), new THREE.MeshBasicMaterial({ color: col })));
        g.position.set(x, y, 0);
        this.activityGroup.add(g);
      });
      for (const c of [...this.zoneGroup.children]) { this.zoneGroup.remove(c); disposeTree(c); }
      this.zoneFills = {};
      if (a?.zones) {
        const z = a.zones;
        const shapes: [string, number, THREE.Vector3[], THREE.BufferGeometry][] = [
          ['limit', 0xfacc15, [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([x, y]) => new THREE.Vector3(x * z.limit, y * z.limit, 0.03)), new THREE.PlaneGeometry(2 * z.limit, 2 * z.limit)],
          ['slow', 0xf59e0b, [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([x, y]) => new THREE.Vector3(x * z.slow, y * z.slow, 0.035)), new THREE.PlaneGeometry(2 * z.slow, 2 * z.slow)],
          ['stop', 0xef4444, Array.from({ length: 40 }, (_, k) => new THREE.Vector3(z.stop * Math.cos(k * Math.PI / 20), z.stop * Math.sin(k * Math.PI / 20), 0.04)), new THREE.CircleGeometry(z.stop, 40)],
        ];
        for (const [id, col, pts, geo] of shapes) {
          this.zoneGroup.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: col })));
          const fill = new THREE.Mesh(geo.translate(0, 0, 0.02), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.22, depthWrite: false }));
          fill.visible = false;
          this.zoneFills[id] = fill;
          this.zoneGroup.add(fill);
        }
      }
      this.zoneGroup.visible = !!a?.zones && !(this.day && this.view === 'game');
    }
    for (const [id, m] of Object.entries(this.zoneFills)) m.visible = a?.zone === id;
  }

  get contextLost() { return this.lostContext; }

  /** The light of a room, for reflections: a picture that is made on the graphics chip. */
  private room(): THREE.Texture {
    const pmrem = new THREE.PMREMGenerator(this.renderer), light = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    return light;
  }
  /** V9: the browser took the chip away and gave it back, as phones do between two apps. three.js sends shapes and pictures again; what was made on the chip is made again here. */
  private restore() {
    const was = this.environment;
    if (!was) return;
    this.environment = this.room();
    if (this.scene.environment === was) this.scene.environment = this.environment;
  }

  applyTier(tier: Tier) {
    this.tier = tier;
    const r = this.renderer;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, TIER_PIXELS[tier]));
    r.shadowMap.enabled = tier === 'high';
    r.shadowMap.type = THREE.PCFShadowMap;
    this.key.castShadow = tier === 'high' && !this.day;   // (V10: the day's shadows are in its light; the engineer's view, which is all this lamp still lights there, has none)
    if (tier === 'high') {
      const sc = this.key.shadow.camera;
      sc.left = -5; sc.right = 5; sc.top = 5; sc.bottom = -5; sc.near = 1; sc.far = 40;
      this.key.shadow.mapSize.set(1024, 1024);
      this.key.shadow.bias = -0.0005;
    }
    this.head.visible = tier === 'high'; // a per-pixel spot light: high only; below it the floor pool is the headlight
    this.blob.visible = tier !== 'high';
    this.robot.traverse((o) => { if ((o as THREE.Mesh).isMesh && o !== this.blob && o !== this.cone) o.castShadow = tier === 'high'; });
    this.composer?.dispose();
    this.composer = null;
    if (tier === 'high' && !this.day) {
      // bloom on emissives, high tier only; its code loads only when that tier is used
      void import('./post').then(({ bloomComposer }) => {
        if (this.tier !== 'high' || this.composer) return;
        this.composer = bloomComposer(r, this.scene, this.cam.camera);
        this.resize();
      });
    }
    this.light();
    this.resize();
  }

  resize() {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.composer?.setSize(w, h);
    this.cam.setAspect(w, h);
  }

  /** V10: somebody has left this picture. All worlds share one light (light.ts), so a world that is still on its way then must not put its own over the next one's. */
  private gone = false;
  private readonly leaving = new AbortController();
  /** Build the level's look; `lightUrl` is its baked floor light map; `radius` COCO's (the spec's robot.radius). */
  async loadWorld(look: WorldLook, lightUrl: string | null, radius = 0.22) {
    if (this.gone) return;
    this.radius = radius;
    if (this.day) await document.fonts.load(SIGN).catch(() => []);   // the words painted on the floor
    const light = lightUrl && !this.day ? await new THREE.TextureLoader().loadAsync(lightUrl).catch(() => null) : null;
    if (this.gone) { light?.dispose(); return; }
    if (light) { light.colorSpace = THREE.NoColorSpace; light.flipY = true; }
    this.world?.dispose();
    if (this.world) this.scene.remove(this.world.group);
    // (the hall is built while its light is still on the line. Drawing it once, tiny, to have the programs early as well was slower: 0.27 s, 2026-12-26)
    const name = this.day && HALLS[look.id], coming = name ? HallLight.load(name).catch(() => null) : null;
    if (this.day) setLight(look, null, null);
    this.world = buildWorld(look, this.tier, light, !!this.day, this.soft);
    if (this.day) this.world.group.add(lampGlow(look));
    this.scene.add(this.world.group);
    if (this.day) this.day.ground = ground(look);
    this.floors = surfaces(look, !!this.day);   // (the Proving Ground's ramps are drawn in the 'day' look only)
    this.cam.colliders = this.world.colliders;
    this.fogDensity = this.day ? DAY_FOG[look.theme] : look.theme === 'lab' ? 0.008 : 0.014;
    this.scene.fog = new THREE.FogExp2(this.day ? NIGHT : look.theme === 'lab' ? 0x1a2230 : 0x0b1018, this.fogDensity);
    this.ceiling = look.ceiling;
    this.overheadMeshes = ['box:ceiling', 'box:fixture'].map((n) => this.world!.group.getObjectByName(n)).filter((m): m is THREE.Object3D => !!m);
    this.hemiGame = look.theme === 'lab' ? 1.5 : 1.15;
    this.hemi.intensity = this.view === 'sim' ? SIM_HEMI : this.hemiGame;
    (this.cone.material as THREE.MeshBasicMaterial).opacity = look.theme === 'lab' ? 0.18 : 0.5;
    this.simOf = look;
    for (const a of look.actors) {
      if (!this.day) { const g = buildActor(a); this.actors.set(a.id, g); this.scene.add(g); continue; }
      const d = buildActor(a, true), box = new THREE.Box3(new THREE.Vector3(-a.length / 2, -a.width / 2, 0), new THREE.Vector3(a.length / 2, a.width / 2, a.height));
      this.dayActors.set(a.id, d);
      this.scene.add(d);
      d.traverse((o) => { if (!o.castShadow) return; const body = o as THREE.Mesh<THREE.BufferGeometry, THREE.Material>; body.material.transparent = true; this.bodies.push({ of: d, body, box, seen: 1 }); });
    }
    this.sim?.dispose();
    if (this.sim) this.scene.remove(this.sim.group);
    this.sim = null;
    if (!this.day || this.view === 'sim') this.makeSim();
    this.setView(this.view);   // a new world and SIM are built visible: show the current view's only
    if (!this.day) return;
    const was = [this.hall, this.mirror], hall = await coming;
    if (this.gone) { hall?.dispose(); return; }
    this.hall = hall;
    this.mirror = new Mirror(look, this.hall, seenFromFar);   // the hall as its floor shows it
    setLight(look, this.hall, this.mirror);
    for (const w of was) w?.dispose();
  }

  private simOf: WorldLook | null = null;
  private displays: Displays | null = null;
  /** G2.2: the view of a robot engineer (SIM). V10: made when somebody first asks for it: few do, and everybody waited for it. */
  private makeSim() {
    if (this.sim || !this.simOf) return;
    this.sim = new SimView(this.simOf, this.radius);
    this.scene.add(this.sim.group);
    for (const a of this.simOf.actors) if (!this.actors.has(a.id)) { const g = buildActor(a), d = this.dayActors.get(a.id); if (d) { g.position.copy(d.position); g.rotation.copy(d.rotation); } this.actors.set(a.id, g); this.scene.add(g); }
    this.attachArm();
    if (this.displays) this.sim.apply(this.displays);
    if (this.pendingRos) { const r = this.pendingRos; this.pendingRos = null; this.setRos(r.info, r.map, r.occ); }
  }

  /** The arm's URDF link frames for SIM's TF display, once both the robot and SIM exist. */
  private attachArm() {
    if (!this.sim || !this.body || this.sim.arm.length) return;
    const names = ['m_link1', 'm_link2', 'm_link3', 'grip1', 'grip2'];
    this.body.traverse((o) => { const m = /^link:(.+)$/.exec(o.name); if (m && names.includes(m[1])) this.sim!.arm.push({ name: m[1], node: o }); });
    this.sim.armReady();
  }

  /**
   * G2.2: the ROS-shaped model's constants (from the worker: coco_lab.ros_shapes) and the
   * world's map, for SIM view. Call precompile() after: the map, costmap and label materials
   * are new.
   */
  setRos(info: RosInfo, map: { width: number; height: number; resolution: number; origin: [number, number] }, occ: Uint8Array) {
    if (!this.sim) { this.pendingRos = { info, map, occ }; return; }
    this.sim.setInfo(info, map, occ);
  }

  /** V10: the scan of the first picture, until the model has one of its own (stage.ts). */
  showFirst(f: { ranges: (number | null)[]; lidar: { min: number; max: number; samples: number; range_max: number; mount: [number, number, number] }; pose: [number, number, number] }) {
    this.robot.position.set(f.pose[0], f.pose[1], this.z); this.robot.rotation.set(0, 0, f.pose[2], 'ZYX'); this.robot.updateMatrixWorld(true);
    this.scanner?.getWorldPosition(this.scanAt);
    this.setScan(Float32Array.from(f.ranges, (r) => r ?? Infinity), f.lidar, f.lidar.mount, f.lidar.range_max, { tf: null, tickPose: f.pose, v: 0, w: 0, goal: null });
  }

  /** V9: what COCO senses, over the world in the day's GAME view (senses.ts). */
  setSensors(on: boolean) { if (this.day) this.day.senses.group.visible = on; }
  /** how far the see-through COCO is from this one (m): standing in it, it would only hide it */
  private beside(p: readonly number[]) { return Math.hypot(p[0] - this.pose[0], p[1] - this.pose[1]) > 0.3; }
  /** COCO's scanner as it is drawn, in COCO's frame: the middle of its head, where the scan leaves it */
  private scanner: THREE.Object3D | null = null;
  private readonly scanAt = new THREE.Vector3();

  setDisplays(d: Displays) {
    this.displays = d;
    this.sim?.apply(d);
    for (const o of this.body ? [this.body] : []) o.visible = d.robot.on || this.view === 'game';
  }

  /**
   * G2.2: GAME or SIM. Instant: visibility, the background, the fog's density and the camera
   * change; no material is swapped (no shader compiles), and the model is never told.
   */
  /**
   * GAME's camera (PLAY picks chase): in SIM view it is kept for the switch back, and RViz's camera
   * stays, reset behind COCO (its pose at the start, not the origin it had before the world).
   */
  setGameCamera(mode: CamMode) {
    if (this.view !== 'sim') { this.cam.setMode(mode); return; }
    this.gameCam = mode;
    Object.assign(this.cam.rviz, { yaw: this.pose[2] + Math.PI, pitch: 0.95, dist: SIM_START_DIST, px: 0, py: 0 });
  }

  setView(view: View) {
    // the camera hands over only on a change; what is shown is applied on every call, because a
    // saved SIM view arrives before the world is built and again once it is (G2.8, real phone)
    const changed = view !== this.view;
    this.view = view;
    const sim = view === 'sim';
    if (sim) this.makeSim();
    if (changed && sim) {
      // RViz's Orbit view, starting behind COCO and looking down at it (the pan reset)
      this.gameCam = this.cam.mode;
      Object.assign(this.cam.rviz, { yaw: this.pose[2] + Math.PI, pitch: 0.95, dist: SIM_START_DIST, px: 0, py: 0 });
      this.cam.setMode('rviz');
    } else if (changed) this.cam.setMode(this.gameCam);
    this.scene.background = new THREE.Color(sim ? SIM_BACKGROUND : 0x0e1116);
    this.hemi.intensity = sim ? SIM_HEMI : this.hemiGame;
    if (this.world) this.world.group.visible = !sim;
    if (this.sim) this.sim.group.visible = sim;
    this.cues.visible = !sim;
    this.footprintRing.visible = !sim;
    const cue = this.robot.getObjectByName('cue:base_link');
    if (cue) cue.visible = !sim;
    for (const m of [this.cone, this.blob]) m.visible = !sim && (m === this.blob ? this.tier !== 'high' : true);
    this.planLine.visible = !sim;
    this.ghostLine.visible = !sim && this.ghostOn;
    this.ghostChevrons.visible = !sim;
    this.goalPin.visible = !sim && this.goalAt !== null;
    for (const m of [this.marker, this.ring, this.beam]) if (sim) m.visible = false;
    for (const m of this.world?.dropZones.values() ?? []) if (sim) m.visible = false;
    this.candRings.visible = sim;
    if (this.body) this.body.visible = true;
    this.light();
  }

  /**
   * V9: the light and the materials of the view on screen. 'day' is the GAME view's: SIM looks the same in both looks, so
   * it gets the older light, marks and materials back. Both sets are compiled before play (precompile).
   */
  private light() {
    if (!this.day) return;
    const day = this.view === 'game', r = this.renderer, pixels = Math.min(window.devicePixelRatio || 1, (day ? DAY_PIXELS : TIER_PIXELS)[this.tier]) * (day && this.soft ? 0.8 : 1);
    if (r.getPixelRatio() !== pixels) r.setPixelRatio(pixels);
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = day ? 1.25 : 1.5;
    this.scene.environment = day ? null : (this.environment ??= this.room());
    if (day) this.scene.background = new THREE.Color(NIGHT);
    this.day.group.visible = this.day.onCoco.visible = day;
    for (const o of [this.hemi, this.key, this.fill, this.ledStrip, this.ledGlow, this.activityGroup, this.modelLine, this.liveLine, ...this.actors.values()]) o.visible = !day;
    this.head.visible = !day && this.tier === 'high';
    if (day) for (const o of [this.cues, this.footprintRing, this.cone, this.blob, this.planLine, this.goalPin, this.zoneGroup, this.robot.getObjectByName('cue:base_link')]) if (o) o.visible = false;
    if (!day) this.zoneGroup.visible = this.zoneGroup.children.length > 0;
    for (const o of this.dayActors.values()) o.visible = day;
    for (const c of this.coats) c.mesh.material = day ? c.day : c.night;
  }

  /** COCO's drawn model (the GLB), for its screen box */
  private body: THREE.Object3D | null = null;

  /**
   * G1.12 (the HUD-overlap screenshot test): COCO's projected bounding box on the canvas in
   * CSS pixels -- its model only (not the headlight's pool, the LED glow or the shadow blob).
   */
  robotScreenRect(): { left: number; top: number; right: number; bottom: number } | null {
    if (!this.body) return null;
    this.robot.updateMatrixWorld(true);
    const cam = this.cam.camera;
    cam.updateMatrixWorld();
    const box = new THREE.Box3().setFromObject(this.body, true);
    if (box.isEmpty()) return null;
    const el = this.renderer.domElement, w = el.clientWidth, h = el.clientHeight;
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (let k = 0; k < 8; k++) {
      const p = new THREE.Vector3(k & 1 ? box.max.x : box.min.x, k & 2 ? box.max.y : box.min.y, k & 4 ? box.max.z : box.min.z).project(cam);
      const x = (p.x + 1) / 2 * w, y = (1 - p.y) / 2 * h;
      left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
    return { left, top, right, bottom };
  }

  /** `from`: the file, or where it is. */
  async loadRobot(from: string | Promise<ArrayBuffer>) {
    // V9: the 'day' camera is near enough to see how coarse the older files' tyres are: every tier draws COCO as its CAD drew it
    if (this.day && typeof from === 'string') from = from.replace(/robot_\w+/, 'coco');
    const [loader, open] = await Promise.all([newGltfLoader(), this.day ? file(OPEN).then((b) => new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()).then((b) => new Uint8Array(b)) : null]);
    const g = typeof from === 'string' ? await loader.loadAsync(from) : await loader.parseAsync(await from, '');
    let point = 0;
    const up = new THREE.Group();
    this.body = up;
    up.rotation.x = Math.PI / 2;
    up.add(g.scene);
    this.robot.add(up);
    g.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = this.tier === 'high';
        if (open && !m.geometry.hasAttribute('aOpen')) { const n = m.geometry.attributes.position.count; m.geometry.setAttribute('aOpen', new THREE.BufferAttribute(open.subarray(point, point + n), 1, true)); point += n; }
        // orange accents on the robot's own light-coloured shells (presentation)
        const mat = m.material as THREE.MeshStandardMaterial;
        if (mat?.color) {
          const hsl = { h: 0, s: 0, l: 0 };
          mat.color.getHSL(hsl);
          const c = withRim(mat);
          const shell = hsl.l > 0.62 && hsl.s < 0.2;
          if (shell) c.color.set(0xff7a1a);
          else if (hsl.l < 0.4) c.color.offsetHSL(0, 0, 0.05);  // G1.11: a brighter body
          // G2.7: one material table for COCO -- rubber tyres, metal arm and gripper, plastic shells,
          // LiDAR and camera, painted metal frame (presentation; the URDF's colours are kept)
          const part = (() => { for (let a: THREE.Object3D | null = m; a; a = a.parent) { const k = /^visual:([^:]+)/.exec(a.name); if (k) return k[1]; } return ''; })();
          const [metal, rough] = /^wheel/.test(part) ? [0, 0.88] : /^(m_link|grip)/.test(part) ? [0.75, 0.32]
            : /^(lidar|camera)/.test(part) ? [0, 0.35] : shell ? [0, 0.42] : [0.45, 0.45];
          c.metalness = metal; c.roughness = rough;
          m.material = c;
          if (this.day) { this.coats.push({ mesh: m, night: c, day: m.material = dayCoat(m.name, mat) }); m.renderOrder = ORDER.coco; }
        }
      }
      const ex = o.userData as { joint?: string; axis?: number[] };
      if (ex.joint && ex.axis) this.joints.set(ex.joint, { q: o, axis: new THREE.Vector3(...ex.axis).normalize() });
    });
    g.scene.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(g.scene.matrixWorld).invert();
    for (const [name, j] of this.joints) {
      if ((j.q.userData as { type?: string }).type !== 'continuous') continue;
      const p = new THREE.Vector3().setFromMatrixPosition(j.q.matrixWorld).applyMatrix4(inv);
      const ax = j.axis.clone().transformDirection(new THREE.Matrix4().extractRotation(j.q.matrixWorld)).applyMatrix4(new THREE.Matrix4().extractRotation(inv));
      this.wheels.push({ name, side: p.z < 0 ? 0 : 1, sign: ax.z < 0 ? 1 : -1 });
    }
    if (this.day) { this.light(); this.body.traverse((o) => { if ([o.name, (o.userData as { name?: string }).name].includes('link:lidar_link')) this.scanner = o; }); }   // (the meshes hold their day materials here)
    this.attachArm();
    this.countStats();
  }

  private countStats() {
    let tri = 0;
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.geometry) return;
      const n = (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position?.count ?? 0) / 3;
      tri += n * ((m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1);
    });
    this.stats.triangles = Math.round(tri);
  }

  /**
   * G2.6: a race -- a see-through copy of COCO, driven by a recording: of COCO's ROS 2 software in Gazebo, or (V9) of its
   * planner in this model. The line at the top of the screen says which. Built before play (prepareGhost, so its shader compiles behind the
   * loading screen); posed every tick from the recording (presentation only: it is not in the model).
   */
  private stackGhost: THREE.Group | null = null;
  private ghostFrom: [number, number, number] = [0, 0, 0];
  private ghostTo: [number, number, number] = [0, 0, 0];
  private ghostAt = 0;
  prepareGhost() {
    if (this.stackGhost || !this.body) return;
    const g = new THREE.Group();
    // drawn twice: first only where it is, then in one even blue, so that its insides do not show through
    const drawn = (m: THREE.MeshBasicMaterial, order: number) => { const copy = this.body!.clone(true); copy.traverse((o) => { if ((o as THREE.Mesh).isMesh) Object.assign(o, { material: m, renderOrder: order, castShadow: false }); }); return copy; };
    const first = drawn(new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true }), 18), copy = drawn(new THREE.MeshBasicMaterial({ color: 0x2a5fcb, transparent: true, opacity: 0.45, depthWrite: false }), 19);
    g.add(first, copy);
    g.visible = false;
    g.name = 'race:ghost';
    this.stackGhost = g;
    this.scene.add(g);
  }
  setStackGhost(pose: [number, number, number] | null) {
    if (!this.stackGhost) return;
    this.stackGhost.visible = !!pose && this.beside(pose);
    if (!pose) return;
    this.ghostFrom = this.stackGhost.visible && this.ghostAt ? [this.stackGhost.position.x, this.stackGhost.position.y, this.stackGhost.rotation.z] : pose;
    this.ghostTo = pose;
    this.ghostAt = this.clock;
  }

  setLed(led: Led) { this.led.emissive.set(LED_COLOUR[led]); this.ledGlow.material.color.set(LED_COLOUR[led]); }

  /** The arm where Grasp Assist's script puts it (URDF joint angles from coco_lab.arm). */
  setArm(row: Record<string, number>) { this.arm = row; this.bend(row); }
  private arm: Record<string, number> = {};
  /** V10: Home's picture shows COCO with its arm raised; it folds while the camera flies in behind it. Presentation only. */
  private raised: readonly [number, number] | null = null;
  private fold() {
    const { cam } = this, up = cam.mode === 'scene' ? cam.scene?.(cam.camera.aspect).arm ?? null : this.raised;
    if (!up && !this.raised) return;
    const [joint1, joint2] = [this.arm.joint1 ?? 0, this.arm.joint2 ?? 0].map((rest, i) => (up ? up[i] + (rest - up[i]) * cam.flown : rest));
    this.raised = cam.flown < 1 ? up : null;
    this.bend({ joint1, joint2 });
  }
  private bend(row: Record<string, number>) {
    for (const [k, joint] of ARM_JOINTS) {
      const j = this.joints.get(joint);
      if (j && typeof row[k] === 'number') j.q.quaternion.setFromAxisAngle(j.axis, row[k]);
    }
  }

  private candRings: THREE.Group = new THREE.Group();
  /**
   * Robot vision: Grasp Assist's candidates, each ringed by its verdict. Pickable: a green ring
   * and a tick; refused: a red ring and a cross (shape carries the meaning, not only colour).
   */
  setCandidates(rows: { object_id: string; reason: string }[]) {
    if (!this.candRings.parent) this.scene.add(this.candRings);
    for (const c of [...this.candRings.children]) { this.candRings.remove(c); c.traverse((o) => { const m = o as THREE.Mesh<THREE.BufferGeometry, THREE.Material>; m.geometry?.dispose(); m.material?.dispose(); }); }
    if (this.view !== 'sim') return;
    for (const r of rows) {
      const m = this.objects.get(r.object_id);
      if (!m) continue;
      const g = this.verdict(!r.reason);
      g.position.set(m.position.x, m.position.y, m.position.z + 0.006);
      this.candRings.add(g);
    }
  }
  private verdict(ok: boolean) {
    const g = new THREE.Group(), color = ok ? 0x34d399 : 0xef4444;
    g.add(new THREE.Mesh(new THREE.RingGeometry(0.11, 0.135, 32), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false })));
    const mark = new THREE.Group();
    const bar = (w: number, h: number, x: number, y: number, rot: number) => { const b = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, depthWrite: false, side: THREE.DoubleSide })); b.position.set(x, y, 0); b.rotation.z = rot; mark.add(b); };
    if (ok) { bar(0.05, 0.014, -0.012, -0.004, -Math.PI / 4); bar(0.09, 0.014, 0.018, 0.008, Math.PI / 4); }
    else { bar(0.09, 0.014, 0, 0, Math.PI / 4); bar(0.09, 0.014, 0, 0, -Math.PI / 4); }
    mark.position.set(0.19, 0, 0.003);
    g.add(mark);
    return g;
  }

  /** The catalog objects (placed or carried) where Grasp Assist says they are. */
  setObjects(catalog: Map<string, ObjectView>, rows: [string, number, number, number, string][]) {
    for (const [id, x, y, z, status] of rows) {
      let m = this.objects.get(id);
      const it = catalog.get(id);
      if (!it) continue;
      if (!m) {
        const g = it.shape === 'cylinder' ? new THREE.CylinderGeometry(it.diameter! / 2, it.diameter! / 2, it.height, 18).rotateX(Math.PI / 2).translate(0, 0, it.height / 2)
          : new THREE.BoxGeometry(it.size![0], it.size![1], it.size![2]).translate(0, 0, it.size![2] / 2);
        m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: OBJECT_COLOURS[it.colour] ?? 0xcccccc, roughness: 0.35, metalness: it.colour === 'silver' ? 0.8 : 0.3 }));
        m.castShadow = this.tier === 'high';
        m.name = `object:${id}`;
        this.objects.set(id, m);
        this.scene.add(m);
        if (this.day) {
          const night = m.material as THREE.MeshStandardMaterial;
          this.coats.push({ mesh: m, night, day: thingCoat(night.color) });
          this.light();
        }
      }
      // a carried object is drawn under the gripper (the model carries it in x, y; presentation height)
      m.position.set(x, y, status === 'carried' ? z + 0.04 : z);
      this.day?.stand(id, it.shape === 'cylinder' ? [it.diameter! / 2, it.diameter! / 2] : [it.size![0] / 2, it.size![1] / 2], status === 'carried' ? null : m.position);
    }
  }

  /** Highlight the object GRAB would take, and how far along the approach is (0..1; null hides the ring). */
  setTarget(id: string | null, progress: number | null) {
    const m = id ? this.objects.get(id) : undefined;
    if (this.day) {
      if (m) m.geometry.computeBoundingBox();
      this.day.setTarget(m ? m.position : null, m ? m.geometry.boundingBox!.max.z : 0, progress);
      return;
    }
    for (const x of [this.marker, this.ring, this.ringFill, this.beam]) x.visible = !!m && this.view === 'game';
    if (!m || this.view !== 'game') return;
    const p = m.position;
    this.beam.position.set(p.x, p.y, p.z);
    const top = (m.geometry.boundingBox ?? (m.geometry.computeBoundingBox(), m.geometry.boundingBox!)).max.z;
    const bob = Math.sin(this.clock * 3) * 0.03;
    this.marker.position.set(p.x, p.y, p.z + top + 0.18 + bob);
    this.ring.position.set(p.x, p.y, p.z + 0.004);
    this.ringFill.position.set(p.x, p.y, p.z + 0.005);
    (this.ring.material as THREE.MeshBasicMaterial).opacity = 0.55 + 0.35 * Math.sin(this.clock * 4);
    if (progress !== null) {
      this.ringFill.visible = true;
      this.ringFill.geometry.dispose();
      this.ringFill.geometry = new THREE.RingGeometry(0.21, 0.25, 40, 1, Math.PI / 2, Math.max(0.001, progress * Math.PI * 2));
    } else this.ringFill.visible = false;
  }

  private dropStrong = false;
  /** The drop zone that is the target glows (stronger, pulsing, while COCO carries the object). */
  setDropZone(id: string | null, strong = false) {
    this.dropStrong = strong;
    for (const [zid, m] of this.world?.dropZones ?? []) m.visible = zid === id && this.view === 'game';
  }

  setActors(rows: [string, number, number, number][]) {
    for (const [id, x, y, yaw] of rows) {
      const g = this.actors.get(id);
      g?.position.set(x, y, 0);
      g?.rotation.set(0, 0, yaw);
      const b = g?.getObjectByName('beacon') as THREE.Mesh | undefined;
      if (b) (b.material as THREE.MeshStandardMaterial).emissiveIntensity = Math.sin(this.clock * 9 + x) > 0 ? 3 : 0.3;
      const d = this.dayActors.get(id);
      if (!d) continue;
      const { x: px, y: py } = d.position, jump = Math.hypot(x - px, y - py) > 1;   // its first place, or a restart
      d.userData = { from: jump ? [x, y, yaw] : [px, py, d.rotation.z], to: [x, y, yaw], at: this.clock };
    }
  }
  /** V9: what is drawn of each forklift and person besides its shadow, and the box it fills in its own frame */
  private readonly bodies: { of: THREE.Object3D; body: THREE.Mesh<THREE.BufferGeometry, THREE.Material>; box: THREE.Box3; seen: number }[] = [];
  /**
   * V10: a person or a forklift between the camera and COCO becomes see-through, and only one that the camera is about to be inside of goes. Whatever else stands
   * beside COCO is there to be seen, however near: its laser shows it too. (Until V10 all that came near the camera dissolved into dots.)
   */
  private readonly sight = new THREE.Ray();
  private readonly met = new THREE.Vector3();
  private thin(dt: number) {
    const eye = this.cam.camera.position, [x, y] = this.pose;
    for (const b of this.bodies) {
      const inside = (v: THREE.Vector3) => v.sub(b.of.position).applyAxisAngle(b.of.up.set(0, 0, 1), -b.of.rotation.z), from = inside(this.sight.origin.copy(eye)), way = inside(this.sight.direction.set(x, y, this.z + 0.18)).sub(from), far = way.length();
      way.normalize();
      const between = far > 0.3 && !!this.sight.intersectBox(b.box, this.met) && this.met.distanceTo(from) < far - 0.25;
      const wanted = Math.min(between ? 0.3 : 1, THREE.MathUtils.smoothstep(b.box.distanceToPoint(from), 0.02, 0.16));
      b.seen += (wanted - b.seen) * (dt ? Math.min(1, dt * 9) : 1);
      b.body.material.opacity = b.seen; b.body.visible = b.seen > 0.02;
      b.body.material.depthWrite = b.seen > 0.95;   // (the beams behind it are seen through it too)
    }
  }
  /** V9: a forklift or a person moves from the last tick's place to this one's over one tick (0.1 s), as COCO is drawn. */
  private glide(d: THREE.Object3D) {
    const { from, to, at } = d.userData as { from?: number[]; to: number[]; at: number };
    if (!from) return;
    const f = Math.min(1, (this.clock - at) / 0.1);
    d.position.set(from[0] + (to[0] - from[0]) * f, from[1] + (to[1] - from[1]) * f, 0);
    d.rotation.z = from[2] + Math.atan2(Math.sin(to[2] - from[2]), Math.cos(to[2] - from[2])) * f;
  }

  /** A flat ribbon along a polyline, just above the floor. */
  private ribbon(mesh: THREE.Mesh, pts: [number, number][], width: number, z: number) {
    mesh.geometry.dispose();
    if (pts.length < 2) { mesh.geometry = nothing(); return; }
    const pos: number[] = [];
    for (let k = 0; k + 1 < pts.length; k++) {
      const [a, b] = [pts[k], pts[k + 1]];
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = (-dy / l) * width / 2, ny = (dx / l) * width / 2;
      pos.push(a[0] + nx, a[1] + ny, z, a[0] - nx, a[1] - ny, z, b[0] + nx, b[1] + ny, z, b[0] + nx, b[1] + ny, z, a[0] - nx, a[1] - ny, z, b[0] - nx, b[1] - ny, z);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    mesh.geometry = g;
  }

  // G2.2: a thin line (the prompt: "the global plan as a thin line"), G1's colour
  /** R5.3: draw (or clear) the Model vs LIVE paths */
  setCompare(model: [number, number][] | null, live: [number, number][] | null) {
    this.day?.setCompare(model, live);
    this.ribbon(this.modelLine, model ?? [], 0.03, 0.02);
    this.ribbon(this.liveLine, live ?? [], 0.03, 0.025);
  }
  setPlan(pts: [number, number][]) { this.planPts = pts; if (this.day) this.day.setPlan(pts); else this.ribbon(this.planLine, pts, 0.035, 0.012); }
  private planPts: [number, number][] = [];
  private ghostOn = false;
  private goalAt: [number, number] | null = null;
  setGhost(pts: [number, number][] | null) {
    this.ghostOn = !!pts;
    this.ghostLine.visible = !!pts && this.view === 'game';
    this.ghostChevrons.count = 0;
    if (!pts) return;
    this.ribbon(this.ghostLine, pts, 0.014, 0.011);
    // a chevron every 0.7 m, pointing along the route
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), z = new THREE.Vector3(0, 0, 1), one = new THREE.Vector3(1, 1, 1);
    let carry = 0.35, n = 0;
    for (let k = 0; k + 1 < pts.length && n < 400; k++) {
      const [a, b] = [pts[k], pts[k + 1]], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
      q.setFromAxisAngle(z, Math.atan2(dy, dx));
      let s = carry;
      for (; s < l && n < 400; s += 0.7) this.ghostChevrons.setMatrixAt(n++, m.compose(new THREE.Vector3(a[0] + dx * s / l, a[1] + dy * s / l, 0.013), q, one));
      carry = s - l;
    }
    this.ghostChevrons.count = n;
    this.ghostChevrons.instanceMatrix.needsUpdate = true;
  }
  setGoal(xy: [number, number] | null) { this.goalAt = xy; this.day?.setGoal(xy); this.goalPin.visible = !!xy && this.view === 'game' && !this.day; if (xy) this.goalPin.position.set(xy[0], xy[1], 0); }

  /** The model's costmap cells (coco_lab.costmap), for SIM's Global and Local Costmap displays. */
  costmapCells(rows: ArrayLike<number>, cols: ArrayLike<number>, costs: ArrayLike<number>) {
    this.sim?.costs?.apply(rows, cols, costs);
  }

  /**
   * One tick's scan: GAME's faint rays (every 4th beam) and hits from the drawn lidar; SIM's
   * LaserScan, Path, TF and goal from the model's ROS-shaped state at that tick.
   */
  setScan(ranges: Float32Array, angles: { min: number; max: number; samples: number }, mount: [number, number, number], rangeMax: number,
    ros?: { tf: TFMessage | null; tickPose: [number, number, number]; v: number; w: number; goal: [number, number] | null }) {
    if (this.view === 'sim') {
      if (this.sim && ros) this.sim.update({ pose: ros.tickPose, z: this.z, v: ros.v, w: ros.w, ranges, tf: ros.tf, plan: this.planPts.slice(1), goal: ros.goal });
      return;
    }
    const [x, y, th] = ros?.tickPose ?? this.pose;
    const ox = x + mount[0] * Math.cos(th) - mount[1] * Math.sin(th), oy = y + mount[0] * Math.sin(th) + mount[1] * Math.cos(th);
    if (this.day) { this.day.senses.scan(ranges, angles, [ox, oy, this.scanAt.z], th, rangeMax); return; }
    const z = this.z + 0.02;
    const n = ranges.length, step = (angles.max - angles.min) / Math.max(1, angles.samples - 1);
    const rays: number[] = [], hits: number[] = [];
    for (let k = 0; k < n; k += 2) {
      if (!(Number.isFinite(ranges[k]) && ranges[k] < rangeMax)) continue;
      const a = th + angles.min + k * step;
      const px = ox + ranges[k] * Math.cos(a), py = oy + ranges[k] * Math.sin(a);
      hits.push(px, py, z + 0.01);
      if (k % 16 === 0) rays.push(ox, oy, z, px, py, z);
    }
    this.rays.geometry.dispose();
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rays, 3)); this.rays.geometry = rg;
    this.hits.geometry.dispose();
    const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(hits, 3)); this.hits.geometry = hg;
  }

  /**
   * G1.11: compile every material's program before play, hidden ones included (the target
   * marker, the ghost's chevrons, Robot vision...): a first use in play compiled its shader
   * in that frame (measured: one 467 ms frame when AUTO first showed the plan).
   */
  async precompile() {
    if (this.day) { await this.precompileDay(); return; }
    const hidden: THREE.Object3D[] = [];
    this.scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
    try {
      const r = this.renderer as THREE.WebGLRenderer & { compileAsync?: (s: THREE.Object3D, c: THREE.Camera) => Promise<unknown> };
      if (r.compileAsync) await r.compileAsync(this.scene, this.cam.camera);
      else r.compile(this.scene, this.cam.camera);
    } finally {
      for (const o of hidden) o.visible = false;
    }
  }

  private static readonly parts = (o: THREE.Object3D): THREE.Object3D[] => { let lit = false; o.traverse((c) => { lit ||= c !== o && (c as THREE.Light).isLight; }); return lit ? o.children.flatMap(GameRenderer.parts) : [o]; };
  /** V9: one of each mark that is made only when it is needed: kept, so that its shader stays */
  private later: THREE.Object3D | null = null;
  /**
   * V9: the same for 'day': what driving can show, and nothing of the engineer's view.
   * (Hidden objects' materials are compiled too; hidden lights are not counted, as they are not when a frame is drawn. But the lights
   * inside what is compiled are counted a second time, so anything with a light in it is handed over part by part.)
   */
  private async precompileDay() {
    const view = this.view, r = this.renderer, cam = this.cam.camera, { parts } = GameRenderer;
    this.later ??= new THREE.Group().add(this.day!.samples(), new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), thingCoat(0xffffff)));   // (the things come with the model's first tick)
    this.view = 'game'; this.light();
    const jobs = [this.world?.group, this.robot, this.day!.group, ...this.dayActors.values(), ...this.objects.values(), this.later].flatMap((o) => (o ? parts(o) : [])).map((o) => r.compileAsync(o, cam, this.scene));
    this.view = view; this.light();
    await Promise.all(jobs);
  }
  /**
   * V10: the engineer's view, made when somebody asks for it and beside the drive: its shapes, and the programs that draw them. Whoever asked changes the
   * view when they are there. (Until V9 they were made before every drive, and the world waited for them.)
   */
  private engineer: Promise<unknown> | null = null;
  prepareSim(): Promise<unknown> {
    if (!this.day) return Promise.resolve();
    return (this.engineer ??= (() => {
      this.makeSim();
      const view = this.view, r = this.renderer, cam = this.cam.camera;
      this.view = 'sim'; this.light();
      const jobs = [this.sim?.group, this.robot, this.candRings, this.modelLine, this.liveLine, ...this.actors.values(), ...this.objects.values()].flatMap((o) => (o ? GameRenderer.parts(o) : [])).map((o) => r.compileAsync(o, cam, this.scene));
      this.view = view; this.light();
      return Promise.all(jobs);
    })());
  }
  /** V10: one picture with all there is, seen or not: shapes and pictures go to the graphics chip now, and not in the moment COCO first turns towards them. */
  drawAll() {
    const outside: THREE.Object3D[] = [];
    this.scene.traverse((o) => { if (o.frustumCulled) { outside.push(o); o.frustumCulled = false; } });
    this.frame(0);
    for (const o of outside) o.frustumCulled = true;
  }

  /**
   * How high COCO stands and how it leans (z, pitch, roll): the model's own numbers. V9: World Spec v1 has ramps but gives them no
   * height, so there the model sends none and COCO would be drawn inside a ramp it has driven on to: it takes them from the
   * ramp in the picture, at its wheels, as the model does where it has them (coco_lab/terrain.py: 0.18 m by 0.274 m).
   */
  private standing(): [number, number, number] {
    const [x, y, th] = this.pose, c = Math.cos(th), s = Math.sin(th), on = (ahead: number, left: number) => this.day!.ground.on(x + ahead * c - left * s, y + ahead * s + left * c)[0];
    if (!this.day || this.view === 'sim' || this.z || this.tilt[0] || this.tilt[1]) return [this.z, ...this.tilt];
    return [on(0, 0), Math.atan2(on(-0.09, 0) - on(0.09, 0), 0.18), Math.atan2(on(0, 0.137) - on(0, -0.137), 0.274)];
  }

  /** Draw one frame; `dt` in seconds. */
  frame(dt: number) {
    this.clock += dt;
    const [x, y, th] = this.pose;
    if (!this.day) for (const m of this.world?.dropZones.values() ?? []) if (m.visible) (m.material as THREE.MeshBasicMaterial).opacity = this.dropStrong ? 0.32 + 0.18 * Math.sin(this.clock * 4) : 0.14;
    if (this.view === 'sim') this.sim?.follow(this.pose, this.z);
    const [z, pitch, roll] = this.standing();
    this.robot.position.set(x, y, z);
    for (const d of this.dayActors.values()) this.glide(d);
    if (this.stackGhost?.visible) {
      const f = Math.min(1, (this.clock - this.ghostAt) / 0.1), a = this.ghostFrom, b = this.ghostTo;
      this.stackGhost.position.set(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, 0);
      this.stackGhost.rotation.set(0, 0, a[2] + Math.atan2(Math.sin(b[2] - a[2]), Math.cos(b[2] - a[2])) * f);
    }
    this.robot.rotation.set(roll, pitch, th, 'ZYX');
    // wheels turn at the model's own wheel speed
    for (const w of this.wheels) {
      this.wheelAngle[w.side] += this.wheelSpeed[w.side] * dt;
      const j = this.joints.get(w.name);
      if (j) j.q.quaternion.setFromAxisAngle(j.axis, w.sign * this.wheelAngle[w.side]);
    }
    if (this.tier === 'high') { this.key.position.set(x - 5, y - 8, 14); this.key.target.position.set(x, y, 0); }
    this.cam.update(dt, this.pose, z, this.speed);
    this.fold();
    this.thin(dt);
    // G2.9: tactical is a cut-away (Gautham's review: tall fences hid the maze): the world drawn at
    // TACTICAL_CUT of its height, and no headlight beam (from above it read as haze). Presentation only.
    const cut = this.cam.mode === 'tactical' && this.view === 'game';
    if (this.world) this.world.group.scale.z = cut ? TACTICAL_CUT : 1;
    if (this.day) this.day.laid.scale.z = cut ? TACTICAL_CUT : 1;
    this.cone.visible = this.view !== 'sim' && !cut && !this.day;
    // G2.9 (Gautham's review: the plan ran through the gauge): with the camera behind COCO, the routes
    // are drawn only from COCO's depth on, so the part between the camera and COCO never crosses the HUD
    const behind = this.view === 'game' && (this.cam.mode === 'chase' || this.cam.mode === 'orbit');
    if (behind) {
      // the view depth of COCO's own floor point: the route between it and the camera fades out
      this.cam.camera.updateMatrixWorld();
      const d = -this.routeProbe.set(this.robot.position.x, this.robot.position.y, 0).applyMatrix4(this.cam.camera.matrixWorldInverse).z;
      this.routeNear.value = Math.max(0.01, d - 0.05);
    } else this.routeNear.value = 0;
    if (this.view === 'sim' && this.sim) { this.cam.camera.updateMatrixWorld(); this.sim.layoutLabels(this.cam.camera, this.canvas.clientWidth, this.canvas.clientHeight, Math.round(Math.min(16, Math.max(12, this.canvas.clientHeight * 0.018)))); }
    // a camera above the roof (tactical, a high orbit) sees through it; fog thins with height
    const above = this.cam.camera.position.z > Math.min(this.ceiling, 5.4) - 0.3;
    for (const m of this.overheadMeshes) m.visible = !above;
    // SIM has no fog (RViz has none): its density is 0, never removed (that would recompile every material)
    if (this.scene.fog instanceof THREE.FogExp2) this.scene.fog.density = this.view === 'sim' ? 0 : this.fogDensity * (above ? 0.25 : 1);
    this.renderer.info.reset();
    // G2.9: SIM draws without the high tier's post passes (RViz has none; the output pass's tone
    // mapping washed SIM's flat colours out): ACES stays on lit materials, as on every tier
    if (this.day && this.view === 'game') {
      if (this.scanner) { this.robot.updateMatrixWorld(); this.day.senses.follow(this.scanner.getWorldPosition(this.scanAt), this.renderer.getPixelRatio()); }
      GLOW.value = this.canvas.height / (2 * Math.tan((this.cam.camera.fov * Math.PI) / 360));
      if (this.mirror) nearLamps(this.mirror.look, this.cam.camera);
      this.day.frame(this.pose, this.cam.camera, this.canvas.clientHeight);
    }
    if (this.composer && this.view !== 'sim') this.composer.render(dt);
    else this.renderer.render(this.scene, this.cam.camera);
    this.stats.draws = this.renderer.info.render.calls;
  }

  /** V10: how long the graphics chip needs for one picture (ms), measured by drawing one: its programs are made already. */
  async costs(): Promise<number> {
    const gl = this.renderer.getContext() as WebGL2RenderingContext, from = performance.now();
    this.frame(0);
    const done = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!done) return 0;
    gl.flush();
    while (gl.getSyncParameter(done, gl.SYNC_STATUS) !== gl.SIGNALED && performance.now() - from < 1000) await new Promise((ok) => setTimeout(ok, 4));
    gl.deleteSync(done);
    return performance.now() - from;
  }

  /** v8.0.1 (D3): the world's raised floor (decks and ramps), which a click can land on */
  private floors: Raised[] = [];
  /** Floor point under a canvas pixel (for a tap or click goal), or null: the nearest deck top or ramp slope under it, else the floor (D3). */
  pick(px: number, py: number): [number, number] | null {
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((px - r.left) / r.width) * 2 - 1, -((py - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.cam.camera);
    const { origin: o, direction: d } = ray.ray, hit = floorHit(this.floors, [o.x, o.y, o.z], [d.x, d.y, d.z]);
    return hit ? [hit[0], hit[1]] : null;
  }

  dispose() {
    this.gone = true;
    this.world?.dispose();
    this.sim?.dispose();
    this.composer?.dispose();
    this.day?.dispose();
    this.hall?.dispose(); this.mirror?.dispose();
    this.leaving.abort();
    this.renderer.dispose();
    this.renderer.forceContextLoss();   // V10: Home makes a drive ready at every visit; a browser gives the memory of one that was left back only when it has too many
  }
}
