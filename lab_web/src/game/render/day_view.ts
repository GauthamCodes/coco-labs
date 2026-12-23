// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: what the 'day' look draws where the older games have coloured lights and glowing marks: the even light of a
 * warehouse, the shadow under COCO, its path in its own orange, and white marks with a dark edge. GameRenderer shows it
 * in the GAME view of a 'day' game; the RViz-style SIM view keeps its own light and marks.
 * Presentation only (README §3 invariant 11).
 */
import * as THREE from 'three';
import { INK, WHITE, YELLOW } from '../world/day';
import { Flat, flatMaterial, lettering, SIGN, type XY } from '../world/flat';
import type { Tier } from '../world/build3d';

/** COCO's orange (design.css --orange): its path, and nothing else in the picture but COCO itself. */
export const ORANGE = 0xe6731a;
const DONE = 0x2f8a57, STOP = 0xc8201f, MODEL = 0xa78bfa;
/** How wide COCO's path is drawn (m), and how far ahead of COCO's middle it begins: clear of the orange arm. */
const PATH = 0.06, AHEAD = 0.42;

export interface Activity {
  bay?: { x: number; y: number; heading: number; length: number; width: number };
  points?: [number, number][]; next?: number; done?: boolean;
  zones?: { stop: number; slow: number; limit: number }; zone?: string;
}

/** A path, how far along it each of its points is (m), and how far COCO has come: on which stretch, and in metres. */
export interface Route { pts: XY[]; at: number[]; k: number; done: number }
export function route(pts: XY[]): Route {
  let s = 0;
  return { pts, at: pts.map(([x, y], k) => (s += k ? Math.hypot(x - pts[k - 1][0], y - pts[k - 1][1]) : 0)), k: 0, done: 0 };
}
/** How far along its path COCO is: the nearest point within the next 1.5 m of where it was last, never back. */
export function along(r: Route, [x, y]: readonly number[]): number {
  const from = r.done;
  let best = Infinity;
  for (let k = r.k; k + 1 < r.pts.length && r.at[k] < from + 1.5; k++) {
    const [ax, ay] = r.pts[k], [bx, by] = r.pts[k + 1], l = r.at[k + 1] - r.at[k];
    const t = l ? Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l ** 2)) : 0;
    const d = Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay));
    if (d < best - 1e-6) { best = d; r.k = k; r.done = Math.max(from, r.at[k] + t * l); }
  }
  return r.done;
}

/** What lies on the floor, bottom to top: the order the transparent pieces are drawn in. */
const ORDER = { lines: 2, path: 3, marks: 4, shadow: 5, pin: 6 };

export class DayView {
  /** in the map's frame, and in COCO's */
  readonly group = new THREE.Group();
  readonly onCoco = new THREE.Group();
  private readonly lamp = new THREE.DirectionalLight(0xfffdf8, 1.35);
  private readonly from = { value: 0 };
  private readonly ink = flatMaterial();
  private readonly pathInk = flatMaterial({ from: this.from });
  private readonly path = new THREE.Group();
  private readonly lines = new THREE.Group();
  private readonly marks = new THREE.Group();
  private readonly zones = new THREE.Group();
  private readonly target = new THREE.Group();
  private readonly goal: THREE.Group;
  private readonly pin: THREE.SpriteMaterial;
  private readonly pins: THREE.Sprite[] = [];
  private route: Route | null = null;

  constructor() {
    const sky = new THREE.HemisphereLight(0xffffff, 0xd8d6d0, 1.95);
    sky.position.set(0, 0, 1);
    this.lamp.position.set(-2, -3.4, 9);
    this.group.add(sky, this.lamp, this.lamp.target, this.path, this.lines, this.marks, this.target);
    // the light COCO keeps off the floor: its body, and closer in, its four tyres
    const under = new Flat(0.0035);
    under.shade(0, 0, 0.13, 0.1, { alpha: 0.5, soft: 0.16 });
    for (const [x, y] of [[0.1, 0.13], [0.1, -0.13], [-0.1, 0.13], [-0.1, -0.13]]) under.shade(x, y, 0.03, 0.016, { alpha: 0.62, soft: 0.05 });
    const shadow = under.mesh(flatMaterial({ lit: true }));
    shadow.renderOrder = ORDER.shadow;
    this.onCoco.add(shadow, this.zones);
    this.pin = pinMaterial();
    this.goal = this.spot(0.2);
    this.goal.visible = false;
    this.group.add(this.goal);
  }

  /** The high tier: one lamp casts COCO's real shadow, from a small map that moves with it. */
  shadows(tier: Tier) {
    const s = this.lamp.shadow, high = tier === 'high';
    this.lamp.castShadow = high;
    if (!high) return;
    Object.assign(s.camera, { left: -0.8, right: 0.8, top: 0.8, bottom: -0.8, near: 4, far: 18 });
    s.camera.updateProjectionMatrix();
    s.mapSize.set(1024, 1024);
    s.radius = 6; s.bias = -0.0006; s.normalBias = 0.004; s.intensity = 0.6;
  }

