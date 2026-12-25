// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: what the world of a drive is made of, all asked for in the same moment and before anything of Python: under 0.9 MB, against 4.7 MB for the
 * model, which would keep a slow line busy for four seconds while the world waits behind it. The page asks for them before its own code for
 * drawing has arrived (main.tsx); that code finds them here. Nothing heavy is imported.
 */
import { SPEC_FILES } from '../arena/protocol';

const BASE = import.meta.env.BASE_URL;
const asked = new Map<string, Promise<ArrayBuffer>>();
/** A file of the site, once: whoever asks first fetches it, whoever asks next gets the same. */
export function file(path: string): Promise<ArrayBuffer> {
  let p = asked.get(path);
  if (!p) {
    p = fetch(BASE + path, { credentials: 'omit' }).then((r) => { if (!r.ok) throw new Error(`${r.status} for ${path}`); return r.arrayBuffer(); });
    asked.set(path, p);
    p.catch(() => asked.delete(path));
  }
  return p;
}
export const json = <T>(path: string): Promise<T> => file(path).then((b) => JSON.parse(new TextDecoder().decode(b)) as T);

export const COCO = 'assets3d/coco.glb', FIRST_SCENE = 'scene/first.json';
export const SPECS = { depot: SPEC_FILES.depot, proving: SPEC_FILES.v1, depot_colours: SPEC_FILES.depot_colours } as const;
/** The worlds whose light is worked out beforehand (tools/v10/bake_light.mjs), by the name of their World Spec. */
export const HALLS: Record<string, string> = { coco_depot_v1: 'depot' };
export const lightFiles = (hall: string) => [`light/${hall}.json`, `light/${hall}.vol.gz`, `light/${hall}.webp`];

/** Ask for all of a world's files now. What comes back: all of them have come, or failed (whoever needs one hears of that). */
export function askFor(world: keyof typeof SPECS, pictured: boolean): Promise<unknown> {
  const hall = HALLS[SPECS[world].replace('.json', '')];
  return Promise.allSettled([COCO, `generated/arena/${SPECS[world]}`, ...(pictured ? [FIRST_SCENE] : []), ...(hall ? lightFiles(hall) : [])].map(file));
}
