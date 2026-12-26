// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: what COCO's model computed, drawn into the world for a picture (tools/v10/still.mjs loads this into the page that takes it). Everything comes from
 * tools/v10/moments.py; a value from 0 to 1 is a place on the site's one scale of colours (src/design/turbo.ts).
 *
 *   squares  { size, gap, z, opacity, of: [[x, y, value], …] }        lying on the floor
 *   lines    [{ at: [[x, y] or [x, y, z], …], values: [ … ] | null, colour, wide, z, opacity, arrow }]
 *   arrows   { long, of: [[x, y, heading, value], …] }                 one guess of where COCO is
 *   rings    [{ at: [x, y], r, wide, value | colour, z }]
 *   frames   [{ at: [x, y, z, heading], long }]                        red: ahead, green: left, blue: up
 *   robots   [[x, y, heading], …]                                      more of COCO
 *   boxes    [{ min: [x, y, z], max: [x, y, z], value | colour, opacity }]
 */
import * as THREE from 'three';
import { BLUE, RED, turbo } from '../../src/design/turbo.ts';

const Z = new THREE.Vector3(0, 0, 1);
/** 0 to 1 on the part of the scale that is used: its last violet and dark red are lost on a dark floor. */
const at = (v) => new THREE.Color().setRGB(...turbo(BLUE + (RED - BLUE) * Math.min(1, Math.max(0, v))), THREE.SRGBColorSpace);
const colour = (o, v = o.value) => (v === undefined || v === null ? new THREE.Color(o.colour ?? '#ffffff') : at(v));
const flat = (opacity = 1, more = {}) => new THREE.MeshBasicMaterial({ transparent: true, opacity, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide, ...more });

export function drawData(r, d) {
  const g = new THREE.Group(), add = (mesh, order) => { mesh.renderOrder = order; mesh.frustumCulled = false; g.add(mesh); return mesh; };
  if (d.squares) for (const s of [].concat(d.squares)) {
    const side = s.size * (1 - (s.gap ?? 0.1)), m = add(new THREE.InstancedMesh(new THREE.PlaneGeometry(side, side), flat(s.opacity ?? 0.85), s.of.length), 6), t = new THREE.Matrix4();
    s.of.forEach(([x, y, v, c], k) => { t.makeRotationZ(s.turn ?? 0).setPosition(x, y, s.z ?? 0.004); m.setMatrixAt(k, t); m.setColorAt(k, c ? new THREE.Color(c) : at(v)); });
  }
  for (const [i, l] of (d.lines ?? []).entries()) {
    const pos = [], col = [], P = l.at.map((p) => new THREE.Vector3(p[0], p[1], p[2] ?? l.z ?? 0.01)), side = new THREE.Vector3(), dir = new THREE.Vector3();
    const L = P.map((p, i) => { dir.copy(P[Math.min(P.length - 1, i + 1)]).sub(P[Math.max(0, i - 1)]); side.copy(dir).cross(Z).setLength(l.wide / 2); return [p.clone().add(side), p.clone().sub(side)]; });
    for (let i = 0; i + 1 < P.length; i++) { const a = colour(l, l.values?.[i]), b = colour(l, l.values?.[i + 1]);
      for (const [v, c] of [[L[i][0], a], [L[i][1], a], [L[i + 1][0], b], [L[i + 1][0], b], [L[i][1], a], [L[i + 1][1], b]]) { pos.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b); } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    add(new THREE.Mesh(geo, flat(l.opacity ?? 1, { vertexColors: true })), 8 + i / 1000);   // each over the one before
  }
  if (d.arrows) {
    // a flat spearhead with a ridge, one side of it lighter, so that it is read as lying on the floor whichever way it points
    const n = d.arrows.long, w = n * 0.24, h = n * 0.16, geo = new THREE.BufferGeometry(), v = [[n * 0.62, 0, 0.004], [-n * 0.38, w, 0.004], [-n * 0.3, 0, h], [-n * 0.38, -w, 0.004]], tris = [[0, 1, 2, 1], [0, 2, 3, 0.62], [1, 3, 2, 0.4]], pos = [], col = [];
    for (const [a, b, c, light] of tris) for (const k of [a, b, c]) { pos.push(...v[k]); col.push(light, light, light); }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const m = add(new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false, side: THREE.DoubleSide }), d.arrows.of.length), 7), t = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
    d.arrows.of.forEach(([x, y, th, value], k) => { m.setMatrixAt(k, t.compose(new THREE.Vector3(x, y, 0), q.setFromAxisAngle(Z, th), one)); m.setColorAt(k, at(value)); });
  }
  for (const o of d.rings ?? []) { const m = add(new THREE.Mesh(new THREE.RingGeometry(o.r - o.wide / 2, o.r + o.wide / 2, 96), flat(o.opacity ?? 1)), 7); m.material.color.copy(colour(o)); m.position.set(...o.at, o.z ?? 0.012); }
  for (const f of d.frames ?? []) {
    const node = new THREE.Group(); node.position.set(f.at[0], f.at[1], f.at[2]); node.rotation.z = f.at[3];
    [[0xff4b3e, [1, 0, 0]], [0x86e07a, [0, 1, 0]], [0x5aa5ff, [0, 0, 1]]].forEach(([c, a]) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(f.long * 0.018, f.long * 0.018, f.long, 14), new THREE.MeshBasicMaterial({ color: c, toneMapped: false, fog: false })), v = new THREE.Vector3(...a); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v); m.position.copy(v).multiplyScalar(f.long / 2); m.renderOrder = 9; node.add(m); });
    g.add(node);
  }
  for (const b of d.boxes ?? []) { const s = b.max.map((v, k) => v - b.min[k]), m = add(new THREE.Mesh(new THREE.BoxGeometry(...s), flat(b.opacity ?? 0.4)), 8); m.material.color.copy(colour(b)); m.position.set(...b.min.map((v, k) => v + s[k] / 2)); }
  for (const [x, y, th] of d.robots ?? []) { const c = r.robot.clone(true); c.position.set(x, y, 0); c.rotation.set(0, 0, th, 'ZYX'); g.add(c); }
  r.scene.add(g);
  return g;
}
