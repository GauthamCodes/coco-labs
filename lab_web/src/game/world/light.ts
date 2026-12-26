// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: the light of a hall at night, worked out beforehand (tools/v10/bake_light.mjs) and only looked up here: what falls on each place of the
 * floor, and what falls on a surface anywhere in the air, by which way it looks. Every material of the world reads it, and COCO, people and
 * forklifts read the same light where they are. So it costs a phone two reads of a texture, not a lamp.
 * The polished floor shows the hall again: `Mirror` holds the racks, the loads and the walls as coarse blocks of coloured air, and the floor's
 * shader follows each reflected line of sight through them, wider the further it goes, up to the lamps: soft, and the same on every device.
 * Presentation only (PLAN.md, invariant 11).
 */
import * as THREE from 'three';
import type { WorldLook } from './describe';
import { GLSL_TURBO } from '../../design/turbo';
import { file, json, lightFiles } from '../files';
import { lampsOf } from './lamps';

/** The lamps' white, a little cold, and what is left where none of them reaches: enough to see the floor and every edge. */
export const LAMP = new THREE.Color(0xf2f5ff), DARK = new THREE.Color(0.05, 0.057, 0.07);
/**
 * How much light there is at least on what COCO can meet: the film's curve (ACES) makes everything black that gets less, and half of the Depot's floor does: its maze
 * and its workshop have no lamp at all. The two add up as the sides of a right angle, so under a lamp nothing changes, and where none is one still sees the
 * floor and every edge, on a phone at half brightness too. The darker a thing is painted the more it needs: the floor most, walls and loads little; what
 * moves (COCO, people, forklifts, the things to fetch) stands out from both. Higher than a person it is dark, as between lamps.
 */
export const LEAST = { floor: 0.52, hall: 0.15, moves: 0.3 };
/** How bright a thing is under a light of 1: a white one sends back 1/pi of it. */
const GAIN = 1 / Math.PI;

interface About { floor: { w: number; h: number; most: number }; volume: { nx: number; ny: number; nz: number; step: number; low: number; most: number; min: [number, number] } }

const one = (v: number, a = 255, levels = false) => { const t = new THREE.Data3DTexture(new Uint8Array([v, v, v, a]), 1, 1, 1); Object.assign(t, { format: THREE.RGBAFormat, minFilter: levels ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: levels, needsUpdate: true }); return t; };
const grey = (v: number) => { const t = new THREE.DataTexture(new Uint8Array([v, v, v, 255]), 1, 1); Object.assign(t, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true }); return t; };
/** What the materials read. One world is drawn at a time, so they share it; `setLight` puts another world's in. */
export const LIGHT = {
  uAirA: { value: one(110) as THREE.Data3DTexture }, uAirB: { value: one(80) as THREE.Data3DTexture }, uAirMin: { value: new THREE.Vector3() }, uAirScale: { value: new THREE.Vector3(1, 1, 1) }, uAirMost: { value: 4 * GAIN },
  uFloor: { value: grey(128) as THREE.Texture }, uFloorAt: { value: new THREE.Vector4(0, 0, 1, 1) }, uFloorMost: { value: 4 * GAIN },
  uLamp: { value: LAMP }, uDark: { value: DARK },
  uHall: { value: one(0, 0, true) as THREE.Data3DTexture }, uHallMin: { value: new THREE.Vector3() }, uHallScale: { value: new THREE.Vector3(1, 1, 1) }, uNear: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) },
};
const defaults = Object.fromEntries(Object.entries(LIGHT).map(([k, u]) => [k, u.value instanceof THREE.Vector3 || u.value instanceof THREE.Vector4 ? u.value.clone() : u.value]));

export class HallLight {
  private constructor(readonly about: About, private readonly six: Uint8Array, readonly a: THREE.Data3DTexture, readonly b: THREE.Data3DTexture, readonly floor: THREE.Texture) {}

