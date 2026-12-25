// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: the picture at the top of each chapter of Learn, as tools/v9/render_chapters.mjs takes them: which world, where COCO
 * stands in it, from where it is seen, and what is drawn on the floor. Distances and beams are worked out from the
 * world's own boxes, and paths come from the chapter's own data; everything else is a drawing of the idea.
 * Loaded in the page by Vite, next to the game's own renderer.
 */
import * as THREE from 'three';
import { Flat, flatMaterial, lettering, ORDER } from '../../src/game/world/flat.ts';
import stuck from '../../src/lesson/data/stuck.json';

const DEPOT = 'coco_depot_v1.json', ARENA = 'coco_arena_v1.json';
const INK = 0x14191d, ORANGE = 0xe6731a, KNOWN = 0x1467d8, WHITE = 0xf7f9fa, TYRE = 0x2a3036;
const deg = Math.PI / 180;

/** What lies flat on the floor: `f(flat)` puts the pieces on it. */
function floor(r, f, { order = ORDER.marks, z = 0.004, letters, ground = false } = {}) {
  const flat = new Flat(z, ground ? r.day.ground : undefined);
  f(flat);
  const m = flat.mesh(flatMaterial({ letters }));
  m.renderOrder = order; m.frustumCulled = false;
  r.scene.add(m);
}
/** A picture painted on the floor: `side` metres of it about (x, y), `px` pixels a metre; paint(g, at) with at([x, y]) in pixels. */
function sheet(r, [x, y], [w, h], px, paint, z = 0.003) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = Math.round(w * px); c.height = Math.round(h * px);
  paint(g, ([a, b]) => [(a - x + w / 2) * px, (y + h / 2 - b) * px], px);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 16;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }));
  m.position.set(x, y, z); m.renderOrder = 0.4;
  r.scene.add(m);
}
/** A place given in COCO's own numbers. */
const from = ([x, y, a], [u, v]) => [x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a)];
/** How far each beam of COCO's laser goes in this world: 480 of them over 240 degrees, 12 m at most, 20 cm above the floor. */
function beams(spec, pose, samples = 480) {
  const [x, y] = from(pose, [-0.09, 0.1]), out = new Float32Array(samples), boxes = spec.boxes.filter((b) => (b.z ?? 0.5) - b.height / 2 < 0.2);
  for (let i = 0; i < samples; i++) {
    const a = pose[2] - 120 * deg + (240 * deg * i) / (samples - 1), c = Math.cos(a), s = Math.sin(a);
    let best = Infinity;
    for (const { center, size } of boxes) {
      const tx = [(center[0] - size[0] / 2 - x) / c, (center[0] + size[0] / 2 - x) / c].sort((p, q) => p - q), ty = [(center[1] - size[1] / 2 - y) / s, (center[1] + size[1] / 2 - y) / s].sort((p, q) => p - q);
      const near = Math.max(tx[0], ty[0]), far = Math.min(tx[1], ty[1]);
      if (near <= far && near > 0 && near < best) best = near;
    }
    out[i] = best < 12 ? best : Infinity;
  }
  return { from: [x, y], ranges: out, shape: { min: -120 * deg, max: 120 * deg, samples } };
}
/** The same numbers every time. */
function dice(seed) {
  let s = seed;
  const next = () => ((s = (s * 1664525 + 1013904223) >>> 0) + 0.5) / 4294967296;
  return { next, normal: () => Math.sqrt(-2 * Math.log(next())) * Math.cos(2 * Math.PI * next()) };
}
const turn = (centre, radius, a, b, n = 60) => Array.from({ length: n + 1 }, (_, i) => { const t = (a + ((b - a) * i) / n) * deg; return [centre[0] + radius * Math.cos(t), centre[1] + radius * Math.sin(t)]; });
/** A path with its bends rounded, points every few centimetres. */
function rounded(pts, radius = 0.25) {
  const out = [pts[0]];
  for (let i = 1; i + 1 < pts.length; i++) {
    const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]], la = Math.hypot(b[0] - a[0], b[1] - a[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]), k = Math.min(radius, la / 2, lc / 2);
    const p = [b[0] - ((b[0] - a[0]) * k) / la, b[1] - ((b[1] - a[1]) * k) / la], q = [b[0] + ((c[0] - b[0]) * k) / lc, b[1] + ((c[1] - b[1]) * k) / lc];
    for (let j = 0; j <= 12; j++) { const t = j / 12; out.push([(1 - t) ** 2 * p[0] + 2 * t * (1 - t) * b[0] + t * t * q[0], (1 - t) ** 2 * p[1] + 2 * t * (1 - t) * b[1] + t * t * q[1]]); }
  }
  return [...out, pts.at(-1)];
}

