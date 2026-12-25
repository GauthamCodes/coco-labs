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
import { Flat, flatMaterial, lettering, ORDER, SIGN, type Ground, type XY } from '../world/flat';
import { Senses } from './senses';
import type { Tier } from '../world/build3d';

/** COCO's orange (design.css --orange): its path, and nothing else in the picture but COCO itself. */
export const ORANGE = 0xe6731a;
const DONE = 0x2f8a57, STOP = 0xc8201f, MODEL = 0xa78bfa;
/** How wide COCO's path is drawn, and how large the disc it ends at (m). */
const PATH = 0.06, GOAL = 0.17;
/** The dark edge round a mark (m). */
const RIM = 0.018;
/** The paths of a comparison, thinner than the one COCO is to take (m). */
const DROVE = 0.035, EDGE = 0.007;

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
/**
 * How far along its path COCO is: the nearest place ahead of where it was last, on the same stretch or within the next 1.5 m, never back. A
 * path can come back the way it went, as in a round, to the rod and home again: of two places as near, the one that comes first counts.
 */
export function along(r: Route, [x, y]: readonly number[]): number {
  const from = r.done, first = r.k;
  let best = Infinity;
  for (let k = first; k + 1 < r.pts.length && r.at[k] < from + 1.5; k++) {
    const [ax, ay] = r.pts[k], [bx, by] = r.pts[k + 1], l = r.at[k + 1] - r.at[k] || 1;
    const least = Math.max(0, (from - r.at[k]) / l), most = k === first ? 1 : Math.min(1, (from + 1.5 - r.at[k]) / l);
    const t = Math.min(most, Math.max(least, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l ** 2)), s = r.at[k] + t * l;
    const d = Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)) + 0.1 * (s - from);
    if (d < best - 1e-6) { best = d; r.k = k; r.done = Math.max(from, s); }
  }
  return r.done;
}

/**
 * How far along its path the drawn line begins (m): where the camera, `back` behind COCO's middle and `over` above its top, sees the
 * floor past COCO: beside its wheels at once, straight ahead only beyond the arm that stands before it. `look`: which way it looks.
 */
export function begins(r: Route, [x, y]: readonly number[], look: number, back: number, over: number): number {
  const c = Math.cos(look), s = Math.sin(look), past = 0.17 + Math.min(0.5, Math.max(0.12, (0.2 * (back + 0.17)) / over));
  for (let d = r.done, k = r.k; ; d += 0.005) {
    while (k + 2 < r.pts.length && r.at[k + 1] < d) k++;
    const t = (d - r.at[k]) / (r.at[k + 1] - r.at[k] || 1), dx = r.pts[k][0] + (r.pts[k + 1][0] - r.pts[k][0]) * t - x, dy = r.pts[k][1] + (r.pts[k + 1][1] - r.pts[k][1]) * t - y;
    const ahead = dx * c + dy * s, across = Math.abs(dy * c - dx * s);
    if (d > r.done + 0.9 || (Math.hypot(dx, dy) > 0.26 && (across > 0.21 || ahead > past || ahead < 0))) return d;
  }
}

/**
 * The planner's points as a line a person would draw: its steps of a cell or two left out and every bend rounded. No part of it is
 * more than OFF (m) off the planner's own line, much less than COCO keeps from everything on its way, so it is as free as that is.
 */
export const OFF = 0.05;
const STEP = 0.03;
export function smooth(pts: readonly XY[]): XY[] {
  const off = ([x, y]: XY, [ax, ay]: XY, [bx, by]: XY) => {
    const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / l)) : 0;
    return Math.hypot(x - ax - t * dx, y - ay - t * dy);
  };
  // the points that matter, and how far the straight way to the next one is from those left out
  const keep: { p: XY; off: number }[] = [];
  const straight = (i: number, j: number) => {
    let far = 0, at = i;
    for (let k = i + 1; k < j; k++) { const d = off(pts[k], pts[i], pts[j]); if (d > far) { far = d; at = k; } }
    if (far > STEP) { straight(i, at); straight(at, j); } else keep.push({ p: pts[i], off: far });
  };
  straight(0, pts.length - 1);
  keep.push({ p: pts[pts.length - 1], off: 0 });
  const out: XY[] = [keep[0].p], add = (p: XY) => { const q = out[out.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-3) out.push(p); };
  for (let k = 1; k + 1 < keep.length; k++) {
    const [[ax, ay], [x, y], [bx, by]] = [keep[k - 1].p, keep[k].p, keep[k + 1].p], la = Math.hypot(x - ax, y - ay), lb = Math.hypot(bx - x, by - y);
    const ux = (x - ax) / la, uy = (y - ay) / la, vx = (bx - x) / lb, vy = (by - y) / lb, turn = Math.abs(Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy));
    // a curve from `r` before the bend to `r` after it, whose middle is r sin(turn / 2) / 2 off it
    const r = Math.min(la / 2, lb / 2, (2 * (OFF - Math.max(keep[k - 1].off, keep[k].off))) / Math.sin(turn / 2)), n = Math.ceil(turn / 0.12);
    for (let i = 0; i <= n; i++) {
      const t = i / n, a = r * (1 - t) ** 2, b = r * t ** 2;
      add([x - a * ux + b * vx, y - a * uy + b * vy]);
    }
  }
  add(keep[keep.length - 1].p);
  return out;
}