  static async load(world: string): Promise<HallLight> {
    const [a, v, f] = lightFiles(world);
    const [about, vol, pic] = await Promise.all([json<About>(a), file(v).then((b) => new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), file(f).then((b) => createImageBitmap(new Blob([b], { type: 'image/webp' }), { imageOrientation: 'flipY', colorSpaceConversion: 'none' }))]);
    const six = new Uint8Array(vol), { nx, ny, nz } = about.volume, n = nx * ny * nz;
    const side = (from: number) => {
      const d = new Uint8Array(4 * n);
      for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) d[4 * i + k] = six[(from + k) * n + i];
      const t = new THREE.Data3DTexture(d, nx, ny, nz);
      Object.assign(t, { format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 4, needsUpdate: true });
      return t;
    };
    const floor = new THREE.Texture(pic);
    Object.assign(floor, { flipY: false, colorSpace: THREE.NoColorSpace, generateMipmaps: false, minFilter: THREE.LinearFilter, needsUpdate: true });
    return new HallLight(about, six, side(0), side(3), floor);
  }

  /** The light at a place in the air (m), on surfaces that look to +x, +y, +z, -x, -y and -z. */
  at(x: number, y: number, z: number, into: number[] = []): number[] {
    const { nx, ny, nz, step, low, min, most } = this.about.volume, n = nx * ny * nz, put = (v: number, m: number): [number, number] => { const i = Math.min(m - 2, Math.max(0, Math.floor(v))); return [i, Math.min(1, Math.max(0, v - i))]; };
    const [i, a] = put((x - min[0]) / step, nx), [j, b] = put((y - min[1]) / step, ny), [k, c] = put((z - low) / step, nz);
    for (let s = 0; s < 6; s++) {
      let e = 0;
      for (let q = 0; q < 8; q++) e += this.six[s * n + ((k + (q >> 2)) * ny + j + ((q >> 1) & 1)) * nx + i + (q & 1)] * (q & 1 ? a : 1 - a) * (q & 2 ? b : 1 - b) * (q & 4 ? c : 1 - c);
      into[s] = (e / 255) ** 2 * most * GAIN;
    }
    return into;
  }
  /** The same from the nearest point of the grid, the four upright sides in one: what a block of the Mirror is lit by. */
  around(x: number, y: number, z: number): number {
    const { nx, ny, nz, step, low, min, most } = this.about.volume, n = nx * ny * nz, put = (v: number, m: number) => Math.min(m - 1, Math.max(0, Math.round(v)));
    const p = (put((z - low) / step, nz) * ny + put((y - min[1]) / step, ny)) * nx + put((x - min[0]) / step, nx);
    let e = 0;
    for (const s of [0, 1, 3, 4]) e += (this.six[s * n + p] / 255) ** 2;
    return (e / 4) * most * GAIN;
  }
  dispose() { for (const t of [this.a, this.b, this.floor]) t.dispose(); }
}

/** The hall as the floor sees it: blocks of 25 cm, each with the colour and how much of it is filled. */
const CELL = 0.25;
/** The brightest a block's bytes hold. */
const BRIGHT = 0.6;
export class Mirror {
  readonly hall: THREE.Data3DTexture;
  /** `colour`: how a part of this material looks (linear), or null for one the floor does not show. */
  constructor(readonly look: WorldLook, light: HallLight | null, colour: (mat: WorldLook['parts'][number]['mat']) => THREE.Color | null) {
    const b = look.bounds, nx = Math.ceil((b.maxX - b.minX) / CELL), ny = Math.ceil((b.maxY - b.minY) / CELL), nz = 24, rgba = new Float32Array(4 * nx * ny * nz), from = [b.minX, b.minY, 0], size = [nx, ny, nz], seen = new Map<string, THREE.Color | null>();
    for (const p of look.parts) {
      if (!seen.has(p.mat)) seen.set(p.mat, colour(p.mat));
      const c = seen.get(p.mat);
      if (!c || p.cls === 'light') continue;
      const lo = [0, 0, 0], hi = [0, 0, 0];
      for (let k = 0; k < 3; k++) { lo[k] = Math.max(0, Math.floor((p.min[k] - from[k]) / CELL + 1e-6)); hi[k] = Math.min(size[k], Math.ceil((p.max[k] - from[k]) / CELL - 1e-6)); }
      const part = (k: number, i: number) => (Math.min(p.max[k], from[k] + (i + 1) * CELL) - Math.max(p.min[k], from[k] + i * CELL)) / CELL;
      for (let z = lo[2]; z < hi[2]; z++) for (let y = lo[1]; y < hi[1]; y++) for (let x = lo[0]; x < hi[0]; x++) {
        const fx = part(0, x), fy = part(1, y), a = part(2, z) * Math.max(fx, fy), at = 4 * ((z * ny + y) * nx + x), e = (light ? light.around(from[0] + (x + 0.5) * CELL, from[1] + (y + 0.5) * CELL, (z + 0.5) * CELL) : 0.3) + DARK.g;
        rgba[at] += (c.r * e - rgba[at]) * a; rgba[at + 1] += (c.g * e - rgba[at + 1]) * a; rgba[at + 2] += (c.b * e - rgba[at + 2]) * a; rgba[at + 3] += (1 - rgba[at + 3]) * a;
      }
    }
    // (a block's colour above is the colour times how much of the block is filled, which is what blends rightly)
    const bytes = new Uint8Array(rgba.length);
    for (let i = 0; i < rgba.length; i++) bytes[i] = Math.min(255, Math.round(255 * (i % 4 === 3 ? rgba[i] : rgba[i] / BRIGHT)));
    this.hall = new THREE.Data3DTexture(bytes, nx, ny, nz);
    Object.assign(this.hall, { format: THREE.RGBAFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, unpackAlignment: 4, needsUpdate: true });
  }
  dispose() { this.hall.dispose(); }
}

