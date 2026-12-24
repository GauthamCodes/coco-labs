// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EVIDENCE } from '../src/design/EvidenceLabel';
import { evidenceOf, v9Screen } from '../src/design/scope';
import { ChallengeSheet } from '../src/drive/Challenges';
import { Worlds } from '../src/drive/Worlds';
import { ACTIVITY_IDS, ACTIVITY_INFO } from '../src/game/activities';
import { challenges, forWorld } from '../src/game/challenges';

const app = readFileSync('src/game/GameApp.tsx', 'utf-8');
const none = () => undefined;
const sheet = (o: Partial<Parameters<typeof ChallengeSheet>[0]> = {}) => renderToStaticMarkup(createElement(ChallengeSheet, { world: 'depot', custom: false, current: null, onStart: none, onBack: none, onClose: none, ...o }));

describe('V6.2, V9: choosing a world and a challenge, nothing removed', () => {
  it('?view=play is the two worlds; your own world, the older games and real ROS 2 are one tap away', () => {
    expect(app).toMatch(/q\.get\('menu'\) === 'all' \? <ModeSelect \/> : <Worlds \/>/);
    expect(app).toMatch(/data-testid="v6-back-simple"/);
    const html = renderToStaticMarkup(createElement(Worlds));
    for (const to of ['?view=play&amp;game=free&amp;world=depot', '?view=play&amp;game=free&amp;world=proving', '?view=workbench&amp;tab=editor', '?view=play&amp;menu=all', '?view=ros2']) expect(html).toContain(`${to}"`);
  });

  it('every game on the older menu is also among the challenges, and that menu still has them all', () => {
    const html = sheet();
    for (const game of ['game=fetch_rush', 'game=fetch_colour', 'game=rush_hour', 'game=fog_scout', 'game=lost_found', 'race=nav2']) expect(html).toMatch(new RegExp(`href="[^"]*${game}`));
    for (const id of ACTIVITY_IDS) expect(html).toContain(`data-testid="v6-start-${id}"`);
    for (const id of ['mode-fetch-rush', 'mode-fetch-colour', 'mode-free-drive', 'mode-live-ros2', 'mode-live-depot', 'mode-challenges', 'planner-pick']) expect(app).toContain(`"${id}"`);
  });

  it('each in-world challenge has a concept, a goal and a plain explanation, and runs in every world', () => {
    for (const id of ACTIVITY_IDS) {
      const info = ACTIVITY_INFO[id];
      expect(info.concept.length).toBeGreaterThan(3);
      expect(info.learn.length).toBeGreaterThan(40);
      const c = challenges('/b/').find((x) => x.activity === id)!;
      expect(c.worlds).toEqual(['depot', 'proving', 'level']);
      for (const here of [{ world: 'depot' as const }, { world: 'proving' as const }, { custom: true }]) expect(sheet(here)).toContain(`data-testid="v6-start-${id}"`);
    }
  });

  it('the Proving Ground lists only what runs there; the Depot lists everything', () => {
    const all = challenges('/b/');
    expect(forWorld(all, 'proving').map((c) => c.id)).toEqual(['park', 'waypoints', 'map', 'safety']);
    expect(forWorld(all, 'depot')).toHaveLength(all.length);
  });

  it('a challenge is MODEL; only the race names ROS 2, and says that run is a recording', () => {
    for (const c of challenges('/b/')) {
      expect(c.evidence).toBe(c.id === 'race' ? 'MODEL + STACK' : 'MODEL');
      if (c.id === 'race') expect(c.text).toMatch(/recorded run of COCO’s ROS 2 software/);
      else expect(`${c.title} ${c.text}`).not.toMatch(/ROS 2|Gazebo|real robot/i);
    }
  });

  it('MODEL is said once on this page, by the header', () => {
    expect(v9Screen('play', new URLSearchParams('view=play'))).toBe('worlds');
    expect(readFileSync('src/main.tsx', 'utf-8')).toMatch(/<SiteHeader here=\{PLACE\[v9\]\} evidence=\{evidenceOf\(v9, /);
    expect(evidenceOf('worlds', new URLSearchParams('view=play'))).toBe('MODEL');
    expect(EVIDENCE.MODEL.name).toBe('Browser model');
    expect(EVIDENCE.MODEL.says).toMatch(/not ROS 2 and not Gazebo/);
    expect(renderToStaticMarkup(createElement(Worlds))).not.toMatch(/MODEL|STACK|LIVE/);
  });

  it('&activity= is accepted only for Drive and only for a known challenge', () => {
    expect(app).toMatch(/return ACTIVITY_IDS\.includes\(id\) \? id : null;/);
    expect(app).toMatch(/const drive = game === 'free';/);
    expect(app).toMatch(/useState\(\(\) => \(drive \? askedActivity\(\) : null\)\)/);
  });
});
