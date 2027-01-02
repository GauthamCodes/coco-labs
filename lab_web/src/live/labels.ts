// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * Every claim the Live tab makes about itself, in one place (rule 4, rule 5).
 * Each text is backed by a test or a measured result; the citation is beside
 * it, and `test/live.test.ts` pins the wording that must not drift.
 */

import type { Control, MissionSearch, Telemetry, Welcome } from './protocol';

/** Chrome, Edge and Firefox ask before a website reaches the reader's own computer. Safari's engine blocks ws://localhost from an https page as mixed content, and asks nothing (tried in WebKit 27.2, 2026-12-29). */
export const SAFARI = 'Safari never lets a website do that: for this, use Chrome, Edge or Firefox.';

export function isLocal(url: string): boolean {
  try {
    const h = new URL(url).hostname;
    return h === 'localhost' || h === '127.0.0.1' || h === '[::1]';
  } catch {
    return false;
  }
}

/**
 * The TOLD mission (`mission.launch.py search:=false`): it resolves the
 * colour's bay with resolve_lane() -- the episode's region map, or with none,
 * exactly lane_for_colour() -- and does not search. Until Phase 5 this was
 * the only autonomous mode, and the page always said so.
 */
export const LANE_TOLD =
  'This mission is told which bay the colour is in (search:=false; resolve_lane(), lane_for_colour()). It does not search.';

/** Phase 5: what a mission that reports mode=discover does. */
export const DISCOVERS =
  'COCO is told only the colour. It looks in the bays, the one that promises the least driving first, thinks again after every look, and finds the rod with its camera.';

/** Until the running mission says which it is, no claim either way. */
export const SEARCH_UNKNOWN = 'The mission has not said yet whether it searches or is told the bay.';

/**
 * The autonomous mode's honest label, from what the RUNNING mission
 * reports (`/mission/search`), never from a constant: a stack launched
 * search:=false, or one from before Phase 5, is labelled told.
 */
export function autonomousLabel(search: MissionSearch | null | undefined):
  { kind: 'discover' | 'told' | 'unknown'; text: string } {
  if (search?.online && search.mode === 'discover') return { kind: 'discover', text: DISCOVERS };
  if (search?.online && search.mode === 'told') return { kind: 'told', text: LANE_TOLD };
  return { kind: 'unknown', text: SEARCH_UNKNOWN };
}

/** One line of search progress, from the mission's own report; null when it is not searching. */
export function searchLine(search: MissionSearch | null | undefined): string | null {
  if (!search?.online || search.mode !== 'discover') return null;
  const bay = (id: string) => id.replace(/^bay_/, 'bay '), parts: string[] = [];
  if (search.discovered) parts.push(`It found it in ${bay(search.discovered)}.`);
  if (search.searched.length) parts.push(`Not in ${search.searched.map(bay).join(', ')}.`);
  if (search.current && !search.discovered) parts.push(`Now it looks in ${bay(search.current)}.`);
  if (search.seen.length) parts.push(`Its last look saw ${search.seen.join(', ')}.`);
  if (search.belief.length === search.regions.length && search.regions.length) {
    parts.push(`How likely it is in each: ${search.regions.map((r, i) => `${bay(r)} ${Math.round(search.belief[i] * 100)} %`).join(', ')}.`);
  }
  return parts.length ? parts.join(' ') : 'It has not begun to look.';
}

/** Shown when the server's colours, depth clip or limits are defaults. */
export function fallbackWarning(welcome: Welcome | null): string | null {
  const c = welcome?.config;
  if (!c || c.source !== 'fallback') return null;
  return `COCO’s own settings did not load there (${c.fallbacks.join(', ') || 'unknown'}). It runs with built-in ones instead, so limits and colours may be wrong.`;
}

/**
 * This tab's role. `open`: anyone connected may command (local stack).
 * `driver` / `spectator`: a code-access session, decided by the SERVER
 * (coco_web/control.py); the page only reads it.
 */
export type Role = 'open' | 'driver' | 'spectator';
export function role(t: Telemetry | null, you: string | undefined): Role {
  const c = t?.platform.control;
  if (!c || c.access !== 'code') return 'open';
  return c.driver_id && you && c.driver_id === you ? 'driver' : 'spectator';
}

/** What a refusal code means to the person who got it. */
export function refusalWords(code: string, message: string): string {
  switch (code) {
    case 'stopped': return 'COCO is stopped. Choose what to do, and it moves again.';
    case 'spectator': return 'You are watching. Only somebody with the code can tell COCO what to do.';
    case 'bad_code': return 'That is not the code.';
    case 'driver_present': return 'Somebody else is driving. You can take over when they let go.';
    case 'rate_limited': return 'That was too much at once. Try again in a moment.';
    case 'session_over': return 'This session has ended. COCO is stopped.';
    case 'session_full': return 'Too many people are watching. Try again later.';
    default: return message;
  }
}

/** Who holds the stick, from this tab's point of view. */
export function controlHolder(t: Telemetry | null, you: string | undefined): string {
  if (!t) return 'nobody yet';
  const c = t.platform.control;
  if (c && c.access === 'code') {
    if (c.over) return 'nobody: the session has ended';
    if (role(t, you) === 'driver') return 'you';
    return c.driver ? 'somebody else' : 'whoever enters the code';
  }
  const pilot = t.platform.pilot;
  const active = t.platform.arbiter?.active ?? null;
  if (pilot && you && pilot === you) return 'you';
  if (pilot) return 'another browser';
  if (active && active !== 'teleop') return 'COCO itself';
  return 'nobody';
}

/** The arbiter's forwarded source, in words. */
export function sourceWords(active: string | null | undefined, stopped = false): string {
  if (stopped) return 'nobody: COCO is stopped';
  switch (active) {
    case 'teleop': return 'a person';
    case 'nav': return 'Nav2';
    case 'rl': return 'the policy it learned for ramps';
    case 'approach': return 'its camera, on the last stretch';
    default: return 'nobody: they stand still';
  }
}

/** True while a person is overriding a running mission. */
export function overriding(t: Telemetry | null): boolean {
  return !!t && !!t.mission?.active && t.platform.arbiter?.active === 'teleop';
}

/** Why the Live map may not yet show a localised pose. */
export function localisationNote(t: Telemetry | null): string | null {
  if (!t || !t.robot.online) return null;
  return t.robot.localised ? null : 'COCO has not found its place on the map yet. What you see is only what its wheels say.';
}

/** When the session ends, in the unit a person would use; the server counts seconds. */
export function endsIn(seconds: number | null | undefined): string {
  if (seconds == null) return '';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 1) return ' The session ends in less than a minute.';
  return minutes >= 120 ? ` The session ends in ${Math.floor(minutes / 60)} hours.` : ` The session ends in ${minutes === 1 ? '1 minute' : `${minutes} minutes`}.`;
}

/**
 * The driver's idle line. While a mission or a Nav2 goal runs, AUTONOMY
 * holds the inactivity lease and the idle clock is suspended (coco_web
 * control.py; test_control.py::test_autonomy_is_not_driver_activity). Say
 * so, rather than show a countdown that does not move. The session cap is
 * never suspended.
 */
export function idleLine(ctl: Control | null | undefined): string {
  if (!ctl || ctl.access !== 'code') return '';
  if (ctl.lease === 'autonomy') return ' You keep that while COCO drives itself.';
  if (ctl.idle_left_s != null) return ` If you do nothing for ${Math.ceil(ctl.idle_left_s)} seconds, COCO stops and you only watch.`;
  return '';
}
