// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V10: a camera for a picture in which certain things must be seen, all of them. For the upright pictures of tools/v10/scene_pictures.mjs. */

/** The corners of a box, from its lowest to its highest corner (m). */
export const box = ([x0, y0, z0], [x1, y1, z1]) => [x0, x1].flatMap((x) => [y0, y1].flatMap((y) => [z0, z1].map((z) => [x, y, z])));

/**
 * The nearest camera that has all `points` in its picture. It stands in the direction `az` (degrees, 0: east of them), looks down by `down` degrees through a lens
 * of `fov` degrees from top to bottom, and they stay inside `x` (from the middle to a side: 1) and `y` (the lower edge -1, the upper one 1).
 */
export function fit(points, az, down, fov, { x: bx = 0.88, y: [y0, y1] = [-0.88, 0.28], shape = 0.6 } = {}) {
  const a = (az * Math.PI) / 180, e = (down * Math.PI) / 180, v = Math.tan((fov * Math.PI) / 360), h = v * shape, dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const F = [-Math.cos(a) * Math.cos(e), -Math.sin(a) * Math.cos(e), -Math.sin(e)], R = [-Math.sin(a), Math.cos(a), 0];
  const U = [R[1] * F[2] - R[2] * F[1], R[2] * F[0] - R[0] * F[2], R[0] * F[1] - R[1] * F[0]], P = points.map((p) => [dot(p, R), dot(p, U), dot(p, F)]);
  /** where a camera at this depth may stand so that it sees them all */
  const room = (depth) => {
    let [l, r, b, t] = [-Infinity, Infinity, -Infinity, Infinity];
    for (const [x, y, z] of P) { const d = z - depth; l = Math.max(l, x - bx * h * d); r = Math.min(r, x + bx * h * d); b = Math.max(b, y - y1 * v * d); t = Math.min(t, y - y0 * v * d); }
    return l <= r && b <= t ? [(l + r) / 2, (b + t) / 2] : null;
  };
  let hi = Math.min(...P.map((p) => p[2])) - 0.1, lo = hi - 400;
  for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (room(m)) lo = m; else hi = m; }
  const [cx, cy] = room(lo), from = [0, 1, 2].map((i) => cx * R[i] + cy * U[i] + lo * F[i]);
  return { from, to: from.map((c, i) => c + 4 * F[i]), fov };
}