export class DayView {
  /** in the map's frame, and in COCO's */
  readonly group = new THREE.Group();
  readonly onCoco = new THREE.Group();
  /** what the marks lie on (GameRenderer.loadWorld) */
  ground: Ground = { on: () => [0, 0], x: [], y: [] };
  /** all that lies on it, which a view from above flattens with the world */
  readonly laid = new THREE.Group();
  /** what COCO's laser hits and its map, when Sensors is on */
  readonly senses = new Senses();
  private readonly lamp = new THREE.DirectionalLight(0xfffdf8, 1.35);
  private readonly span = { value: new THREE.Vector2() };
  private readonly ink = flatMaterial();
  private readonly dim = flatMaterial({ lit: true });
  private readonly feet = new Map<string, THREE.Mesh>();
  private readonly pathInk = flatMaterial({ early: true, span: this.span });
  /** (drawn from the start, so that its shader is ready before the first path) */
  private readonly path = this.flat(new Flat(0), ORDER.path, this.pathInk);
  private readonly lines = new THREE.Group();
  private readonly marks = new THREE.Group();
  private readonly zones = new THREE.Group();
  private readonly target = new THREE.Group();
  private readonly goal = new THREE.Group();
  private readonly pin = pinMaterials();
  private readonly pins: Pin[] = [];
  private route: Route | null = null;
  private goalAt: XY | null = null;

  constructor() {
    const sky = new THREE.HemisphereLight(0xffffff, 0xd8d6d0, 1.95);
    sky.position.set(0, 0, 1);
    this.group.add(sky, this.lamp, this.lamp.target, this.laid);
    this.laid.add(this.senses.group, this.path, this.lines, this.marks, this.target, this.goal);
    // the light COCO keeps off the floor: its body, and closer in, its four tyres
    const under = new Flat(0.0035);
    under.shade(0, 0, 0.13, 0.1, { alpha: 0.5, soft: 0.16 });
    for (const [x, y] of [[0.1, 0.13], [0.1, -0.13], [-0.1, 0.13], [-0.1, -0.13]]) under.shade(x, y, 0.03, 0.016, { alpha: 0.62, soft: 0.05 });
    const shadow = under.mesh(this.dim);
    shadow.renderOrder = ORDER.shadow;
    this.onCoco.add(shadow, this.zones);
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

  /** A thing to pick up: the light it keeps off what it stands on (`at` null: COCO has it). Without that, a thin rod far away looks like a line of paint. */
  stand(id: string, half: readonly [number, number], at: THREE.Vector3 | null) {
    let m = this.feet.get(id);
    if (!m) {
      const f = new Flat(0.0035);
      f.shade(0, 0, half[0] * 0.7, half[1] * 0.7, { alpha: 0.6, soft: 0.07 });
      m = f.mesh(this.dim);
      m.renderOrder = ORDER.shadow;
      this.feet.set(id, m);
      this.laid.add(m);
    }
    m.visible = !!at;
    if (at) m.position.copy(at);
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
      const k = this.pins.findIndex((p) => p.at === c);
      if (k < 0) { (c as THREE.Mesh).geometry?.dispose(); continue; }
      const [{ own }] = this.pins.splice(k, 1);
      own?.open.map?.dispose(); own?.open.dispose(); own?.hidden.dispose();
    }
  }
  /**
   * A pin standing on the floor, seen from low down and far away; where something hides it, it is seen through that, quieter.
   * `tall`: its height near by (m); far away it keeps its size on the screen. `near`: how close COCO may come before it goes (`frame`).
   */
  private pinAt(x: number, y: number, o: { z?: number; tall?: number; near?: number; says?: string } = {}) {
    const own = o.says ? pinMaterials(o.says) : null, { open, hidden } = own ?? this.pin, at = new THREE.Group();
    at.add(new THREE.Sprite(open), new THREE.Sprite(hidden));
    at.children[0].renderOrder = ORDER.pin; at.children[1].renderOrder = ORDER.hidden;
    for (const s of at.children as THREE.Sprite[]) s.center.set(0.5, 0.02);
    at.position.set(x, y, o.z ?? this.ground.on(x, y)[0]);
    this.pins.push({ at, own, tall: o.tall ?? 0.24, near: o.near ?? 0.45 });
    return at;
  }

