// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: the picture of a place, there before its live world and in the same frame (game/stage.ts, SHOTS): of Home's first scene, or of where a drive
 * begins. The site's own renderer took it, with what COCO's model measured there (tools/v10/still.mjs, tools/v10/first_scene.py).
 */
const BASE = import.meta.env.BASE_URL;
export function Picture({ of, onLoad }: { of: 'home' | 'drive'; onLoad?(): void }) {
  const at = (shape: string, type: string) => `${BASE}scene/${of}-${shape}.${type}`;
  return <picture className="cl-scene">
    <source media="(orientation: portrait)" type="image/avif" srcSet={at('tall', 'avif')} /><source media="(orientation: portrait)" srcSet={at('tall', 'webp')} /><source type="image/avif" srcSet={at('wide', 'avif')} />
    <img src={at('wide', 'webp')} alt="" draggable={false} fetchPriority={of === 'home' ? 'high' : 'auto'} onLoad={onLoad} />
  </picture>;
}
