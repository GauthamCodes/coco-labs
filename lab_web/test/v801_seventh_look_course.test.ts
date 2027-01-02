// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1, the seventh look at the course's completion links: a link holds one answer per lesson. One lesson repeated 64
 * times used to read "64 of 64 answers are right" on the verify page, from one answer, and its rows shared a React key.
 * The first entry for a lesson is the one that is read; a repeat after it is left out. A link the page makes (one entry
 * per lesson) reads exactly as before.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { completionFragment, readCompletion, type CompletionEntry } from '../src/course/links';
import { LAB_WEB } from './helpers';

const entry = (lesson: string, choice: number, hints = 0): CompletionEntry => ({ lesson, exercise: `ex-${lesson}`, answer: { choice }, hints, solution: false });

describe('a completion link holds one answer per lesson', () => {
  it('reads one lesson repeated 64 times as one answer, the first', async () => {
    const entries = [entry('astar-vs-dijkstra', 1, 2), ...Array.from({ length: 63 }, () => entry('astar-vs-dijkstra', 0, 0))];
    const c = await readCompletion(await completionFragment({ title: 't', issued: 'x', entries }));
    expect(c.entries).toEqual([entry('astar-vs-dijkstra', 1, 2)]);
  });

  it('keeps every lesson after a run of repeats, up to 64 different ones', async () => {
    const ids = Array.from({ length: 70 }, (_, i) => `lesson-${i}`);
    const entries = [...Array.from({ length: 64 }, () => entry('lesson-0', 1)), ...ids.map((id) => entry(id, 2))];
    const c = await readCompletion(await completionFragment({ title: 't', issued: 'x', entries }));
    expect(c.entries.map((e) => e.lesson)).toEqual(ids.slice(0, 64));
    expect(c.entries[0].answer).toEqual({ choice: 1 });
    expect(new Set(c.entries.map((e) => e.lesson)).size).toBe(c.entries.length);
  });

  it('a lesson is the same lesson after the 64-character cut', async () => {
    const long = 'l'.repeat(80);
    const c = await readCompletion(await completionFragment({ title: 't', issued: 'x', entries: [entry(long, 1), entry(`${long}x`, 2)] }));
    expect(c.entries).toHaveLength(1);
    expect(c.entries[0].lesson).toBe('l'.repeat(64));
  });

  it('reads a link the page makes exactly as before', async () => {
    const entries = [entry('a', 1, 1), entry('b', 0, 3), { lesson: 'c', exercise: 'm1-heuristic', answer: { code: 'def heuristic(c, g):\n    return 0.0\n' }, hints: 0, solution: true }];
    const c = await readCompletion(await completionFragment({ title: 'Module 1', name: 'Ada', issued: '2026-12-29', entries }));
    expect(c).toEqual({ v: 1, kind: 'completion', title: 'Module 1', name: 'Ada', assignment: undefined, issued: '2026-12-29', entries });
  });

  it('still refuses a damaged entry before the repeats are counted', async () => {
    const frag = await completionFragment({ title: 't', issued: 'x', entries: [entry('a', 1), { lesson: 'a', exercise: 'e', answer: { evil: 1 } } as never] });
    await expect(readCompletion(frag)).rejects.toThrow(/damaged/);
  });
});

it('the verify table keys each row by its place, not by its lesson alone', () => {
  const src = readFileSync(join(LAB_WEB, 'src/lesson/About.tsx'), 'utf-8');
  const table = src.slice(src.indexOf('function Tested('), src.indexOf('function useBehind('));
  expect(table).toMatch(/rows\.map\(\(r, i\) => <tr key=\{`\$\{i\}:\$\{r\.lesson\}`\}/);
  expect(table).not.toMatch(/key=\{r\.lesson\}/);
});
