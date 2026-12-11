// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { previewPath, takeEarly } from '../src/course/early';

describe('V5.5 early lesson preview', () => {
  it('starts the prediction file only when CourseApp would show the preview', () => {
    expect(previewPath('?view=learn&intent=learn&lesson=astar-vs-dijkstra')).toBe('course/predict/astar-vs-dijkstra.json');
    expect(previewPath('?view=learn&lesson=astar-vs-dijkstra&step=predict')).toBe('course/predict/astar-vs-dijkstra.json');
    expect(previewPath('?view=learn&lesson=astar-vs-dijkstra&step=observe')).toBeNull();
    expect(previewPath('?view=learn&lesson=astar-vs-dijkstra&page=progress')).toBeNull();
    expect(previewPath('?view=learn')).toBeNull();
    expect(previewPath('?view=learn&lesson=../course')).toBeNull();
  });
  it('hands over nothing for a file that was not started', () => {
    expect(takeEarly('course/predict/astar-vs-dijkstra.json')).toBeNull();
  });
});
