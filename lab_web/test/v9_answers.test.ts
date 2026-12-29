// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9 Research: every answer is held to the runs behind it (docs/v9/data/answers). What could go wrong without anyone
 * noticing: a question that asks for other runs than the stored ones, so that a reader who repeats them gets other hashes
 * (a better worded title once did that); a number on the page that the runs do not give; and a sentence that says more
 * than they do. Everything here is worked out again from runs.jsonl, not from what the page was given.
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadPyodide, type PyodideAPI } from 'pyodide';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { AnswerPage } from '../src/workbench/AnswerPage';
import { chance, leftOut, luck, NUMBERS, tally, TRUE_TOUCHES, WORDS, type Counted } from '../src/workbench/answers';
import { many } from '../src/workbench/ModelVsRos2';
import { drawn, same } from '../src/workbench/PairChart';
import { PICTURED } from '../src/workbench/TwoPictures';
import { QUESTIONS } from '../src/workbench/questions';
import { GROUPS, ResearchHome } from '../src/workbench/ResearchHome';
import { researchPage } from '../src/workbench/WorkbenchApp';
import { LAB_WEB, REPO } from './helpers';

interface Run { index: number; scenario: string; scenario_index: number; algorithm: string; status: string; success: boolean; chain: string; metrics: Record<string, number | null> }
interface Place { id: string; start_zone: string | null; start: number[]; goal: number[]; pair?: string; actor_rule?: string; passes?: string; robots?: { start: number[]; goal: number[] }[]; features: Record<string, number> }
const DATA = join(REPO, 'docs/v9/data/answers'), json = (path: string) => JSON.parse(readFileSync(path, 'utf-8'));
const lines = <T,>(path: string) => readFileSync(path, 'utf-8').trim().split('\n').map((l) => JSON.parse(l) as T);
const ids = QUESTIONS.map((q) => q.id), question = (id: string) => QUESTIONS.find((q) => q.id === id)!;

/** One question: its runs, method by method, and what the page says about it. */
function answer(id: string) {
  const q = question(id), spec = json(join(DATA, id, 'spec.json')), runs = lines<Run>(join(DATA, id, 'runs.jsonl'));
  const [a, b] = q.spec.algorithms.map((m) => runs.filter((r) => r.algorithm === (m.id ?? m.name)));
  const v = (r: Run, metric = q.metric) => r.metrics[metric] as number;
  const two = a.map((r) => [r, b.find((x) => x.scenario_index === r.scenario_index)!] as const);
  const d = NUMBERS[id], w = WORDS[id];
  const suite = json(join(REPO, 'coco_lab/coco_lab/benchmarks', `${q.spec.scenarios.kind === 'suite' ? q.spec.scenarios.id : ''}.v1.json`)) as { scenarios: Place[]; title: string };
  return { q, spec, runs, a, b, v, two, d, w, places: suite.scenarios, says: `${w.short(d)} ${w.long(d)}`, won: (m: Run[]) => m.filter((r) => r.success).length };
}
const middle = (xs: number[]) => { const s = [...xs].sort((x, y) => x - y), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);
const whole = (x: number) => Math.round(x).toLocaleString('en-US');
/** As coco_lab.exp_stats: a difference in the last digits is no difference. */
const apart = (x: number, y: number) => Math.abs(x - y) > 1e-9 * Math.max(1, Math.abs(x), Math.abs(y));
const near = (x: number | null, y: number | null) => (x === null || y === null ? expect(x).toBe(y) : expect(x).toBeCloseTo(y, 4));