/** The glow about each lamp, which a camera sees and a painted white box has not: one draw for all of them. */
export function lampGlow(look: WorldLook): THREE.Points {
  const g = new THREE.BufferGeometry().setFromPoints(lampsOf(look).map((l) => new THREE.Vector3(l.x, l.y, l.z - 0.05)));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { uLamp: LIGHT.uLamp, uFocal: GLOW },
    vertexShader: 'uniform float uFocal; varying float vFar; void main() { vec4 at = modelViewMatrix * vec4(position, 1.0); vFar = -at.z; gl_Position = projectionMatrix * at; gl_PointSize = min(2.6 * uFocal / max(vFar, 0.5), 900.0); }',
    fragmentShader: 'uniform vec3 uLamp; varying float vFar; void main() { float r = 2.0 * length(gl_PointCoord - 0.5); float a = pow(max(0.0, 1.0 - r), 3.0) * 0.5 * exp(-0.0009 * vFar * vFar); gl_FragColor = vec4(uLamp * a, 1.0); }' });
  const p = new THREE.Points(g, m);
  p.name = 'lamps:glow'; p.renderOrder = 8;
  return p;
}
/** The size in pixels of 1 m at 1 m from the camera. */
export const GLOW = { value: 1000 };

/** Every frame: the eight lamps nearest to the camera of those ahead of it, whose light the floor shows; each comes and goes softly. */
const ahead = new THREE.Vector3(), lampsIn = new WeakMap<WorldLook, ReturnType<typeof lampsOf>>();
export function nearLamps(look: WorldLook, camera: THREE.Camera) {
  if (!lampsIn.has(look)) lampsIn.set(look, lampsOf(look));
  const { x, y } = camera.position, w = camera.getWorldDirection(ahead).setZ(0).normalize();
  const list = lampsIn.get(look)!.map((l) => ({ l, off: Math.hypot(l.x - x, l.y - y) })).filter(({ l, off }) => (l.x - x) * w.x + (l.y - y) * w.y > 0.2 * off).sort((a, b) => a.off - b.off).slice(0, 9), last = list[8]?.off ?? 60;
  LIGHT.uNear.value.forEach((v, k) => { const n = list[k]; if (n) v.set(n.l.x, n.l.y, n.l.z, Math.min(1, (last - n.off) / 1.5)); else v.set(0, 0, 5, 0); });
}

/** This world's light from here on, or an even one for a world without, or while it is on its way. */
export function setLight(look: WorldLook, l: HallLight | null, mirror: Mirror | null) {
  for (const [k, u] of Object.entries(LIGHT)) { const d = defaults[k]; if (u.value instanceof THREE.Vector3) u.value.copy(d as THREE.Vector3); else if (u.value instanceof THREE.Vector4) u.value.copy(d as THREE.Vector4); else if (!Array.isArray(u.value)) u.value = d as never; }
  if (!mirror) return;
  const b = look.bounds, f = look.floor, h = mirror.hall.image;
  LIGHT.uHall.value = mirror.hall; LIGHT.uHallMin.value.set(b.minX, b.minY, 0); LIGHT.uHallScale.value.set(1 / (h.width * CELL), 1 / (h.height * CELL), 1 / (h.depth * CELL));
  if (!l) return;
  const { nx, ny, nz, step, low, min, most } = l.about.volume;
  LIGHT.uAirA.value = l.a; LIGHT.uAirB.value = l.b; LIGHT.uFloor.value = l.floor;
  LIGHT.uAirMin.value.set(min[0] - step / 2, min[1] - step / 2, low - step / 2);
  LIGHT.uAirScale.value.set(1 / (nx * step), 1 / (ny * step), 1 / (nz * step));
  LIGHT.uAirMost.value = most * GAIN; LIGHT.uFloorMost.value = l.about.floor.most * GAIN;
  LIGHT.uFloorAt.value.set(f.minX, f.minY, 1 / (f.maxX - f.minX), 1 / (f.maxY - f.minY));
}

