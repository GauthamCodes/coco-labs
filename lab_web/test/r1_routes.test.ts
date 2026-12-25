// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** R1.7: the Workbench and Learn routes; every older link keeps its home. */
import { describe, expect, it } from 'vitest';
import { needsRunIds, route } from '../src/landing';
import { urlFieldError } from '../src/links/bounds.mjs';

describe('R1 routes', () => {
  it('opens the Workbench and the Learn page', () => {
    expect(route('?view=workbench', 'arena')).toEqual({ app: 'workbench' });
    expect(route('?view=workbench&tab=benchmarks', 'v1')).toEqual({ app: 'workbench' });
    expect(route('?view=learn', 'arena')).toEqual({ app: 'learn' });
    expect(needsRunIds('?view=workbench&v=1')).toBe(false);
  });

  it('keeps every older link where it was', () => {
    expect(route('?view=learn&mission=find-a-path&beat=2', 'v1')).toEqual({ redirect: '?view=learn&lesson=astar-vs-dijkstra' });
    expect(route('?view=learn&tour=', 'arena')).toEqual({ redirect: '?view=learn' });
    expect(route('?view=research', 'arena')).toEqual({ app: 'casefiles' });
    expect(route('?view=research&casefile=x', 'arena')).toEqual({ app: 'arena' });
    expect(route('?view=compare', 'arena')).toEqual({ app: 'compare' });
  });

  it('sends the old Concepts playgrounds to their chapters in Learn', () => {
    expect(route('?view=concepts&topic=motion', 'arena')).toEqual({ redirect: '?view=learn&lesson=two-wheels#watch' });
    expect(route('?view=urdf', 'arena')).toEqual({ app: 'urdf' });
  });

  it('bounds an experiment link like every other encoded field', () => {
    expect(urlFieldError(new URLSearchParams(`exp=${'a'.repeat(10)}`))).toBeNull();
    expect(urlFieldError(new URLSearchParams(`exp=${'a'.repeat(200000)}`))).toMatch(/exp exceeds/);
  });
});
