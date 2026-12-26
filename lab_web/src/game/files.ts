// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: what the world of a drive is made of, all asked for in the same moment and before anything of Python: under 0.9 MB, against 4.7 MB for the
 * model, which would keep a slow line busy for four seconds while the world waits behind it. The page asks for them before its own code for
 * drawing has arrived (main.tsx); that code finds them here. Nothing heavy is imported.
 */
import type { Place } from './places';
import { SPEC_FILES } from '../arena/protocol';

const BASE = import.meta.env.BASE_URL;
const asked = new Map<string, Promise<ArrayBuffer>>();
/**
 * A file of the site, once: whoever asks first fetches it, whoever asks next gets the same. (Without `credentials: 'omit'`: a browser opens a
 * connection of its own for that, which costs 0.7 s on the public site. There is nothing to leave out: the site has no cookies.)
 */
export function file(path: string): Promise<ArrayBuffer> {
  let p = asked.get(path);
  if (!p) {
    p = fetch(BASE + path).then((r) => { if (!r.ok) throw new Error(`${r.status} for ${path}`); return r.arrayBuffer(); });
    asked.set(path, p);
    p.catch(() => asked.delete(path));
  }
  return p;
}
export const json = <T>(path: string): Promise<T> => file(path).then((b) => JSON.parse(new TextDecoder().decode(b)) as T);

/** COCO's shape, and how open each point of it is to the light (tools/v10/bake_coco.mjs). */
export const COCO = 'assets3d/coco.glb', OPEN = 'light/coco.open.gz';
/** What COCO's model holds where a drive begins (places.ts). */
export const firstOf = (place: Place) => `scene/at-${place}.json`;
export const SPECS = { depot: SPEC_FILES.depot, proving: SPEC_FILES.v1, depot_colours: SPEC_FILES.depot_colours } as const;
/** The worlds whose light is worked out beforehand (tools/v10/bake_light.mjs), by the name of their World Spec. */
export const HALLS: Record<string, string> = { coco_depot_v1: 'depot', coco_depot_colours_v1: 'depot', coco_arena_v1: 'proving' };
export const lightFiles = (hall: string) => [`light/${hall}.json`, `light/${hall}.vol.gz`, `light/${hall}.webp`];

let drawn: boolean | null = null;
/** Whether this browser draws 3D without a graphics chip. Asked once, on a canvas of one point, while the page waits for its files anyway. */
export function withoutChip(): boolean {
  if (drawn !== null) return drawn;
  drawn = false;
  try {
    const gl = (typeof OffscreenCanvas === 'undefined' ? document.createElement('canvas') : new OffscreenCanvas(1, 1)).getContext('webgl2') as WebGL2RenderingContext | null, name = gl?.getExtension('WEBGL_debug_renderer_info');
    if (gl) drawn = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(String(gl.getParameter(name ? name.UNMASKED_RENDERER_WEBGL : gl.RENDERER)));
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { /* then as with one */ }
  return drawn;
}

/** Ask for all of a world's files now. What comes back: all of them have come, or failed (whoever needs one hears of that). */
export function askFor(world: keyof typeof SPECS, place: Place | null): Promise<unknown> {
  const hall = HALLS[SPECS[world].replace('.json', '')];
  // the small ones first: with them the hall can be built while the others are on their way. (Giving those a low priority would let the code that draws them pass, but
  // Chrome then holds them back even when nothing else is on the line, and even from its cache: 0.3 s later in all, measured 2026-12-26.)
  return Promise.allSettled([`generated/arena/${SPECS[world]}`, ...(place ? [firstOf(place)] : []), OPEN, COCO, ...(hall ? lightFiles(hall) : [])].map(file));
}
