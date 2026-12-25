// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EVIDENCE } from '../src/design/EvidenceLabel';
import { evidenceOf, screenOf } from '../src/design/screens';
import { ChallengeSheet } from '../src/drive/Challenges';
import { Worlds } from '../src/drive/Worlds';
import { ACTIVITY_IDS, ACTIVITY_INFO } from '../src/game/activities';
import { challenges } from '../src/game/challenges';

const none = () => undefined;
const sheet = (o: Partial<Parameters<typeof ChallengeSheet>[0]> = {}) => renderToStaticMarkup(createElement(ChallengeSheet, { world: 'depot', custom: false, live: false, current: null, onStart: none, onBack: none, onClose: none, ...o }));

describe('V6.2, V9: choosing a world and a challenge, nothing removed', () => {
  it('?view=play is the two worlds; your own world and real ROS 2 are one tap away, and it says where the challenges are', () => {
    const html = renderToStaticMarkup(createElement(Worlds));
    for (const to of ['?view=play&amp;game=free&amp;world=depot', '?view=play&amp;game=free&amp;world=proving', '?view=workbench&amp;tab=editor', '?view=ros2']) expect(html).toContain(`${to}"`);
    expect(html).toMatch(/challenges/i);
    expect(html).not.toContain('menu=all');
  });

  it('every game there was is a challenge in one of the two worlds, and both worlds lead to all of them', () => {
    for (const here of ['depot', 'proving'] as const) {
      const html = sheet({ world: here });
      for (const game of ['game=fetch_rush&amp;seed=1"', 'mode=full', 'game=fetch_colour&amp;colour=red', 'colour=green', 'colour=blue', 'colour=yellow', 'game=rush_hour', 'race=nav2']) expect(html, `${here} ${game}`).toContain(game);
      for (const id of ['park', 'waypoints', 'map', 'safety', 'find', 'lost']) expect(html, `${here} ${id}`).toContain(`data-testid="v6-start-${id}"`);
    }
    expect(sheet({ world: 'proving' })).toContain('data-testid="v6-start-race-warm-up"');
    expect(sheet({ world: 'depot' })).toMatch(/world=proving&amp;activity=race"/);
  });

  it('each challenge that begins in place has a concept, a goal and a plain explanation', () => {
    for (const id of ACTIVITY_IDS) {
      const info = ACTIVITY_INFO[id];
      expect(info.concept.length).toBeGreaterThan(3);
      expect(info.learn.length).toBeGreaterThan(40);
      expect(challenges('/b/').filter((x) => x.activity === id), id).toHaveLength(1);
    }
    for (const c of challenges('/b/').filter((x) => x.activity && x.activity !== 'race')) expect(c.worlds).toEqual(['depot', 'proving', 'level']);
    expect(sheet({ custom: true })).toContain('data-testid="v6-start-park"');
  });

  it('while real ROS 2 is connected only what reads a robot’s own messages is offered', () => {
    const html = sheet({ live: true });
    expect([...html.matchAll(/v6-start-([\w-]+)/g)].map((m) => m[1])).toEqual(['park', 'waypoints', 'map', 'safety', 'find']);
    expect(html).not.toContain('v6-open-');
    expect(html).toContain('The others need the model.');
  });

  it('only the race against the recording names ROS 2, and says that it is recorded', () => {
    for (const c of challenges('/b/')) {
      if (c.id === 'nav2') expect(`${c.title}. ${c.text}`).toMatch(/^Race the recording\. .*real ROS 2 software, recorded in Gazebo\.$/);
      else expect(`${c.title} ${c.text}`, c.id).not.toMatch(/ROS 2|Gazebo|real robot/i);
    }
  });

  it('MODEL is said once on this page, by the header', () => {
    expect(screenOf('play', new URLSearchParams('view=play'))).toBe('worlds');
    expect(readFileSync('src/main.tsx', 'utf-8')).toMatch(/<SiteHeader here=\{PLACE\[screen\]\} evidence=\{evidenceOf\(screen, /);
    expect(evidenceOf('worlds', new URLSearchParams('view=play'))).toBe('MODEL');
    expect(EVIDENCE.MODEL.name).toBe('Browser model');
    expect(EVIDENCE.MODEL.says).toMatch(/not ROS 2 and not Gazebo/);
    expect(renderToStaticMarkup(createElement(Worlds))).not.toMatch(/MODEL|STACK|LIVE/);
  });
});
