// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: which screens use the new design. Home, choosing a world, driving and one lesson came first (V9.1); then
 * Research with its tools, URDF Studio and Run real ROS 2. Every other page keeps its current look until V9.3, when
 * this file goes away.
 */
import type { AppId } from '../landing';
import { chapterOf } from '../lesson/chapters';
import type { Evidence } from '../ui/ModeNav';

export type V9Screen = 'home' | 'worlds' | 'drive' | 'learn' | 'research' | 'build' | 'ros2';

export function v9Screen(app: AppId, q: URLSearchParams): V9Screen | null {
  if (app === 'title') return 'home';
  if (app === 'play') {
    if (['c', 'l', 's', 'z', 'list', 'menu'].some((key) => q.has(key))) return null;   // an older challenge link keeps its game; the older games' menu, its look
    const game = q.get('game');
    return game === null ? 'worlds' : game === 'free' ? 'drive' : null;
  }
  if (app === 'learnhome') return 'learn';
  if (app === 'workbench') return 'research';
  if (app === 'urdf') return 'build';
  if (app === 'ros2') return 'ros2';
  return null;
}

/** What the label in the header says about a page: what it runs, and, where two kinds are compared, both. */
export function evidenceOf(screen: V9Screen, q: URLSearchParams): Evidence | readonly Evidence[] {
  if (screen === 'ros2') return 'STACK';   // two pictures of it; it goes live in Drive
  const shows = screen === 'learn' && !q.get('page') ? chapterOf(q.get('lesson'))?.shows : undefined;
  if (shows) return shows === 'both' ? ['MODEL', 'STACK'] : 'STACK';
  return screen === 'research' && ['gap', 'datasets'].includes(q.get('tab') ?? '') ? ['MODEL', 'STACK'] : 'MODEL';
}

/** Turn the design on or off for the page about to be drawn. */
export function setDesign(on: boolean) {
  if (on) document.documentElement.dataset.design = 'v9';
  else delete document.documentElement.dataset.design;
}
