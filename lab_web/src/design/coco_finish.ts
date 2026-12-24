// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import type { Mesh, MeshStandardMaterial, Texture } from 'three';

/**
 * One finish per part, for a near view: matt rubber tyres, everything else satin. (Parts share a material in the file,
 * so each gets its own.) Black shows its shape only by what it reflects, so the tyres, the laser scanner and the
 * fingers get more of `room`, the light around COCO.
 */
export function cocoFinish(mesh: Mesh, room: Texture | null): MeshStandardMaterial {
  const mat = (mesh.material as MeshStandardMaterial).clone(), tyre = /^visual.*wheel/.test(mesh.name);
  mat.roughness = tyre ? 0.72 : 0.5;
  if (mat.name === 'coco_black') { mat.envMap = room; mat.envMapIntensity = tyre ? 1.5 : 2.2; }
  return mat;
}