let py: PyodideAPI;
const python = <T,>(code: string, given: unknown) => { py.globals.set('given', JSON.stringify(given)); return JSON.parse(py.runPython(`import json\ngiven = json.loads(given)\n${code}`)) as T; };
beforeAll(async () => {
  const generated = join(LAB_WEB, 'public/generated');
  py = await loadPyodide({ indexURL: `${join(LAB_WEB, 'node_modules/pyodide')}/`, stdLibURL: join(generated, 'pyodide/python_stdlib.zip') });
  const packs = Object.values(json(join(generated, 'arena/manifest.json')).packs as Record<string, { file: string }>).map((p) => p.file);
  for (const file of ['coco_lab.zip', ...packs]) py.unpackArchive(new Uint8Array(readFileSync(join(generated, 'arena', file))), 'zip', { extractDir: '/home/pyodide' });
  const worlds = Object.fromEntries(readdirSync(join(REPO, 'worlds')).filter((f) => /^coco_(arena|depot)[a-z_]*_v\d+\.json$/.test(f)).map((f) => [f.replace('.json', ''), json(join(REPO, 'worlds', f))]));
  python('from coco_lab import experiments as ex, exp_stats\nfor k, w in given.items():\n    ex.register_world(k, w)\n"null"', worlds);
}, 60_000);