  /** One of each mark that is made only when it is needed, so that its shader can be made before play (GameRenderer.precompileDay keeps them). */
  samples(): THREE.Group {
    const g = new THREE.Group();
    g.add(this.flat(new Flat(0), ORDER.marks), this.flat(new Flat(0), ORDER.marks, flatMaterial({ letters: lettering(['1']) })), new THREE.Sprite(this.pin.open), new THREE.Sprite(this.pin.hidden));
    return g;
  }

  // -- COCO's path --------------------------------------------------------------------------------------------------
  /** The planner's own points, drawn as one line on whatever they lead over (`smooth`); what COCO has driven is not drawn (`frame`). */
  setPlan(pts: XY[]) {
    this.route = pts.length > 1 ? route(smooth(pts)) : null;
    const f = new Flat(0.005, this.ground);
    if (this.route) f.band(this.route.pts, PATH, ORANGE);
    this.path.geometry.dispose();
    this.path.geometry = f.mesh(this.pathInk).geometry;
  }
  /** The place COCO is going to: a white disc with a dark edge on the floor there, and a pin. */
  setGoal(xy: XY | null) {
    this.empty(this.goal);
    this.goalAt = xy;
    if (!xy) return;
    const f = new Flat(0.007, this.ground);
    f.ring(...xy, 0, 2 * GOAL, INK, { rim: RIM }); f.ring(...xy, 0, 2 * GOAL, WHITE, { rim: 0 });
    this.goal.add(this.flat(f, ORDER.marks), this.pinAt(...xy));
  }
  /** Model against LIVE: the two paths driven, in the colours of the screen's own key. */
  setCompare(model: XY[] | null, live: XY[] | null) {
    this.empty(this.lines);
    const f = new Flat(0.004, this.ground);
    for (const [pts, hex] of [[model, MODEL], [live, ORANGE]] as const) if (pts && pts.length > 1) { f.ribbon(pts, DROVE, INK, { rim: EDGE }); f.ribbon(pts, DROVE, hex, { rim: 0 }); }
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
    const f = new Flat(0.006, this.ground), hl = b.length / 2, hw = b.width / 2, c = Math.cos(b.heading), s = Math.sin(b.heading), at = (u: number, v: number): XY => [b.x + u * c - v * s, b.y + u * s + v * c];
    const edge = [at(hl, hw), at(-hl, hw), at(-hl, -hw), at(hl, -hw), at(hl, hw)], way = [at(hl * 0.1, hw * 0.55), at(hl * 0.62, 0), at(hl * 0.1, -hw * 0.55)];
    for (const [hex, rim] of [[INK, RIM], [done ? DONE : WHITE, 0]]) { f.ribbon(edge, 0.05, hex, { rim }); f.ribbon(way, 0.06, hex, { rim }); }
    this.marks.add(this.flat(f, ORDER.marks));
    if (!done) this.marks.add(this.pinAt(b.x, b.y, { near: 1.5 }));   // then the arrow is what matters
  }
  /** Numbered rings: green once visited, bold with a pin when it is the next one, thin while it is still to come. */
  private points(pts: [number, number][], next: number, from: readonly number[]) {
    const letters = lettering(pts.map((_, k) => String(k + 1))), f = new Flat(0.006, this.ground), m = flatMaterial({ letters });
    pts.forEach(([x, y], k) => {
      const [px, py] = k ? pts[k - 1] : from, rot = Math.atan2(y - py, x - px) - Math.PI / 2, hex = k < next ? DONE : WHITE, w = k === next ? 0.075 : 0.035;
      f.ring(x, y, 0.3, w, INK, { rim: RIM }); f.ring(x, y, 0.3, w, hex, { rim: 0 });
      if (k === next) this.marks.add(this.pinAt(x, y, pts.length > 1 ? { says: String(k + 1) } : {}));
      else if (pts.length > 1) f.word(letters, String(k + 1), [x, y], 0.46, k < next ? DONE : INK, { rot, narrow: 0.75 });
    });
    const mesh = this.flat(f, ORDER.marks, m);
    this.marks.add(mesh);
  }
  /** The collision monitor's three zones about COCO; the one something is in fills. */
  private drawZones(z: NonNullable<Activity['zones']>) {
    const all: [string, number, number, boolean][] = [['limit', WHITE, z.limit, false], ['slow', YELLOW, z.slow, false], ['stop', STOP, z.stop, true]], f = new Flat(0.005);
    for (const [name, hex, r, round] of all) {
      const fill = new Flat(0.0045);
      if (round) { fill.ring(0, 0, 0, 2 * r, hex, { alpha: 0.4 }); f.ring(0, 0, r, 0.02, INK, { rim: 0.008 }); f.ring(0, 0, r, 0.02, hex, { rim: 0 }); }
      else { fill.rect(0, 0, r, r, hex, { alpha: 0.4 }); f.frame([-r - 0.008, -r - 0.008], [r + 0.008, r + 0.008], 0.035, INK); f.frame([-r, -r], [r, r], 0.02, hex); }
      const mesh = this.flat(fill, ORDER.lines);
      mesh.name = name;
      this.zones.add(mesh);
    }
    this.zones.add(this.flat(f, ORDER.marks));
  }

