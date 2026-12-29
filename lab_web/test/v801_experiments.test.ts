// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1, "Set up an experiment": what a checker without history found when it held the page against SciPy and NumPy (docs/v8.0.1/STUDENTS.md). The numbers were
 * right in 1,592 of 1,592 places; the form, the scales and the words around them were not.
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BoxPlot, cover, Heatmap, Scatter, SweepLine, ticks } from '../src/workbench/charts';
import { Builder, EXAMPLE } from '../src/workbench/Builder';
import { called } from '../src/workbench/Results';
import { firstValues, oneOf, withMethods } from '../src/workbench/sweep';
import { defaultSpec, empty, META, type ExperimentSpec } from '../src/workbench/spec';
import { refusal } from '../src/workbench/useExperiment';

const strings = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el).replace(/<!-- -->/g, '');

describe('a scale for two lengths that are the same but for the last digit', () => {
  // A* and Dijkstra add up the same path in another order (Depot, one route, seed 9): the loop never ended and the results were lost
  const A = 166.1290751905143, B = 166.12907519051427;
  it('has an end, and a few round numbers', () => {
    for (const [lo, hi] of [[B, A], [A, A], [0, 0], [-A, -B], [1e-300, 2e-300], [1e15, 1e15 + 0.25], [0, 5e-324]]) {
      const t = ticks(lo, hi), c = cover(lo, hi);
      expect([lo, hi, t.length > 0 && t.length < 20, c.length > 1 && c.length < 22]).toEqual([lo, hi, true, true]);
      expect([c[0] <= lo, c[c.length - 1] >= hi, new Set(c).size]).toEqual([true, true, c.length]);
    }
  });
  it('and the ordinary ones are what they were', () => {
    expect(ticks(0, 10)).toEqual([0, 2, 4, 6, 8, 10]); expect(ticks(4608, 4754)).toEqual([4650, 4700, 4750]); expect(ticks(-1, 1)).toEqual([-1, -0.5, 0, 0.5, 1]);
    expect(ticks(0.1, 0.7)).toEqual([0.2, 0.4, 0.6]); expect(ticks(NaN, 1)).toEqual([]);
  });
  it('and equal squares of a grid have one colour', () => {
    const fills = (a: number, b: number) => [...strings(h(Heatmap, { xs: [1, 2], ys: [1], cell: (i) => ({ v: i ? b : a, n: 1 }), xLabel: 'x', yLabel: 'y', title: 't', better: 'lower' })).matchAll(/fill="(color-mix[^"]+)"/g)].map((m) => m[1]);
    expect(fills(A, B)).toEqual([fills(A, A)[0], fills(A, A)[0]]); expect(new Set(fills(1, 2)).size).toBe(2);
  });
  it('the two pictures that hung are drawn', () => {
    const one = (v: number) => ({ n: 1, median: v, q1: v, q3: v, min: v, max: v }), s = (id: string, slot: number) => ({ id, label: id, slot });
    expect(strings(h(BoxPlot, { title: 'cost', unit: '', rows: [{ series: s('a', 0), stats: one(A) }, { series: s('b', 1), stats: one(B) }] }))).toContain('<svg');
    expect(strings(h(Scatter, { title: 'length', xLabel: 'x', yLabel: 'y', points: [{ x: 1, y: A, slot: 0, tip: '', run: 0 }, { x: 2, y: B, slot: 1, tip: '', run: 1 }] }))).toContain('<svg');
  });
});

describe('a setting that is varied', () => {
  const line = (xs: number[]) => strings(h(SweepLine, { title: 't', xLabel: 'x', yLabel: 'y', lines: [{ series: { id: 'a', label: 'a', slot: 0 }, pts: xs.map((x) => ({ x, median: 10 * x, q1: 9 * x, q3: 11 * x, n: 3 })) }] }));
  it('is drawn in the order of its scale, however it was typed', () => {
    const at = /<polyline points="([^"]+)"/.exec(line([3, 1.2, 2]))![1].split(' ').map((p) => Number(p.split(',')[0]));
    expect(at).toEqual([...at].sort((a, b) => a - b)); expect(line([3, 1.2, 2])).toBe(line([1.2, 2, 3]));
  });
  it('begins with values that it can take, for every setting of every kind of method', () => {
    for (const f of META.families) for (const [k, d] of Object.entries(META.params[f])) {
      if (d.type === 'list' || d.type === 'str') continue;
      const v = firstValues(d) as number[];
      expect([f, k, v.length > 1, new Set(v).size === v.length, v.every((x) => (d.type !== 'int' || Number.isInteger(x)) && (!d.choices || d.choices.includes(x)) && x >= (d.min ?? -Infinity) && x <= (d.max ?? Infinity))]).toEqual([f, k, true, true, true]);
    }
    expect(firstValues(META.params.planning.connectivity)).toEqual([4, 8]); expect(firstValues(META.params.localisation['ekf.beams'])).toEqual([13, 16, 19]);
    expect(firstValues(META.params.planning.heuristic_weight)).toEqual([1.6, 2, 2.4]);
  });
  it('the second one is another one', () => {
    expect(oneOf(['connectivity', 'inflation_radius'], [{ name: 'connectivity', values: [4] }])).toBe('inflation_radius');
    expect(oneOf(['connectivity'], [{ name: 'connectivity', values: [4] }])).toBeUndefined();
  });
  it('goes when no method has it any more', () => {
    const spec: ExperimentSpec = { ...defaultSpec('planning'), algorithms: [{ name: 'weighted_astar' }, { name: 'dijkstra' }], sweep: { params: [{ name: 'heuristic_weight', values: [1.5, 3] }, { name: 'inflation_radius', values: [0.4, 0.5] }] } };
    expect(withMethods(spec, spec.algorithms).sweep).toEqual(spec.sweep);
    expect(withMethods(spec, [{ name: 'astar' }, { name: 'dijkstra' }]).sweep).toEqual({ params: [{ name: 'inflation_radius', values: [0.4, 0.5] }] });
    expect('sweep' in withMethods({ ...spec, sweep: { params: [{ name: 'heuristic_weight', values: [2] }] } }, [{ name: 'astar' }])).toBe(false);
  });
});

