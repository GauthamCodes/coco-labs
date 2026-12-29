// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: the worlds with their lights on: the 'day' look of the new Drive screen. The same parts at the same places as
 * 'night' (build3d.ts), in the colours of a real warehouse: a pale concrete floor, painted lines, galvanised racks,
 * cardboard. Overhead light is even, so there are no light pools; walls, ceiling and distance fall away into the
 * site's dark slate. Presentation only (README §3 invariant 11).
 *
 * Orange belongs to COCO and its path (docs/v9/DESIGN.md), so nothing here is orange.
 */
import * as THREE from 'three';
import type { Mat, WorldLook } from './describe';
import { Flat, flatMaterial, lettering, ORDER, type Ground, type Letters, type XY } from './flat';
import { rampParts } from './ramps';
import { GLSL_LIGHT, GLSL_MIRROR, GLSL_SHOWN, LEAST, LIGHT, lightShader, SCAN } from './light';
import { canvas, texture, tilingNoise } from './textures';

/** What the light falls away to: the site's own dark (design.css --bg). */
export const NIGHT = 0x05080c;
/** Joints, tyre marks and what else is darker than the floor. */
export const SLATE = 0x0a0e13;
/** Exp2 fog towards NIGHT: 5 m is clear, the far wall of the Depot is mostly dark. */
export const DAY_FOG = { depot: 0.03, lab: 0.026 };
/** Paint; INK (design.css --ink) is the dark edge of a white marker. */
export const WHITE = 0xe8eae9, YELLOW = 0xe3b41c, INK = 0x14191d;

type Skin = 'panel' | 'labpanel' | 'board' | 'fence' | 'mesh' | 'rollup' | 'ramp' | 'deck' | 'wrap' | 'carton' | 'crate' | 'pallet' | 'upright' | 'exit';
interface DayMat {
  color: number;
  skin?: Skin;
  /** the skin is drawn once across each face of the box (a carton has its own tape), not in world metres */
  face?: boolean;
  /** not lit: a lamp, a lit sign */
  flat?: boolean;
  opacity?: number;
  /** where two parts have a face in the same plane, the one with the higher number is seen (a dock door over the rail behind it) */
  over?: number;
}
/** Skins carry their own colour; `color` then only tints them. */
export const DAY: Record<Mat, DayMat> = {
  panel: { color: 0xffffff, skin: 'panel' },
  office: { color: 0xb9bdbc },
  fence: { color: 0xffffff, skin: 'fence' },
  trim: { color: 0x1c2a38, over: 1 },
  column: { color: 0x274a78, over: 2 },
  rollup: { color: 0xffffff, skin: 'rollup', over: 3 },
  exit: { color: 0xffffff, skin: 'exit', face: true, flat: true },
  fixture: { color: 0xffffff, flat: true },
  ceiling: { color: NIGHT, flat: true },
  upright: { color: 0x1763e6, skin: 'upright', face: true, over: 1 },
  beam: { color: 0xff6a13 },
  deck: { color: 0x5d6b78 },
  carton: { color: 0xffffff, skin: 'carton', face: true },
  crate: { color: 0xffffff, skin: 'crate', face: true },
  wrap: { color: 0xffffff, skin: 'wrap' },
  wood: { color: 0xffffff, skin: 'pallet', face: true },
  cabinet: { color: 0x66737b },
  benchtop: { color: 0xb39c7c },
  railing: { color: YELLOW, over: 2 },
  mesh: { color: 0xffffff, skin: 'mesh', over: 1 },
  ramp: { color: 0x6f7a86, skin: 'ramp' },
  mezz: { color: 0x7d8894, skin: 'deck' },
  hazard: { color: YELLOW, over: 2 },
  labpanel: { color: 0x9da8b3, skin: 'labpanel' },
  labblock: { color: 0xc6cdd0, skin: 'board', over: 1 },
  landmark: { color: 0xffffff, over: 2 },
  labtrim: { color: 0x59646b, over: 1 },
  body: { color: 0xe6bd24 },
  counter: { color: 0x2f363b },
  mast: { color: 0x49535a },
  fork: { color: 0x858d92 },
  beacon: { color: 0xf0f2f1 },
  glass: { color: 0x9fb0b8, opacity: 0.4 },
  vest: { color: 0xc6d634 },
  skin: { color: 0xb98a68 },
  dark: { color: 0x22282c },
};

