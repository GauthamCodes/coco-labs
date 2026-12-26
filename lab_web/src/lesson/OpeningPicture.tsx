// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { OPENING } from './opening';
import type { ChapterId } from './chapters';

const BASE = import.meta.env.BASE_URL;
/** The picture of a chapter, in the size it is shown: on its card, or (`whole`) as wide as the screen where the chapter opens. There a screen held upright has one of its own. */
export function OpeningPicture({ id, later = false, whole = false }: { id: ChapterId; /** it is further down the page */ later?: boolean; whole?: boolean }) {
  const set = (type: string) => `${BASE}learn/${id}-s.${type} 960w, ${BASE}learn/${id}.${type} 1920w`, sizes = whole ? '100vw' : '(min-width: 760px) 58vw, 100vw';
  return <picture className="cl-scene">{whole && ['avif', 'webp'].map((type) => <source key={type} type={`image/${type}`} media="(orientation: portrait)" srcSet={`${BASE}learn/${id}-tall.${type}`} />)}
    <source type="image/avif" srcSet={set('avif')} sizes={sizes} />
    <img src={`${BASE}learn/${id}-s.webp`} srcSet={set('webp')} sizes={sizes} width="1920" height="1200" alt={OPENING[id].alt} draggable={false} loading={later ? 'lazy' : undefined} fetchPriority={whole ? 'high' : 'auto'} /></picture>;
}