/** For a fragment shader. `airLight(place, way)`: the light on a surface there that looks that way; `floorLight(place)`: on the floor. */
export const GLSL_LIGHT = `
precision highp sampler3D;
uniform sampler3D uAirA, uAirB; uniform vec3 uAirMin, uAirScale; uniform float uAirMost;
uniform sampler2D uFloor; uniform vec4 uFloorAt; uniform float uFloorMost; uniform vec3 uLamp, uDark;
vec3 atLeast(vec3 l, float least) { vec3 b = least * vec3(0.9, 1.0, 1.16); return sqrt(l * l + b * b); }
vec3 airLight(vec3 at, vec3 n) {
  vec3 u = (at + n * 0.24 - uAirMin) * uAirScale, a = texture(uAirA, u).rgb, b = texture(uAirB, u).rgb, s = mix(b, a, step(0.0, n));
  return uLamp * (dot(n * n, s * s) * uAirMost) + uDark * (0.8 + 0.2 * n.z);
}
vec3 floorLight(vec2 at) { float t = texture2D(uFloor, (at - uFloorAt.xy) * uFloorAt.zw).r; return atLeast(uLamp * (t * t * uFloorMost) + uDark, ${LEAST.floor.toFixed(2)}); }`;

/** The last scan, for the floor to show what is drawn over it (render/senses.ts): each beam's length and whether it met something; where the scanner is; the first beam's direction, beams per radian, how many, and how strongly they are drawn. */
export const SCAN = { uScan: { value: (() => { const t = new THREE.DataTexture(new Uint8Array(4 * 1024), 1024, 1); t.needsUpdate = true; return t; })() }, uScanFrom: { value: new THREE.Vector3() }, uScanTurn: { value: new THREE.Vector4(0, 1, 0, 0) } };
/** The longest a beam's byte holds (m). */
export const SCAN_FAR = 12;
/** The beams of the laser as the floor shows them: from below and soft; `shown` takes what `mirrored` takes. */
export const GLSL_SHOWN = (each: 4 | 1) => `
uniform sampler2D uScan; uniform vec3 uScanFrom; uniform vec4 uScanTurn;${GLSL_TURBO}
vec3 shown(vec3 p, vec3 r, float jitter) {
  if (uScanTurn.w <= 0.0) return vec3(0.0);
  float up = uScanFrom.z / max(r.z, 0.04); vec2 d = p.xy + r.xy * up - uScanFrom.xy; float l = length(d), at = mod(atan(d.y, d.x) - uScanTurn.x, 6.2831853) * uScanTurn.y;
  vec3 c = vec3(0.0);
  // the mean of the beams about this one: nine of them (three on a device without a graphics chip), over a width that grows with the way the light has come
  float wide = 1.0 + 1.6 * min(up, 2.0);
  for (int k = -${each}; k <= ${each}; k++) {
    float i = at + (float(k) + jitter - 0.5) * ${(4.5 / (each + 0.5)).toFixed(1)} * wide; if (i < 0.0 || i >= uScanTurn.z) continue;
    vec2 s = texelFetch(uScan, ivec2(int(i), 0), 0).rg; float far = s.r * ${SCAN_FAR.toFixed(1)}, soft = 0.2 + 0.12 * up;
    c += turbo(near(far)) * (s.g * (1.0 - smoothstep(far - soft, far + soft, l)));
  }
  c = max(vec3(0.0), mix(vec3(dot(c, vec3(0.3, 0.6, 0.1))), c, 1.5));
  return c * (uScanTurn.w * ${(1 / (2 * each + 1)).toFixed(3)} * smoothstep(0.0, 1.2, l));
}`;