/** Each: the world, COCO's place [x, y, heading], the camera's place, what it looks at, and how wide it sees; the rest is drawn by `draw`. */
export const SHOTS = {
  'two-wheels': {
    spec: DEPOT, coco: [22.4, 9.2, 118 * deg], see: [23.2, 7.75, 1.22], at: [22.32, 9.06, 0.02], fov: 38,
    draw(r) {
      const [x, y, a] = this.coco, radius = 1.15, centre = [x - radius * Math.sin(a), y + radius * Math.cos(a)];
      floor(r, (f) => {
        for (const side of [-1, 1]) {   // the marks of both tyres on one side fall into one: what they left on the way here
          const R = radius - side * 0.137, step = 0.021 / R;
          for (let t = a - Math.PI / 2 - 0.05 / R; t > a - Math.PI / 2 - 3.4; t -= step) {
            const [px, py] = [centre[0] + R * Math.cos(t), centre[1] + R * Math.sin(t)], late = Math.min(1, (a - Math.PI / 2 - t) / 3.2);
            f.rect(px, py, 0.0055, 0.018, TYRE, { rot: t + Math.PI / 2, alpha: 0.62 * (1 - 0.75 * late) });
          }
        }
      }, { order: ORDER.paint });
    },
  },
  laser: {
    spec: DEPOT, coco: [20.1, 17.6, 28 * deg], see: [21.12, 16.62, 0.74], at: [19.98, 17.76, 0.13], fov: 44,
    draw(r, spec) {
      const { from: at, ranges, shape } = beams(spec, this.coco);
      r.day.senses.group.visible = true;
      r.day.senses.scan(ranges, shape, [...at, 0.2135], this.coco[2], 12);
    },
  },
  'chicken-and-egg': {
    // a room of the Depot, on its map only: nothing stands on this floor but COCO
    spec: DEPOT, blank: true, coco: [9.05, 13.15, 70 * deg], see: [8.05, 11.62, 1.62], at: [9.2, 13.42, 0], fov: 50,
    draw(r, spec) {
      const n = 1920, { from: at, ranges } = beams(spec, this.coco, n), square = 0.1, [cx, cy, wide] = [9, 14, 14], angle = (i) => this.coco[2] - 120 * deg + (240 * deg * i) / (n - 1);
      sheet(r, [cx, cy], [wide, wide], 90, (g, on, px) => {
        const seen = new Path2D(), lines = (step) => { g.beginPath(); for (let v = -wide / 2; v <= wide / 2 + 1e-6; v += step) { g.moveTo(...on([cx + v, cy - wide / 2])); g.lineTo(...on([cx + v, cy + wide / 2])); g.moveTo(...on([cx - wide / 2, cy + v])); g.lineTo(...on([cx + wide / 2, cy + v])); } g.stroke(); };
        ranges.forEach((v, i) => { const d = Number.isFinite(v) ? v : 12; seen[i ? 'lineTo' : 'moveTo'](...on([at[0] + d * Math.cos(angle(i)), at[1] + d * Math.sin(angle(i))])); });
        seen.lineTo(...on(at)); seen.closePath();
        g.fillStyle = 'rgb(255 255 255 / .92)'; g.fill(seen);
        g.save(); g.clip(seen); g.strokeStyle = 'rgb(20 25 29 / .13)'; g.lineWidth = 1.5; lines(square); g.restore();
        g.fillStyle = '#14191D';
        for (let i = 0; i < n; i++) if (Number.isFinite(ranges[i])) {   // the square in which this beam ended
          const [x, y] = [0, 1].map((k) => Math.floor((at[k] + (ranges[i] + 0.03) * [Math.cos, Math.sin][k](angle(i))) / square)), [a, b] = on([x * square, (y + 1) * square]);
          g.fillRect(a, b, square * px + 0.5, square * px + 0.5);
        }
      });
    },
  },
  'drift-and-kidnap': {
    spec: DEPOT, coco: [20.4, 17.3, 0], see: [18.78, 16.72, 1.4], at: [20.46, 17.33, 0.02], fov: 43,
    draw(r) {
      const d = dice(20261224), [x, y] = this.coco;
      floor(r, (f) => {
        for (let i = 0; i < 300; i++) {
          const far = i % 3 ? 0.34 : 0.62, px = x + far * d.normal(), py = y + far * 0.72 * d.normal(), a = 0.38 * d.normal(), l = 0.055, c = Math.cos(a), s = Math.sin(a), tip = [px + l * c, py + l * s];
          if (py < 16.25 || py > 18.35) continue;
          f.line([px - l * c, py - l * s], tip, 0.011, KNOWN);
          for (const side of [-1, 1]) f.line(tip, [tip[0] - 0.032 * Math.cos(a + side * 0.6), tip[1] - 0.032 * Math.sin(a + side * 0.6)], 0.011, KNOWN);
        }
      }, { order: ORDER.paint });
    },
  },
  'why-paths-keep-distance': {
    spec: DEPOT, coco: [19.35, 14.36, 0], see: [17.75, 13.42, 1.12], at: [19.42, 14.62, 0.02], fov: 44,
    draw(r) {   // rack A1 stands north of y = 15; a square's blue is the model's own extra cost at that distance
      const side = 0.1, wall = 15;
      sheet(r, [19.5, 14.35], [7, 1.3], 200, (g, on, px) => {
        for (let x = 16; x < 23; x += side) for (let y = 13.7; y < wall; y += side) {
          const off = wall - y - side / 2, cost = Math.exp(-3.2 * Math.max(0, off - 0.05)), [a, b] = on([x, y + side]);
          g.fillStyle = `rgb(20 103 216 / ${(0.86 * cost).toFixed(3)})`; g.fillRect(a, b, side * px, side * px);
          g.strokeStyle = `rgb(20 25 29 / ${(0.1 + 0.12 * cost).toFixed(3)})`; g.lineWidth = 1.5; g.strokeRect(a, b, side * px, side * px);
        }
      });
    },
  },
  'what-controllers-optimise': {
    spec: DEPOT, coco: [29.02, 9.36, 74 * deg], see: [29.7, 7.72, 1.34], at: [28.78, 9.56, 0.02], fov: 43,
    draw(r) {
      const bend = turn([27.7, 9.5], 1.2, 0, 128), way = [[28.9, 5.8], [28.9, 9.5], ...bend, [bend.at(-1)[0] - 2.2, bend.at(-1)[1] - 1.72]], aim = bend[22];
      floor(r, (f) => f.ribbon(way, 0.07, ORANGE), { order: ORDER.path });
      floor(r, (f) => { f.ribbon([[this.coco[0], this.coco[1]], aim], 0.012, INK); f.ring(...aim, 0, 0.15, WHITE, { rim: 0.014 }); f.ring(...aim, 0, 0.15, INK, { rim: 0 }); f.ring(...aim, 0, 0.1, WHITE, { rim: 0 }); });
    },
  },
  'replan-or-repair': {
    spec: DEPOT, coco: [19.15, 17.0, 0], see: [17.72, 17.62, 1.18], at: [20.1, 17.12, 0.18], fov: 47,
    move: { pallet_stage_1: [21.25, 16.92] },
    draw(r) {
      floor(r, (f) => { for (let x = 19.45; x < 20.55; x += 0.16) f.ribbon([[x, 17.0], [x + 0.07, 17.0]], 0.05, ORANGE); }, { order: ORDER.path });
      floor(r, (f) => f.ribbon(rounded([[19.4, 17.04], [19.75, 17.3], [20.35, 17.88], [22.3, 17.88], [23.2, 17.0], [27, 17.0]], 0.4), 0.06, ORANGE), { order: ORDER.path });
    },
  },
  'stop-wins': {
    spec: DEPOT, coco: [19.55, 17.28, 0], see: [18.42, 16.7, 0.86], at: [20.2, 17.4, 0.12], fov: 50, actors: { forklift_east_west: [22.0, 17.5, 180 * deg] },
    draw() {},
  },
  'which-bay-first': {
    // (in the map's frame, whose 0, 0 is where COCO starts)
    spec: ARENA, coco: [-1.05, 0.35, 0], see: [-2.55, 0.06, 1.62], at: [0.25, 0.95, -0.32], fov: 57,
    draw(r) {
      const letters = lettering(['1', '2', '3', '4']);
      floor(r, (f) => [-6, -2, 2, 6].forEach((y, i) => f.word(letters, String(i + 1), [0.35, y], 1.05, INK, { rot: -Math.PI / 2, narrow: 1.1 })), { letters, order: ORDER.paint });
      r.setObjects(new Map([['rod', { id: 'rod', shape: 'cylinder', diameter: 0.02, height: 0.158, colour: 'red' }]]), [['rod', 5.5, 2.1, 0.65, 'placed']]);
    },
  },
  grasping: {
    spec: DEPOT, coco: [22, 9.5, 90 * deg], see: [22.4, 10.3, 0.4], at: [21.98, 9.57, 0.085], fov: 32, arm: 'open',
    draw(r) { r.setObjects(new Map([['can', { id: 'can', shape: 'cylinder', diameter: 0.028, height: 0.158, colour: 'blue' }]]), [['can', 22, 9.5 + 0.15375, 0, 'placed']]); },
  },
  fleet: {
    spec: DEPOT, coco: [20.68, 17.42, 180 * deg], second: [20.14, 17.42, 0], see: [19.52, 16.36, 0.66], at: [20.5, 17.52, 0.15], fov: 46,
    draw() {},
  },
  'read-a-recording': {
    spec: DEPOT, coco: [9.593, 13.672, 1.533], see: [8.8, 12.35, 1.3], at: [9.84, 14.02, 0.02], fov: 52,
    draw(r) { floor(r, (f) => f.ribbon(rounded([[9.593, 13.9], ...stuck.way.slice(1, 6)], 0.12), 0.05, ORANGE), { order: ORDER.path }); },
  },
  // not a chapter: the page for an address that leads nowhere
  nowhere: {
    spec: DEPOT, size: [760, 560], dir: 'home', coco: [19.4, 17.0, 0], see: [18.2, 16.32, 0.86], at: [20.05, 17.1, 0.16], fov: 40,
    move: { pallet_stage_1: [20.86, 17.0] },
    draw(r) { floor(r, (f) => f.ribbon([[18.2, 17.0], [20.3, 17.0]], 0.06, ORANGE), { order: ORDER.path }); },
  },
  // not a chapter: the page on which one chooses a rod. They stand where the round has them (coco_depot_colours_v1), a metre apart
  rods: {
    spec: DEPOT, size: [760, 560], dir: 'drive', coco: [20.42, 7.36, 78 * deg], see: [19.16, 6.72, 0.52], at: [20.63, 7.84, 0.06], fov: 40,
    draw(r) { r.setObjects(new Map([['red', 0.02], ['green', 0.024], ['blue', 0.028], ['yellow', 0.032]].map(([colour, diameter]) => [colour, { id: colour, shape: 'cylinder', diameter, height: 0.158, colour }])), [['red', 20, 8, 0, 'placed'], ['green', 21, 8, 0, 'placed'], ['blue', 22, 8, 0, 'placed'], ['yellow', 23, 8, 0, 'placed']]); },
  },
  'topics-and-frames': {
    spec: DEPOT, coco: [22, 9.5, 62 * deg], see: [22.46, 8.96, 0.42], at: [21.94, 9.53, 0.15], fov: 36,
    draw() {},
  },
};

