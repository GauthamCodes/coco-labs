// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: the older games as challenges inside the two worlds. No old address is lost, nothing is judged by more than the
 * model's own ticks and cards, and what is said at the end is what they say.
 */
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { screenOf } from '../src/design/screens';
import { driveAction } from '../src/drive/action';
import { keepRoundBest, readRoundBest, roundKey } from '../src/drive/best';
import { ChallengeNote, resultWords } from '../src/drive/Challenges';
import { roundNow, RoundOver, roundWords, type RoundEnd } from '../src/drive/Round';
import { cellCentre, ghostAt, pointTo, sees, setupActivity, startActivity, stepActivity, toCell, type ActivityState, type GridMap, type Lidar, type RaceLevel } from '../src/game/activities';
import { ALSO, challenges, RACES } from '../src/game/challenges';
import type { GameTick, GameZone } from '../src/game/session';
import { route } from '../src/landing';
import { numberOf } from '../src/lesson/chapters';

const LEVELS = JSON.parse(readFileSync('play/levels.json', 'utf-8')).challenges as Record<string, { levels: { id: string }[] }>;
const races = LEVELS['race-the-ghost'].levels as unknown as RaceLevel[];
const at = (search: string) => route(search, 'arena');
/** an empty floor, 6 m x 6 m */
const m0: GridMap = { width: 60, height: 60, resolution: 0.1, origin: [-3, -3] }, occ0 = new Uint8Array(3600);

describe('V9 no old game address is lost', () => {
  it('the two 2D games, the older menus and the two arena challenges open their challenge', () => {
    for (const [old, now] of [['?view=play&game=fog_scout', 'activity=find'], ['?view=play&game=lost_found', 'activity=lost'], ['?view=play&c=race-the-ghost', 'activity=race'], ['?view=play&c=map-the-arena&l=forty-metres', 'activity=map'],
      ['?view=arena&play=race-the-ghost&pl=the-long-way&lens=plan&camera=follow&seed=1', 'activity=race&level=the-long-way'], ['?view=arena&lens=map&level=explain&cfg=map.poses%3Dodometry&play=map-the-arena&pl=forty-metres', 'activity=map'], ['?c=race-the-ghost&l=warm-up', 'activity=race&level=warm-up']] as const)
      expect(at(old), old).toEqual({ redirect: `?view=play&game=free&world=proving&${now}` });
    for (const old of ['?view=play&menu=all', '?view=play&list=challenges']) expect(at(old), old).toEqual({ redirect: '?view=play' });
    expect(at('?view=arena&casefile=lab5_mislocalised_mppi_1&lens=localise&level=explain&play=case-file-detective&pl=told-wrong')).toEqual({ redirect: '?view=learn&lesson=read-a-recording&c=case-file-detective&l=told-wrong#cases' });
  });
  it('and what they lead to is a page, not another address', () => {
    const answer = '&s=abc', old = ['?view=play&game=fog_scout', '?view=play&game=lost_found', '?view=play&menu=all', '?view=play&list=1', ...Object.entries(LEVELS).flatMap(([c, { levels }]) => levels.flatMap(({ id }) => [`?view=play&c=${c}&l=${id}`, `?view=arena&play=${c}&pl=${id}`, `?c=${c}&l=${id}`]))];
    expect(old.length).toBeGreaterThan(40);
    for (const o of old.flatMap((x) => [x, x + answer])) {
      const first = at(o);
      expect(first, o).toHaveProperty('redirect');
      expect(at((first as { redirect: string }).redirect.split('#')[0]), o).toHaveProperty('app');
    }
  });
  it('an answer that somebody sent along goes with it', () => {
    expect(at('?view=play&c=race-the-ghost&l=into-the-room&z=abc')).toEqual({ redirect: '?view=play&game=free&world=proving&activity=race&level=into-the-room&c=race-the-ghost&l=into-the-room&z=abc' });
    expect(at('?view=play&c=map-the-arena&l=forty-metres&s=abc')).toEqual({ redirect: '?view=play&game=free&world=proving&activity=map&c=map-the-arena&l=forty-metres&s=abc' });
  });
  it('every round keeps its address and is on Drive’s screen; the rest of Inspect stays where it is', () => {
    for (const q of ['game=free&world=depot', 'game=fetch_rush&seed=3&mode=full', 'game=fetch_rush&seed=1&race=nav2', 'game=fetch_colour&colour=blue', 'game=fetch_colour', 'game=rush_hour']) {
      expect(at(`?view=play&${q}`), q).toEqual({ app: 'play' });
      expect(screenOf('play', new URLSearchParams(`view=play&${q}`)), q).toBe('drive');
    }
    expect(at('?view=arena&replay=x')).toEqual({ app: 'arena' });
  });
});

