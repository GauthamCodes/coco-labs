// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: a picture that runs to the edges of the screen, wide or upright as the screen is. The site's own renderer took it (tools/v10/scene_pictures.mjs): of Home's
 * first scene and of each place where a drive begins, in the same frame as the live world that takes its place (game/places.ts); of a recorded drive of COCO's real
 * software; and of COCO on the grid of its file. AVIF first: it keeps thin coloured lines, in half the bytes.
 */
import type { Pictured } from '../game/places';

const BASE = import.meta.env.BASE_URL;
export type Shown = Pictured | 'recorded' | 'file' | 'rods' | 'book' | 'ros2' | 'nowhere';
export function Picture({ of, alt = '', later = false }: { of: Shown; alt?: string; /** it is further down the page */ later?: boolean }) {
  const at = (shape: string, type: string) => `${BASE}scene/${of}-${shape}.${type}`;
  return <picture className="cl-scene">
    <source media="(orientation: portrait)" type="image/avif" srcSet={at('tall', 'avif')} /><source media="(orientation: portrait)" srcSet={at('tall', 'webp')} /><source type="image/avif" srcSet={at('wide', 'avif')} />
    <img src={at('wide', 'webp')} alt={alt} draggable={false} loading={later ? 'lazy' : undefined} fetchPriority={of === 'home' ? 'high' : 'auto'} />
  </picture>;
}