  private flat(f: Flat, order: number, m: THREE.Material = this.ink) {
    const mesh = f.mesh(m);
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    return mesh;
  }
  private empty(g: THREE.Group) {
    for (const c of [...g.children]) {
      g.remove(c);
      if (!(c instanceof THREE.Sprite)) { (c as THREE.Mesh).geometry?.dispose(); continue; }
      this.pins.splice(this.pins.indexOf(c), 1);
      if (c.material !== this.pin) { c.material.map?.dispose(); c.material.dispose(); }
    }
  }
  /** A place to go to: a white ring with a dark edge on the floor, and a pin over it that shows from low down and far away. */
  private spot(radius: number) {
    const g = new THREE.Group(), f = new Flat(0.006);
    f.ring(0, 0, radius, 0.085, INK); f.ring(0, 0, radius, 0.055, WHITE);
    g.add(this.flat(f, ORDER.marks), this.pinAt(0, 0, 0));
    return g;
  }
  /** `tall`: its height near by (m); far away it keeps its size on the screen. `near`: how close COCO may come before it goes (`frame`). */
  private pinAt(x: number, y: number, z: number, o: { tall?: number; near?: number; says?: string } = {}) {
    const s = new THREE.Sprite(o.says ? pinMaterial(o.says) : this.pin);
    s.userData = { tall: o.tall ?? 0.3, near: o.near ?? 0.45 };
    s.center.set(0.5, 0.02);
    s.position.set(x, y, z);
    s.renderOrder = ORDER.pin;
    this.pins.push(s);
    return s;
  }

  // -- COCO's path --------------------------------------------------------------------------------------------------
  /** The planner's own points; the part COCO has already driven is not drawn (`frame`). */
  setPlan(pts: XY[]) {
    this.empty(this.path);
    this.route = null;
    if (pts.length < 2) return;
    const f = new Flat(0.004);
    f.ribbon(pts, PATH, ORANGE, { along: true });
    this.path.add(this.flat(f, ORDER.path, this.pathInk));
    this.route = route(pts);
  }
  setGoal(xy: XY | null) { this.goal.visible = !!xy; if (xy) this.goal.position.set(xy[0], xy[1], 0); }
  /** Model against LIVE: the two paths driven, in the colours of the screen's own key. */
  setCompare(model: XY[] | null, live: XY[] | null) {
    this.empty(this.lines);
    const f = new Flat(0.005);
    for (const [pts, hex] of [[model, MODEL], [live, ORANGE]] as const) if (pts && pts.length > 1) { f.ribbon(pts, PATH + 0.03, INK); f.ribbon(pts, PATH, hex); }
    if (model || live) this.lines.add(this.flat(f, ORDER.lines));
  }

  // -- activities: a bay to park in, points to visit in order, the collision monitor's zones ---------------------------
  private key = '';
  setActivity(a: Activity | null, from: readonly number[]) {
    const key = JSON.stringify(a ? { b: a.bay, p: a.points, n: a.next, z: a.zones, d: a.done } : null);
    if (key !== this.key) {
      this.key = key;
      this.empty(this.marks); this.empty(this.zones);
      if (a?.bay) this.bay(a.bay, !!a.done);
      if (a?.points) this.points(a.points, a.next ?? 0, from);
      if (a?.zones) this.drawZones(a.zones);
    }
    for (const m of this.zones.children) if (m.name) m.visible = m.name === a?.zone;
  }
  /** A parking bay, and which way to face in it. */
  private bay(b: NonNullable<Activity['bay']>, done: boolean) {
    const f = new Flat(0.005), hl = b.length / 2, hw = b.width / 2, hex = done ? DONE : WHITE, way: XY[] = [[hl * 0.1, hw * 0.55], [hl * 0.62, 0], [hl * 0.1, -hw * 0.55]];
    f.frame([-hl - 0.015, -hw - 0.015], [hl + 0.015, hw + 0.015], 0.08, INK); f.frame([-hl, -hw], [hl, hw], 0.05, hex);
    f.ribbon(way, 0.09, INK); f.ribbon(way, 0.06, hex);
    const mesh = this.flat(f, ORDER.marks);
    mesh.position.set(b.x, b.y, 0); mesh.rotation.z = b.heading;
    this.marks.add(mesh);
    if (!done) this.marks.add(this.pinAt(b.x, b.y, 0, { near: 1.5 }));   // then the arrow is what matters
  }
  /** Numbered rings: green once visited, bold with a pin when it is the next one, thin while it is still to come. */
  private points(pts: [number, number][], next: number, from: readonly number[]) {
    const letters = lettering(pts.map((_, k) => String(k + 1))), f = new Flat(0.005), m = flatMaterial({ letters });
    pts.forEach(([x, y], k) => {
      const [px, py] = k ? pts[k - 1] : from, rot = Math.atan2(y - py, x - px) - Math.PI / 2, hex = k < next ? DONE : WHITE, w = k === next ? 0.075 : 0.035;
      f.ring(x, y, 0.3, w + 0.03, INK); f.ring(x, y, 0.3, w, hex);
      if (k === next) this.marks.add(this.pinAt(x, y, 0, { says: String(k + 1) }));
      else f.word(letters, String(k + 1), [x, y], 0.46, k < next ? DONE : INK, { rot, narrow: 0.75 });
    });
    const mesh = this.flat(f, ORDER.marks, m);
    this.marks.add(mesh);
  }
  /** The collision monitor's three zones about COCO; the one something is in fills. */
  private drawZones(z: NonNullable<Activity['zones']>) {
    const all: [string, number, number, boolean][] = [['limit', WHITE, z.limit, false], ['slow', YELLOW, z.slow, false], ['stop', STOP, z.stop, true]], f = new Flat(0.005);
    for (const [name, hex, r, round] of all) {
      const fill = new Flat(0.0045);
      if (round) { fill.ring(0, 0, 0, 2 * r, hex, 0.4); f.ring(0, 0, r, 0.035, INK); f.ring(0, 0, r, 0.02, hex); }
      else { fill.rect(0, 0, r, r, hex, { alpha: 0.4 }); f.frame([-r - 0.008, -r - 0.008], [r + 0.008, r + 0.008], 0.035, INK); f.frame([-r, -r], [r, r], 0.02, hex); }
      const mesh = this.flat(fill, ORDER.lines);
      mesh.name = name;
      this.zones.add(mesh);
    }
    this.zones.add(this.flat(f, ORDER.marks));
  }

