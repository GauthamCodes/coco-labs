// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * G1.4: Play's cameras. Presentation only (invariant 11): they read the pose
 * the model produced and never write anything back.
 *
 * - chase (default): behind and above COCO on a boom of fixed length, spring-damped.
 *   G1.12 (Gautham, 2026-10-22): COCO is framed in the upper-middle third of the
 *   screen (its centre at CHASE.screenY, clear of the bottom HUD), the boom never
 *   comes closer than CHASE.minDist nor lower than CHASE.minHeight, and when a wall
 *   would block the view the boom swings UP (the camera tilting down) instead of
 *   moving in -- ray-cast against the world's render meshes; only when no elevation
 *   has room at minDist does it shorten (never through a wall);
 * - tactical: top-down, for planning (the minimap's big brother);
 * - orbit: free, two-finger orbit and pinch zoom, mouse drag and wheel;
 * - V9: the 'day' look has its own chase (DAY_CHASE): close behind COCO and low, with a lens
 *   that suits the shape of the screen, under the same rule about walls;
 * - rviz (G2.2, SIM view only; not in CAM's cycle): RViz's Orbit view -- a focal point on
 *   base_link (plus a pan), drag to orbit, wheel or pinch to zoom, right-drag, shift-drag or two
 *   fingers to pan; no wall pulls it in (RViz's camera sees through geometry).
 *
 * No shake, no bob (README §5.6). Mode changes blend over BLEND_S seconds
 * (a straight cut under reduced motion).
 */

import * as THREE from 'three';

/** 'scene' (V10): Home's first scene, a camera that stands still until COCO is driven (`Scene`) */
export type CamMode = 'chase' | 'tactical' | 'orbit' | 'rviz' | 'scene';
/** Where a camera stands and what it looks at (m, map frame), its lens (degrees, up and down), and how COCO holds its arm there (its two joints, rad). */
export interface Scene { from: readonly [number, number, number]; to: readonly [number, number, number]; fov: number; arm?: readonly [number, number] }
const FOV = 58;
/** G2.9: tactical's lens (deg) and how much higher it sits, so `tactical.h` still frames the same ground */
export const TACTICAL_FOV = 24;
export const TACTICAL_LIFT = Math.tan((FOV * Math.PI) / 360) / Math.tan((TACTICAL_FOV * Math.PI) / 360);
export const CAM_MODES: CamMode[] = ['chase', 'tactical', 'orbit'];
export const BLEND_S = 0.4;
/** V10: how long the flight from Home's first scene to behind COCO takes (s). */
export const FLIGHT_S = 1.3;
/**
 * Chase framing (G1.12): the boom's length and its least length (m), its resting elevation
 * (rad), the elevations it may swing up to, the camera's least height above the floor (m),
 * where COCO's centre sits on screen (NDC y: +1 top, -1 bottom; +0.2 is 40 % down), COCO's
 * centre and head heights (m), its half-width for the side rays (m), the springs (1/s) and the gap
 * kept from a wall's face (m).
 */
export const CHASE = {
  dist: 2.1, minDist: 1.7, elev: 0.55, elevs: [0.55, 0.7, 0.87, 1.05, 1.22, 1.4, 1.53], minHeight: 1.2,
  screenY: 0.2, bodyZ: 0.2, headZ: 0.25, shoulder: 0.2, k: 6, kYaw: 4.5, nearPad: 0.12,
};

/**
 * V9: the 'day' chase, on [a phone held upright, a desktop, a phone on its side]; other shapes lie between. High enough that a
 * path on the floor can be read, low enough that what COCO drives towards stays in the picture, and near enough that COCO is
 * about 40 % of an upright screen's width and a quarter of a wide one's. The lens is given by its width, not its height, which
 * keeps those shares.
 * `shape` is width / height, `lens` the tangent of half the horizontal field of view, `dist` the boom (m), `elev` how far
 * it is raised (rad), `screenY` where COCO's middle sits (NDC): below the screen's middle, clear of the controls; `side` how far
 * the camera stands to COCO's right (rad), so that the arm is not before the path. Before a
 * wall the boom rises, up to `top`, in steps of `step`, and grows by `grow` on the way, so that from above there is still
 * a way ahead to see. `enough` is the part of the boom that must always have room: below it the rise is immediate.
 */
export const DAY_CHASE = {
  shape: [0.48, 1.65, 2.2], lens: [0.348, 0.87, 1.02], dist: [1.54, 1.3, 1.2], elev: [0.507, 0.481, 0.45], screenY: [-0.38, -0.54, -0.5], side: 0.03,
  headZ: 0.2, shoulder: 0.2, top: 1.5, step: 0.09, grow: 0.6, enough: 0.7, kYaw: 4.5,
};

/**
 * V10: the same on a phone held sideways, for its three shapes: 16 to 9, 915 x 412 (the whole screen) and 710 x 269 (in a browser's tab). There it is the main
 * view, under two thumbs: COCO nearer, so that it is 22 % of the width, and the camera lower, so that what is ahead stays in a picture that is this low.
 */
export const HAND_CHASE = { shape: [1.78, 2.22, 2.64], lens: [0.9, 0.95, 1], dist: [0.9, 0.85, 0.82], elev: [0.42, 0.38, 0.32], screenY: [-0.22, -0.18, -0.07],
  /** and from above, before a wall, COCO stands lower in the picture: there is less way ahead to see, and the words at the top must not cover what it drives to */
  above: [-0.5, -0.5, -0.4] };

/**
 * Where the day chase's lines of sight begin, besides COCO's head: how far to its left, behind its middle, and up (m). They lie
 * closer together than a rack's post is wide (9 cm), and some begin low at COCO's back, which a shelf 25 cm above the floor can hide.
 */
const SIGHT: readonly (readonly [number, number, number])[] = [
  ...[-1, -2 / 3, -1 / 3, 1 / 3, 2 / 3, 1].map((k) => [k * DAY_CHASE.shoulder, 0, DAY_CHASE.headZ] as const),
  ...[-1, -0.5, 0, 0.5, 1].map((k) => [k * 0.16, 0.16, 0.06] as const),
];

const approach = (dt: number, k: number) => 1 - Math.exp(-k * dt);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** How far along `dir` a box begins (m) and how squarely it is met there (a cosine); null if it is missed, or if `from` is in it. */
function meets(b: THREE.Box3, from: THREE.Vector3, dir: THREE.Vector3): [number, number] | null {
  let near = 0, far = Infinity, square = 1;
  for (const k of ['x', 'y', 'z'] as const) {
    if (Math.abs(dir[k]) < 1e-9) { if (from[k] <= b.min[k] || from[k] >= b.max[k]) return null; continue; }
    const u = (b.min[k] - from[k]) / dir[k], v = (b.max[k] - from[k]) / dir[k];
    if (Math.min(u, v) > near) { near = Math.min(u, v); square = Math.abs(dir[k]); }
    far = Math.min(far, Math.max(u, v));
    if (near >= far) return null;
  }
  return near > 0 ? [near, square] : null;
}

export class GameCamera {
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 200);
  mode: CamMode = 'chase';
  reducedMotion = false;
  /** V9: the 'day' look's chase and lens */
  day = false;
  /** V10: on a phone, which is held sideways to drive */
  hand = false;
  /** the chase rig's sprung state */
  private rig = { x: 0, y: 0, z: 0, yaw: 0, back: CHASE.dist, elev: CHASE.elev, init: false };
  /** orbit: yaw, pitch, distance about the target */
  readonly orbit = { yaw: -Math.PI / 2, pitch: 0.55, dist: 3.2 };
  /** tactical: a top-down view centred where the person dragged it (or on COCO) */
  readonly tactical = { x: 0, y: 0, h: 14, follow: true };
  /** G2.2 SIM: RViz's Orbit view about base_link (+ a pan, m), its yaw, pitch and distance */
  readonly rviz = { yaw: -2.2, pitch: 0.75, dist: 7, px: 0, py: 0 };
  private blend: { pos: THREE.Vector3; quat: THREE.Quaternion; fov: number; at: number; t: number; over: number } | null = null;
  /** V10: a device that cannot draw a movement smoothly gets a cut */
  cuts = false;
  /** V10: where the camera of the first scene stands, for this shape of screen */
  scene: ((aspect: number) => Scene) | null = null;
  /** V10: whether it is on its way from there to behind COCO */
  get flying() { return !!this.blend && this.blend.over === FLIGHT_S; }
  /** and how far: 0 while it stands in the first scene, 1 once it is behind COCO */
  flown = 1;
  private readonly ray = new THREE.Raycaster();
  /** COCO's middle, which the orbit turns about */
  private readonly about = new THREE.Vector3();
  /** what the chase camera may not see through (the world's tall render meshes) */
  colliders: THREE.Object3D[] = [];
  /** V9: the same as boxes, for the 'day' chase (`solids`) */
  private known: { of: THREE.Object3D[]; boxes: THREE.Box3[] } | null = null;
  /** the last chase pull-in distance (m) and boom elevation (rad), for tests */
  lastPull = 0;
  lastElev: number = CHASE.elev;

  constructor() { this.camera.up.set(0, 0, 1); }

  setAspect(w: number, h: number) { this.camera.aspect = w / Math.max(1, h); this.camera.updateProjectionMatrix(); }

  setMode(mode: CamMode) {
    if (mode === this.mode) return;
    // V9: in the day, free looking starts close, over COCO's shoulder
    if (this.day && mode === 'orbit') Object.assign(this.orbit, { yaw: this.rig.yaw + Math.PI - 0.6, pitch: 0.32, dist: 1.2 });
    if (mode === 'scene') this.blend = null;   // a picture was taken from there: the world stands in it at once
    else if (!this.reducedMotion && !this.cuts) this.blend = { pos: this.camera.position.clone(), quat: this.camera.quaternion.clone(), fov: this.camera.fov, at: performance.now(), t: 0, over: this.mode === 'scene' ? FLIGHT_S : BLEND_S };
    this.mode = mode;
    if (mode === 'tactical') this.tactical.follow = true;
  }

  next(): CamMode { const m = CAM_MODES[(CAM_MODES.indexOf(this.mode) + 1) % CAM_MODES.length]; this.setMode(m); return m; }

  /** Pan the tactical view by a screen drag (m), or orbit by (dyaw, dpitch). */
  drag(dx: number, dy: number) {
    if (this.mode === 'tactical') { this.tactical.follow = false; this.tactical.x -= dx * this.tactical.h / 600; this.tactical.y += dy * this.tactical.h / 600; }
    else if (this.mode === 'rviz') { this.rviz.yaw -= dx * 0.006; this.rviz.pitch = Math.min(1.55, Math.max(0.05, this.rviz.pitch + dy * 0.005)); }
    else { this.free(); this.orbit.yaw -= dx * 0.006; this.orbit.pitch = Math.min(1.45, Math.max(0.12, this.orbit.pitch + dy * 0.005)); }
  }

  zoom(factor: number) {
    if (this.mode === 'tactical') this.tactical.h = Math.min(60, Math.max(4, this.tactical.h * factor));
    else if (this.mode === 'rviz') this.rviz.dist = Math.min(80, Math.max(0.4, this.rviz.dist * factor));
    else { this.free(); this.orbit.dist = Math.min(30, Math.max(0.8, this.orbit.dist * factor)); }
  }

  /** A drag or a pinch leaves the chase for the orbit; in the day it starts where the camera is, so it turns the view a person has. */
  private free() {
    if (this.mode !== 'chase') return;
    this.setMode('orbit');
    const from = this.camera.position.clone().sub(this.about), dist = from.length();
    if (this.day) Object.assign(this.orbit, { yaw: Math.atan2(from.y, from.x), pitch: Math.asin(from.z / dist), dist });
  }

  /** V9: the lens and the boom for this shape of screen. */
  private framing() {
    const a = this.camera.aspect, D = this.hand && a > 1 ? HAND_CHASE : DAY_CHASE, k = a < D.shape[1] ? 0 : 1, t = Math.min(1, Math.max(0, (a - D.shape[k]) / (D.shape[k + 1] - D.shape[k])));
    const mix = (v: number[]) => v[k] + (v[k + 1] - v[k]) * t;
    return { fov: (2 * Math.atan(mix(D.lens) / a) * 180) / Math.PI, dist: mix(D.dist), elev: mix(D.elev), screenY: mix(D.screenY), above: mix('above' in D ? D.above : D.screenY) };
  }

  /**
   * V9: the boxes of all that the camera may not see through, once per world. The day chase looks along up to a hundred lines a
   * frame, and only the few boxes near COCO matter: that costs a tenth of a ray through every part of the hall.
   */
  private solids(): THREE.Box3[] {
    if (this.known?.of !== this.colliders) {
      const boxes: THREE.Box3[] = [], m = new THREE.Matrix4();
      for (const o of this.colliders as THREE.InstancedMesh[]) {
        o.geometry.computeBoundingBox();
        for (let k = 0; k < o.count; k++) { o.getMatrixAt(k, m); boxes.push(o.geometry.boundingBox!.clone().applyMatrix4(m)); }
      }
      this.known = { of: this.colliders, boxes };
    }
    return this.known.boxes;
  }

  /** V9: the 'day' chase. Before a wall the boom rises, and only if no height has room does it shorten: never through it. */
  private dayChase(dt: number, [x, y, th]: [number, number, number], z: number) {
    const D = DAY_CHASE, r = this.rig, f = this.framing(), cam = this.camera;
    if (!r.init) Object.assign(r, { yaw: th, elev: f.elev, back: f.dist, init: true });
    r.yaw += wrap(th - r.yaw) * (this.reducedMotion ? 1 : approach(dt, D.kYaw));
    const look = r.yaw + D.side, fx = Math.cos(look), fy = Math.sin(look);
    const at = ([left, back, up]: readonly [number, number, number]) => new THREE.Vector3(x - back * fx - left * fy, y - back * fy + left * fx, z + up);
    const head = new THREE.Vector3(x, y, z + D.headZ), heads = [head, ...SIGHT.map(at)];
    const dirAt = (e: number, yaw = look) => new THREE.Vector3(-Math.cos(e) * Math.cos(yaw), -Math.cos(e) * Math.sin(yaw), Math.sin(e));
    const reach = (e: number) => f.dist * (1 + (D.grow * (e - f.elev)) / (D.top - f.elev));
    const close = this.solids().filter((b) => b.distanceToPoint(head) < f.dist * (1 + D.grow) + 0.6);
    // (the camera itself keeps off a wall; beside it, a line only has to reach as far)
    const clear = (h: THREE.Vector3, dir: THREE.Vector3, len: number) => close.reduce((l, b) => {
      const at = meets(b, h, dir);
      return at ? Math.min(l, at[0] - (h === head ? CHASE.nearPad / Math.max(0.2, at[1]) : 0)) : l;
    }, len);
    const room = (e: number, yaw?: number) => { const dir = dirAt(e, yaw), len = reach(e); return Math.min(...heads.map((h) => clear(h, dir, len))) / len; };
    // the lowest height with room for enough of the boom where it is, and the lowest with room for all of it both there and
    // where COCO's turn is taking it: so it has risen by the time it comes to a wall's edge
    const turning = Math.abs(wrap(th - r.yaw)) > 0.02;
    let whole: number | null = null, enough: number | null = null, best = { e: f.elev, part: -Infinity };
    for (let k = 0; whole === null && f.elev + (k - 1) * D.step < D.top; k++) {
      const e = Math.min(D.top, f.elev + k * D.step), part = room(e);
      if (part > best.part) best = { e, part };
      if (part >= D.enough) enough ??= e;
      if (part >= 1 - 1e-6 && (!turning || room(e, th + D.side) >= 1 - 1e-6)) whole = e;
    }
    const want = whole ?? best.e;
    r.elev = this.reducedMotion ? want : Math.max(enough ?? best.e, r.elev + (want - r.elev) * approach(dt, want > r.elev ? 9 : 2.5));
    const len = reach(r.elev), b = Math.max(0.05, len * Math.min(1, room(r.elev)));
    r.back = Math.min(b, r.back + (b - r.back) * (this.reducedMotion ? 1 : approach(dt, 5)));
    this.lastPull = len - r.back;
    this.lastElev = r.elev;
    cam.position.copy(head).addScaledVector(dirAt(r.elev), r.back);
    const low = f.screenY + (f.above - f.screenY) * Math.min(1, Math.max(0, (r.elev - f.elev) / (D.top - f.elev)));
    const tilt = Math.min(Math.PI / 2 - 0.02, r.elev + Math.atan(low * Math.tan((cam.fov * Math.PI) / 360)));
    cam.lookAt(cam.position.x + Math.cos(tilt) * Math.cos(look), cam.position.y + Math.cos(tilt) * Math.sin(look), cam.position.z - Math.sin(tilt));
  }

  /** G2.2 SIM: drag the scene (px): the focal point moves against the drag, on the floor, scaled with distance. */
  pan(dx: number, dy: number) {
    const r = this.rviz, k = r.dist / 700;
    const rx = -Math.sin(r.yaw), ry = Math.cos(r.yaw);      // the screen's right, on the floor (away x up)
    const fx = -Math.cos(r.yaw), fy = -Math.sin(r.yaw);     // the screen's up, on the floor (away from the camera)
    r.px -= (dx * rx - dy * fx) * k;
    r.py -= (dx * ry - dy * fy) * k;
  }

  /** How far a boom from `from` along `dir` may reach (at most `len`), keeping NEAR_PAD from the face it would hit. */
  private boom(from: THREE.Vector3, dir: THREE.Vector3, len: number): number {
    if (!this.colliders.length) return len;
    this.ray.set(from, dir);
    this.ray.far = len + CHASE.nearPad * 4;
    const hit = this.ray.intersectObjects(this.colliders, false)[0];
    if (!hit) return len;
    const cos = Math.max(0.2, Math.abs(dir.dot(hit.face?.normal ?? new THREE.Vector3(0, 0, 1))));
    return Math.max(0.05, Math.min(len, hit.distance - CHASE.nearPad / cos));
  }

  /** How far a boom from `from` along `dir` reaches before a wall (at most `len`), keeping nearPad from its face. */
  private clear(from: THREE.Vector3, dir: THREE.Vector3, len: number): number {
    if (!this.colliders.length) return len;
    this.ray.set(from, dir);
    this.ray.far = len + CHASE.nearPad * 4;
    const hit = this.ray.intersectObjects(this.colliders, false)[0];
    if (!hit) return len;
    const cos = Math.max(0.2, Math.abs(dir.dot(hit.face?.normal ?? new THREE.Vector3(0, 0, 1))));
    return Math.min(len, hit.distance - CHASE.nearPad / cos);
  }

  /**
   * Place the camera for this frame. `pose` is where COCO is drawn (map frame), `z` its height,
   * `v` its signed speed (for the look-ahead).
   */
  update(dt: number, pose: [number, number, number], z: number, v: number) {
    // G2.9: tactical looks nearly straight down on everything in view: a narrow lens from higher up,
    // the same ground in frame (walls no longer lean out over the maze)
    const still = this.mode === 'scene' ? this.scene?.(this.camera.aspect) : null;
    const fov = still ? still.fov : this.mode === 'tactical' ? TACTICAL_FOV : this.day && this.mode !== 'rviz' ? this.framing().fov : FOV;
    if (this.camera.fov !== fov) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    const [x, y, th] = pose;
    const cam = this.camera;
    const target = new THREE.Vector3();
    this.about.set(x, y, z + 0.2);
    this.flown = still ? 0 : 1;
    if (still) { cam.position.set(...still.from); cam.lookAt(...still.to); }
    else if (this.mode === 'chase' && this.day) this.dayChase(dt, pose, z);
    else if (this.mode === 'chase') {
      const r = this.rig;
      if (!r.init) { r.x = x; r.y = y; r.z = z; r.yaw = th; r.init = true; }
      const k = this.reducedMotion ? 1 : approach(dt, CHASE.k);
      r.x += (x - r.x) * k; r.y += (y - r.y) * k; r.z += (z - r.z) * k;
      r.yaw += wrap(th - r.yaw) * (this.reducedMotion ? 1 : approach(dt, CHASE.kYaw));
      void v;
      // the boom, from COCO's head back along its heading and up: at full length at the lowest
      // elevation with room (rising, never moving in); at minDist if none has full room; shorter
      // only if no elevation has room even for that (never through a wall). The least height
      // above the floor is part of the rule.
      const head = new THREE.Vector3(x, y, z + CHASE.headZ);
      const dirAt = (e: number) => new THREE.Vector3(-Math.cos(e) * Math.cos(r.yaw), -Math.cos(e) * Math.sin(r.yaw), Math.sin(e));
      const lowest = Math.asin(Math.min(1, Math.max(0, (CHASE.minHeight - z - CHASE.headZ) / CHASE.dist)));
      // room for the boom: clear from COCO's centre line AND both shoulders, so a wall edge
      // beside COCO cannot hide half of it (G1.12)
      const side = new THREE.Vector3(-Math.sin(r.yaw), Math.cos(r.yaw), 0).multiplyScalar(CHASE.shoulder);
      const heads = [head, head.clone().add(side), head.clone().sub(side)];
      const room = (e: number) => Math.min(...heads.map((h) => this.clear(h, dirAt(e), CHASE.dist)));
      const elevs = CHASE.elevs.filter((e) => e >= lowest - 1e-9);
      if (!elevs.length || elevs[0] > lowest + 1e-9) elevs.unshift(Math.max(lowest, CHASE.elev));
      let pick: { e: number; len: number } | null = null;
      const rooms = elevs.map((e) => ({ e, len: room(e) }));
      pick = rooms.find((q) => q.len >= CHASE.dist - 1e-6) ?? null;
      if (!pick) { const q = rooms.find((q) => q.len >= CHASE.minDist); if (q) pick = { e: q.e, len: Math.min(CHASE.dist, q.len) }; }
      if (!pick) pick = rooms.reduce((a, b) => (b.len > a.len ? b : a));
      // the swing: up at once (to stay clear), back down smoothly; room re-checked on the drawn direction
      r.elev = pick.e >= r.elev || this.reducedMotion ? pick.e : r.elev + (pick.e - r.elev) * approach(dt, 2.5);
      const dir = dirAt(r.elev);
      const b = Math.max(0.05, Math.min(CHASE.dist, ...heads.map((h) => this.clear(h, dir, CHASE.dist))));
      r.back += (b - r.back) * (b < r.back ? 1 : (this.reducedMotion ? 1 : approach(dt, 3)));
      r.back = Math.min(r.back, b);
      this.lastPull = CHASE.dist - r.back;
      this.lastElev = r.elev;
      cam.position.copy(head).addScaledVector(dir, r.back);
      // aim so COCO's centre lands at screenY: the camera looks down by the angle to COCO
      // plus the angle that puts it that far above the screen's centre
      const body = new THREE.Vector3(r.x, r.y, r.z + CHASE.bodyZ);
      const dx = body.x - cam.position.x, dy = body.y - cam.position.y;
      const below = Math.atan2(cam.position.z - body.z, Math.hypot(dx, dy));
      // (along the rig's heading, and never past straight down: with the boom near vertical
      // COCO then sits a little above the centre rather than the view flipping over)
      const tilt = Math.min(Math.PI / 2 - 0.02, below + Math.atan(CHASE.screenY * Math.tan((cam.fov * Math.PI) / 360)));
      const yaw = Math.hypot(dx, dy) > 0.3 ? Math.atan2(dy, dx) : r.yaw;
      target.set(cam.position.x + Math.cos(tilt) * Math.cos(yaw), cam.position.y + Math.cos(tilt) * Math.sin(yaw), cam.position.z - Math.sin(tilt));
      cam.lookAt(target);
    } else if (this.mode === 'orbit') {
      // the orbit boom has the chase boom's rule: shortened before a wall, never through it
      const o = this.orbit;
      target.set(x, y, z + 0.2);
      const dir = new THREE.Vector3(Math.cos(o.pitch) * Math.cos(o.yaw), Math.cos(o.pitch) * Math.sin(o.yaw), Math.sin(o.pitch));
      cam.position.copy(target).addScaledVector(dir, this.boom(target, dir, o.dist));
      cam.lookAt(target);
    } else if (this.mode === 'rviz') {
      const o = this.rviz;
      target.set(x + o.px, y + o.py, z);
      const dir = new THREE.Vector3(Math.cos(o.pitch) * Math.cos(o.yaw), Math.cos(o.pitch) * Math.sin(o.yaw), Math.sin(o.pitch));
      cam.position.copy(target).addScaledVector(dir, o.dist);
      cam.lookAt(target);
    } else {
      const t = this.tactical;
      if (t.follow) { t.x = x; t.y = y; }
      cam.position.set(t.x, t.y - 0.001, t.h * TACTICAL_LIFT);
      cam.lookAt(t.x, t.y, 0);
    }
    if (this.blend) {
      this.blend.t += dt;   // (a long gap between two pictures counts as a tenth of a second only, so on a slow device the clock says how far it is)
      const f = Math.min(1, Math.max(this.blend.t, (performance.now() - this.blend.at) / 1000) / this.blend.over), e = f * f * (3 - 2 * f);
      const endPos = cam.position.clone(), endQ = cam.quaternion.clone();
      cam.position.lerpVectors(this.blend.pos, endPos, e);
      cam.quaternion.slerpQuaternions(this.blend.quat, endQ, e);
      if (this.blend.over === FLIGHT_S && f < 1) { cam.fov = this.blend.fov + (fov - this.blend.fov) * e; cam.updateProjectionMatrix(); this.flown = e; }
      if (f >= 1) this.blend = null;
    }
  }
}
