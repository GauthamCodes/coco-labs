// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1, 30 December: what a tester found who used the joined site's tools in a real browser: Set up an experiment, Compare, links, the tab's title.
 * What only a browser can show (Compare's list and its numbers) is held by tools/v801/rest_check.mjs.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { runsOf } from '../src/compare/experiment_mode';
import { pageOf, titleOf } from '../src/publicPages';
import { codeFragment, CODE_LINK_CUT, readCodeFragment } from '../src/studio/codelink';
import { Builder, readPairs } from '../src/workbench/Builder';
import { experimentLink, readExperimentLink } from '../src/workbench/links';
import { ExperimentPool } from '../src/workbench/pool';
import { defaultSpec, empty, heavy, misshapen, runCount, worldId, type ExperimentSpec, type Family } from '../src/workbench/spec';
import { numbers } from '../src/workbench/Typed';
import { paced, refusal } from '../src/workbench/useExperiment';

const REPO = new URL('../../', import.meta.url), read = (f: string) => readFileSync(new URL(f, REPO), 'utf-8');
const FAMILIES: Family[] = ['planning', 'control', 'localisation', 'fulltask', 'multirobot'];

describe('“The experiment as text”, and a link that carries one', () => {
  it('every experiment that is stored in this repository can be shown', () => {
    const files = execFileSync('git', ['ls-files', '*spec.json'], { cwd: REPO, encoding: 'utf-8' }).trim().split('\n').map((f) => [f, JSON.parse(read(f))] as const).filter(([, s]) => s?.schema === 'coco.experiment.v1');
    expect(files.length).toBeGreaterThan(15);
    expect(files.map(([f, s]) => [f, misshapen(s)]).filter(([, w]) => w)).toEqual([]);
    for (const f of FAMILIES) expect([f, misshapen(defaultSpec(f))]).toEqual([f, '']);
  });
  it('a slip is named, and what passes can be drawn: no page is lost', () => {
    const base = (): Record<string, unknown> => JSON.parse(JSON.stringify(defaultSpec('planning')));
    const { scenarios, ...rest } = base(); expect(misshapen({ ...rest, scenaros: scenarios })).toBe('The text needs "scenarios": which routes or rounds COCO drives.');
    expect(misshapen({ ...base(), family: 'planing' })).toMatch(/^"family" has to be one of planning, control/);
    const { algorithms: _none, ...without } = base(); expect(misshapen(without)).toMatch(/^"algorithms" has to be a list/);
    vi.stubGlobal('navigator', { hardwareConcurrency: 4 });
    let shown = 0, refused = 0;
    // each word of each experiment, one after the other, left out or replaced by something else
    const paths = (v: unknown, at: (string | number)[] = []): (string | number)[][] => (v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => [[...at, k], ...(at.length < 3 ? paths(x, [...at, k]) : [])]) : []);
    for (const f of FAMILIES) for (const p of paths(defaultSpec(f))) for (const put of [undefined, null, 'x', 7, [], {}, [null]]) {
      const spec = JSON.parse(JSON.stringify(defaultSpec(f))); let at = spec; for (const k of p.slice(0, -1)) at = at[k];
      if (put === undefined) delete at[p.at(-1)!]; else at[p.at(-1)!] = put;
      if (misshapen(spec)) { refused++; continue; }
      shown++;
      const s = spec as ExperimentSpec;
      expect(() => { runCount(s); worldId(s); empty(s); heavy(s, false); renderToStaticMarkup(<Builder spec={s} onSpec={() => {}} onRun={() => {}} start={null} run={null} />); }, JSON.stringify([f, p, put])).not.toThrow();
    }
    vi.unstubAllGlobals();
    expect([shown > 100, refused > 100]).toEqual([true, true]);
  });
  it('a link with such a slip is a broken one', () => {
    const link = (s: unknown) => { const u = new URL(experimentLink(s as ExperimentSpec, 'https://x/')); return () => readExperimentLink(u.search, u.hash); };
    expect(link(defaultSpec('control'))()?.spec.family).toBe('control');
    expect(link({ schema: 'coco.experiment.v1' })).toThrow();
  });
});

