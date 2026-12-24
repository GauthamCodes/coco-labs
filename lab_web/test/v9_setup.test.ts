// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9: a link somebody shared from a playground opens the part that shows it now, with the settings that part still has. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { route } from '../src/landing';
import { file } from '../src/lesson/data';
import { setupOf } from '../src/lesson/setup';

const old = (topic: string, setup: unknown) => `?${new URLSearchParams({ view: 'concepts', topic, setup: JSON.stringify(setup) })}`;
/** Where the old link leads, and what the page there reads from it. */
const lands = (topic: string, setup: unknown) => { const to = route(old(topic, setup), 'arena'); if (!('redirect' in to)) throw new Error('no redirect'); const [search, part] = to.redirect.split('#'); return { search, part, lesson: new URLSearchParams(search).get('lesson') }; };

describe('“Share this setup” links from before Learn was one book', () => {
  it('wheels: radians per second become centimetres per second, the error percent', () => {
    const at = lands('motion', { left: 4, right: 2, drift: .04 });
    expect(at).toMatchObject({ lesson: 'two-wheels', part: 'watch' });
    expect(setupOf('motion', at.search)).toEqual({ left: 23, right: 12, noise: 4 });
  });
  it('laser', () => expect(setupOf('sensing', lands('sensing', { heading: -45, range: 3, noise: .1, dropout: .25 }).search)).toEqual({ heading: -45, range: 3, noise: 10, dropout: 25 }));
  it('grasping: a plastic bottle stays a plastic bottle', () => {
    const at = lands('grasping', { item: 'plastic_bottle', offset: 5, height: .1 });
    expect(at).toMatchObject({ lesson: 'grasping', part: 'watch' });
    expect(setupOf('grasping', at.search)).toEqual({ item: 'plastic_bottle', offset: 5, height: 10 });
  });
  it('controllers: each way to steer has its own part', () => {
    const set = { lookahead: 1.2, obstacle: true, kp: 5, ki: .5, kd: 1 };
    expect(lands('control', { mode: 'rpp', ...set }).part).toBe('aim');
    expect(lands('control', { mode: 'dwa', ...set }).part).toBe('dwa');
    expect(lands('control', { mode: 'pid', ...set }).part).toBe('pid');
    expect(setupOf('control', lands('control', { mode: 'pid', ...set }).search)).toEqual({ mode: 'pid', lookahead: 1.2, crate: true, kp: 5, ki: .5, kd: 1 });
  });
  it('forklifts and fleets', () => {
    expect(setupOf('dynamic', lands('dynamic', { scene: 'crossing', rule: 'stop', delay: 20 }).search)).toEqual({ left: 'forklift', place: 'crossing' });
    expect(setupOf('multirobot', lands('multirobot', { count: 4, swap: true, algorithm: 'prioritised' }).search)).toEqual({ robots: '4', right: 'prioritised' });
  });
  it('a broken link opens the part as it always opens', () => {
    for (const setup of ['', '{', 'null', '[]', '{"left":99,"right":0,"drift":0}', JSON.stringify({ item: 'cat', offset: 0, height: 0 })]) { const q = `?${new URLSearchParams({ setup })}`; expect(setupOf('motion', q)).toBeNull(); expect(setupOf('grasping', q)).toBeNull(); }
  });
});

describe('a file two pages read differently', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('is fetched once, and each gets its own part of it', async () => {
    const fetched = vi.fn(async () => new Response(JSON.stringify({ exercises: { a: 1 }, modules: [] })));
    vi.stubGlobal('fetch', fetched);
    expect(await file('course-test.json', (j) => j)).toEqual({ exercises: { a: 1 }, modules: [] });
    expect(await file('course-test.json', (j: { exercises: unknown }) => j.exercises)).toEqual({ a: 1 });
    expect(fetched).toHaveBeenCalledTimes(1);
  });
});