  // -- what COCO can pick up ------------------------------------------------------------------------------------------
  private grab = -1;
  /** The object the button would take: a ring about its foot that fills as COCO gets it, and the pin over it. */
  setTarget(at: THREE.Vector3 | null, top: number, progress: number | null) {
    this.target.visible = !!at;
    if (!at) return;
    const p = Math.round((progress ?? 0) * 100) / 100;
    if (p !== this.grab) {
      this.grab = p;
      this.empty(this.target);
      const f = new Flat(0.004);
      f.ring(0, 0, 0.13, 0.05, INK);
      if (p > 0) f.arc(0.13, 0.026, WHITE, p); else f.ring(0, 0, 0.13, 0.026, WHITE);
      this.target.add(this.flat(f, ORDER.marks), this.pinAt(0, 0, 0, { tall: 0.13 }));
    }
    this.target.position.copy(at);
    this.target.children[1].position.z = top + 0.04;
  }

  /** Every frame: the lamp stays over COCO, the path starts ahead of it, and a far pin stays large enough to see. */
  frame([x, y]: readonly number[], camera: THREE.PerspectiveCamera) {
    this.lamp.position.set(x - 2, y - 3.4, 9); this.lamp.target.position.set(x, y, 0);
    if (this.route) this.from.value = along(this.route, [x, y]) + AHEAD;
    const world = new THREE.Vector3(), k = Math.tan((camera.fov * Math.PI) / 360);
    for (const s of this.pins) {
      const far = s.getWorldPosition(world).distanceTo(camera.position), h = Math.max(s.userData.tall, 0.12 * far * k);
      s.scale.set(h * 0.64, h, 1);
      s.visible = Math.hypot(world.x - x, world.y - y) > s.userData.near;   // never through COCO itself
    }
  }
  dispose() {
    for (const g of [this.path, this.lines, this.marks, this.zones, this.target, this.goal]) this.empty(g);
    this.onCoco.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
    this.ink.dispose(); this.pathInk.dispose(); this.pin.map?.dispose(); this.pin.dispose();
  }
}

/** The pin: white, with a dark edge, its point on the floor; in its head a dark dot or a number. */
function pinMaterial(says?: string): THREE.SpriteMaterial {
  const c = document.createElement('canvas'), w = 128, h = 200, r = 52, cx = w / 2, cy = r + 10;
  c.width = w; c.height = h;
  const g = c.getContext('2d')!, side = Math.acos(r / (h - 14 - cy)), css = (hex: number) => `#${new THREE.Color(hex).getHexString()}`;
  g.beginPath(); g.moveTo(cx, h - 14); g.arc(cx, cy, r, Math.PI / 2 + side, Math.PI / 2 - side); g.closePath();
  g.lineJoin = 'round'; g.lineWidth = 16; g.strokeStyle = css(INK); g.stroke(); g.fillStyle = css(WHITE); g.fill();
  g.fillStyle = css(INK);
  if (says) { g.font = SIGN; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(says, cx, cy + 7, 80); }
  else { g.beginPath(); g.arc(cx, cy, 19, 0, Math.PI * 2); g.fill(); }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, toneMapped: false });
}
