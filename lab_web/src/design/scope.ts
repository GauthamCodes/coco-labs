// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9.1: which screens use the new design (Home, choosing a world, driving, one lesson). Every other page keeps its
 * current look until V9.2 and V9.3, when this file goes away.
 */
import type { AppId } from '../landing';

export type V9Screen = 'home' | 'worlds' | 'drive' | 'lesson';
export const V9_LESSON = 'astar-vs-dijkstra';

export function v9Screen(app: AppId, q: URLSearchParams): V9Screen | null {
  if (app === 'title') return 'home';
  if (app === 'play') {
    if (['c', 'l', 's', 'z', 'list', 'menu'].some((key) => q.has(key))) return null;   // an older challenge link keeps its game; the older games' menu, its look
    const game = q.get('game');
    return game === null ? 'worlds' : game === 'free' ? 'drive' : null;
  }
  if (app === 'learnhome' && q.get('lesson') === V9_LESSON) return 'lesson';
  return null;
}

/** Turn the design on or off for the page about to be drawn. */
export function setDesign(on: boolean) {
  if (on) document.documentElement.dataset.design = 'v9';
  else delete document.documentElement.dataset.design;
}