describe('what is typed and cannot be read is said, never left out', () => {
  it('a value of a sweep, a line of routes, a list', () => {
    expect(numbers('5, 1o, 20, ')).toEqual([5, NaN, 20]);
    const spec = defaultSpec('planning');
    expect(empty({ ...spec, sweep: { params: [{ name: 'inflation_radius', values: numbers('0.3, 0.5m') }] } } as ExperimentSpec)).toBe('One of the values of inflation_radius is not a number.');
    const own = (text: string) => ({ ...spec, scenarios: { kind: 'pairs', pairs: readPairs(text) } }) as ExperimentSpec;
    expect([empty(own('1.5, 1.5, 16, 8\n\n2, 2, 0, 5, 5\n')), runCount(own('1.5, 1.5, 16, 8\n\n2, 2, 0, 5, 5\n'))]).toEqual(['', 2 * spec.algorithms.length]);
    expect(empty(own('1.5, 1.5, 16, 8\n1,2,3\nabc'))).toBe('Route 2 needs four or five numbers, with commas between them.');
    expect(empty({ ...spec, algorithms: [{ name: 'astar', params: { list: [1, NaN] } }] } as ExperimentSpec)).toMatch(/needs a number, or nothing\.$/);
  });
  it('a refusal has the name that the form gives the field, and those are the planner’s own words', () => {
    const says = read('coco_lab/coco_lab/experiments.py') + read('coco_lab/coco_lab/rng.py');
    for (const words of ['n is 1 to', '{k} is a number of metres', 'limits.max_ticks is', 'seed must be an int in']) expect([words, says.includes(words)]).toEqual([words, true]);
    const trace = (l: string) => `Traceback (most recent call last):\n  File "x", line 1\n${l}`;
    expect(refusal(trace('coco_lab.experiments.SpecError: n is 1 to 1000'))).toBe('“How many” is 1 to 1000.');
    expect(refusal(trace('coco_lab.experiments.SpecError: min_separation_m is a number of metres, 0 to 1000'))).toBe('“At least this long” is a number of metres, 0 to 1000.');
    expect(refusal(trace('coco_lab.experiments.SpecError: limits.max_ticks is 10 to 12000'))).toBe('“Stop a run after” is 10 to 12000.');
    expect(refusal(trace('ValueError: seed must be an int in [0, 2**64), got -1'))).toBe('“Random seed” is a whole number from 0.');
    expect(refusal(trace('coco_lab.experiments.SpecError: no algorithm here has the parameter x'))).toBe('No algorithm here has the parameter x.');
  });
});

describe('while it runs', () => {
  afterEach(() => { vi.useRealTimers(); });
  it('“Stop here” ends a run whose workers are still starting', async () => {
    const quiet = { addEventListener() {}, postMessage() {}, terminate() {} } as unknown as Worker, pool = new ExperimentPool(2, () => quiet, '/');
    const h = pool.run('{}', 'w', [0, 1, 2]); await Promise.resolve(); h.cancel();
    const got = await Promise.race([h.done, new Promise((r) => { setTimeout(() => r('still waiting'), 500); })]); expect(got).toEqual([]);
    pool.close();
  });
  it('the table is never longer than a quarter of a second behind the count', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    let n = 0; const shown: number[] = [], view = paced(() => shown.push(n));
    const come = (after: number) => { vi.advanceTimersByTime(after); n++; view.call(); };
    come(0); come(20); come(20); expect(shown).toEqual([1]); vi.advanceTimersByTime(250); expect(shown).toEqual([1, 3]);   // then a slow run: 8 s of nothing
    come(8000); expect(shown).toEqual([1, 3, 4]); come(10); view.stop(); vi.advanceTimersByTime(1000); expect(shown).toEqual([1, 3, 4]);
  });
});

describe('links and titles', () => {
  it('a code link that took something along says so, and never opens other code in silence', async () => {
    const whole = `#${await codeFragment({ code: 'x = 1', file: 'a.py' })}`;
    expect((await readCodeFragment(whole))?.code).toBe('x = 1');
    for (const end of ['.', ')', '%20', '&utm_source=x']) await expect(readCodeFragment(whole + end)).rejects.toThrow(CODE_LINK_CUT);
    await expect(readCodeFragment('#code=')).rejects.toThrow(CODE_LINK_CUT);
    for (const other of ['', '#board-x', '#xexp=abc']) expect(await readCodeFragment(other)).toBeNull();
  });
  it('Compare knows how many runs an experiment has', () => {
    const plan = (points: number | null, methods: number, routes: number) => ({ spec: { family: 'planning', algorithms: Array(methods).fill({ name: 'astar' }) }, scenarios: Array(routes).fill({}), ...(points === null ? {} : { sweep_points: Array(points).fill({}) }) }) as Parameters<typeof runsOf>[0];
    expect([runsOf(plan(null, 2, 4)), runsOf(plan(0, 2, 4)), runsOf(plan(1, 2, 4)), runsOf(plan(3, 2, 4))]).toEqual([8, 8, 8, 24]);
  });
  it('a question keeps its title whatever else its link carries', () => {
    const title = (q: string) => { const p = pageOf(new URLSearchParams(q)); return p && titleOf(p); };
    const own = title('view=workbench&question=corner-time'); expect(own).toMatch(/around corners/);
    expect(title('view=workbench&question=corner-time&utm_source=x')).toBe(own);
    expect(title('view=fleet&utm_source=x')).toBe(title('view=fleet')); expect(title('view=workbench&question=none&x=1')).toBe(title('view=workbench'));
  });
});
