// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** What kind of screen an address opens: where it stands in the header, and what the label there says about it. */
import type { AppId } from '../landing';
import { WRITE } from '../lesson/chapters';

export type Screen = 'home' | 'worlds' | 'drive' | 'learn' | 'research' | 'build' | 'ros2' | 'site';

export function screenOf(app: AppId, q: URLSearchParams): Screen {
  if (app === 'title') return 'home';
  if (app === 'play') return ['free', 'fetch_rush', 'fetch_colour', 'rush_hour'].includes(q.get('game') ?? '') ? 'drive' : 'worlds';
  if (app === 'learn') return 'learn';
  if (app === 'workbench' && q.get('tab') === 'editor') return 'worlds';   // drawing a world is reached from choosing one (Gautham, 2026-12-25)
  if (app === 'workbench' || app === 'arena' || app === 'casefiles' || app === 'compare') return 'research';
  if (app === 'urdf') return 'build';
  if (app === 'ros2' || app === 'live') return 'ros2';
  return 'site';   // about, all pages, help, privacy, licences
}

/** V10: the page begins with a picture that runs to the edges of the screen, and the header lies on it. */
export const overPicture = (screen: Screen, q: URLSearchParams) => screen === 'home' || (screen === 'worlds' && q.get('view') === 'play') || (screen === 'learn' && !q.get('page') && !Object.hasOwn(WRITE, q.get('lesson') ?? '')) || q.get('view') === 'ros2';
