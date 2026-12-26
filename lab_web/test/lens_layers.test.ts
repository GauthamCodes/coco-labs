// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/** Lens layers keep a texture's own transparency (M2.4: the built map drew unknown as black). */

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { LensLayers } from '../src/arena/render/lensLayers';
import { PLAN } from '../src/arena/render/palette';
import { heatRgb } from '../src/design/turbo';

const mat = (s: THREE.Scene) => {
  const out: THREE.Material[] = [];
  s.traverse((o) => { const m = (o as THREE.Mesh).material; if (m) out.push(m as THREE.Material); });
  return out;
};
const pixels = (s: THREE.Scene) => {
  let data: Uint8Array | null = null;
  s.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined; if (m?.map) data = (m.map.image as { data: Uint8Array }).data; });
  return data!;
};

describe('LensLayers.mapTexture', () => {
  it('stays transparent at full opacity, so unknown cells are see-through', () => {
    const s = new THREE.Scene();
    const L = new LensLayers(s, PLAN);
    L.mapTexture('m', 2, 1, 0.1, [0, 0], [0, 2], true);
    expect(mat(s).every((m) => m.transparent)).toBe(true);
    L.setVisible('m', true);
    expect(mat(s).every((m) => m.transparent)).toBe(true);
    const px = pixels(s);
    expect(px[3]).toBe(0); // unknown: alpha 0
    expect(px[7]).toBeGreaterThan(0); // observed
  });

  it('veils unknown cells with the palette colour when asked', () => {
    const s = new THREE.Scene();
    const L = new LensLayers(s, PLAN);
    L.mapTexture('m', 2, 1, 0.1, [0, 0], [0, -2], true, 0.7);
    const px = pixels(s);
    const unk = PLAN.unknown.match(/\d+/g)!.map(Number);   // rgb(r, g, b)
    expect([px[0], px[1], px[2], px[3]]).toEqual([...unk, Math.round(0.7 * 255)]);
  });

  it('colours a square of the map by how sure COCO is of a wall: blue is surely free, red surely a wall', () => {
    const s = new THREE.Scene();
    new LensLayers(s, PLAN).mapTexture('m', 2, 1, 0.1, [0, 0], [-8, 8], true);
    const px = pixels(s);
    expect([...px.slice(0, 3)]).toEqual([...heatRgb(1 / (1 + Math.exp(8)))]);
    expect([...px.slice(4, 7)]).toEqual([...heatRgb(1 / (1 + Math.exp(-8)))]);
  });

  it('gives each guess the colour of its weight', () => {
    const s = new THREE.Scene();
    new LensLayers(s, PLAN).points('g', [0, 1], [0, 1], 'particles', 0.9, 0.03, undefined, [0, 1]);
    const mesh = s.children[0] as THREE.InstancedMesh, first = new THREE.Color(), last = new THREE.Color(); mesh.getColorAt(0, first); mesh.getColorAt(1, last);
    expect(first.b).toBeGreaterThan(first.r); expect(last.r).toBeGreaterThan(last.b);
    expect((mesh.material as THREE.MeshBasicMaterial).color.getHexString()).toBe('ffffff');
  });

  it('an opaque line layer is not made transparent', () => {
    const s = new THREE.Scene();
    const L = new LensLayers(s, PLAN);
    L.segments('l', [0, 0, 1, 1], 'path', 1);
    expect(mat(s).every((m) => !m.transparent)).toBe(true);
    L.segments('l', [0, 0, 1, 1], 'path', 0.25);
    expect(mat(s).every((m) => m.transparent)).toBe(true);
  });
});