/** The test bays are named by colour in the World Spec: their marker blocks are painted in it. */
const BAY: [RegExp, number][] = [[/^red/, 0xb23a34], [/^green/, 0x3f8a5a], [/^blue/, 0x3a6ea5], [/^yellow/, 0xd9b52a]];
export const bayColour = (id: string) => BAY.find(([name]) => name.test(id))?.[1] ?? 0x59646b;

export { RAMPS, rampParts } from './ramps';
/** What is above the floor and can be driven on: the ramps, and the decks they lead to. */
const raised = (look: WorldLook, drawnRamps = true) => [...look.parts, ...(drawnRamps ? rampParts(look) : [])].filter((p) => p.mat === 'ramp' || p.mat === 'mezz');
/** One raised surface: its footprint, its height (a deck's) and how steeply it climbs along x (a ramp's; 0 for a deck). */
export interface Raised { min: readonly number[]; max: readonly number[]; climb: number }
/** The raised surfaces of a world (`drawnRamps`: with the Proving Ground's ramps, which only the 'day' look draws). */
export const surfaces = (look: WorldLook, drawnRamps = true): Raised[] =>
  raised(look, drawnRamps).map(({ mat, min, max, yaw }) => ({ min, max, climb: mat === 'mezz' ? 0 : (max[2] / (max[0] - min[0])) * (yaw ? -1 : 1) }));
/**
 * v8.0.1 (D3): where a line of sight from `o` along `d` first meets what is drawn as floor: the top of a deck or the
 * slope of a ramp, or its side, or else the plane z = 0. Null when it meets none ahead (it points up).
 * A click on the Depot's raised floor used to be cut with z = 0 only, metres beyond the place clicked.
 */
export function floorHit(up: readonly Raised[], [ox, oy, oz]: readonly [number, number, number], [dx, dy, dz]: readonly [number, number, number]): [number, number, number] | null {
  let first = dz < 0 ? -oz / dz : Infinity;   // the floor
  for (const { min, max, climb } of up) {
    // between which two moments is the line over (or in) this piece?
    let from = 0, to = Infinity;
    for (const [o, d, lo, hi] of [[ox, dx, min[0], max[0]], [oy, dy, min[1], max[1]]]) {
      if (!d) { if (o < lo || o > hi) to = -1; continue; }
      const [a, b] = [(lo - o) / d, (hi - o) / d];
      from = Math.max(from, Math.min(a, b)); to = Math.min(to, Math.max(a, b));
    }
    if (from > to) continue;
    // how high it is above the piece there: first above, then below it is where it meets the top; below from the start, its side
    const above = (t: number) => { const x = ox + t * dx; return oz + t * dz - (climb > 0 ? (x - min[0]) * climb : climb < 0 ? (x - max[0]) * climb : max[2]); };
    const a = above(from), b = to === Infinity ? (dz < 0 ? -1 : 1) : above(to);
    const at = a <= 0 ? from : b <= 0 ? (to === Infinity ? from + a / -(dz - climb * dx) : from + ((to - from) * a) / (a - b)) : Infinity;
    if (at < first) first = at;
  }
  return first < Infinity && first >= 0 ? [ox + first * dx, oy + first * dy, oz + first * dz] : null;
}
/** The surface of a world: the heights its World Spec gives, which lift COCO's wheels in the model too (coco_lab/terrain.py): the highest where two meet. */
export function ground(look: WorldLook): Ground {
  const up = surfaces(look);
  return {
    x: up.flatMap((p) => [p.min[0], p.max[0]]), y: up.flatMap((p) => [p.min[1], p.max[1]]),
    on(x, y) {
      let best: readonly [number, number] = [0, 0];
      for (const { min, max, climb } of up) {
        if (x < min[0] || x > max[0] || y < min[1] || y > max[1]) continue;
        const z = climb > 0 ? (x - min[0]) * climb : climb < 0 ? (x - max[0]) * climb : max[2];
        if (z > best[0]) best = [z, climb];
      }
      return best;
    },
  };
}

