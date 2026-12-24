// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: which screens use the new design. Home, choosing a world, driving and one lesson came first (V9.1); then
 * Research with its tools, URDF Studio and Run real ROS 2. Every other page keeps its current look until V9.3, when
 * this file goes away.
 */
import type { AppId } from '../landing';
import { chapterOf } from '../lesson/chapters';
import type { Evidence } from './evidence';

export type V9Screen = 'home' | 'worlds' | 'drive' | 'learn' | 'research' | 'build' | 'ros2' | 'site';

export function v9Screen(app: AppId, q: URLSearchParams): V9Screen | null {
  if (app === 'title') return 'home';
  if (app === 'play') return ['free', 'fetch_rush', 'fetch_colour', 'rush_hour'].includes(q.get('game') ?? '') ? 'drive' : 'worlds';
  if (app === 'learn') return 'learn';
  if (app === 'workbench' || app === 'arena' || app === 'casefiles' || app === 'compare') return 'research';
  if (app === 'urdf') return 'build';
  if (app === 'ros2' || app === 'live') return 'ros2';
  if (['about', 'directory', 'help', 'privacy', 'licences'].includes(app)) return 'site';
  return null;
}

/** What the label in the header says about a page: what it runs, and, where two kinds are compared, both. */
export function evidenceOf(screen: V9Screen, q: URLSearchParams): Evidence | readonly Evidence[] | null {
  if (screen === 'site') return null;   // nothing runs there, and nothing is shown
  if (screen === 'ros2') return q.get('view') === 'live' ? null : 'STACK';   // two pictures of it; a page that connects says so once it is connected (evidence.ts)
  const shows = screen === 'learn' && !q.get('page') ? chapterOf(q.get('lesson'))?.shows : undefined;
  if (shows) return shows === 'both' ? ['MODEL', 'STACK'] : 'STACK';
  if (screen === 'research' && (['research', 'casefiles'].includes(q.get('view') ?? '') || q.has('casefile') || q.has('replay')) && !q.has('run')) return /^(?!lab(1c|5)_)./.test(q.get('replay') ?? '') ? 'MODEL' : 'STACK';   // a drive recorded from ROS 2, or a search of our own
  return screen === 'research' && ['gap', 'datasets'].includes(q.get('tab') ?? '') ? ['MODEL', 'STACK'] : 'MODEL';
}

/** Turn the design on or off for the page about to be drawn. */
export function setDesign(on: boolean) {
  if (on) document.documentElement.dataset.design = 'v9';
  else delete document.documentElement.dataset.design;
}