/** What a polished floor shows at \`p\` along \`r\`, the line of sight thrown back: racks and loads, softer the further, and between them the lamps, drawn out towards the eye as on any floor that is not quite a mirror. */
export const GLSL_MIRROR = (steps: number, grow: number) => `
uniform sampler3D uHall; uniform vec3 uHallMin, uHallScale; uniform vec4 uNear[8];
vec3 mirrored(vec3 p, vec3 r, float jitter) {
  vec3 c = vec3(0.0); float left = 1.0, open = 1.0, t = ${(CELL * 0.4).toFixed(2)} + ${(CELL * 0.7).toFixed(3)} * jitter;
  for (int i = 0; i < ${steps}; i++) {
    float go = max(${(CELL * 0.8).toFixed(2)}, t * ${grow.toFixed(2)});
    vec4 s = textureLod(uHall, (p + r * t - uHallMin) * uHallScale, log2(max(1.0, go * ${(1.1 / CELL).toFixed(2)})));
    float a = 1.0 - pow(1.0 - min(s.a, 0.98), go * ${(1 / CELL).toFixed(2)});
    c += left * a * s.rgb / max(s.a, 0.01); left *= 1.0 - a; t += go;
    if (t < 9.0) open = left;
    if (left < 0.04) break;
  }
  // a floor that is not quite a mirror draws a lamp out towards the eye, the more the lower the eye is
  float lamp = 0.0; vec2 way = normalize(r.xy); float far = length(r.xy) + 1e-4;
  for (int k = 0; k < 8; k++) {
    vec2 d = uNear[k].xy - p.xy; float l = length(d), high = r.z - uNear[k].z / sqrt(l * l + uNear[k].z * uNear[k].z), aside = (way.x * d.y - way.y * d.x) / l;
    if (dot(way, d) < 0.0) continue;
    float wide = 0.034 + (0.12 + 0.7 * abs(d.y) / l) / l;
    lamp += uNear[k].w * exp(-high * high * 60.0 - aside * aside / (wide * wide)) * min(1.0, 9.0 / l);
  }
  return c * ${BRIGHT.toFixed(2)} + uLamp * (open * lamp * 1.1);
}`;

/** Where a corner is in the world, for any mesh: instanced, on bones, or neither. */
const AT_VERTEX = `
  vec4 hallAt = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  hallAt = instanceMatrix * hallAt;
  #endif
  vHall = (modelMatrix * hallAt).xyz;`;
type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];
/** Where the surface itself says how open it is to the light (tools/v10/bake_coco.mjs), the light is as much less. */
const OPEN = { vertex: '\n#ifdef USE_OPEN\nattribute float aOpen; varying float vOpen;\n#endif', set: '\n#ifdef USE_OPEN\n  vOpen = aOpen;\n#endif', fragment: '\n#ifdef USE_OPEN\nvarying float vOpen;\n#endif', light: '\n#ifdef USE_OPEN\n  irradiance *= vOpen; glint *= smoothstep(0.12, 0.55, vOpen);\n#endif' };
/** What a smooth surface shows: the light it is turned to, and the lamps themselves as small bright spots, which wander over it as it moves. */
const GLINT = `
  vec3 hallEye = normalize(cameraPosition - vHall), hallBack = reflect(-hallEye, hallN);
  vec3 glint = airLight(vHall, hallBack);
  for (int k = 0; k < 8; k++) { vec3 d = uNear[k].xyz - vHall; glint += uLamp * (uNear[k].w * pow(max(dot(hallBack, normalize(d)), 0.0), uCoat.z) * 34.0 / (8.0 + dot(d, d))); }${OPEN.light}
  // (the rougher it is, the less it shines when one looks along it: rubber hardly does)
  reflectedLight.directDiffuse += min(glint, vec3(6.0)) * (0.05 + min(1.0, uCoat.z / 26.0) * 0.95 * pow(1.0 - max(dot(hallN, hallEye), 0.0), 5.0)) * uCoat.y;`;
/** Light a Lambert material by the hall's light where it is. `coat`: how bright it is, how much of the hall it shows and how clearly; without one it is matt, and `least` is how much light it has at least. */
export function lightShader(sh: Shader, coat: THREE.Vector3 | null = null, least = LEAST.hall) {
  Object.assign(sh.uniforms, LIGHT, coat ? { uCoat: { value: coat } } : { uLeast: { value: least } });
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vHall;${coat ? OPEN.vertex : ''}`).replace('#include <project_vertex>', `#include <project_vertex>${AT_VERTEX}${coat ? OPEN.set : ''}`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vHall;${coat ? `uniform vec4 uNear[8]; uniform vec3 uCoat;${OPEN.fragment}` : ' uniform float uLeast;'}${GLSL_LIGHT}`)
    .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>\n  vec3 hallN = normalize((vec4(normal, 0.0) * viewMatrix).xyz);\n  irradiance += atLeast(airLight(vHall, hallN), ${coat ? LEAST.moves.toFixed(2) : 'uLeast * (1.0 - 0.75 * smoothstep(1.6, 4.0, vHall.z))'}) * PI${coat ? ' * uCoat.x' : ''};${coat ? GLINT : ''}`);
}
/** `more`: brighter or darker than what is painted on it; `shine`: how much of the hall it shows, `sharp`: how clearly. All that is not a part of the hall itself shares one program. */
export function byHallLight<M extends THREE.Material>(m: M, more = 1, shine = 0, sharp = 24): M {
  const coat = new THREE.Vector3(more, shine, sharp);
  m.onBeforeCompile = (sh) => lightShader(sh, coat);
  m.customProgramCacheKey = () => 'v10-coat';
  return m;
}