// -- skins --------------------------------------------------------------------------------------------------------
type G = CanvasRenderingContext2D;

/** Fine noise over the canvas, `k` strong. */
function grain(g: G, size: number, seed: number, k: number) {
  const cells = 64, n = tilingNoise(cells, seed, 3), [c, q] = canvas(cells, cells), img = q.createImageData(cells, cells);
  for (let i = 0; i < n.length; i++) { const v = n[i] < 0.5 ? 0 : 255; img.data.set([v, v, v, Math.abs(n[i] - 0.5) * 2 * k * 255], i * 4); }
  q.putImageData(img, 0, 0);
  g.drawImage(c, 0, 0, size, size);
}

function skin(kind: Skin): THREE.Texture {
  const S = kind === 'carton' ? 512 : 256;
  const [c, g] = canvas(S, S);
  const fill = (css: string, x = 0, y = 0, w = S, h = S) => { g.fillStyle = css; g.fillRect(x, y, w, h); };
  switch (kind) {
    case 'panel': // insulated wall panels: 1 m wide, a joint and two shallow ribs
      fill('#8b959a'); grain(g, S, 5, 0.05);
      for (let x = 0; x < S; x += S / 4) { fill('rgba(255,255,255,.10)', x + 3, 0, 3, S); fill('rgba(18,23,27,.16)', x, 0, 3, S); }
      fill('rgba(18,23,27,.45)', 0, 0, 3, S);
      break;
    case 'labpanel':
      fill('#cfd4d6'); grain(g, S, 9, 0.03);
      fill('rgba(20,25,29,.35)', 0, 0, 2, S); fill('rgba(20,25,29,.2)', 0, 0, S, 2);
      break;
    case 'board': // partition walls, of boards 1 m wide; they meet at the half metres, so a joint never halves a free column
      fill('#ffffff'); fill('rgba(20,25,29,.5)', S / 2 - 1, 0, 2, S);
      break;
    case 'fence': // welded mesh on a backing sheet (solid in the model, so it is backed)
      fill('#7d878c');
      g.strokeStyle = 'rgba(214,220,222,.75)'; g.lineWidth = 2;
      for (let k = 8; k < S; k += 16) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, S); g.moveTo(0, k); g.lineTo(S, k); g.stroke(); }
      fill('#aab2b6', 0, 0, 8, S); fill('#aab2b6', 0, 0, S, 8);
      break;
    case 'mesh':
      fill('#6f797f');
      g.strokeStyle = 'rgba(206,212,215,.7)'; g.lineWidth = 1.5;
      for (let k = 6; k < S; k += 12) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, S); g.moveTo(0, k); g.lineTo(S, k); g.stroke(); }
      break;
    case 'rollup':
      fill('#a7afb3');
      for (let y = 0; y < S; y += S / 16) { fill('rgba(18,23,27,.32)', 0, y, S, 2); fill('rgba(255,255,255,.18)', 0, y + 3, S, 3); }
      break;
    case 'ramp': // concrete, as the floor it rises from; its marks are painted on it (paintRamps)
      fill('#a9b0b2'); grain(g, S, 3, 0.05);
      break;
    case 'deck':
      fill('#878f94'); grain(g, S, 4, 0.05);
      for (let k = 0; k < S; k += S / 4) fill('rgba(18,23,27,.25)', k, 0, 2, S);
      fill('rgba(18,23,27,.25)', 0, 0, S, 2);
      break;
    case 'wrap': // a pallet load of boxes under stretch film
      fill('#9d8d74');
      g.strokeStyle = 'rgba(52,42,28,.55)'; g.lineWidth = 3;
      for (let r = 0; r < 3; r++) { const y = (r * S) / 3; g.beginPath(); g.moveTo(0, y); g.lineTo(S, y); g.stroke();
        for (let k = 0; k < 2; k++) { const x = ((k + (r % 2) / 2) * S) / 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + S / 3); g.stroke(); } }
      fill('rgba(196,206,212,.36)');
      for (let y = 0; y < S; y += 32) fill('rgba(255,255,255,.13)', 0, y, S, 9);
      break;
    case 'carton': { // four cartons (a box picks one): tape, print, a label, a hand hole
      const kraft = ['#c0a17d', '#b59570', '#c9ab88', '#ad8d69'];
      g.scale(S / 256, S / 256);
      for (let k = 0; k < 4; k++) {
        const x = (k % 2) * 128, y = (k >> 1) * 128;
        fill(kraft[k], x, y, 128, 128);
        fill('rgba(236,214,176,.55)', x + 57, y, 14, 128); fill('rgba(90,62,32,.35)', x + 57, y, 1, 128); fill('rgba(90,62,32,.35)', x + 70, y, 1, 128);
        if (k === 0) { fill('#e9ebea', x + 82, y + 74, 32, 26); for (let j = 0; j < 4; j++) fill('rgba(20,25,29,.7)', x + 85, y + 78 + j * 5, 14 + ((j * 7) % 12), 2); }
        if (k === 1) fill('rgba(60,42,24,.85)', x + 16, y + 22, 26, 9);
        if (k === 2) for (const dx of [20, 34]) { g.fillStyle = 'rgba(60,42,24,.7)'; g.beginPath(); g.moveTo(x + dx, y + 84); g.lineTo(x + dx + 6, y + 74); g.lineTo(x + dx + 12, y + 84); g.fill(); g.fillRect(x + dx + 4, y + 84, 4, 14); }
        g.strokeStyle = 'rgba(52,36,20,.5)'; g.lineWidth = 3; g.strokeRect(x + 1.5, y + 1.5, 125, 125);  // where it meets the next one
      }
      break;
    }
    case 'crate':
      fill('#ae9372'); grain(g, S, 6, 0.12);
      for (let y = 0; y < S; y += S / 5) fill('rgba(60,40,20,.4)', 0, y, S, 3);
      g.lineWidth = 26; g.strokeStyle = '#9b8060'; g.strokeRect(13, 13, S - 26, S - 26);
      g.lineWidth = 3; g.strokeStyle = 'rgba(60,40,20,.55)'; g.strokeRect(27, 27, S - 54, S - 54); g.strokeRect(1.5, 1.5, S - 3, S - 3);
      break;
    case 'pallet': // a pallet from the side: boards above and below, three blocks and the fork openings between them
      fill('#bda483'); grain(g, S, 8, 0.1);
      fill('#2b2620', 0, S * 0.24, S, S * 0.56);
      for (const x of [0, 0.42, 0.84]) fill('#a88d6c', x * S, S * 0.24, S * 0.16, S * 0.56);
      fill('rgba(52,38,22,.6)', 0, S * 0.22, S, 5);
      break;
    case 'upright': // the post's rows of beam slots
      fill('#e4e4e4');
      fill('#fff', 0, 0, S * 0.12, S); fill('rgba(0,0,0,.2)', S * 0.88, 0, S * 0.12, S);
      for (let y = 0; y < 4; y++) for (const x of [0.3, 0.58]) fill('rgba(0,0,0,.34)', S * x, (y + 0.34) * (S / 4), S * 0.09, S * 0.075);
      break;
    case 'exit':
      fill('#0b7a45'); g.fillStyle = '#f4f6f6'; g.font = `600 ${S * 0.62}px "Barlow Condensed", "Arial Narrow", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.save(); g.translate(S / 2, S / 2); g.scale(0.62, 1); g.fillText('EXIT', 0, 10); g.restore();
      break;
  }
  return texture(c);
}

// -- the shading every solid shares ----------------------------------------------------------------------------------
/** How a skin lies on a box: in world metres, once across each face, a quarter of it (which one, the box picks), or repeated up a post. */
const LIES = { world: 0, one: 1, four: 2, slots: 3 } as const;
/**
 * World metres and box faces for the skins, the hall's light, and a darker foot. One program for every solid of the hall, and one for its lamps and lit
 * signs: what differs is a setting. (Each program takes a phone a moment to make, and the first picture waits for all of them.)
 */
function shade(m: THREE.Material, o: { scale: number; lies: keyof typeof LIES; lit: boolean; /** how much light it has at least */ least: number }) {
  m.onBeforeCompile = (sh) => {
    if (o.lit) lightShader(sh, null, o.least);
    Object.assign(sh.uniforms, { uLies: { value: new THREE.Vector2(LIES[o.lies], o.scale) } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vWN; varying vec4 vFace; varying vec2 vPick;')
      .replace('#include <project_vertex>', `#include <project_vertex>
  vec4 wpos = vec4(transformed, 1.0); vec3 size = vec3(1.0); vPick = vec2(0.0);
  #ifdef USE_INSTANCING
  wpos = instanceMatrix * wpos;
  size = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  float pick = floor(4.0 * fract(sin(dot(instanceMatrix[3].xyz, vec3(12.99, 78.23, 37.72))) * 437.58));
  vPick = vec2(mod(pick, 2.0), floor(pick / 2.0));
  #endif
  vW = (modelMatrix * wpos).xyz;
  vWN = normal;
  vec3 at = position + vec3(0.5, 0.5, 0.0), an = abs(normal);
  // each face reads from left to right as seen from outside
  vFace = an.z > 0.5 ? vec4(at.xy, size.xy) : an.x > 0.5 ? vec4(normal.x > 0.0 ? at.y : 1.0 - at.y, at.z, size.yz) : vec4(normal.y < 0.0 ? at.x : 1.0 - at.x, at.z, size.xz);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vWN; varying vec4 vFace; varying vec2 vPick; uniform vec2 uLies;')
      .replace('#include <map_fragment>', `
  vec3 an = abs(vWN);
  vec2 lie = uLies.x < 0.5 ? (an.z > 0.5 ? vW.xy : an.x > 0.5 ? vW.yz : vW.xz) * uLies.y : uLies.x < 1.5 ? vFace.xy : uLies.x < 2.5 ? (clamp(vFace.xy, 0.01, 0.99) + vPick) * 0.5 : vec2(vFace.x, vFace.y * vFace.w / 0.3);
  diffuseColor *= texture2D(map, lie);
${o.lit ? '  diffuseColor.rgb *= an.z > 0.5 ? 1.0 : mix(0.6, 1.0, smoothstep(0.0, 0.35, vW.z));' : ''}`);
  };
  m.customProgramCacheKey = () => `v10-solid${o.lit}`;
}

