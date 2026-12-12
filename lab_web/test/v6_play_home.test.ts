// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { challenges, forWorld } from '../src/game/challenges';
import { ACTIVITY_IDS, ACTIVITY_INFO } from '../src/game/activities';

const app = readFileSync('src/game/GameApp.tsx', 'utf-8');
const home = readFileSync('src/game/PlayHome.tsx', 'utf-8');

describe('V6.2 Play: one screen, nothing removed', () => {
  it('?view=play is the world picker; the full old menu stays at &menu=all', () => {
    expect(app).toMatch(/q\.get\('menu'\) === 'all' \? <ModeSelect \/> : <PlayHome \/>/);
    expect(home).toMatch(/view=play&menu=all/);
    expect(app).toMatch(/data-testid="v6-back-simple"/);
  });

  it('every game on the old menu is still one tap from the new screen (a challenge card or the full menu)', () => {
    const all = challenges('/b/');
    const hrefs = all.map((c) => c.href ?? '').join(' ');
    for (const game of ['fetch_rush', 'fetch_colour', 'rush_hour', 'fog_scout', 'lost_found']) expect(hrefs).toContain(`game=${game}`);
    expect(hrefs).toContain('race=nav2');
    // the old menu's own entries are all still rendered by ModeSelect
    for (const id of ['mode-fetch-rush', 'mode-fetch-colour', 'mode-free-drive', 'mode-live-ros2', 'mode-live-depot', 'mode-challenges', 'planner-pick']) expect(app).toContain(`"${id}"`);
  });

  it('each in-world activity has a concept, a goal and a plain explanation, and runs in every world', () => {
    for (const id of ACTIVITY_IDS) {
      const info = ACTIVITY_INFO[id];
      expect(info.concept.length).toBeGreaterThan(3);
      expect(info.learn.length).toBeGreaterThan(40);
      const c = challenges('/b/').find((x) => x.activity === id)!;
      expect(c.worlds).toEqual(['depot', 'proving', 'level']);
    }
  });

  it('the Proving Ground lists only what runs there; the Depot lists everything', () => {
    const all = challenges('/b/');
    expect(forWorld(all, 'proving').map((c) => c.id)).toEqual(['park', 'waypoints', 'map', 'safety']);
    expect(forWorld(all, 'depot')).toHaveLength(all.length);
  });

  it('labels: MODEL on every card, STACK only for the recorded Nav2 race; never "ROS 2" for the model', () => {
    for (const c of challenges('/b/')) {
      expect(c.evidence === 'MODEL' || (c.id === 'race' && c.evidence === 'MODEL + STACK')).toBe(true);
      expect(`${c.title} ${c.text}`).not.toMatch(/ROS 2/);
    }
    expect(home).toMatch(/MODEL · kinematic/);
  });

  it('&activity= is accepted only for Free Drive and only for a known activity', () => {
    expect(app).toMatch(/game === 'free' && ACTIVITY_IDS\.includes\(askedActivity as ActivityId\)/);
  });
});
