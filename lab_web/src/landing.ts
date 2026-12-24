// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * Where a URL goes (M2.10: the v1 lab views are retired, every v1 URL keeps
 * working). Pure, so every URL form is tested (test/landing.test.ts).
 *
 * - `?view=arena` opens the Arena; `?view=learn` the Learn page (R1.7; with a mission, its
 *   tour in Compare as before); `?view=workbench` the Workbench (R1); `?view=live` opens the
 *   Live view, which stays in `main` until M5.
 * - A BARE v1 lab link (`?view=plan|localise|map|search|move`, nothing else
 *   but `perf`) goes to the Learn mission that carries that lab's claims.
 * - A Lab 1 bundle or share link (`?bundle=`, `?v=1`) naming a bundle
 *   unchanged -- no settings `s`, no map edits `e` -- opens its converted
 *   run in the Arena (`?view=arena&replay=<id>`; the trace is the bundle's,
 *   converted losslessly at M1.9).
 * - Everything else a v1 page understood -- a share link with settings or
 *   edits, a deep link into a lab (`loc=`, `scene=`, `map=`, `move=`,
 *   `search=`), `?view=exhibit`, an unknown bundle or view -- is forwarded
 *   to the frozen v1 build at `v1/` with its query intact
 *   (docs/v2/adr/0003-v1-archive.md).
 * - The bare URL opens the Arena, or the v1 archive when the build says
 *   `LANDING=v1` (site.config.ts).
 */

import { moved } from './lesson/chapters';

/** What the bare URL opens (the build-time switch). */
export type Landing = 'arena' | 'v1';
/** The code-split apps this build serves. */
export type AppId = 'arena' | 'learn' | 'live' | 'ros2' | 'urdf' | 'casefiles' | 'play' | 'title' | 'about' | 'compare' | 'workbench' | 'learnhome' | 'directory' | 'help' | 'privacy' | 'licences';
/** Open an app here, or go to a URL relative to the site root. */
export type Route = { app: AppId } | { redirect: string };

/** The Learn mission that carries each retired v1 lab's claims (docs/v2/M2_CLAIMS_COVERAGE.md). */
export const MISSION_FOR_VIEW: Readonly<Record<string, string>> = {
  plan: 'find-a-path', localise: 'where-it-is', map: 'build-a-map', search: 'where-to-look', move: 'avoid-things',
};
/** Parameters that never changed what a v1 page showed. */
const PASSIVE = new Set(['perf']);
/** What a Lab 1 link may carry and still name its bundle unchanged. */
const PLAIN_LAB1 = new Set(['bundle', 'v', 'h', 'view', 'perf']);

/** The view names v1-final's own code read (`view=lab` was its Plan state; anything else fell back to it). */
export const V1_VIEWS: ReadonlySet<string> = new Set(['plan', 'lab', 'localise', 'map', 'search', 'move', 'exhibit', 'live']);

/**
 * V9: the older games that are driven, as the challenge each of them is now. The two that were played in the arena
 * (`c=`, or the arena's own `play=` and `pl=`) keep the answer that somebody sent along (`s=`, `z=`).
 */
export function movedToDrive(q: URLSearchParams): string | null {
  const to = (activity: string, more: [string, string | null][] = []) => {
    const u = new URLSearchParams({ view: 'play', game: 'free', world: 'proving', activity });
    for (const [k, v] of more) if (v !== null) u.set(k, v);
    return `?${u}`;
  };
  const sent = (c: string, l: string | null): [string, string | null][] => (q.has('s') || q.has('z') ? [['c', c], ['l', l], ['s', q.get('s')], ['z', q.get('z')]] : []);
  if (q.get('view') === 'play') {
    if (q.get('game') === 'fog_scout') return to('find');
    if (q.get('game') === 'lost_found') return to('lost');
    if (q.has('menu') || q.has('list')) return '?view=play';
  }
  const arena = q.get('view') === 'arena', c = q.get(arena ? 'play' : 'c'), l = q.get(arena ? 'pl' : 'l');
  if (!arena && (q.get('view') !== 'play' || q.has('game'))) return null;   // with `game` it is there already, and `c` belongs to the answer that was sent along
  if (c === 'race-the-ghost') return to('race', [['level', l], ...sent(c, l)]);
  if (c === 'map-the-arena') return to('map', sent(c, l));
  return null;
}

/** The v1 archive with the query intact. */
export const toV1 = (search: string): Route => ({ redirect: `v1/${search}` });

/**
 * Route a query string. `runIds` is the converted runs this site serves
 * (generated/v2/index.json); it is only consulted for a Lab 1 link, and
 * null (not loaded) forwards such a link to v1 rather than guessing.
 */