describe('V9 the challenges that hide something, and the race', () => {
  // 12 m x 8 m, with a wall across it that has a gap at the top
  const res = 0.1, w = 120, h = 80, m: GridMap = { width: w, height: h, resolution: res, origin: [-2, -1] }, occ = new Uint8Array(w * h);
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) if (!r || !c || r === h - 1 || c === w - 1 || (c >= 55 && c <= 57 && r > 18)) occ[r * w + c] = 1;
  const start: [number, number, number] = [-0.5, 1, 0], lidar: Lidar = { angle_min: -Math.PI, angle_max: Math.PI, samples: 360, range_max: 12, mount: [0, 0, 0] };
  /** What the laser reads here: along each beam to the first wall. */
  const scan = ([x, y, th]: readonly number[]) => Float32Array.from({ length: 360 }, (_, k) => { const a = th + lidar.angle_min + (k * 2 * Math.PI) / 359; for (let d = 0.05; d < 12; d += 0.05) { const [c, r] = toCell(m, x + d * Math.cos(a), y + d * Math.sin(a)); if (c < 0 || r < 0 || c >= w || r >= h || occ[r * w + c]) return d; } return 12; });
  const tick = (s: ActivityState, t: number, pose: [number, number, number], v = 0.3) => stepActivity(s, { t, pose, v, w: 0, blocked: false }, scan(pose), lidar, m);

  it('the marker stands where COCO can go but cannot see from its start, somewhere else each round, and always at the same place in the same one', () => {
    const places = [0, 1, 2, 3].map((k) => setupActivity('find', m, occ, start, k).marker!);
    for (const p of places) expect(sees(m, occ, start, p)).toBe(false);
    expect(new Set(places.map(String)).size).toBeGreaterThan(1);
    expect(setupActivity('find', m, occ, start, 1).marker).toEqual(places[1]);
    expect(sees(m, occ, start, [2, 1])).toBe(true);
    expect(cellCentre(m, ...toCell(m, 2, 1))[0]).toBeCloseTo(2.05, 6);
  });
  it('it shows up only when the laser has seen its place, and is found when COCO stands there', () => {
    const setup = setupActivity('find', m, occ, start, 0), [x, y] = setup.marker!;
    let s = tick(startActivity(setup, m), 0, start);
    expect([s.found, s.done]).toEqual([false, false]);
    expect(s.status).toMatch(/^Not seen yet\. COCO knows \d+ % of the floor\.$/);
    s = tick(s, 1, [x - 1, y, 0]);
    expect([s.found, s.done]).toEqual([true, false]);
    s = tick(s, 2, [x, y, 0]);
    expect(s.done).toBe(true);
    expect(resultWords(s)).toMatch(/^Found in 2 s and /);
  });
  it('COCO is carried off to a place with room round it, the time runs from when it is there, and pointing says how far off that was', () => {
    const setup = setupActivity('lost', m, occ, start, 0), from = setup.from!;
    let s = startActivity(setup, m);
    s = tick(s, 5, start);   // it has not been put there yet
    expect(s.last).toBeUndefined();
    s = tick(tick(s, 6, from), 9, from);
    s = pointTo(s, [from[0] + 0.6, from[1]]);
    expect([s.done, s.result]).toEqual([true, { off_m: 0.6, time_s: 3, driven_m: 0 }]);
    expect(resultWords(s)).toBe('You were 60 cm off, after 3 s.');
    expect(pointTo(s, [0, 0])).toBe(s);   // one answer
  });
  it('the races are the levels of old: the clock starts with the driver, and so does the planner’s COCO', () => {
    expect(RACES.map((r) => r.id)).toEqual(races.map((r) => r.id));
    const race = races[0], from: [number, number, number] = [...race.ghost_track[0]];
    let s = startActivity(setupActivity('race', m, occ, from, 0, race), m);
    const still = (x: ActivityState, t: number) => stepActivity(x, { t, pose: from, v: 0, w: 0, blocked: false }, null, null);
    s = still(still(s, 0), 4.9);   // (v8.0.1 C1: the clock counts the step that first moved COCO, from the tick before)
    expect([s.t0, s.status, ghostAt(s)]).toEqual([null, 'The clock starts when you move', race.ghost_track[0]]);
    s = stepActivity(s, { t: 5, pose: from, v: 0.2, w: 0, blocked: false }, null, null);   // the first step that moves: 0.1 s have gone by since it stood still (v8.0.1)
    s = stepActivity(s, { t: 7, pose: [from[0] + 0.5, from[1], 0], v: 0.4, w: 0, blocked: true }, null, null);
    expect(ghostAt(s)).toEqual(race.ghost_track[21]);
    s = stepActivity(s, { t: 5 + race.reference.ghost.time_s - 1, pose: [race.goal[0], race.goal[1], 0], v: 0.4, w: 0, blocked: false }, null, null);
    expect(s.done).toBe(true);
    expect(resultWords(s)).toBe('6.4 s. COCO’s planner needs 7.3, so you won by 0.9. COCO bumped into something once.');
    expect(setupActivity('race', m, occ, start).unavailable).toBeTruthy();
  });
});

