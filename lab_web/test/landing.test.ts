// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';

import { DEFAULT_LANDING } from '../site.config';
import { MISSION_FOR_VIEW, needsRunIds, route } from '../src/landing';
import { CHAPTERS, toldIn } from '../src/lesson/chapters';

// Lab 1's bundles, which the site serves converted (generated/v2/index.json, M1.9)
const RUNS = new Set(['astar_open', 'bfs_no_path', 'lab1c_astar', 'arena_0_10m']);
const ARENA_LINKS = ['?view=arena', '?view=arena&perf', '?view=arena&run=abc', '?view=arena&replay=lab1c_astar'];

describe('routing (M2.10: v1 lab views retired, every v1 URL keeps working)', () => {
  it('ships the Arena as the default landing page', () => {
    expect(DEFAULT_LANDING).toBe('arena');
    expect(__LANDING__).toBe(process.env.LANDING ?? 'arena');
  });

  it('opens the three apps by name', () => {
    for (const q of ARENA_LINKS) expect(route(q, 'arena'), q).toEqual({ app: 'arena' });
    expect(route('?view=learn&mission=find-a-path&beat=2', 'v1')).toEqual({ redirect: '?view=learn&lesson=astar-vs-dijkstra' });
    // V7: the bare Live tab opens Run real ROS 2; specific Live links keep the Live page
    expect(route('?view=live', 'arena')).toEqual({ redirect: '?view=ros2' });
    expect(route('?view=live&robot=external', 'arena')).toEqual({ app: 'live' });
    expect(route('?view=live&setup=docker', 'arena')).toEqual({ app: 'live' });
    expect(route('?view=live&live=ws://127.0.0.1:8080/ws', 'arena')).toEqual({ app: 'live' });
    // a hand-trimmed Arena link (no view=arena) is still the Arena's
    expect(route('?run=abc', 'arena')).toEqual({ app: 'arena' });
    expect(route('?replay=lab1c_astar', 'arena')).toEqual({ app: 'arena' });
  });

  it('opens the Case Files by name, and a Case File in the Arena (M3.3)', () => {
    for (const q of ['?view=casefiles', '?view=casefiles&case=lab5-move', '?view=casefiles&case=run15&file=lab5_mislocalised_dwb_1']) {
      expect(route(q, 'arena'), q).toEqual({ redirect: q.replace('view=casefiles', 'view=research') });
      expect(route(q, 'v1'), q).toEqual({ redirect: q.replace('view=casefiles', 'view=research') });
      expect(needsRunIds(q), q).toBe(false);
    }
    expect(route('?view=arena&casefile=lab4_b2_colours_s1_red', 'arena')).toEqual({ app: 'arena' });
  });

  it('sends each bare v1 lab link to the chapter that tells it now', () => {
    expect(MISSION_FOR_VIEW).toEqual({ plan: 'find-a-path', localise: 'where-it-is', map: 'build-a-map', search: 'where-to-look', move: 'avoid-things' });
    const chapters = { plan: 'astar-vs-dijkstra', localise: 'drift-and-kidnap', map: 'chicken-and-egg', search: 'which-bay-first', move: 'what-controllers-optimise' };
    for (const [view, chapter] of Object.entries(chapters)) {
      expect(route(`?view=${view}`, 'arena')).toEqual({ redirect: `?view=learn&lesson=${chapter}` });
      expect(route(`?view=${view}&perf`, 'arena')).toEqual({ redirect: `?view=learn&lesson=${chapter}` });
    }
  });

  it('V9: every mission and every guided tour leads to a part of a chapter that exists', () => {
    const told = ['find-a-path', 'world-changes', 'where-it-is', 'build-a-map', 'avoid-things', 'where-to-look', 'why-did-it-fail', 'story-44mm', 'story-astar', 'story-dstar', 'story-hairpin', 'story-run15'];
    for (const id of told) {
      const [search, part] = toldIn(id).split('#'), chapter = CHAPTERS.find((c) => c.id === new URLSearchParams(search).get('lesson'));
      expect(chapter, id).toBeDefined();
      if (part) expect(chapter!.parts.map((p) => p.id), id).toContain(part);
      for (const q of [`?view=learn&mission=${id}`, `?view=compare&tour=${id}`, `?view=learn&tour=${id}`]) expect(route(q, 'arena'), q).toEqual({ redirect: toldIn(id) });
    }
    for (const id of ['', 'nonsense', 'constructor']) expect(route(`?view=compare&tour=${id}`, 'arena')).toEqual({ redirect: '?view=learn' });
  });

  it('forwards a deep link into a v1 lab to the archive, query intact', () => {
    for (const q of ['?view=localise&loc=exhibits', '?view=map&scene=map_loop', '?view=move&move=replan', '?view=search&search=matrix',
      '?view=map&map=real', '?view=exhibit', '?view=nonsense&scene=x']) {
      expect(route(q, 'arena'), q).toEqual({ redirect: `v1/${q}` });
    }
  });

  it('opens home for a bare view neither this site nor v1 ever had (V3, re-audit R-P1-1)', () => {
    for (const q of ['?view=nonsense', '?view=nonexistent', '?view=toString', '?view=constructor', '?view=__proto__']) {
      expect(route(q, 'arena'), q).toEqual({ app: 'title' });
    }
    // v1-final's own view names still reach the archive (or their Learn mission)
    for (const q of ['?view=lab', '?view=exhibit']) expect(route(q, 'arena'), q).toEqual({ redirect: `v1/${q}` });
  });

  it('opens an unchanged Lab 1 bundle as its converted run', () => {
    for (const q of ['?bundle=astar_open', '?bundle=astar_open&v=1', '?v=1&bundle=astar_open&h=0123456789ab', '?view=plan&bundle=astar_open&v=1',
      '?view=exhibit&bundle=astar_open']) {
      expect(route(q, 'arena', RUNS), q).toEqual({ redirect: '?view=arena&replay=astar_open' });
    }
  });

  it('forwards a Lab 1 link it cannot open unchanged to the archive, query intact', () => {
    for (const q of ['?v=1&bundle=astar_open&s=1.2.8.0.0', '?v=1&bundle=astar_open&e=AQI', '?bundle=not_a_bundle', '?v=1',
      '?v=2&bundle=astar_open', '?bundle=astar_open&x=1', '?view=localise&bundle=astar_open', '?bundle=Astar_Open']) {
      expect(route(q, 'arena', RUNS), q).toEqual({ redirect: `v1/${q}` });
    }
    // the run index did not load: never guess
    expect(route('?bundle=astar_open', 'arena', null)).toEqual({ redirect: 'v1/?bundle=astar_open' });
  });

  it('asks for the run index only for a Lab 1 link', () => {
    expect(needsRunIds('?bundle=astar_open')).toBe(true);
    expect(needsRunIds('?v=1')).toBe(true);
    for (const q of ['', '?view=plan', '?view=arena&replay=x', '?view=learn', '?view=live']) expect(needsRunIds(q), q).toBe(false);
  });

  it('the bare URL follows the build switch: the Arena, or the v1 archive', () => {
    expect(route('', 'arena')).toEqual({ app: 'title' });
    expect(route('?perf', 'arena')).toEqual({ app: 'title' });
    expect(route('', 'v1')).toEqual({ redirect: 'v1/' });
  });
});

describe('three-mode routing', () => {
  it('opens Home, Compare, the recordings and About', () => {
    expect(route('', 'arena')).toEqual({ app: 'title' });
    expect(route('?view=compare', 'arena')).toEqual({ app: 'compare' });
    expect(route('?view=research', 'arena')).toEqual({ app: 'casefiles' });
    expect(route('?view=research&replay=lab1c_astar', 'arena')).toEqual({ app: 'arena' });
    expect(route('?view=about', 'arena')).toEqual({ app: 'about' });
  });
  it('keeps hand-trimmed model and challenge links out of title warm-up', () => {
    for (const query of ['?camera=follow', '?seed=3', '?world=v2', '?play=race-the-ghost&pl=arena']) expect(route(query, 'arena')).toEqual({ app: 'arena' });
    for (const query of ['?c=shortest-path&l=one', '?s=malformed', '?z=malformed']) expect(route(query, 'arena')).toEqual({ app: 'play' });
  });
});
