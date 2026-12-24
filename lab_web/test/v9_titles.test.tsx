// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9: an experiment's title says what it measures, the stored ones keep theirs, and the footer says who made the site. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { SiteFooter } from '../src/design/SiteFooter';
import { against } from '../src/workbench/Leaderboard';
import { ownSpec, QUESTIONS } from '../src/workbench/questions';
import { defaultSpec, KEY_METRICS, MEASURED, META, planningPreset, type Family } from '../src/workbench/spec';
import { REPO } from './helpers';

/** What a title has to say, by the measure the results open on. */
const SAYS: Record<string, RegExp> = { expansions: /squares/i, time_s: /how long|time/i, final_err_xy_m: /how far off/i, time_to_complete_s: /how long|time/i, makespan_s: /until the last/i };

describe('V9: an experiment is called what it measures', () => {
  it.each(META.families)('%s: the preset and a fixed set', (family: Family) => {
    const first = KEY_METRICS[family][0];
    expect(SAYS[first], first).toBeTruthy();
    expect(defaultSpec(family).title).toMatch(SAYS[first]);
    expect(MEASURED[family]).toMatch(SAYS[first]);
  });
  it('never "faster" for squares checked, in a preset or in a reader’s own version of a question', () => {
    for (const s of [planningPreset('quick'), planningPreset('thorough'), ...QUESTIONS.map(ownSpec)]) expect(s.title).not.toMatch(/faster/);
    for (const q of QUESTIONS) expect(ownSpec(q)).toEqual({ ...q.spec, title: q.question });
  });
  it('the stored runs keep the title their hashes were made with', () => {
    for (const q of QUESTIONS) expect(q.spec.title).toBe(JSON.parse(readFileSync(join(REPO, `docs/v9/data/answers/${q.id}/spec.json`), 'utf-8')).title);
    expect(QUESTIONS[0].spec.title).toBe('Is A* always faster than Dijkstra?');
  });
});

describe('V9: the leaderboard says what a path is measured against', () => {
  it('the shortest path from square to square: Dijkstra with no extra cost near walls', () => {
    const rank = readFileSync(join(REPO, 'tools/r2/leaderboard.py'), 'utf-8');
    expect(rank).toMatch(/'name': 'dijkstra', 'id': 'grid_optimal',\s+'params': \{'cost_weight': 0\.0\}/);
    expect(rank).toMatch(/m\['path_length_m'\] \/ opt/);
  });
  it.each([[0.978, '2.2% shorter'], [1, 'the same'], [1.0004, 'the same'], [1.015, '1.5% longer'], [0.9731, '2.7% shorter']])('%f is "%s"', (ratio, says) => expect(against(ratio)).toBe(says));
});

it('V9: the footer names the maker, with a link to his page', () => {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
  expect(renderToStaticMarkup(<SiteFooter />)).toMatch(/<a href="https:\/\/gauthamcodes\.github\.io\/" rel="author"[^>]*>COCO Lab, by Gautham Anil<\/a>/);
  vi.unstubAllGlobals();
});