/** One picture as a data URL. `size` in CSS pixels, `scale` pixels for each. */
export async function take(id, { base, size: [w, h], scale }) {
  const { GameRenderer } = await import('../../src/game/render/GameRenderer.ts'), { describe } = await import('../../src/game/world/describe.ts');
  const shot = SHOTS[id], canvas = document.createElement('canvas');
  canvas.style.cssText = `position:fixed;left:0;top:0;width:${w}px;height:${h}px`;
  document.body.append(canvas);
  const spec = await (await fetch(`${base}generated/arena/${shot.spec}`)).json(), world = structuredClone(spec);
  for (const [name, at] of Object.entries(shot.move ?? {})) for (const list of [world.boxes, world.kit ?? []]) for (const b of list) if (b.id === name) b.center = [...at, ...b.center.slice(2)];
  if (shot.blank) { world.boxes = []; world.kit = []; delete world.elevation; }
  await document.fonts.load('600 104px "Barlow Condensed"');
  const r = new GameRenderer(canvas, 'high', 'day');
  await r.loadWorld(describe(world), null, spec.robot.radius);
  await r.loadRobot(`${base}assets3d/coco.glb`);
  r.pose = [...shot.coco];
  if (shot.second) {   // another one of the same
    const two = r.body.clone(true), at = new THREE.Group();
    at.add(two, r.day.onCoco.clone(true)); at.position.set(shot.second[0], shot.second[1], 0); at.rotation.z = shot.second[2];
    r.scene.add(at);
  }
  if (shot.actors) r.setActors(Object.entries(shot.actors).map(([name, at]) => [name, ...at]));
  if (shot.arm) r.setArm(ARM[shot.arm]);
  shot.draw(r, spec);
  const camera = r.cam.camera;
  r.cam.update = () => { camera.fov = shot.fov; camera.updateProjectionMatrix(); camera.position.set(...shot.see); camera.up.set(0, 0, 1); camera.lookAt(...shot.at); };
  await r.precompile();
  r.frame(1 / 60); r.frame(1 / 60);
  const small = document.createElement('canvas'), g = small.getContext('2d');
  small.width = w * scale; small.height = h * scale; g.imageSmoothingQuality = 'high';
  g.drawImage(canvas, 0, 0, small.width, small.height);
  r.dispose(); canvas.remove();
  return small.toDataURL('image/webp', 0.8);
}
/** The arm above the can, its fingers open: a moment of the model's own script (model.py, pick). */
const ARM = { open: { joint1: 0.1701, joint2: 0.4716, finger_left: 0.5, finger_right: -0.5 } };
