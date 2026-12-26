// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: the one colour scale for everything COCO measures and computes: laser distances, searched squares, costs, guesses. It is Turbo
 * (Anton Mikhailov, Google, Apache-2.0; as polynomials by Ruofei Du), which many robotics tools use: every step looks different from the
 * next, and it gets neither lost on a dark floor nor on a bright box. Whoever draws with it shows a Scale beside it, with numbers.
 */
const R = [0.13572138, 4.6153926, -42.66032258, 132.13108234, -152.94239396, 59.28637943], G = [0.09140261, 2.19418839, 4.84296658, -14.18503333, 4.27729857, 2.82956604], B = [0.1066733, 12.64194608, -60.58204836, 110.36276771, -89.90310912, 27.34824973];
const poly = (k: number[], t: number) => Math.min(1, Math.max(0, k.reduceRight((s, c) => s * t + c, 0)));
/** The colour at `t` (0 violet, 1 dark red) as sRGB numbers from 0 to 1. */
export const turbo = (t: number): [number, number, number] => { const x = Math.min(1, Math.max(0, t)); return [poly(R, x), poly(G, x), poly(B, x)]; };
export const turboCss = (t: number) => `rgb(${turbo(t).map((v) => Math.round(255 * v)).join(' ')})`;

/**
 * How far a laser's hit is, on the scale: 1 m and less is red, 5 m and more blue. Equal steps of colour are equal ratios: between two racks most
 * walls are 1 to 2 m away, and a scale in equal metres would show nearly all of them in one orange.
 */
export const NEAR = 1, FAR = 5;
/** The ends of the scale that are used: its last violet and dark red are lost on a dark floor. */
export const RED = 0.92, BLUE = 0.12;
/** The colour of a value from 0 (blue) to 1 (red), for a drawing. */
export const heat = (v: number) => turboCss(BLUE + (RED - BLUE) * Math.min(1, Math.max(0, v)));
/** The same as numbers from 0 to 255. */
export const heatRgb = (v: number) => turbo(BLUE + (RED - BLUE) * Math.min(1, Math.max(0, v))).map((c) => Math.round(255 * c)) as unknown as readonly [number, number, number];
/** 0 at NEAR, 1 at FAR. */
export const along = (metres: number) => Math.min(1, Math.max(0, Math.log(metres / NEAR) / Math.log(FAR / NEAR)));
export const near = (metres: number) => RED - (RED - BLUE) * along(metres);
/** The colour of a distance the laser measured, for a drawing. */
export const byDistance = (metres: number) => turboCss(near(metres));
/** The numbers a legend shows, from far to near, and where each stands on it (0 to 1). */
export const TICKS = [5, 3, 2, 1].map((m) => ({ m, at: 1 - along(m) }));

/** The scale as a bar, from far to near. */
export const SCALE_CSS = `linear-gradient(90deg, ${Array.from({ length: 11 }, (_, k) => turboCss(BLUE + ((RED - BLUE) * k) / 10)).join(', ')})`;

/** The scale as light, for three.js's own colours: 64 steps from blue (0) to red (1), three numbers each. */
export const HEAT = Float32Array.from({ length: 192 }, (_, i) => { const c = turbo(BLUE + (RED - BLUE) * (Math.floor(i / 3) / 63))[i % 3]; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
/** Put the colour of `v` (0 to 1) into a list of colours, at its `i`th place. */
export const putHeat = (into: { [k: number]: number }, i: number, v: number) => { const k = 3 * Math.round(63 * Math.min(1, Math.max(0, v))); into[3 * i] = HEAT[k]; into[3 * i + 1] = HEAT[k + 1]; into[3 * i + 2] = HEAT[k + 2]; };

const glsl = (k: number[]) => k.map((c) => c.toFixed(8)).reduceRight((s, c) => (s ? `(${s}) * x + ${c}` : c), '');
/** The same in a shader: \`turbo(t)\`, and \`near(metres)\`. */
export const GLSL_TURBO = `
vec3 turbo(float t) { float x = clamp(t, 0.0, 1.0); return clamp(vec3(${glsl(R)}, ${glsl(G)}, ${glsl(B)}), 0.0, 1.0); }
float near(float metres) { return ${RED.toFixed(2)} - ${(RED - BLUE).toFixed(2)} * clamp(log(metres / ${NEAR.toFixed(1)}) / ${Math.log(FAR / NEAR).toFixed(5)}, 0.0, 1.0); }`;
