// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V3 (performance re-check): the GLTF loader and the meshopt decoder (assets are meshopt-compressed,
 * ADR 0006) load on first use, not with the title: ~21 kB gzip off the title-critical JavaScript.
 * Every caller already loads models asynchronously.
 */
import type { GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

let mods: Promise<[typeof import('three/addons/loaders/GLTFLoader.js'), typeof import('three/addons/libs/meshopt_decoder.module.js')]> | null = null;

/** A new GLTF loader with the meshopt decoder set (a fresh instance per call, as before). */
export async function newGltfLoader(): Promise<GLTFLoader> {
  mods ??= Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/libs/meshopt_decoder.module.js')]);
  const [g, m] = await mods;
  return new g.GLTFLoader().setMeshoptDecoder(m.MeshoptDecoder);
}

const files = new Map<string, Promise<ArrayBuffer>>();
/** One of the site's own models, a new copy for each view, from a file that is fetched once: Home shows COCO twice. */
export async function loadOnce(url: string): Promise<GLTF> {
  let file = files.get(url);
  if (!file) {
    file = fetch(url, { credentials: 'omit' }).then((r) => { if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`); return r.arrayBuffer(); });
    files.set(url, file);
    file.catch(() => files.delete(url));   // the next view asks again
  }
  const [loader, bytes] = await Promise.all([newGltfLoader(), file]);
  return loader.parseAsync(bytes, '');
}
