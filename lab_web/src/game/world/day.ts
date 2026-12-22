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
import type { Mat, Paint, Part, WorldLook } from './describe';
import type { Tier } from './build3d';
import { canvas, texture, tilingNoise } from './textures';

/** What the light falls away to: the site's dark (design.css --live). */
export const SLATE = 0x12171b;
/** Exp2 fog towards SLATE: 5 m is clear, the far wall of the Depot is mostly dark. */
export const DAY_FOG = { depot: 0.03, lab: 0.026 };

const WHITE = 0xe6e8e7, YELLOW = 0xe8b91c;

type Skin = 'panel' | 'labpanel' | 'fence' | 'mesh' | 'rollup' | 'ramp' | 'deck' | 'wrap' | 'carton' | 'crate' | 'pallet' | 'upright' | 'exit';
interface DayMat {
  color: number;
  skin?: Skin;
  /** the skin is drawn once across each face of the box (a carton has its own tape), not in world metres */
  face?: boolean;
  /** not lit: a lamp, a lit sign */
  flat?: boolean;
  opacity?: number;
}
/** Skins carry their own colour; `color` then only tints them. */
export const DAY: Record<Mat, DayMat> = {
  panel: { color: 0xffffff, skin: 'panel' },
  office: { color: 0xb9bdbc },
  fence: { color: 0xffffff, skin: 'fence' },
  trim: { color: 0x59646b },
  column: { color: 0x7c878e },
  rollup: { color: 0xffffff, skin: 'rollup' },
  exit: { color: 0xffffff, skin: 'exit', face: true, flat: true },
  fixture: { color: 0xf1f4f4, flat: true },
  ceiling: { color: SLATE, flat: true },
  upright: { color: 0xffffff, skin: 'upright', face: true },
  beam: { color: 0xa9b0b4 },
  deck: { color: 0x8d959a },
  carton: { color: 0xffffff, skin: 'carton', face: true },
  crate: { color: 0xffffff, skin: 'crate', face: true },
  wrap: { color: 0xffffff, skin: 'wrap' },
  wood: { color: 0xffffff, skin: 'pallet', face: true },
  cabinet: { color: 0x66737b },
  benchtop: { color: 0xb8966a },
  railing: { color: YELLOW },
  mesh: { color: 0xffffff, skin: 'mesh' },
  ramp: { color: 0xffffff, skin: 'ramp' },
  mezz: { color: 0xffffff, skin: 'deck' },
  hazard: { color: YELLOW },
  labpanel: { color: 0xffffff, skin: 'labpanel' },
  labblock: { color: 0x929da3 },
  landmark: { color: 0xffffff },
  labtrim: { color: 0x59646b },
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
export const dayTint = (p: Part) => (p.mat === 'landmark' ? BAY.find(([id]) => id.test(p.id))?.[1] ?? 0x59646b : 0xffffff);

// -- skins --------------------------------------------------------------------------------------------------------
type G = CanvasRenderingContext2D;
const grey = (v: number) => `rgb(${v},${v},${v})`;

/** Grey noise over the canvas: `k` is its strength, `repeat` how many tiles across. */
function grain(g: G, size: number, seed: number, k: number, repeat: number, octaves = 3, cells = 64) {
  const n = tilingNoise(cells, seed, octaves);
  const [c, q] = canvas(cells, cells);
  const img = q.createImageData(cells, cells);
  for (let i = 0; i < n.length; i++) { const v = n[i] < 0.5 ? 0 : 255; img.data.set([v, v, v, Math.abs(n[i] - 0.5) * 2 * k * 255], i * 4); }
  q.putImageData(img, 0, 0);
  const p = g.createPattern(c, 'repeat')!;
  p.setTransform(new DOMMatrix().scale(size / cells / repeat));
  g.fillStyle = p; g.fillRect(0, 0, size, size);
}

function skin(kind: Skin): THREE.Texture {
  const S = 256;
  const [c, g] = canvas(S, S);
  const fill = (css: string, x = 0, y = 0, w = S, h = S) => { g.fillStyle = css; g.fillRect(x, y, w, h); };
  switch (kind) {
    case 'panel': // insulated wall panels: 1 m wide, a joint and two shallow ribs
      fill('#8b959a'); grain(g, S, 5, 0.05, 1);
      for (let x = 0; x < S; x += S / 4) { fill('rgba(255,255,255,.10)', x + 3, 0, 3, S); fill('rgba(18,23,27,.16)', x, 0, 3, S); }
      fill('rgba(18,23,27,.45)', 0, 0, 3, S);
      break;
    case 'labpanel':
      fill('#cfd4d6'); grain(g, S, 9, 0.03, 1);
      fill('rgba(20,25,29,.35)', 0, 0, 2, S); fill('rgba(20,25,29,.2)', 0, 0, S, 2);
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
    case 'ramp': { // checker plate, chevrons pointing up the climb
      fill('#8f979b'); grain(g, S, 3, 0.05, 2);
      g.fillStyle = '#e8b91c';
      for (let x = 0; x < S; x += S / 2) { g.beginPath(); g.moveTo(x + 24, 40); g.lineTo(x + 62, S / 2); g.lineTo(x + 24, S - 40); g.lineTo(x + 50, S - 40); g.lineTo(x + 88, S / 2); g.lineTo(x + 50, 40); g.fill(); }
      break;
    }
    case 'deck':
      fill('#878f94'); grain(g, S, 4, 0.05, 2);
      for (let k = 0; k < S; k += S / 4) { fill('rgba(18,23,27,.25)', k, 0, 2, S); }
      fill('rgba(18,23,27,.25)', 0, 0, S, 2);
      break;
    case 'wrap': // a pallet load of boxes under stretch film
      fill('#b7aa95');
      g.strokeStyle = 'rgba(74,62,44,.45)'; g.lineWidth = 3;
      for (let r = 0; r < 3; r++) { const y = (r * S) / 3; g.beginPath(); g.moveTo(0, y); g.lineTo(S, y); g.stroke();
        for (let k = 0; k < 2; k++) { const x = ((k + (r % 2) / 2) * S) / 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + S / 3); g.stroke(); } }
      fill('rgba(214,222,226,.42)');
      for (let y = 0; y < S; y += 32) fill('rgba(255,255,255,.16)', 0, y, S, 9);
      break;
    case 'carton': { // four cartons, told apart by build3d's per-box pick: tape, print, a label, a hand hole
      const kraft = ['#c79f70', '#bb9263', '#cfa97c', '#b2885b'];
      for (let k = 0; k < 4; k++) {
        const x = (k % 2) * 128, y = (k >> 1) * 128;
        fill(kraft[k], x, y, 128, 128);
        fill('rgba(236,214,176,.55)', x + 57, y, 14, 128); fill('rgba(90,62,32,.35)', x + 57, y, 1, 128); fill('rgba(90,62,32,.35)', x + 70, y, 1, 128);
        if (k === 0) { fill('#e9ebea', x + 82, y + 74, 32, 26); for (let j = 0; j < 4; j++) fill('rgba(20,25,29,.7)', x + 85, y + 78 + j * 5, 14 + ((j * 7) % 12), 2); }
        if (k === 1) { fill('rgba(60,42,24,.85)', x + 16, y + 22, 26, 9); }
        if (k === 2) for (const dx of [20, 34]) { g.fillStyle = 'rgba(60,42,24,.7)'; g.beginPath(); g.moveTo(x + dx, y + 84); g.lineTo(x + dx + 6, y + 74); g.lineTo(x + dx + 12, y + 84); g.fill(); g.fillRect(x + dx + 4, y + 84, 4, 14); }
        // the darker line where a box meets the next one
        g.strokeStyle = 'rgba(52,36,20,.5)'; g.lineWidth = 3; g.strokeRect(x + 1.5, y + 1.5, 125, 125);
      }
      break;
    }
    case 'crate':
      fill('#b08c60'); grain(g, S, 6, 0.12, 1);
      for (let y = 0; y < S; y += S / 5) fill('rgba(60,40,20,.4)', 0, y, S, 3);
      g.lineWidth = 26; g.strokeStyle = '#9d7a50'; g.strokeRect(13, 13, S - 26, S - 26);
      g.lineWidth = 3; g.strokeStyle = 'rgba(60,40,20,.55)'; g.strokeRect(27, 27, S - 54, S - 54); g.strokeRect(1.5, 1.5, S - 3, S - 3);
      break;
    case 'pallet': // a pallet from the side: boards above and below, three blocks and the fork openings between them
      fill('#c0a077'); grain(g, S, 8, 0.1, 1);
      fill('#2b2620', 0, S * 0.24, S, S * 0.56);
      for (const x of [0, 0.42, 0.84]) fill('#ab8a61', x * S, S * 0.24, S * 0.16, S * 0.56);
      fill('rgba(52,38,22,.6)', 0, S * 0.22, S, 5);
      break;
    case 'upright': // the post's rows of beam slots
      fill('#5f717e');
      fill('rgba(255,255,255,.12)', 0, 0, S * 0.12, S); fill('rgba(18,23,27,.18)', S * 0.88, 0, S * 0.12, S);
      for (let y = 0; y < 4; y++) for (const x of [0.3, 0.58]) fill('rgba(18,23,27,.75)', S * x, (y + 0.3) * (S / 4), S * 0.12, S * 0.1);
      break;
    case 'exit':
      fill('#0b7a45'); g.fillStyle = '#f4f6f6'; g.font = `600 ${S * 0.62}px "Barlow Condensed", "Arial Narrow", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.save(); g.translate(S / 2, S / 2); g.scale(0.62, 1); g.fillText('EXIT', 0, 10); g.restore();
      break;
  }
  return texture(c);
}

// -- the shading every solid shares ----------------------------------------------------------------------------------
/** World metres and box faces for the skins, light that falls away with height and distance, and a darker foot. */
function shade(m: THREE.Material, o: { scale: number; face: boolean; lit: boolean; slots?: boolean }) {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vWN; varying vec4 vFace; varying float vPick;')
      .replace('#include <project_vertex>', `#include <project_vertex>
  vec4 wpos = vec4(transformed, 1.0); vec3 size = vec3(1.0); vPick = 0.0;
  #ifdef USE_INSTANCING
  wpos = instanceMatrix * wpos;
  size = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  vPick = floor(4.0 * fract(sin(dot(instanceMatrix[3].xyz, vec3(12.99, 78.23, 37.72))) * 437.58));
  #endif
  vW = (modelMatrix * wpos).xyz;
  vWN = normal;
  vec3 at = position + vec3(0.5, 0.5, 0.0), an = abs(normal);
  vFace = an.z > 0.5 ? vec4(at.xy, size.xy) : an.x > 0.5 ? vec4(at.yz, size.yz) : vec4(at.xz, size.xz);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vWN; varying vec4 vFace; varying float vPick;')
      .replace('#include <map_fragment>', `
  vec3 an = abs(vWN);
#ifdef USE_MAP
  ${o.slots ? 'vec2 at = vec2(vFace.x, vFace.y * vFace.w / 0.3);'
    : o.face ? 'vec2 at = (clamp(vFace.xy, 0.01, 0.99) + vec2(mod(vPick, 2.0), floor(vPick / 2.0))) * 0.5;'
      : `vec2 at = (an.z > 0.5 ? vW.xy : an.x > 0.5 ? vW.yz : vW.xz) * ${o.scale.toFixed(3)};`}
  diffuseColor *= texture2D(map, at);
#endif
${o.lit ? '  diffuseColor.rgb *= an.z > 0.5 ? 1.0 : mix(0.72, 1.0, smoothstep(0.0, 0.45, vW.z));' : ''}`)
      .replace('#include <fog_fragment>', `#ifdef USE_FOG
  float gone = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
  gone = max(gone, ${o.lit ? '0.86 * smoothstep(1.6, 6.2, vW.z)' : '0.0'});
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, gone);
#endif`);
  };
  m.customProgramCacheKey = () => `v9d${o.scale}${o.face ? 'f' : ''}${o.lit ? 'l' : ''}${o.slots ? 's' : ''}`;
}