export function route(search: string, landing: Landing, runIds: ReadonlySet<string> | null = null): Route {
  const q = new URLSearchParams(search);
  const view = q.get('view');
  if (view === null && q.has('c')) q.set('view', 'play');   // a hand-trimmed challenge link
  // V9: the playgrounds, the puzzles, the algorithms path and the course's modules are chapters of Learn now, and what is
  // driven is a challenge in one of Drive's two worlds
  const chapter = moved(q), challenge = chapter ? null : movedToDrive(q);
  if (chapter || challenge) return { redirect: (chapter ?? challenge)! };
  if (view === 'arena') return { app: 'arena' };
  if (view === 'learn') {
    // R1.7: the bare Learn door opens the Learn page; a mission (or tour) link keeps its tour
    if (!q.has('mission') && !q.has('tour')) return { app: 'learnhome' };
    q.set('view', 'compare');
    if (q.has('mission')) { q.set('tour', q.get('mission')!); q.delete('mission'); }
    else q.set('tour', '');
    return { redirect: '?' + q.toString() };
  }
  if (view === 'live') {
    // V7 (2026-12-15): the bare Live tab is no longer offered (its remote worked only while the owner's laptop served
    // it); it opens "Run real ROS 2". Links that ask for something specific keep the Live page: ?live=<socket>,
    // ?robot=external (your own robot), ?setup=docker (the Docker checklist).
    if (!q.has('live') && !q.has('robot') && !q.has('setup')) return { redirect: '?view=ros2' };
    return { app: 'live' };
  }
  if (view === 'status') return { redirect: '?view=ros2' };   // V9: it told whether a server of ours was free; there is none any more (V7)
  if (view === 'ros2') return { app: 'ros2' };
  if (view === 'urdf') return { app: 'urdf' };
  if (view === 'casefiles') { q.set('view', 'research'); return { redirect: '?' + q.toString() }; }
  if (view === 'research') return { app: q.has('run') || q.has('replay') || q.has('casefile') ? 'arena' : 'casefiles' };
  if (view === 'compare') return { app: 'compare' };
  if (view === 'workbench') return { app: 'workbench' };
  if (view === 'fleet') return { app: 'workbench' };   // V3: the Fleet is a Workbench tab
  if (view === 'privacy' || view === 'licences') return { app: view };
  if (view === 'help') return q.has('term') ? { redirect: `?${new URLSearchParams({ view: 'learn', page: 'glossary', term: q.get('term')! })}` } : { app: 'help' };   // the words are in Learn's list now
  if (view === 'directory') return { app: 'directory' };
  if (view === 'about') return { app: 'about' };
  if (view === 'play') return { app: 'play' }; // M3.5
  if (q.has('bundle') || q.has('v')) {
    const id = q.get('bundle') ?? '';
    const plain = [...q.keys()].every((k) => PLAIN_LAB1.has(k)) && (q.get('v') ?? '1') === '1'
      && (view === null || view === 'plan' || view === 'exhibit');
    return plain && runIds?.has(id) && /^[a-z0-9_]{1,64}$/.test(id)
      ? { redirect: `?view=arena&replay=${id}` } : toV1(search);
  }
  if (view !== null) {
    const extra = [...q.keys()].filter((k) => k !== 'view' && !PASSIVE.has(k));
    const mission = Object.hasOwn(MISSION_FOR_VIEW, view) ? MISSION_FOR_VIEW[view] : undefined;
    // V3 (re-audit R-P1-1): a bare view that neither this site nor v1 ever had opens the home page, not the
    // archive (v1-final read only these view names; ADR 0003's old links all keep their home)
    if (!V1_VIEWS.has(view) && extra.length === 0) return { app: 'title' };
    return mission && extra.length === 0 ? { redirect: `?view=learn&mission=${mission}` } : toV1(search);
  }
  // Arena-only parameters (its links always add view=arena; a hand-trimmed one still works)
  if (q.has('run') || q.has('replay')) return { app: 'arena' };
  if (['c', 'l', 's', 'z', 'challenge'].some(key => q.has(key))) return { app: 'play' };
  if (['play', 'pl', 'world', 'camera', 'seed', 'lens', 'level', 'goal', 'kidnap', 'cfg', 'attract', 'compare'].some(key => q.has(key))) return { app: 'arena' };
  // Explicit Arena links retain Free roam; the bare site's Arena front door is now the title.
  return landing === 'v1' ? toV1('') : { app: 'title' };
}

/** Whether routing `search` needs the converted-run index first. */
export const needsRunIds = (search: string): boolean => {
  const q = new URLSearchParams(search);
  return !['arena', 'learn', 'live', 'status', 'ros2', 'urdf', 'algorithms', 'casefiles', 'play', 'compare', 'research', 'about', 'workbench', 'fleet', 'concepts', 'help', 'privacy', 'licences'].includes(q.get('view') ?? '') && (q.has('bundle') || q.has('v'));
};
