// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: a drive begins in a picture of its place, and the live world goes on from there in the same frame: which address begins where, that every place has its
 * pictures and what COCO's model holds there, and that the light of every hall one drives in is there, small enough. (tools/test_v10_places.py runs the model again.)
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ALSO, challenges } from '../src/game/challenges';
import { firstOf, HALLS, lightFiles, SPECS } from '../src/game/files';
import { placeOf, PLACES, shot, shotsOf, type Pictured, type Place } from '../src/game/places';
import { LAB_WEB } from './helpers';

const pub = (path: string) => join(LAB_WEB, 'public', path), names = Object.keys(PLACES) as Place[];
const placeAt = (href: string) => { const q = new URLSearchParams(href.slice(href.indexOf('?'))); return placeOf({ world: q.get('world') ?? 'depot', game: q.get('game')!, seed: Number(q.get('seed') ?? 1), activity: q.get('activity') }); };

describe('V10: the place where a drive begins', () => {
  it('every drive and challenge that the site leads to has one', () => {
    expect(placeAt('?view=play&game=free&world=depot')).toBe('aisle');
    expect(placeAt('?view=play&game=free&world=proving')).toBe('proving');
    expect(challenges('').map((c) => placeAt(c.href))).toEqual(['rod', 'forklifts', 'proving']);
    expect(ALSO('').filter((c) => !placeAt(c.href))).toEqual([]);
    // none for a world that somebody drew, and for a shift nobody has taken a picture of
    expect(placeOf({ world: 'depot', game: 'free', seed: 1, custom: {} })).toBeNull();
    expect(placeOf({ world: 'depot', game: 'fetch_rush', seed: 2 })).toBeNull();
  });
  it('and every place its picture, wide and upright, and what COCO’s laser measures there', () => {
    for (const name of names) {
      for (const shape of ['wide', 'tall']) for (const type of ['avif', 'webp']) expect(existsSync(pub(`scene/at-${name}-${shape}.${type}`)), `${name} ${shape} ${type}`).toBe(true);
      const first = JSON.parse(readFileSync(pub(firstOf(name)), 'utf-8'));
      expect(first.ranges, name).toHaveLength(first.lidar.samples);
      first.pose.forEach((v: number, k: number) => expect(Math.cos(v - PLACES[name][k]), name).toBeCloseTo(1, 6));
    }
  });
  it('on a screen wider than the picture the lens closes, so that the live world shows what the picture does', () => {
    for (const of of ['home', ...names.map((n) => `at-${n}` as const)] as Pictured[]) for (const [aspect, shape] of [[2.22, 'wide'], [1.6, 'wide'], [1.2, 'wide'], [0.75, 'tall'], [0.45, 'tall']] as const) {
      const s = shotsOf(of)[shape], tan = (fov: number) => Math.tan((fov * Math.PI) / 360), live = shot(of)(aspect);
      expect([live.from, live.to]).toEqual([s.from, s.to]);
      // as wide as the picture or as high as it, whichever it fills first (object-fit: cover)
      expect(tan(live.fov) * Math.max(1, aspect / s.shape)).toBeCloseTo(tan(s.fov), 9);
    }
  });
});

describe('V10: the light of a hall is worked out beforehand', () => {
  it('for every world of the site, in at most 500 KB each', () => {
    for (const file of Object.values(SPECS)) {
      const hall = HALLS[file.replace('.json', '')];
      expect(hall, file).toBeTruthy();
      expect(lightFiles(hall).reduce((n, f) => n + statSync(pub(f)).size, 0)).toBeLessThan(500 * 1024);
    }
  });
});