const skins = new Map<Skin, THREE.Texture>();
const SCALE: Partial<Record<Skin, number>> = { panel: 1, labpanel: 0.5, fence: 1, mesh: 1, rollup: 0.5, ramp: 0.8, deck: 0.5, wrap: 1 };

/** Lambert on every tier: matte is what these surfaces are, and it is the cheapest a phone can draw. */
export function dayMaterial(mat: Mat): THREE.Material {
  const s = DAY[mat];
  const m = s.flat ? new THREE.MeshBasicMaterial({ color: s.color }) : new THREE.MeshLambertMaterial({ color: s.color });
  if (s.skin) {
    if (!skins.has(s.skin)) skins.set(s.skin, skin(s.skin));
    m.map = skins.get(s.skin)!;
  }
  if (s.opacity !== undefined) { m.transparent = true; m.opacity = s.opacity; m.depthWrite = false; }
  const sheet = s.skin === 'carton';
  shade(m, { scale: s.skin && !s.face ? SCALE[s.skin] ?? 1 : 1, face: sheet, lit: !s.flat, slots: s.skin === 'upright' });
  m.name = mat;
  return m;
}

// -- the floor --------------------------------------------------------------------------------------------------------
/** Flat coloured quads just above the floor, in one buffer. */
class Flat {
  readonly pos: number[] = []; readonly col: number[] = [];
  constructor(readonly z: number) {}
  /** a convex polygon, counter-clockwise seen from above */
  poly(pts: [number, number][], hex: number) {
    const c = new THREE.Color(hex);
    for (let k = 1; k + 1 < pts.length; k++) for (const [x, y] of [pts[0], pts[k], pts[k + 1]]) { this.pos.push(x, y, this.z); this.col.push(c.r, c.g, c.b); }
  }
  rect(x0: number, y0: number, x1: number, y1: number, hex: number) { this.poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], hex); }
  /** a painted line, whole or dashed (dash, then 0.6 of it bare) */
  line([ax, ay]: number[], [bx, by]: number[], width: number, hex: number, dash = 0) {
    const l = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / l, uy = (by - ay) / l, w = width / 2;
    for (let s = 0; s < l - 1e-6; s += dash ? dash * 1.6 : l) {
      const e = Math.min(l, dash ? s + dash : l);
      this.poly([[ax + ux * s + uy * w, ay + uy * s - ux * w], [ax + ux * e + uy * w, ay + uy * e - ux * w], [ax + ux * e - uy * w, ay + uy * e + ux * w], [ax + ux * s - uy * w, ay + uy * s + ux * w]], hex);
    }
  }
}
