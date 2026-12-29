// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * What Drive says about the forklifts and people, and what it records as /plan (v8.0.1 fourth look, items 1 to 4, verified
 * against coco_lab.games.ActorAvoid and Actors on 2026-12-28). MODEL.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { HelpSheet } from '../src/drive/PauseSheet';
import { avoidWords, CONTACT_ACTOR_M, framePlan, HeldNotice, touchWords } from '../src/drive/notices';
import type { AvoidState } from '../src/game/session';

const av = (state: AvoidState['state'], actor = 'forklift_east_west', extra: Partial<AvoidState> = {}): AvoidState => ({ state, actor, replans: 0, replanned: -1, ...extra });

describe('when COCO stops waiting for a forklift or a person', () => {
  it('waiting -> go is COCO going on after its longest wait, and the actor that stops is the forklift, for COCO', () => {
    // ActorAvoid: after AVOID_WAIT_MAX_TICKS of waiting for a MOVING actor, "go on (the actors stop for COCO)"
    expect(avoidWords(av('go'), av('waiting'))).toBe('COCO goes on: the forklift will stop for it.');
    expect(avoidWords(av('go', 'walker_aisle_gap'), av('waiting', 'walker_aisle_gap'))).toBe('COCO goes on: the person will stop for it.');
    expect(avoidWords(av('go'), av('waiting'))).not.toMatch(/has stopped/);
  });
  it('a re-plan is said, and nothing else changes the words', () => {
    expect(avoidWords(av('replanned', 'walker_aisle_gap'), av('waiting', 'walker_aisle_gap'))).toBe('COCO found another way round the person.');
    expect(avoidWords(av('waiting'), av('waiting'))).toBeNull();
    expect(avoidWords(av('clear'), av('go'))).toBeNull();
    expect(avoidWords(undefined, av('go'))).toBeNull();
  });
});

describe('"stopped for COCO", once and not as the actor flickers', () => {
  it('is said when an actor first holds, not again while the same one flickers between held and not', () => {
    const n = new HeldNotice();
    expect(n.next(['forklift_a'], 0)).toBe('A forklift stopped for COCO.');
    expect(n.next([], 100)).toBeNull();
    expect(n.next(['forklift_a'], 200)).toBeNull();
    expect(n.next([], 300)).toBeNull();
    expect(n.next(['forklift_a'], 2000)).toBeNull();
  });
  it('another actor holding is news, and the same one after a long while is news again', () => {
    const n = new HeldNotice();
    n.next(['forklift_a'], 0);
    expect(n.next(['walker_b'], 500)).toBe('Somebody stopped for COCO.');
    n.next([], 600);
    expect(n.next(['walker_b'], 600 + 9000)).toBe('Somebody stopped for COCO.');
  });
});

describe('what COCO touched', () => {
  it('a forklift whose covering discs reach 0.25 m past its box is named, not "something"', () => {
    expect(CONTACT_ACTOR_M).toBeGreaterThanOrEqual(0.3);
    expect(touchWords(0.27, 'forklift_east_west')).toBe('COCO and a forklift touched.');
    expect(touchWords(0.1, 'walker_aisle_gap')).toBe('COCO and a person touched.');
    expect(touchWords(1.5, 'forklift_east_west')).toBe('COCO touched something.');
    expect(touchWords(undefined, null)).toBe('COCO touched something.');
  });
});

describe('/plan as recorded', () => {
  const found = { status: 'found', waypoints: [[1, 1], [2, 2]] as [number, number][] };
  it('a re-plan round an actor is the path now, so it is what /plan carries', () => {
    expect(framePlan(null, av('replanned', 'f', { waypoints: [[3, 3], [4, 4]] }))).toEqual([[3, 3], [4, 4]]);
    expect(framePlan(found, av('replanned', 'f', { waypoints: [[3, 3]] }))).toEqual([[3, 3]]);
  });
  it('a search that found nothing records no Path at all, not an empty one', () => {
    expect(framePlan({ status: 'no_path', waypoints: [] }, undefined)).toBeNull();
    expect(framePlan(found, undefined)).toEqual(found.waypoints);
    expect(framePlan(null, av('waiting'))).toBeNull();
  });
});

describe('How to drive, in a world without things to carry', () => {
  it('the Proving Ground has nothing to pick up, so the row is not there; the Depot keeps it', () => {
    vi.stubGlobal('document', { activeElement: null });
    const sheet = (objects: boolean) => renderToStaticMarkup(createElement(HelpSheet, { keys: true, objects, onBack: () => {}, onClose: () => {} }));
    expect(sheet(false)).not.toContain('Pick something up');
    expect(sheet(true)).toContain('Pick something up');
    vi.unstubAllGlobals();
  });
});
