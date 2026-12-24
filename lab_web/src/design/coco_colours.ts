// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: COCO's own colours, as its URDF writes them (tools/assets/coco_robo2.urdf, <material>).
 *
 * The shipped GLB holds the URDF's display (sRGB) numbers where glTF expects linear ones, so COCO was drawn
 * washed out: the arm's orange #E6731A came out as #F3B359. Until the file itself is converted again (V9.2,
 * tools/assets/convert_robot.py), a view that wants the true colours calls this once after loading.
 */
import { SRGBColorSpace, type Material, type Mesh, type MeshStandardMaterial, type Object3D, type Texture } from 'three';

export const COCO_COLOURS: Record<string, number> = {
  coco_orange: 0xe6731a, coco_dark_grey: 0x404040, coco_black: 0x0d0d0d, coco_light_grey: 0xb2b2b2,
};

export function trueColours(root: Object3D): void {
  const done = new Set<Material>();
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      const hex = COCO_COLOURS[m.name];
      if (hex === undefined || done.has(m)) continue;
      done.add(m);
      (m as MeshStandardMaterial).color.setHex(hex, SRGBColorSpace);
    }
  });
}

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