const skins = new Map<Skin | 'plain', THREE.Texture>();
/** How often a skin repeats, per metre. */
const SCALE: Partial<Record<Skin, number>> = { panel: 1, labpanel: 0.5, board: 1, fence: 1, mesh: 1, rollup: 0.5, deck: 0.5, wrap: 1 };
/** A part without a skin has a white one, so that all of them are the same to the graphics chip. */
const plain = () => { const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };

/** Lambert on every tier, and no lamp in the scene: the light is looked up (light.ts), the cheapest a phone can draw. */
export function dayMaterial(mat: Mat): THREE.Material {
  const s = DAY[mat], key = s.skin ?? 'plain';
  if (!skins.has(key)) skins.set(key, s.skin ? skin(s.skin) : plain());
  const m = s.flat ? new THREE.MeshBasicMaterial({ color: s.color, map: skins.get(key)!, toneMapped: false }) : new THREE.MeshLambertMaterial({ color: s.color, map: skins.get(key)!, dithering: true });
  if (s.opacity !== undefined) { m.transparent = true; m.opacity = s.opacity; m.depthWrite = false; }
  shade(m, { scale: (s.skin && SCALE[s.skin]) ?? 1, lies: s.skin === 'carton' ? 'four' : s.skin === 'upright' ? 'slots' : s.face ? 'one' : 'world', lit: !s.flat, least: mat === 'ramp' || mat === 'mezz' ? LEAST.floor : LEAST.hall });
  if (s.over) { m.polygonOffset = true; m.polygonOffsetFactor = -s.over; m.polygonOffsetUnits = -4 * s.over; }
  if (mat === 'ramp') m.side = THREE.BackSide;   // build3d.ts's wedge has its faces turned inward
  m.name = mat;
  return m;
}

