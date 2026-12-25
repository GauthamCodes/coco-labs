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

/** How far a laser's hit is, on the scale: near is red, far is violet; from FAR metres on it stays violet. */
export const FAR = 6;
export const near = (metres: number) => 0.98 - 0.92 * Math.min(1, metres / FAR);

const glsl = (k: number[]) => k.map((c) => c.toFixed(8)).reduceRight((s, c) => (s ? `(${s}) * x + ${c}` : c), '');
/** The same in a shader: \`turbo(t)\`, and \`near(metres)\`. */
export const GLSL_TURBO = `
vec3 turbo(float t) { float x = clamp(t, 0.0, 1.0); return clamp(vec3(${glsl(R)}, ${glsl(G)}, ${glsl(B)}), 0.0, 1.0); }
float near(float metres) { return 0.98 - 0.92 * min(1.0, metres / ${FAR.toFixed(1)}); }`;
