// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { EVIDENCE } from '../src/design/EvidenceLabel';
import { evidenceOf, screenOf } from '../src/design/screens';
import { roundKey } from '../src/drive/best';
import { ChallengeSheet } from '../src/drive/Challenges';
import { Worlds } from '../src/drive/Worlds';
import { ACTIVITY_IDS, ACTIVITY_INFO } from '../src/game/activities';
import { ALSO, challenges } from '../src/game/challenges';
import { PAGES } from '../src/pages/AllPages';

const none = () => undefined;
const sheet = (o: Partial<Parameters<typeof ChallengeSheet>[0]> = {}) => renderToStaticMarkup(createElement(ChallengeSheet, { world: 'depot', custom: false, live: false, planner: 'astar', current: null, onStart: none, onBack: none, onClose: none, ...o }));

/** where the links of a piece of a page go */
const to = (html: string) => [...html.matchAll(/<a [^>]*?href="([^"]+)"/g)].map((m) => m[1].replaceAll('&amp;', '&').replace(import.meta.env.BASE_URL, ''));
const opens = (href: string) => screenOf('play', new URLSearchParams(href.slice(href.indexOf('?'))));
const SIX = ['Fetch a coloured rod', 'Deliver', 'Dodge the forklifts', 'Where is COCO?', 'Park precisely', 'Race COCO’s planner'];

describe('V9: choosing a world and a challenge', () => {
  it('the Drive page is the two worlds, the six challenges, which start at once, and a world of your own', () => {
    const html = renderToStaticMarkup(createElement(Worlds)), links = to(html);
    expect(links).toEqual(['?view=play&game=free&world=depot', '?view=play&game=free&world=proving', ...challenges('').map((c) => c.href), '?view=workbench&tab=editor']);
    for (const href of links.slice(0, -1)) expect(opens(href), href).toBe('drive');   // a world with COCO in it, not one more page to choose on
    expect([...html.matchAll(/<li><a [^>]*>([^<]+)<\/a>/g)].map((m) => m[1])).toEqual(SIX);
  });

  it('behind Pause stand the same six, without variants, whichever world somebody is in', () => {
    expect(challenges('').map((c) => c.title)).toEqual(SIX);
    for (const o of [{ world: 'depot' as const }, { world: 'proving' as const }, { custom: true }]) {
      const html = sheet(o), rows = [...html.matchAll(/data-testid="v6-(start|open)-([\w-]+)"/g)];
      expect(rows.map((m) => m[2])).toEqual(['rod', 'deliver', 'forklifts', 'lost', 'park', 'race']);
      // what can begin where COCO stands does; the race has its rings on the Proving Ground
      expect(rows.filter((m) => m[1] === 'start').map((m) => m[2])).toEqual(o.world === 'proving' ? ['lost', 'park', 'race'] : ['lost', 'park']);
      for (const href of to(html)) expect(opens(href), href).toBe('drive');
    }
  });

  it('what has left the list keeps its address, and All pages names it', () => {
    const also = ALSO(import.meta.env.BASE_URL), all = PAGES.flatMap((g) => g.of).map((e) => e.href);
    for (const old of ['game=fetch_colour', 'game=fetch_rush&seed=1&mode=full', 'game=fetch_rush&seed=1&race=nav2', 'activity=race&level=into-the-room', 'activity=race&level=the-long-way', 'activity=waypoints', 'activity=map', 'activity=safety', 'activity=find']) {
      const it = also.filter((c) => c.href.endsWith(old));
      expect(it, old).toHaveLength(1);
      expect([opens(it[0].href), all.includes(it[0].href)], old).toEqual(['drive', true]);
    }
    expect(also).toHaveLength(9);
    for (const c of challenges(import.meta.env.BASE_URL)) expect(all, c.id).toContain(c.href);
  });

  it('each challenge that begins in place has a concept, a goal and a plain explanation', () => {
    for (const id of ACTIVITY_IDS) {
      const info = ACTIVITY_INFO[id];
      expect(info.concept.length).toBeGreaterThan(3);
      expect(info.learn.length).toBeGreaterThan(40);
      expect([...challenges(''), ...ALSO('')].filter((c) => c.href.includes(`activity=${id}`)).length, id).toBe(id === 'race' ? 3 : 1);
    }
    for (const c of challenges('').filter((x) => x.activity && x.activity !== 'race')) expect(c.worlds).toEqual(['depot', 'proving', 'level']);
  });

  it('the list shows the best of each, the rounds too, in the unit its result is told in, and marks only what is going on', () => {
    const kept: Record<string, object> = {
      [roundKey({ game: 'fetch_colour', seed: 1, mode: 'phone', planner: 'astar', colour: 'red' })]: { stars: 2, net: 1, time: 101.4 },
      [roundKey({ game: 'fetch_rush', seed: 1, mode: 'phone', planner: 'astar' })]: { stars: 1, net: 1, time: 90 },   // one of two: no time to beat
      'coco.play.best.v1.v6-activity.depot.lost': { off_m: 0.1 }, 'coco.play.best.v1.v6-activity.depot.park': { time_s: 31.1 }, 'coco.play.best.v1.v6-activity.proving.race.warm-up': { time_s: 9.2 },
    };
    vi.stubGlobal('window', { localStorage: { getItem: (k: string) => (k in kept ? JSON.stringify(kept[k]) : null), setItem: none, removeItem: none } });
    const html = sheet(), best = (id: string) => new RegExp(`v6-(?:start|open)-${id}"[^]*?</li>`).exec(html)![0].match(/<small>(.*?)<\/small>/)?.[1];
    expect(['rod', 'deliver', 'forklifts', 'lost', 'park', 'race'].map(best)).toEqual(['Best 101 s', undefined, undefined, 'Best 10 cm', 'Best 31.1 s', 'Best 9.2 s']);
    vi.unstubAllGlobals();
    expect(sheet({ current: 'park' }).match(/aria-current="true"/g)).toHaveLength(1);
    // one that is over is not "doing it now"
    expect(readFileSync('src/game/PlayGame.tsx', 'utf-8')).toContain('current={actView && !actView.done ? actView.id : null}');
  });

  it('while real ROS 2 is connected only what reads a robot’s own messages is offered', () => {
    const html = sheet({ live: true });
    expect([...html.matchAll(/v6-start-([\w-]+)/g)].map((m) => m[1])).toEqual(['park']);
    expect(html).not.toContain('v6-open-');
    expect(html).toContain('The others need the model.');
  });

  it('only the race against the recording names ROS 2, and says that it is recorded', () => {
    for (const c of challenges('')) expect(`${c.title} ${c.text}`, c.id).not.toMatch(/ROS 2|Gazebo|real robot/i);
    const real = ALSO('').filter((c) => /ROS 2|Gazebo|real robot/i.test(`${c.name} ${c.says}`));
    expect(real.map((c) => `${c.name}. ${c.says}`)).toEqual(['Race the recording. Deliver two things against COCO’s real ROS 2 software, recorded in Gazebo.']);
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