// -- the floor --------------------------------------------------------------------------------------------------------
/** Power-trowelled concrete: r is its slow change of tone, g only its grain (the noise less its own slow part). One small picture, read at two scales. */
function concrete(): THREE.Texture {
  const S = 256, slow = tilingNoise(S, 11, 5), all = tilingNoise(S, 23, 7), low = tilingNoise(S, 23, 4), [c, g] = canvas(S, S), img = g.createImageData(S, S);
  for (let k = 0; k < slow.length; k++) img.data.set([255 * slow[k], 127.5 + 1275 * (all[k] - low[k]), 0, 255], k * 4);
  g.putImageData(img, 0, 0);
  const t = texture(c, false);
  t.anisotropy = 8;
  return t;
}

/** Joints, marks of wheels, paint and shadows: all that lies on the concrete, in the order it got there. */
function paintFloor(f: Flat, look: WorldLook, letters: Letters | null) {
  const b = look.floor, lab = look.theme === 'lab';
  // a joint every 4 m, or every metre: a laboratory's floor is cast in small slabs
  const step = look.paint.flatMap((p) => (p.kind === 'grid' ? [p.step] : []))[0] ?? 4;
  const joint = (from: XY, to: XY) => { if (!lab) f.line(from, to, 0.05, SLATE, { alpha: 0.12, soft: 0.05 }); f.line(from, to, 0.008, SLATE, { alpha: lab ? 0.3 : 0.45 }); };
  for (let x = Math.ceil(b.minX / step) * step; x < b.maxX; x += step) joint([x, b.minY], [x, b.maxY]);
  for (let y = Math.ceil(b.minY / step) * step; y < b.maxY; y += step) joint([b.minX, y], [b.maxX, y]);
  // where the forklifts' tyres run: between the two yellow lines of each lane (describe.ts writes them in pairs)
  const lane = look.paint.flatMap((p) => (p.kind === 'line' && !p.dash ? [p] : [])), between = (a: XY, b: XY, t: number): XY => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  for (let k = 0; k + 1 < lane.length; k += 2) for (const t of [0.24, 0.76]) f.line(between(lane[k].from, lane[k + 1].from, t), between(lane[k].to, lane[k + 1].to, t), 0.16, SLATE, { alpha: 0.07, soft: 0.14 });
  const crossings = look.paint.flatMap((p) => (p.kind === 'hazard' ? [p] : []));
  for (const p of look.paint) {
    switch (p.kind) {
      case 'line': // a forklift's lane is yellow, a person's is white and dashed; where they cross both stop, clear of the bars
        for (const [a, b] of beside(p.from, p.to, crossings)) f.line(a, b, p.width, p.dash ? WHITE : YELLOW, { dash: p.dash });
        break;
      case 'rect':
        f.frame(p.min, p.max, p.width, WHITE);
        break;
      case 'hazard': { // people cross a forklift lane here: white bars, as long as the way is wide
        const wide = p.max[0] - p.min[0], n = Math.max(1, Math.round((p.max[1] - p.min[1]) / 0.7)), step = (p.max[1] - p.min[1]) / n;
        for (let k = 0; k < n; k++) f.rect((p.min[0] + p.max[0]) / 2, p.min[1] + (k + 0.5) * step, wide / 2, step / 4, WHITE);
        break;
      }
      case 'label': {
        const area = p.align === 'left', wide = letters!.at.get(p.text)!.wide * p.size;
        const covers = (r: { min: readonly number[]; max: readonly number[] }) => r.min[0] < p.at[0] + wide && r.max[0] > p.at[0] && r.min[1] < p.at[1] + p.size / 2 && r.max[1] > p.at[1] - p.size / 2;
        // an area's own name is painted only where it has the floor to itself: not under a rack or across a bay
        if (area && (look.footprints.some(covers) || look.paint.some((r) => r.kind === 'rect' && covers(r)))) break;
        // a bay by the south wall is only ever reached from the north: its name is turned to be read from there
        const turned = !p.rot && !area && p.at[1] < (b.minY + b.maxY) / 2;
        f.word(letters!, p.text, p.at, p.size, p.rot ? YELLOW : WHITE, { rot: turned ? Math.PI : -(p.rot ?? 0), left: area, alpha: area ? 0.8 : 1 });
        break;
      }
    }
  }
  for (const p of look.footprints) if (p.kind === 'box') f.shade((p.min[0] + p.max[0]) / 2, (p.min[1] + p.max[1]) / 2, (p.max[0] - p.min[0]) / 2, (p.max[1] - p.min[1]) / 2, { soft: lab ? 0.4 : p.top > 1.5 ? 0.6 : 0.4 });
  // a ramp keeps no light off the floor where it begins, and more the higher it is
  for (const p of raised(look)) f.shade((p.min[0] + p.max[0]) / 2, (p.min[1] + p.max[1]) / 2, (p.max[0] - p.min[0]) / 2, (p.max[1] - p.min[1]) / 2, { soft: 0.4, fade: p.mat === 'ramp', rot: p.yaw });
}