describe('V9 answers: the runs behind them', () => {
  it('every question has its answer, and the list shows each one once', () => {
    // seven in the list; the one about narrow aisles is told on the page about the whole Depot, and keeps its own page for every run behind it
    const listed = GROUPS.flatMap((g) => g.ids) as string[], home = renderToStaticMarkup(createElement(ResearchHome));
    expect(listed).toHaveLength(7);
    expect([...listed, 'narrow-search'].sort()).toEqual([...ids].sort());
    expect([...home.matchAll(/data-testid="question-([\w-]+)"/g)].map((m) => m[1])).toEqual(listed);
    // V10: the first one opens the page, in large type and with its answer; the six others follow as rows, each with its answer and one block for every run
    const question = (id: string) => QUESTIONS.find((q) => q.id === id)!.question;
    expect(home).toContain(`<h1>${question(listed[0])}</h1><p><b>${WORDS[listed[0]].short(NUMBERS[listed[0]])}</b>`);
    const rows = [...home.matchAll(/<li><a href="[^"]*question=([\w-]+)"[^>]*><h3>(.*?)<\/h3><p>(.*?)<\/p>(<svg.*?<\/svg>)<\/a><\/li>/g)];
    expect(rows.map((r) => [r[1], r[2], `${r[3]}.`])).toEqual(listed.slice(1).map((id) => [id, question(id), WORDS[id].short(NUMBERS[id])]));
    for (const [, id, , , bar] of rows) expect(['first', 'second', 'none'].map((k) => bar.split(`class="ty-${k}"`).length - 1), id).toEqual(Object.values(tally(id)));
    // two tools; the others are linked from the questions they belong to
    expect([...home.matchAll(/data-testid="wb-tab-([\w-]+)"[^>]*>([^<]+)</g)].map((m) => [m[1], m[2]])).toEqual([['studio', 'Test your own method'], ['compare', 'Compare two methods']]);
    vi.stubGlobal('window', { location: { href: 'https://coco.test/coco-labs/' }, matchMedia: () => ({ matches: false }) });
    const page = (id: string) => renderToStaticMarkup(createElement(AnswerPage, { q: QUESTIONS.find((q) => q.id === id)! })), part = page('depot-search').match(/<section [^>]*data-testid="rs-also">.*?<\/section>/)![0];
    expect(part).toContain(`<b>${WORDS['narrow-search'].short(NUMBERS['narrow-search'])}</b>`);
    expect(part).toMatch(/question=narrow-search" data-testid="rs-see">See all 30 routes</);
    expect(listed.filter((id) => page(id).includes('rs-also'))).toEqual(['depot-search']);
    // the tools that left Research's list are reached from where they belong: the fleet from its question
    expect(listed.filter((id) => />send a fleet yourself</.test(page(id)))).toEqual(['fleet-deadlocks']);
    const beside = (id: string) => [...page(id).match(/<section [^>]*aria-labelledby="rs-beside".*?<\/section>/)![0].matchAll(/href="[^"]*\?([^"]+)"/g)].map((m) => m[1].replaceAll('&amp;', '&'));
    expect(listed.map((id) => [id, beside(id)])).toEqual([...['depot-search', 'search-cost', 'any-angle', 'forklift-contacts', 'corner-time'].map((id) => [id, ['view=workbench&tab=leaderboard', 'view=research']]),
      ['position-error', ['view=research', 'view=arena']], ['fleet-deadlocks', ['view=workbench&tab=fleet']]]);
    vi.unstubAllGlobals();
    expect([Object.keys(NUMBERS).sort(), Object.keys(WORDS).sort()]).toEqual([[...ids].sort(), [...ids].sort()]);
    for (const id of ids) expect(researchPage(new URLSearchParams(`view=workbench&question=${id}`))).toEqual({ page: 'answer', id });
    expect(researchPage(new URLSearchParams('view=workbench&question=nothing-like-it'))).toEqual({ page: 'home' });
  });

  it('the page asks for exactly the stored runs: the same experiment, so the same hash chain in every run', () => {
    const asked = python<Record<string, [string, number]>>('json.dumps({q: (lambda p: [p["id"], len(p["runs"])])(ex.plan(s)) for q, s in given.items()})', Object.fromEntries(QUESTIONS.map((q) => [q.id, q.spec])));
    for (const id of ids) { const s = json(join(DATA, id, 'summary.json')); expect([id, ...asked[id]]).toEqual([id, s.experiment, s.n_runs]); }
  });

  it('the stored files are whole: their checksums, and the digest over every run', () => {
    for (const id of ids) {
      const m = json(join(DATA, id, 'manifest.json')), { runs, d } = answer(id);
      for (const [file, { sha256 }] of Object.entries(m.files as Record<string, { sha256: string }>)) expect([id, file, createHash('sha256').update(readFileSync(join(DATA, id, file))).digest('hex')]).toEqual([id, file, sha256]);
      const digest = python<string>('json.dumps(ex.digest(given))', runs);
      expect([id, digest, d.digest]).toEqual([id, m.digest, m.digest]);
    }
  });

  it.each(ids)('%s: the numbers on the page are the ones its runs give', (id) => {
    const { a, b, v, two, d, won } = answer(id), both = two.filter(([x, y]) => x.success && y.success);
    expect([d.runs, d.n, a.length, b.length]).toEqual([a.length + b.length, two.length, d.n, d.n]);
    expect([d.less, d.more]).toEqual([two.filter(([x, y]) => apart(v(x), v(y)) && v(x) < v(y)).length, two.filter(([x, y]) => apart(v(x), v(y)) && v(x) > v(y)).length]);
    expect(d.ok).toEqual([won(a), won(b)]);
    [a, b].forEach((m, i) => { near(d.median[i], middle(m.map((r) => v(r)))); near(d.total[i], sum(m.map((r) => v(r)))); });
    expect(d.both.n).toBe(both.length);
    if (both.length) both[0].forEach((_, i) => near(d.both.median[i], middle(both.map((p) => v(p[i])))));
    expect([d.alone.a, d.alone.b]).toEqual([two.filter(([x, y]) => x.success && !y.success).length, two.filter(([x, y]) => !x.success && y.success).length]);
    for (const [i, x, y, okX, okY] of d.pairs) { const [r, s] = two.find(([t]) => t.scenario_index === i)!; near(x, v(r)); near(y, v(s)); expect([okX, okY]).toEqual([+r.success, +s.success]); }
    const p = python<{ all: number | null; both: number | null; ok: number | null }>('json.dumps({"all": exp_stats.wilcoxon(*given["all"])["p"], "both": exp_stats.wilcoxon(*given["both"])["p"], "ok": exp_stats.mcnemar(*given["ok"])["p"]})',
      { all: [0, 1].map((i) => two.map((t) => v(t[i]))), both: [0, 1].map((i) => both.map((t) => v(t[i]))), ok: [0, 1].map((i) => two.map((t) => t[i].success)) });
    for (const [mine, stored] of [[p.all, d.p], [p.both, d.both.p]] as const) if (mine === null || stored === null) expect(stored).toBe(mine); else expect(stored / mine).toBeCloseTo(1, 6);
    if (d.alone.p !== null && p.ok !== null) expect(d.alone.p).toBeCloseTo(p.ok, 10);
  });

  it('a time the page promises was measured in a browser that got exactly the stored runs', () => {
    const file = join(DATA, 'browser_time.json'), t = json(file) as { seconds: Record<string, { s: number; says: string }>; conditions: Record<string, unknown> };
    for (const id of ids) expect([id, NUMBERS[id].browser_s]).toEqual([id, t.seconds[id]?.s]);
    for (const [id, { says }] of Object.entries(t.seconds)) expect([id, says]).toEqual([id, expect.stringMatching(/came out exactly the same/)]);
    expect(t.conditions).toMatchObject({ on_mains: true, power_profile: 'balanced' });
  });
});

describe('V9 answers: the bars and the pictures', () => {
  it.each(ids)('%s: the bar in the list counts who did better in the runs', (id) => {
    const { two, v, w } = answer(id), t = { first: 0, second: 0, none: 0 };
    for (const [x, y] of two) {
      // where only finished drives can be held against each other, a drive that only one method finished counts for that one (v8.0.1)
      const xWon = w.bothOnly && x.success !== y.success ? x.success : !apart(v(x), v(y)) || (w.bothOnly && !(x.success && y.success)) ? null : v(x) < v(y);
      if (xWon === null) t.none++;
      else if (xWon !== !!w.second) t.first++;
      else t.second++;
    }
    expect(tally(id)).toEqual(t);
    const rest = w.rest?.(t) ?? '';   // every number in the second line is one of the three
    for (const n of rest.match(/\d+/g) ?? []) expect([t.first, t.second, t.none]).toContain(Number(n));
    if (w.short(NUMBERS[id]).startsWith('Yes, on all')) expect(t.second).toBe(0);
  });

  it.each(ids)('%s: the two pictures are of the stored runs that the chart marks first', (id) => {
    const { d, w, two, v } = answer(id), seen = PICTURED[id], all = drawn(d.pairs, w.difference), differ = all.filter((p) => !same(p[1]!, p[2]!)), from = differ.length ? differ : all;
    expect(seen.scenario).toBe(from[Math.floor(from.length / 2)][0]);
    const [x, y] = two.find(([r]) => r.scenario_index === seen.scenario)!;
    expect([seen.chains, seen.ended]).toEqual([[x.chain.slice(0, 16), y.chain.slice(0, 16)], [x.status, y.status]]);
    for (const [side, r] of [['a', x], ['b', y]] as const) {
      expect(existsSync(join(LAB_WEB, 'public/research', `${id}-${side}.webp`))).toBe(true);
      const shown = d.pairs.find((p) => p[0] === seen.scenario)![side === 'a' ? 1 : 2]!;
      near(shown, v(r)); expect(w.here(shown)).toMatch(/^(Here|This|Its) .*\.$/);
    }
  });

  it('each group says what is compared: every method its questions name, and what robotics calls it', () => {
    for (const g of GROUPS) {
      expect(g.says).toMatch(/^In robotics: [a-z-]+/);
      const methods = g.ids.flatMap((id) => WORDS[id].names ?? NUMBERS[id].names).filter((m) => !/^Planning/.test(m));
      for (const m of new Set(methods)) expect(g.says.toLowerCase()).toContain(m.toLowerCase());
    }
  });
});

describe('V9 answers: what the sentences say', () => {
  it('A* checks fewer places than Dijkstra, on every route', () => {
    for (const [id, tried] of [['depot-search', '100 routes across the Depot'], ['narrow-search', '30 routes through the tightest parts of the Depot']] as const) {
      const { a, b, v, two, says, w, places } = answer(id);
      expect(two.every(([x, y]) => v(x) < v(y))).toBe(true);
      expect(says).toMatch(new RegExp(`^Yes, on all ${two.length} routes\\.`));
      for (const m of [a, b]) expect(says).toContain(whole(middle(m.map((r) => v(r)))));
      expect(w.tried).toContain(tried);
      expect(places.length).toBe(two.length);
    }
    const depot = answer('depot-search').places, narrow = answer('narrow-search').places;
    expect(new Set(depot.map((p) => p.start_zone)).size).toBe(6);                                                                    // spread over all six zones
    expect(Math.min(...depot.map((p) => Math.hypot(p.goal[0] - p.start[0], p.goal[1] - p.start[1])))).toBeGreaterThanOrEqual(5);    // at least 5 metres long
    expect(['zone_workshop', 'zone_high_bay'].map((z) => narrow.filter((p) => p.passes === z).length)).toEqual([15, 15]);            // 15 in the maze, 15 across the aisles
    expect(answer('any-angle').w.tried).toBe(answer('narrow-search').w.tried);
  });

  it('A* and Dijkstra always find paths of the same cost, though almost never the same path', () => {
    const { two, v, says, w, places } = answer('search-cost');
    expect(two.some(([x, y]) => apart(v(x), v(y)))).toBe(false);
    expect(says).toContain(`Yes, on all ${two.length} routes.`);
    expect(says).toContain('The two almost always chose different paths');
    expect(two.filter(([x, y]) => ['heading_change_rad', 'mean_clearance_m'].some((m) => apart(v(x, m), v(y, m)))).length).toBeGreaterThan(.9 * two.length);
    expect(w.tried).toContain('at least 3 metres long');
    expect(Math.min(...places.map((p) => Math.hypot(p.goal[0] - p.start[0], p.goal[1] - p.start[1])))).toBeGreaterThanOrEqual(3);
  });

  it('Theta* saves a little, on all but one route', () => {
    const { two, v, b, d, says } = answer('any-angle'), shorter = two.filter(([x, y]) => v(x) < v(y) && apart(v(x), v(y))).length;
    expect(says).toContain(`On ${shorter} of ${two.length} routes, by a little.`);
    expect(says).toContain(`saves ${(-d.difference!).toFixed(1)} of ${whole(middle(b.map((r) => v(r))))} metres`);
    expect(d.difference).toBeCloseTo(json(join(DATA, 'any-angle', 'summary.json')).paired[0].metrics.path_length_m.hodges_lehmann, 4);
  });

  it('near forklifts: who bumps into what, and only when the others do not make way', () => {
    const { a, b, v, two, says, w, places, won, spec } = answer('forklift-contacts'), kind = (r: Run) => places[r.scenario_index].actor_rule;
    expect([...a, ...b].filter((r) => kind(r) === 'yield' && v(r) > 0)).toEqual([]);
    expect(says).toContain('When the forklifts and walkers made way for COCO, neither method touched anything.');
    expect(says).toContain(`DWA touched something ${sum(a.map((r) => v(r)))} times and Regulated Pure Pursuit ${sum(b.map((r) => v(r)))} times`);
    expect(says).toContain(`Regulated Pure Pursuit, on ${two.filter(([x, y]) => v(x) > v(y)).length} of ${two.length} drives.`);
    expect(says).toContain('fewer than half of the drives arrived');
    // with everybody's true shape instead of the model's circles (docs/v8.0.1/checks/forklifts.py), on the same drives
    const shapes = lines<{ name: string; same: boolean; forklift: number; walker: number; wall: number }>(join(REPO, 'docs/v8.0.1/data/forklifts.jsonl'));
    expect(shapes.length === 60 && shapes.every((r) => r.same)).toBe(true);
    expect(['dwa', 'rpp'].map((n) => sum(shapes.filter((r) => r.name === n).map((r) => r.forklift + r.walker + r.wall)))).toEqual([...TRUE_TOUCHES]);
    expect(says).toContain(`With everybody’s true shape it is ${TRUE_TOUCHES[0]} and ${TRUE_TOUCHES[1]}.`);
    for (const m of [a, b]) expect(won(m)).toBeLessThan(m.length / 2);
    expect([new Set(places.map((p) => p.pair)).size, places.filter((p) => p.actor_rule === 'yield').length]).toEqual([15, 15]);       // 15 routes, each driven twice
    expect(w.tried).toMatch(/^15 routes .* each driven twice/);
    lasts(spec, [...a, ...b], 150, w.tried, 'two and a half minutes');
  });

  it('around corners: the times hardly differ, how often they arrive does', () => {
    const { a, b, v, two, says, w, d, places, won, spec } = answer('corner-time'), both = two.filter(([x, y]) => x.success && y.success);
    expect(d.both.p!).toBeGreaterThan(.05);
    expect(says).toContain(`No clear winner when both arrive. But DWA arrived ${won(a)} times in ${a.length}, the other one ${won(b)} times.`);
    expect(says).toContain(`On the ${both.length} drives that both finished, a typical one took ${middle(both.map(([x]) => v(x))).toFixed(1)} seconds with DWA and ${middle(both.map(([, y]) => v(y))).toFixed(1)} with Regulated Pure Pursuit.`);
    expect(says).toContain(`DWA finished ${won(a)} of ${a.length} drives and Regulated Pure Pursuit only ${won(b)}. On the others it saw no safe way to go on.`);
    expect(new Set(b.filter((r) => !r.success).map((r) => r.status))).toEqual(new Set(['no_valid_control']));
    expect(d.alone.p!).toBeLessThan(.05);
    expect(w.sure!(d)).toContain(`${two.filter(([x, y]) => x.success && !y.success).length} drives were finished only by DWA and ${two.filter(([x, y]) => !x.success && y.success).length} only by Regulated Pure Pursuit`);
    expect(Math.min(...places.map((p) => p.features.turns))).toBeGreaterThanOrEqual(5);
    expect(w.tried).toContain('at least five turns each');
    lasts(spec, [...a, ...b], 150, w.tried, 'two and a half minutes');
  });

  it('where it is: the Kalman filter against a particle filter that has little to work with', () => {
    const { a, b, v, two, says, w, places, spec } = answer('position-error'), cm = (m: Run[]) => Math.round(100 * middle(m.map((r) => v(r))));
    expect(says).toContain(`The Kalman filter, on ${two.filter(([x, y]) => v(x) > v(y)).length} of ${two.length} drives.`);
    expect(says).toContain(`it was ${cm(b)} cm off, and the particle filter ${cm(a)} cm.`);
    const nav2 = readFileSync(join(REPO, 'gazebo_models/config/nav2_params.yaml'), 'utf-8'), ros2 = (key: string) => Number(new RegExp(`^\\s+${key}: (\\d+)`, 'm').exec(nav2)![1]), mcl = spec.algorithms[0].params;
    expect(says).toContain(`had only ${mcl['mcl.particles']} guesses and ${mcl['mcl.beams']} laser beams to work with. In ROS 2, COCO gives it at least ${ros2('min_particles')} guesses and ${ros2('max_beams')} beams.`);
    expect(new Set([...a, ...b].filter((r) => !r.success).map((r) => r.status))).toEqual(new Set(['timeout', 'not_localised']));      // what a cross means
    expect([places.length, w.tried]).toEqual([30, expect.stringMatching(/^30 drives across the Depot\. COCO was told where it starts/)]);
    lasts(spec, [...a, ...b], 120, w.tried, 'two minutes');
  });

  it('several robots: who got stuck when each planned alone', () => {
    const { a, b, v, two, says, w, places } = answer('fleet-deadlocks'), stuck = two.filter(([x]) => v(x) > 0);
    expect(says).toContain(`Yes, in ${stuck.length} of ${two.length} rounds.`);
    expect(says).toContain(`${sum(a.map((r) => v(r)))} robots got stuck in those ${stuck.length} rounds`);
    expect([sum(b.map((r) => v(r))), says]).toEqual([0, expect.stringContaining('When their paths were planned together, none did.')]);
    for (const [x, y] of two) if (!stuck.some(([s]) => s === x)) for (const m of ['makespan_s', 'time_s']) if (m in x.metrics) expect(v(x, m)).toBe(v(y, m));
    expect(says).toContain(`The other ${two.length - stuck.length} rounds took exactly the same time either way.`);
    expect(new Set(places.map((p) => p.robots!.length))).toEqual(new Set([2, 3, 4]));
    expect(w.tried).toContain('30 rounds in the Depot, with two to four robots');
  });

  it('how sure it is: luck, or not, in words that fit the number', () => {
    for (const id of ids.filter((x) => x !== 'corner-time' && x !== 'search-cost')) expect(NUMBERS[id].p!).toBeLessThan(.05);
    expect(NUMBERS['search-cost'].p).toBeNull();                              // the same on every route: nothing to test
    for (const [p, says] of [[1e-10, 'less than once in a billion tries'], [5e-7, 'less than once in a million tries'], [3e-5, 'less than once in a thousand tries'], [.0078, 'about once in 128 tries'], [.0117, 'about once in 85 tries'], [.697, 'about 70 times in a hundred tries']] as const) expect(chance(p)).toBe(says);
    // once in 64 tries is not "very unlikely"
    expect(NUMBERS['fleet-deadlocks'].p!).toBeGreaterThan(.01);
    for (const [p, says] of [[.0078, 'It is very unlikely to be luck.'], [NUMBERS['fleet-deadlocks'].p!, 'It is unlikely to be luck.'], [.05, 'It could be luck.'], [.697, 'It could be luck.']] as const) expect(luck(p)).toBe(says);
  });
});

/** Every drive had the same time limit, none went past it, and the page says so. */
function lasts(spec: { limits: { max_ticks: number } }, runs: Run[], seconds: number, says: string, words: string) {
  expect(spec.limits.max_ticks * .1).toBeCloseTo(seconds, 9);
  for (const r of runs) { expect(r.metrics.time_s).toBeCloseTo(r.metrics.ticks! * .1, 6); expect(r.metrics.time_s).toBeLessThanOrEqual(seconds + 1e-6); }
  expect(says).toContain(words);
}

describe('V9 answers: the same routes in ROS 2', () => {
  // v8.0.1: only the routes that ROS 2's flat map has. The Depot's raised floor is not on it (docs/v8.0.1/checks/ros2_ends.py)
  const R35 = join(REPO, 'docs/v2/r3/data/r35'), gap = json(join(R35, 'gap.json')), same = json(join(REPO, 'docs/v8.0.1/data/ros2_same_ends.json'));
  interface Paired { scenario: string; suite: string; pair: string; model: { success: boolean }; stack: { status: string; truth_to_goal_m?: number }[] }
  const KEEP = 'ctrl-dynamic-30 (actors keep schedule)', families = ['planning', 'control', 'localisation'] as const;
  /** What the page adds up for one row. */
  const row = (family: string, suites: string[], key: string): Counted => { const at = suites.map((s) => same[family][s][key]); return { n: sum(at.map((p) => p.n)), both: sum(at.map((p) => p.confusion.both)), model_only: sum(at.map((p) => p.confusion.model_only)), stack_only: sum(at.map((p) => p.confusion.stack_only)) }; };
  const told = (id: string) => { const { q, w } = answer(id), suites = [q.spec.scenarios.kind === 'suite' ? q.spec.scenarios.id : '', ...(w.ros2Too ? [w.ros2Too] : [])], rows = w.ros2!.map(([k]) => row(q.spec.family, suites, k)); return { suites, rows, left: sum(suites.map((s) => same.left_out[q.spec.family][s].length)), says: w.agrees(rows) }; };
  const inRos2 = (r: Counted) => r.both + r.stack_only, inBrowser = (r: Counted) => r.both + r.model_only;

  it('the site carries the comparison, and every one that an answer names is in it', () => {
    expect(json(join(LAB_WEB, 'public/generated/r3/same_ends.json'))).toEqual(same);
    for (const id of ids) { const { q, w } = answer(id); for (const [key] of w.ros2 ?? []) for (const s of told(id).suites) expect(same[q.spec.family][s]).toHaveProperty([key]); }
  });

  it('it is the stored comparison without the routes that begin or end on the raised floor, counted here once more', () => {
    for (const family of families) {
      const pairs = lines<Paired>(join(R35, `paired/${family}.jsonl`)), home = (s: Paired['stack'][number]) => s.status === 'SUCCEEDED' && (family !== 'localisation' || (s.truth_to_goal_m ?? 9) <= .75);
      for (const [suite, of] of Object.entries<Record<string, { n: number; confusion: Record<string, number> }>>(same[family])) for (const [key, told] of Object.entries(of)) {
        const name = family === 'localisation' ? key.split(':').reverse().join(' | ') : `${gap[family][suite][key].model} | ${key}`, rows = pairs.filter((r) => r.suite === suite && r.pair === name);
        const count = (these: Paired[]) => { const c: Record<string, number> = { both: 0, model_only: 0, stack_only: 0, neither: 0 }; for (const r of these) { const ok = r.stack.filter(home).length * 2 > r.stack.length; c[r.model.success ? (ok ? 'both' : 'model_only') : ok ? 'stack_only' : 'neither']++; } return c; };
        expect(count(rows)).toEqual(gap[family][suite][key].confusion);
        const counted = rows.filter((r) => !same.left_out[family][suite].includes(r.scenario));
        expect([suite, key, counted.length, count(counted)]).toEqual([suite, key, told.n, told.confusion]);
      }
    }
  });

  it('those left out are the ones for which ROS 2 had to be given another start or goal, and which it never drove', () => {
    for (const [suite, left] of Object.entries<string[]>(same.left_out.planning)) {
      const moved = new Set<string>();
      for (const s of readdirSync(join(REPO, 'docs/v2/r3/data/r34/sessions')).filter((x) => x.startsWith(`${suite}_plan`))) for (const r of lines<{ id: string; start_snap_m?: number; goal_snap_m?: number }>(join(REPO, 'docs/v2/r3/data/r34/sessions', s, 'results.jsonl'))) if (Math.max(r.start_snap_m ?? 0, r.goal_snap_m ?? 0) > .1) moved.add(r.id);
      expect([suite, [...moved].sort()]).toEqual([suite, left]);   // a square is 0.1 m: moved, or only to its middle
    }
    for (const family of ['control', 'localisation'] as const) for (const r of lines<Paired>(join(R35, `paired/${family}.jsonl`))) if (same.left_out[family][r.suite].includes(r.scenario)) expect([r.scenario, r.stack.some((s) => s.status === 'SUCCEEDED' && s.truth_to_goal_m! <= .75)]).toEqual([r.scenario, false]);
  });

  it('a route that was driven among forklifts in two ways is one route', () => {
    const at = new Set(families.flatMap((f) => Object.entries<string[]>(same.left_out[f]).flatMap(([suite, ids]) => ids.map((id) => `${f} ${suite.split(' ')[0]} ${id.split('_')[0]}`))));
    expect([sum(families.map((f) => many(same.left_out[f]))), at.size]).toEqual([35, 35]);
  });

  it('searches: both found a path on every route that is counted, and the page says what is not', () => {
    for (const id of ['depot-search', 'narrow-search']) {
      const { rows, says, left } = told(id);
      for (const r of rows) expect([id, inRos2(r), inBrowser(r)]).toEqual([id, r.n, r.n]);
      expect([says, leftOut(left, 'route')]).toEqual(['', `${left} more routes begin or end on the Depot’s raised floor. ROS 2 steers by a flat map that does not have it, so they are not counted here.`]);
    }
    expect(leftOut(0, 'route')).toBe('');
  });

  it('near forklifts: in ROS 2 every counted goal is reached in two of three tries, and fewer than half in the browser', () => {
    const { rows, says, suites } = told('forklift-contacts');
    for (const r of rows) expect([inRos2(r), inBrowser(r) * 2 < r.n]).toEqual([r.n, true]);
    expect(says).toBe('So the browser model is too gloomy: in ROS 2 both methods brought COCO to every one of these goals.');
    expect(rows.map((r) => r.n)).toEqual([22, 22]);
    expect(suites).toContain(KEEP);
  });

  it('around corners: ROS 2 does not back up the second half of the answer', () => {
    const { rows, says } = told('corner-time');
    expect(rows.map((r) => [inRos2(r), r.n])).toEqual([[15, 15], [15, 15]]);
    expect(says).toBe('So ROS 2 does not back up the second half of this answer: there both brought COCO to every one of these goals.');
  });

  it('where it is: the Kalman filter was not recorded', () => {
    const { rows, says } = told('position-error');
    expect([inRos2(rows[0]), rows[0].n]).toEqual([15, 15]);
    expect(Object.keys(gap.localisation['loc-track-30']).some((k) => /ekf/.test(k))).toBe(false);
    expect(says).toContain('The Kalman filter was not recorded in ROS 2');
  });

  it('every answer has a page of its own runs to download', () => {
    for (const id of ids) for (const f of ['answer.json', 'results.csv']) expect([id, f, existsSync(join(LAB_WEB, 'public/generated/answers', id, f))]).toEqual([id, f, true]);
  });
});