describe('the names of the methods', () => {
  it('“Name in the results” is the name in the results', () => {
    // coco_lab.experiments.plan fills a missing label with the method's own
    expect(called({ id: 'narrow', name: 'astar', label: 'A*' })).toBe('narrow'); expect(called({ id: 'astar', name: 'astar', label: 'A*' })).toBe('A*');
    expect(called({ id: 'a1', name: 'astar', label: 'A* with a wide margin' })).toBe('A* with a wide margin'); expect(called({ id: 'x', name: 'dwa', label: '' })).toBe('x');
  });
});

describe('what the form refuses, in a sentence', () => {
  const TB = 'Traceback (most recent call last):\n  File "/home/pyodide/arena_glue.py", line 802, in experiment\n    p = plan(spec)\ncoco_lab.experiments.SpecError: two algorithms are called \'astar\': give each an id\n';
  it('without the program’s own lines', () => {
    expect(refusal(TB)).toBe('Two algorithms are called \'astar\': give each an id.');
    expect(refusal('Failed to fetch')).toBe('Check your connection.');
  });
  it('an emptied field, or a word where a number belongs, is named before anything runs', () => {
    const s = defaultSpec('localisation'), sampled = s.scenarios as Extract<ExperimentSpec['scenarios'], { kind: 'sampled' }>;
    expect(empty(s)).toBe('');
    expect(empty({ ...s, scenarios: { ...sampled, n: NaN } })).toBe('“How many” needs a number.');
    expect(empty({ ...s, scenarios: { ...sampled, min_separation_m: NaN } })).toBe('“At least this long” needs a number.');
    expect(empty({ ...s, scenarios: { ...sampled, seed: NaN } })).toBe('“Random seed for the routes” needs a number.');
    expect(empty({ ...s, seed: NaN })).toBe('“Random seed” needs a number.');
    expect(empty({ ...s, limits: { max_ticks: NaN } })).toBe('“Stop a run after” needs a number.');
    expect(empty({ ...s, options: { kidnap_at_s: NaN } })).toBe('“Move COCO without telling it” needs a number, or nothing.');
    expect(empty({ ...s, algorithms: [{ name: 'mcl', params: { 'mcl.particles': NaN } }] })).toBe('“mcl.particles” needs a number, or nothing.');
  });
});

describe('words around the numbers', () => {
  it('the example of a route is one of the floor that is chosen', () => {
    for (const w of META.worlds) {
      const [x, y, gx, gy] = EXAMPLE(w.id).split(',').map(Number), inside = (u: number, v: number) => u > w.origin[0] && v > w.origin[1] && u < w.origin[0] + w.width * w.resolution && v < w.origin[1] + w.height * w.resolution;
      expect([w.id, inside(x, y), inside(gx, gy)]).toEqual([w.id, true, true]);
      const form = strings(h(Builder, { spec: { ...defaultSpec('planning'), world: w.id, scenarios: { kind: 'pairs', pairs: [] } }, onSpec: () => {}, onRun: () => {}, start: null, run: null }));
      expect(form).toContain(`placeholder="${EXAMPLE(w.id)}"`);
    }
  });
  it('a drive that gave up is not called an arrival', () => {
    expect(defaultSpec('control').title).toBe('How long do drives with DWA and with Regulated Pure Pursuit last?');
    expect(readFileSync('src/workbench/Results.tsx', 'utf-8')).toContain('A drive that never arrives counts with the time at which it ended.');
  });
  it('and the older sets say what their tests count', () => {
    expect(readFileSync('src/workbench/Datasets.tsx', 'utf-8').replace(/\s+/g, ' ')).toContain('still counted rounding as a difference');
  });
});