/** What is left of a line (along x or y) outside these rectangles, and a clear step off them. */
function beside(a: XY, b: XY, rects: readonly { min: XY; max: XY }[]): [XY, XY][] {
  const k = a[0] === b[0] ? 1 : 0, off = 0.3, at = (v: number): XY => (k ? [a[0], v] : [v, a[1]]);
  let left = [[a[k], b[k]]];
  for (const { min, max } of rects) if (a[1 - k] > min[1 - k] - 0.1 && a[1 - k] < max[1 - k] + 0.1) left = left.flatMap(([p, q]) => [[p, Math.min(q, min[k] - off)], [Math.max(p, max[k] + off), q]].filter(([u, v]) => v > u));
  return left.map(([p, q]) => [at(p), at(q)]);
}

/** The paint on the ramps: yellow sides, white chevrons pointing up, and the ribs that give a tyre its grip. */
function paintRamps(f: Flat, look: WorldLook) {
  for (const { mat, min, max, yaw } of raised(look)) {
    const y = (min[1] + max[1]) / 2, half = (max[1] - min[1]) / 2, side = 0.08;
    for (const s of [-1, 1]) f.line([min[0], y + s * (half - side / 2)], [max[0], y + s * (half - side / 2)], side, YELLOW);
    if (mat !== 'ramp') continue;
    const run = max[0] - min[0], at = (u: number) => (yaw ? max[0] - u : min[0] + u);
    for (let u = 0.1; u < run - 0.05; u += 0.1) f.line([at(u), min[1] + side], [at(u), max[1] - side], 0.01, SLATE, { alpha: 0.18 });
    // the two arms go a little past the point where they meet, so that it is sharp
    const wide = half * 0.44, deep = wide * 0.42, w = 0.15, past = 1 + (w / 2) * (deep / wide) / Math.hypot(wide, deep);
    for (const u of [0.4, 0.95, 1.5]) for (const s of [-wide, wide]) f.line([at(u), y + s], [at(u + deep * past), y + s * (1 - past)], w, WHITE);
  }
}

