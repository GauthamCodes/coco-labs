// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V3 (performance re-check): the GLTF loader and the meshopt decoder (assets are meshopt-compressed,
 * ADR 0006) load on first use, not with the title: ~21 kB gzip off the title-critical JavaScript.
 * Every caller already loads models asynchronously.
 */
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

let mods: Promise<[typeof import('three/addons/loaders/GLTFLoader.js'), typeof import('three/addons/libs/meshopt_decoder.module.js')]> | null = null;

/** A new GLTF loader with the meshopt decoder set (a fresh instance per call, as before). */
export async function newGltfLoader(): Promise<GLTFLoader> {
  mods ??= Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/libs/meshopt_decoder.module.js')]);
  const [g, m] = await mods;
  return new g.GLTFLoader().setMeshoptDecoder(m.MeshoptDecoder);
}