  // -- what COCO can pick up ------------------------------------------------------------------------------------------
  private grab = -1;
  /** The object the button would take: a ring about its foot that fills as COCO gets it, and a pin over it. */
  setTarget(at: THREE.Vector3 | null, top: number, progress: number | null) {
    this.target.visible = !!at;
    if (!at) return;
    const p = Math.round((progress ?? 0) * 100) / 100;
    if (p !== this.grab) {
      this.grab = p;
      this.empty(this.target);
      const f = new Flat(0.004);
      f.ring(0, 0, 0.13, 0.026, INK, { rim: 0.012 });
      if (p > 0) f.arc(0.13, 0.026, WHITE, p, { rim: 0 }); else f.ring(0, 0, 0.13, 0.026, WHITE, { rim: 0 });
      this.target.add(this.flat(f, ORDER.marks), this.pinAt(0, 0, { tall: 0.13 }));
    }
    this.target.position.copy(at);
    this.target.children[1].position.z = top + 0.04;
  }

  /**
   * Every frame: the lamp stays over COCO, the path begins where COCO no longer hides it, and a far pin stays large enough to see
   * (`tall`: the picture's height in CSS pixels).
   */
  frame([x, y]: readonly number[], z: number, camera: THREE.PerspectiveCamera, tall: number) {
    this.lamp.position.set(x - 2, y - 3.4, z + 9); this.lamp.target.position.set(x, y, z);
    if (this.route) {
      const { pts, at } = this.route, end = pts[pts.length - 1], all = at[at.length - 1], g = this.goalAt, dx = x - camera.position.x, dy = y - camera.position.y;
      along(this.route, [x, y]);
      this.span.value.set(begins(this.route, [x, y], Math.atan2(dy, dx), Math.hypot(dx, dy), Math.max(0.1, camera.position.z - z - 0.2)), all - (g && Math.hypot(end[0] - g[0], end[1] - g[1]) < GOAL ? GOAL : 0));
    }
    this.path.visible = !!this.route && this.span.value.x < this.span.value.y;
    const world = new THREE.Vector3(), k = Math.tan((camera.fov * Math.PI) / 360), least = Math.max(0.05, 38 / tall) * 2 * k;
    for (const p of this.pins) {
      const far = p.at.getWorldPosition(world).distanceTo(camera.position), h = Math.max(p.tall, least * far);
      for (const s of p.at.children) s.scale.set(h * 0.64, h, 1);
      p.at.visible = Math.hypot(world.x - x, world.y - y) > p.near;   // never through COCO itself
    }
  }
  dispose() {
    for (const g of [this.lines, this.marks, this.zones, this.target, this.goal]) this.empty(g);
    this.onCoco.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
    this.senses.dispose();
    for (const m of this.feet.values()) m.geometry.dispose();
    this.path.geometry.dispose(); this.pin.open.map?.dispose();
    for (const m of [this.ink, this.pathInk, this.pin.open, this.pin.hidden]) m.dispose();
  }
}

interface Pin { at: THREE.Group; own: PinMaterials | null; tall: number; near: number }
interface PinMaterials { open: THREE.SpriteMaterial; hidden: THREE.SpriteMaterial }
/** The pin: white, with a dark edge, its point on the floor; in its head a dark dot or a number. In the open, and behind something. */
function pinMaterials(says?: string): PinMaterials {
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
  return {
    open: new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }),
    // drawn only where something is before it. Not `transparent`, so that it comes among the solid things, before COCO; it is blended all the same
    hidden: new THREE.SpriteMaterial({ map, transparent: false, blending: THREE.CustomBlending, opacity: 0.45, depthFunc: THREE.GreaterDepth, depthWrite: false, toneMapped: false }),
  };
}