/** The floor's own colour. */
export const FLOOR = 0x2b3138;
/** How a material looks from far, for the floor to show (linear): its paint, or the mean of its skin. */
const FAR: Partial<Record<Skin, number>> = { panel: 0x8b959a, labpanel: 0xcfd4d6, fence: 0x8d969b, mesh: 0x7f888d, rollup: 0x9aa2a6, ramp: 0xa9b0b2, deck: 0x878f94, wrap: 0x9c9a90, carton: 0xb59876, crate: 0xa58a69, pallet: 0x8d7a60, exit: 0x0b7a45 };
export const seenFromFar = (mat: Mat): THREE.Color | null => (mat === 'fixture' || mat === 'glass' ? null : new THREE.Color(FAR[DAY[mat].skin!] ?? DAY[mat].color));

/** The floor in two draws: the concrete, and everything that lies on it; one more for a world's ramps. And the bays a load can go to, each hidden until it is the target. `mirror`: how well it shows the hall: in fine steps on a computer, in coarser ones on a phone, and roughly without a graphics chip. */
export function dayFloor(look: WorldLook, mirror: 'fine' | 'good' | 'plain'): { meshes: THREE.Mesh[]; dropZones: Map<string, THREE.Mesh>; dispose(): void } {
  const b = look.floor, map = concrete();
  // dark and polished: a little of it is its own colour under the lamps; the lower the eye, the more of it is the hall, upside down and soft
  const m = new THREE.MeshBasicMaterial({ map, color: FLOOR, dithering: true });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, LIGHT, SCAN);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vAt = (modelMatrix * vec4(position, 1.0)).xy;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vAt;${GLSL_LIGHT}${mirror === 'fine' ? GLSL_MIRROR(18, 0.26) : mirror === 'good' ? GLSL_MIRROR(9, 0.5) : GLSL_MIRROR(3, 1.4)}${GLSL_SHOWN(mirror === 'plain' ? 1 : 4)}`)
      .replace('#include <map_fragment>', `
  float tone = texture2D(map, vAt * 0.11).r - 0.5, patches = texture2D(map, vAt * 0.43 + 0.4).r - 0.5, grain = texture2D(map, vAt * 1.7).g - 0.5;
  diffuseColor.rgb *= 1.0 + tone * 0.5 + patches * 0.35 + grain * 0.25;`)
      .replace('#include <opaque_fragment>', `
  vec3 see = normalize(vec3(vAt, 0.0) - cameraPosition);
  float worn = 0.86 + tone * 0.5, turned = 0.05 + 0.95 * pow(1.0 + see.z, 2.7);   // (Schlick's, a little stronger from above: a sealed floor)
  vec2 uneven = vec2(texture2D(map, vAt * 0.37 + 0.31).r, texture2D(map, vAt * 0.37 + 0.77).r) - 0.5;
  vec3 back = normalize(vec3(see.xy + uneven * 0.07, -see.z)); float noise = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584))));
  outgoingLight = diffuseColor.rgb * 0.95 * floorLight(vAt) * (1.0 - turned * worn) + shown(vec3(vAt, 0.0), back, noise) * turned * worn * 0.14 + mirrored(vec3(vAt, 0.0), back, noise) * turned * worn;
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `v10-floor-${mirror}`;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(b.maxX - b.minX, b.maxY - b.minY), m);
  floor.position.set((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, 0);
  floor.name = 'floor';
  const words = look.paint.flatMap((p) => (p.kind === 'label' ? [p.text] : [])), letters = words.length ? lettering(words) : null;
  const flat = new Flat(0.0015), pm = flatMaterial({ lit: true, early: true, letters });
  paintFloor(flat, look, letters);
  const paint = flat.mesh(pm);
  paint.name = 'paint';
  const up = ground(look), onRamps = new Flat(0.0015, up);
  paintRamps(onRamps, look);
  const dm = flatMaterial({ early: true }), dropZones = new Map(look.zones.filter((z) => z.role === 'drop').map((z) => {
    const f = new Flat(0.003);
    f.rect((z.min[0] + z.max[0]) / 2, (z.min[1] + z.max[1]) / 2, (z.max[0] - z.min[0]) / 2, (z.max[1] - z.min[1]) / 2, WHITE, { alpha: 0.4 });
    f.frame([z.min[0] - 0.05, z.min[1] - 0.05], [z.max[0] + 0.05, z.max[1] + 0.05], 0.2, INK);
    f.frame(z.min, z.max, 0.1, WHITE);
    const bay = f.mesh(dm);
    bay.visible = false; bay.renderOrder = ORDER.bay;
    bay.name = `drop:${z.id}`;
    return [z.id, bay] as const;
  }));
  const meshes = [floor, paint, ...(up.x.length ? [onRamps.mesh(pm)] : [])];
  for (const x of meshes) if (x !== floor) x.renderOrder = ORDER.paint;
  return { meshes, dropZones, dispose() { for (const d of [...meshes, ...dropZones.values()].map((x) => x.geometry)) d.dispose(); for (const d of [m, map, pm, dm, letters?.map]) d?.dispose(); } };
}
