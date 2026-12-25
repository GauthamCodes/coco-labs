// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

// V9: the Depot's forklifts and people in the 'day' look. The model collides with a box (World Spec: half_length, half_width
// and height), so whatever is drawn stays inside that box at every moment of a step; nobody floats or sinks into the floor;
// and one that has stopped stands still.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { describe as group, expect, it, vi } from 'vitest';

import { describe, type ActorLook, type Spec } from '../src/game/world/describe';
import { dayFigure } from '../src/game/world/figures';
import { REPO } from './helpers';

const actors = describe(JSON.parse(readFileSync(join(REPO, 'worlds', 'coco_depot_v1.json'), 'utf-8')) as Spec).actors;

/** Every corner of what is drawn, in the actor's own frame, where its bones have it now. */
function corners(g: THREE.Group): THREE.Box3 & { count?: number } {
  g.updateMatrixWorld(true);
  const own = g.matrixWorld.clone().invert(), box = new THREE.Box3(), v = new THREE.Vector3();
  g.traverse((o) => {
    if (!(o instanceof THREE.SkinnedMesh)) return;
    o.skeleton.update();
    for (let k = 0; k < o.geometry.attributes.position.count; k++) box.expandByPoint(o.getVertexPosition(k, v).applyMatrix4(o.matrixWorld).applyMatrix4(own));
  });
  return box;
}
/** The figure after each of `n` stretches of `step` metres, a tenth of a second apart. */
function* moving(a: ActorLook, n: number, step: number) {
  const clock = vi.spyOn(performance, 'now');
  try {
    let t = 1000;
    clock.mockImplementation(() => t);
    const g = dayFigure(a);
    for (let k = 0; k <= n; k++) { t += 100; g.position.x += k ? step : 0; yield corners(g); }
  } finally { clock.mockRestore(); }
}

group("V9 the Depot's forklifts and people", () => {
  it('are all there', () => {
    expect(actors.filter((a) => a.actor === 'forklift').length).toBeGreaterThan(0);
    expect(actors.filter((a) => a.actor !== 'forklift').length).toBeGreaterThan(0);
  });
  for (const a of actors) {
    it(`${a.id} stays inside the box the model collides with, and on the floor`, () => {
      const faults: string[] = [];
      let k = 0, least = Infinity;
      for (const b of moving(a, 60, 0.05)) {
        const over = Math.max(b.max.x - a.length / 2, -a.length / 2 - b.min.x, b.max.y - a.width / 2, -a.width / 2 - b.min.y, b.max.z - a.height);
        if (over > 0.001) faults.push(`step ${k}: ${(over * 1000).toFixed(0)} mm outside its box`);
        if (b.min.z < -0.003 || b.min.z > 0.006) faults.push(`step ${k}: its lowest point is ${(b.min.z * 1000).toFixed(0)} mm from the floor`);
        least = Math.min(least, b.max.z);
        k++;
      }
      expect(faults.slice(0, 5)).toEqual([]);
      // and it fills that box: what a visitor steers round is what the model stops COCO at
      expect(least).toBeGreaterThan(a.height * 0.95);
    });
  }
  it('move their legs and wheels only when they move themselves', () => {
    for (const a of actors) {
      const clock = vi.spyOn(performance, 'now');
      let t = 1000;
      clock.mockImplementation(() => t);
      const g = dayFigure(a), at = () => { g.updateMatrixWorld(true); const out: number[] = []; g.traverse((o) => { if (o instanceof THREE.Bone) out.push(...o.quaternion.toArray(), ...o.position.toArray()); }); return out; };
      const step = (dx: number, n: number) => { for (let k = 0; k < n; k++) { t += 100; g.position.x += dx; at(); } return at(); };
      const rest = step(0, 3), walked = step(0.07, 9), stopped = step(0, 20), later = step(0, 20);
      const off = (p: number[], q: number[]) => Math.max(...p.map((v, i) => Math.abs(v - q[i])));
      expect(off(rest, walked), `${a.id} moves nothing on its way`).toBeGreaterThan(0.05);
      expect(off(stopped, later), `${a.id} goes on after it stopped`).toBeLessThan(1e-9);
      if (a.actor !== 'forklift') expect(off(rest, stopped), `${a.id} does not come to stand`).toBeLessThan(1e-6);
      clock.mockRestore();
    }
  });
});
