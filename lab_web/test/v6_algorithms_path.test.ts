// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { compareHref, conceptHref, nextStep, PATH, stepOf, storyHref } from '../src/learn/algorithmsPath';
import { lessonPreset } from '../src/compare/presets';
import stories from '../tours/stories.json';
import pages from '../public_pages.json';
import { route } from '../src/landing';

const missions = JSON.parse(readFileSync('public/generated/missions.json', 'utf-8')).missions as { id: string; lens: string }[];

describe('V6.4 the Learners\' path reuses what exists, and says what it will show', () => {
  it('has the three core steps the prompt names: planner, controller, parameter', () => {
    expect(PATH.filter((s) => s.core).map((s) => s.id)).toEqual(['planner', 'controller', 'parameter']);
  });
  it.each(PATH.map((s) => [s.id, s] as const))('%s: its lesson, tour and concept exist, and Compare shows what the caption names', (_id, s) => {
    const lesson = missions.find((m) => m.id === s.lesson);
    expect(lesson, s.lesson).toBeDefined();
    // the two algorithms named on the path are the ones Compare's lesson preset actually runs
    expect(lessonPreset(lesson!.id, lesson!.lens).names).toEqual(s.compares);
    expect(stories.some((t) => t.id === s.story)).toBe(true);
    expect(pages.some((p) => p.view === 'concepts' && p.topic === s.concept)).toBe(true);
    expect(compareHref(s)).toBe(`?view=compare&tour=${s.lesson}&path=${s.id}`);
    expect(storyHref(s)).toContain(`tour=${s.story}`);
    expect(conceptHref(s)).toBe(`?view=concepts&topic=${s.concept}`);
    // captions explain; they make no measured claim (the tours carry those, with evidence)
    expect(s.why).not.toMatch(/\d+(\.\d+)?\s*(%|ms|s\b|m\b|mm|×|x faster)/);
  });
  it('steps chain, and the route exists', () => {
    expect(nextStep(stepOf('planner')!)?.id).toBe('controller');
    expect(stepOf('nope')).toBeNull();
    expect(route('?view=algorithms', 'arena')).toEqual({ app: 'algorithms' });
  });
});