describe('V9 the rounds', () => {
  const zones: GameZone[] = [{ id: 'a', role: 'drop', label: 'Dock 1', center: [0, 0], size: [2, 2] }, { id: 'b', role: 'drop', label: 'Dispatch', center: [9, 0], size: [2, 2] }];
  const objects = [{ id: 'can', label: 'Small can' }] as unknown as Parameters<typeof roundNow>[0]['objects'];
  const tick = (over: object, pose = [5, 5, 0]) => ({ pose, game: { assist: { phase: 'idle', carried: null }, fetch: { t: 30, seconds: 150, k: 0, orders: 2, deliveries: 1, contacts: 0, order: ['can', 'b'], over: false }, ...over } }) as unknown as GameTick;
  const ask = (t: GameTick, more: Partial<Parameters<typeof driveAction>[0]> = {}) => driveAction({ game: 'fetch_rush', tick: t, cands: [], zones, goal: null, sent: null, auto: false, latched: false, ...more });

  it('the line at the top says what to do now and how it stands', () => {
    expect(roundNow({ game: 'fetch_rush', tick: tick({}), objects, zones })).toEqual({ what: 'Fetch the small can', where: 'for the Dispatch dock.', status: '1\u00a0of\u00a02 delivered, 2:00 left', done: 0.5 });
    expect(roundNow({ game: 'fetch_rush', tick: tick({ assist: { phase: 'carry', carried: 'can' } }), objects, zones })).toMatchObject({ what: 'Take it to the Dispatch dock', where: '', done: 0.75 });
    expect(roundNow({ game: 'fetch_rush', tick: tick({ fetch: { t: 30, seconds: 150, k: 0, orders: 2, deliveries: 1, contacts: 0, order: ['can', 'a'], over: false } }), objects, zones }).where).toBe('for Dock 1.');
    expect(roundNow({ game: 'fetch_colour', colour: 'blue', tick: tick({}), objects, zones }).what).toBe('Fetch the blue rod');
    expect(roundNow({ game: 'rush_hour', tick: tick({ fetch: undefined, rush: { over: false, order: ['can', 'b'], contacts: 2, elapsed_s: 65 } }), objects, zones }).status).toBe('1:05, bumped into something 2 times');
  });
  it('V10: a round waits for its driver, and says so', () => {
    expect(roundNow({ game: 'fetch_rush', tick: tick({}), objects, zones, waits: true })).toEqual({ what: 'Fetch the small can', where: 'for the Dispatch dock.', status: 'Starts when you move.', done: 0 });
    expect(roundNow({ game: 'fetch_rush', tick: tick({}), objects, zones, waits: false }).status).toBe('1\u00a0of\u00a02 delivered, 2:00 left');
  });
  it('V10: what COCO fetches is called what it looks like', () => {
    const rods = [{ id: 'can', label: 'Large can', shape: 'cylinder', diameter: 0.032, height: 0.158, colour: 'yellow' }, { id: 'tin', label: 'Paint tin', shape: 'cylinder', diameter: 0.09, height: 0.158, colour: 'silver' }] as unknown as Parameters<typeof roundNow>[0]['objects'];
    const what = (id: string) => roundNow({ game: 'rush_hour', tick: tick({ fetch: undefined, rush: { over: false, order: [id, 'b'], contacts: 0, elapsed_s: 5 } }), objects: rods, zones }).what;
    expect([what('can'), what('tin')]).toEqual(['Fetch the yellow rod', 'Fetch the paint tin']);
  });
  it('V10: driving freely, a thing COCO cannot take leaves the button for the goal; in a round it says why not', () => {
    const cands = [{ object_id: 'x', item: 'x', reason: 'not_magnetic', rank: 0, seen_by: 'truth', dist: 0.4, approach_x: null, approach_y: null }];
    const free = tick({ fetch: undefined });
    expect(driveAction({ game: 'free', tick: free, cands, zones, goal: null, sent: null, auto: false, latched: false })).toEqual({ kind: 'set', label: 'Set goal', can: true });
    expect(driveAction({ game: 'free', tick: free, cands: [{ ...cands[0], reason: '' }], zones, goal: null, sent: null, auto: false, latched: false })).toMatchObject({ kind: 'grab', can: true, target: 'x' });
    expect(ask(tick({}), { auto: true, cands: [{ ...cands[0], object_id: 'can' }] })).toMatchObject({ kind: 'grab', can: false, why: 'Not magnetic' });
  });
  it('the button offers to let COCO drive to the next thing, and names the dock the order asks for', () => {
    expect(ask(tick({}))).toMatchObject({ kind: 'auto', can: true });
    expect(ask(tick({}), { auto: true })).toMatchObject({ kind: 'set' });
    expect(ask(tick({ assist: { phase: 'carry', carried: 'can' } }), { auto: true })).toMatchObject({ kind: 'set', why: 'Take it to Dispatch' });
    expect(ask(tick({ assist: { phase: 'carry', carried: 'can' } }, [9, 0, 0]))).toMatchObject({ kind: 'drop', can: true, target: 'b' });
    expect(ask(tick({ assist: { phase: 'carry', carried: 'can' } }, [0, 0, 0]))).toMatchObject({ kind: 'auto' });   // the wrong dock
    expect(ask(tick({}), { lost: true })).toMatchObject({ kind: 'point', can: true });
    expect(ask(tick({}), { latched: true }).can).toBe(false);
  });
  it('how it went: every number is the card’s, and the planner is not credited with more than it planned', () => {
    const end: RoundEnd = { stars: 3, card: { deliveries: 2, contacts: 0, time_used: 180.4, orders: [['a', 'b'], ['c', 'd']] }, reference: { deliveries: 2 }, driven_m: 41.6, route_m: 40.2, reference_s: 220, stack: null, best: false };
    expect(roundWords('fetch_rush', end)).toEqual({ first: 'All two delivered in 180 seconds.', rest: ['COCO did not bump into anything.', 'Without a pause COCO alone needs 220.'] });
    expect(roundWords('fetch_rush', { ...end, driven_m: 61 }).rest[1]).toBe('COCO drove 61 metres. Its planner’s route is 40.');
    expect(roundWords('fetch_rush', { ...end, card: { deliveries: 1, contacts: 2, time_used: 330 } }).first).toBe('The time is up. One of two delivered.');
    expect(roundWords('fetch_colour', { ...end, card: { deliveries: 0, contacts: 1 }, reference: { deliveries: 1 } })).toMatchObject({ first: 'The time is up. Nothing was delivered.', rest: ['COCO bumped into something once.', 'Without a pause COCO alone needs 220 seconds.'] });
    expect(roundWords('rush_hour', { ...end, card: { delivered: true, contacts: 0, time: 61.2 }, reference: { time: 55 } })).toEqual({ first: 'Delivered in 61 seconds.', rest: ['COCO did not bump into anything.', 'Without a pause COCO alone needs 55.'] });
    expect(roundWords('fetch_rush', { ...end, stack: { driving_s: 71.3, driven_m: 40 } }).rest.at(-1)).toBe('The recording from Gazebo drove the same route in 71 seconds. It picked nothing up.');
  });
  it('bests stay under their old keys, and only a better round replaces one', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('window', { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) } });
    const id = { game: 'fetch_rush', seed: 2, mode: 'phone', planner: 'astar' } as const;
    expect(keepRoundBest(id, { stars: 2, net: 2, time: 200 })).toBe(true);
    expect(keepRoundBest(id, { stars: 2, net: 2, time: 210 })).toBe(false);
    expect(keepRoundBest(id, { stars: 1, net: 1, time: 90 })).toBe(false);
    expect(keepRoundBest(id, { stars: 3, net: 2, time: 190 })).toBe(true);
    expect([readRoundBest(id), roundKey(id)]).toEqual([{ stars: 3, net: 2, time: 190 }, 'coco.play.best.v1.g1-fetch-rush.r5-phone.seed-2']);
    vi.unstubAllGlobals();
  });
  it('each ending names a chapter by its right number, and the race against the recording leads to the real thing', () => {
    const none = () => undefined, end: RoundEnd = { stars: 3, card: { deliveries: 1, contacts: 0, time_used: 60, delivered: true, time: 60 }, reference: null, driven_m: 10, route_m: 10, reference_s: 68, stack: null, best: false };
    const over = (game: 'fetch_rush' | 'fetch_colour' | 'rush_hour', e = end) => renderToStaticMarkup(createElement(RoundOver, { game, end: e, next: null, onAgain: none, onNext: none, onMore: none, onEnd: none }));
    const notes = [...(['fetch_rush', 'fetch_colour', 'rush_hour'] as const).map((g) => over(g)), ...(['find', 'lost', 'race'] as const).map((id) => {
      const a = { ...startActivity(setupActivity(id, m0, occ0, [0, 0, 0], 0, races[0]), m0), done: true, result: { time_s: 1, off_m: 1, ghost_time_s: 2, contacts: 0, driven_m: 1, floor_seen_pct: 9 } };
      return renderToStaticMarkup(createElement(ChallengeNote, { a, live: false, best: null, onAgain: none, onEnd: none, onMore: none }));
    })];
    for (const html of notes) {
      const [, chapter, n] = /lesson=([\w-]+)[^>]*>Chapter (\d+)/.exec(html)!;
      expect(numberOf(chapter), html).toBe(Number(n));
    }
    expect(over('fetch_rush', { ...end, stack: { driving_s: 70, driven_m: 40 } })).toMatch(/href="[^"]*\?view=ros2">You can run it yourself/);
  });
  it('every round the list offers has an address Drive knows', () => {
    for (const { href } of [...challenges('/'), ...ALSO('/')]) expect(screenOf('play', new URLSearchParams(href.slice(2))), href).toBe('drive');
    expect(challenges('/').find((c) => c.id === 'race')!.level).toBe(RACES[0].id);
  });
});
