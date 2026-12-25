// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9: the page of recorded drives. Each published recording has a place, a name and an outcome, and the tallies are the committed results'. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { route } from '../src/landing';
import { linesOf, runsOf, SEARCHES, testOf, TESTS, type CaseGroup } from '../src/research/recordings';
import { evidenceOf } from '../src/design/screens';
import { LAB_WEB, REPO } from './helpers';

const json = (...p: string[]) => JSON.parse(readFileSync(join(...p), 'utf-8'));
const groups = (json(LAB_WEB, 'public', 'generated', 'casefiles', 'cases.json') as { groups: CaseGroup[] }).groups, runs = runsOf(groups);
const tally = (test: string, row: string, of = '') => { const own = runs.filter((r) => r.test === test && r.row === row && r.id.includes(of)); return own.filter((r) => r.outcome === 'ok').length + '/' + own.filter((r) => ['ok', 'through', 'not'].includes(r.outcome)).length; };

describe('Recordings', () => {
  it('every published recording is on the page once, with a name of its own', () => {
    const published = groups.flatMap((g) => g.casefiles.map((c) => c.id));
    expect(runs.map((r) => r.id).sort()).toEqual([...published].sort());
    expect(new Set(runs.map((r) => r.name)).size).toBe(runs.length);
    for (const g of groups.filter((x) => x.casefiles.length)) expect(testOf(g.id), g.id).toBeDefined();
    for (const r of runs) expect((testOf(r.test)!.rows as readonly string[]).includes(r.row), r.id).toBe(true);
  });

  it('every sentence is finished: nothing undefined, no log words', () => {
    for (const r of runs) for (const s of [r.name, r.says]) expect(s, r.id).not.toMatch(/undefined|null|NaN|bay_|_/);
    for (const g of groups) for (const s of [...(g.explain ?? []), ...(g.unresolved ?? [])]) expect(s.resolved.length, s.text).toBeGreaterThan(0);
  });

  it('the controllers: 54 drives, as docs/RESULTS.md counts them', () => {
    const [room, crossing, oncoming, mislocalised] = TESTS[0].rows;
    expect(['dwb', 'mppi', 'rpp'].map((c) => [room, crossing, oncoming, mislocalised].map((row) => tally('lab5-move', row, `_${c}_`)))).toEqual([['0/5', '5/5', '0/5', '0/3'], ['5/5', '5/5', '0/5', '0/3'], ['5/5', '5/5', '0/5', '0/3']]);
    const own = runs.filter((r) => r.test === 'lab5-move');
    expect(own).toHaveLength(54);
    expect(linesOf('lab5-move', own.filter((r) => r.row === room)).map((l) => l.runs.length)).toEqual([5, 5, 5]);
    // ten drives arrived only because a person walked through COCO: they have a mark of their own, are not counted as a success, and say why.
    // They are those that the committed measurements call a contact, no more and no fewer
    const through = own.filter((r) => r.outcome === 'through'), measured = ['static_room', 'crossing', 'oncoming', 'mislocalised'].flatMap((s) => (json(REPO, 'docs', 'data', 'lab5', 'drive', s, 'manifest.json').runs as { id: string; outcome: string; metrics: { clearance?: { contact?: boolean } } }[])
      .filter((r) => r.metrics.clearance?.contact && r.outcome === 'succeeded').map((r) => `lab5_${s}_${r.id}`.toLowerCase()));
    expect(through.map((r) => r.id).sort()).toEqual(measured.sort());
    expect(through.map((r) => r.row)).toEqual(Array(10).fill(oncoming));
    expect(own.filter((r) => /walk through it/.test(r.says))).toEqual(through);
  });

  it('the fetches: 14 of 16 came home, and one try is kept but not counted', () => {
    const own = runs.filter((r) => r.test === 'lab4-search'), summary = json(REPO, 'docs', 'data', 'lab4', 'replay', 'p05_matrix', 'manifest.json').runs as { record: { outcome: string } }[];
    expect(own.filter((r) => r.outcome === 'ok')).toHaveLength(summary.filter((r) => r.record.outcome === 'COMPLETE').length);
    expect([own.filter((r) => r.outcome === 'ok').length, own.filter((r) => r.outcome === 'not').length, own.filter((r) => r.outcome === 'void').length]).toEqual([14, 2, 1]);
  });

  it('carried away: 0 of 10 as COCO is set up, 2 of 10 with random guesses', () => {
    expect(TESTS[2].rows.map((row) => tally('lab2-kidnap', row))).toEqual(['0/10', '2/10']);
    const counted = (json(REPO, 'docs', 'data', 'lab2', 'kidnap_ab.json').trials as { void: string | null; recovered: boolean | null }[]).filter((t) => !t.void);
    expect([counted.length, counted.filter((t) => t.recovered).length]).toEqual([20, 2]);
  });

  it('every search it offers is one of the converted runs', () => {
    const have = new Set((json(LAB_WEB, 'public', 'generated', 'v2', 'index.json').runs as { id: string }[]).map((r) => r.id));
    for (const s of SEARCHES) expect(have.has(s.id), s.id).toBe(true);
  });

  it('its addresses, old and new, and what each says it shows', () => {
    const at = (q: string) => route(q, 'arena');
    expect(at('?view=research')).toEqual({ app: 'casefiles' });
    expect(at('?view=research&case=lab5-move')).toEqual({ app: 'casefiles' });
    expect(at('?view=research&case=run15&file=lab5_mislocalised_dwb_1')).toEqual({ redirect: '?view=research&casefile=lab5_mislocalised_dwb_1' });
    expect(at('?view=research&casefile=lab5_mislocalised_dwb_1')).toEqual({ app: 'arena' });
    const label = (q: string) => evidenceOf('research', new URLSearchParams(q));
    expect(label('view=research')).toBe('STACK');
    expect(label('view=research&casefile=lab4_a1_fixed_red')).toBe('STACK');
    expect(label('view=arena&replay=lab1c_astar')).toBe('STACK');
    expect(label('view=arena&replay=astar_open')).toBe('MODEL');   // our own search
    expect(label('view=arena')).toBe('MODEL');
    expect(label('view=arena&run=abc')).toBe('MODEL');   // driven again by the model
  });
});
