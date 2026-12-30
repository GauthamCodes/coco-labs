// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * QA 2026-12-29: faults on the pages outside Drive, the leaderboard and the world editor (the home page, Set up an
 * experiment, Research, the live ROS 2 page, the header and the list of every page). Each test failed before its repair.
 */
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { beginsNow } from '../src/design/SearchHall';
import { PAGES } from '../src/pages/AllPages';
import { pageTitle, publicPageFor } from '../src/publicPages';
import { Builder } from '../src/workbench/Builder';
import { fidelityText, setKnob } from '../src/workbench/Fidelity';
import { linkDiffers, otherChoices, verifyWords } from '../src/workbench/form_rules';
import { firstValues, oneOf, sweepable } from '../src/workbench/sweep';
import { ExperimentPool, fairOrder } from '../src/workbench/pool';
import { replayable } from '../src/workbench/compare_link';
import { ResearchHome } from '../src/workbench/ResearchHome';
import { defaultSpec, META, planningPreset, type ExperimentSpec, type Family } from '../src/workbench/spec';
import { TABS } from '../src/workbench/tabs';

const BASE = import.meta.env.BASE_URL;
const src = (p: string) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');
const FAMILIES = ['planning', 'control', 'localisation'] as const satisfies readonly Family[];

describe('Set up an experiment: a link whose numbers come out differently', () => {
  it('is to be reported, and with a file of one’s own in it says that v8.0.1 repaired how those are run (Codex on #154)', () => {
    const spec = defaultSpec('planning');
    expect(linkDiffers(spec)).toBe('Please report this.');
    const own = { ...spec, algorithms: [...spec.algorithms, { name: 'user', id: 'mine', code_sha256: 'a'.repeat(64) }] } as ExperimentSpec;
    expect(linkDiffers(own)).toMatch(/^A file of your own is in it\. Version 8\.0\.1 repaired how such files are run, so a link from before can differ\./);
    expect(src('workbench/Experiments.tsx')).toContain('in the link. ${linkDiffers(spec)}`');
  });
});

describe('Set up an experiment: a setting with a few values', () => {
  it('lists the usual value once ("8 (as usual)", "4", not a second "8")', () => {
    const def = META.params.planning.connectivity;
    expect(otherChoices(def)).toEqual([4]);
    const html = renderToStaticMarkup(<Builder spec={planningPreset('quick')} onSpec={() => {}} onRun={() => {}} start={null} run={null} />);
    expect(html).toContain('8 (as usual)');
    expect(html).not.toMatch(/<option value="8">8<\/option>/);
    expect(html).toMatch(/<option value="4">4<\/option>/);
  });
});

/** What the button makes (Builder.tsx): the first setting that is not varied yet, with values to begin with. */
const sweepStart = (spec: ExperimentSpec, used: readonly string[]) => {
  const name = oneOf(sweepable(spec), used.map((n) => ({ name: n, values: [] })));
  return name === undefined ? null : { name, values: firstValues(META.params[spec.family][name]) };
};
describe('Set up an experiment: "Choose a setting to vary"', () => {
  for (const family of FAMILIES) {
    it(`starts ${family} on values the planner accepts`, () => {
      const spec = defaultSpec(family), first = sweepStart(spec, [])!;
      expect(first).not.toBeNull();
      const def = META.params[family][first.name];
      expect(def.type === 'float' || def.type === 'int').toBe(true);
      expect(new Set(first.values).size).toBe(first.values.length);
      for (const v of first.values) {
        expect(typeof v).toBe('number');
        if (def.type === 'int') expect(Number.isInteger(v)).toBe(true);
        if (def.min !== null) expect(v as number).toBeGreaterThanOrEqual(def.min);
        if (def.max !== null) expect(v as number).toBeLessThanOrEqual(def.max);
        if (def.choices) expect(def.choices).toContain(v);
      }
      // a second one varies another setting, never the same one again (that runs every run three times)
      const second = sweepStart(spec, [first.name]);
      if (second) expect(second.name).not.toBe(first.name);
    });
  }
  it('offers no setting that no method has', () => {
    const astar: ExperimentSpec = { ...defaultSpec('planning'), algorithms: [{ name: 'astar' }] };
    for (let used: string[] = [], s = sweepStart(astar, used); s && used.length < 30; used = [...used, s.name], s = sweepStart(astar, used)) {
      expect(s.name).not.toBe('heuristic_weight');
    }
  });
});

describe('Set up an experiment: a fleet', () => {
  it('shows only the fields that change its random rounds, and offers no traces it cannot record', () => {
    const fleet = renderToStaticMarkup(<Builder spec={defaultSpec('multirobot')} onSpec={() => {}} onRun={() => {}} start={null} run={null} />);
    expect(fleet).toContain('How many');
    for (const no of ['At least this long', 'Free space around each end', 'Only routes that exist', 'Only in these zones']) expect(fleet).not.toContain(no);
    expect(renderToStaticMarkup(<Builder spec={planningPreset('quick')} onSpec={() => {}} onRun={() => {}} start={null} run={null} />)).toContain('At least this long');
    expect(src('workbench/Experiments.tsx')).toMatch(/spec\.family !== 'multirobot' && <button[^>]*onClick=\{\(\) => void x\.save\(spec, true\)\}/);
  });
});

describe('Set up an experiment: found by the v8.0.1 third look', () => {
  const form = (spec: ExperimentSpec) => renderToStaticMarkup(<Builder spec={spec} onSpec={() => {}} onRun={() => {}} start={null} run={null} />);
  it('shows the experiment’s own seed only where it changes something: random routes have their own', () => {
    expect(form(planningPreset('quick'))).not.toMatch(/>Random seed<input/);
    expect(form(planningPreset('quick'))).toContain('Random seed for the routes');
    expect(form({ ...planningPreset('quick'), scenarios: { kind: 'pairs', pairs: [] } })).toMatch(/>Random seed<input/);
  });
  it('offers no replay for a full task, which Compare cannot show', () => {
    expect(replayable('fulltask')).toBe(false);
    for (const f of ['planning', 'control', 'localisation', 'multirobot'] as const) expect(replayable(f)).toBe(true);
    expect(src('workbench/Experiments.tsx')).toMatch(/compareHref=\{replayable\(spec\.family\) \?/);
  });
  it('says what share of the floor Dijkstra checked: 69,250 squares is more than half, not nearly all', () => {
    const hall = src('design/SearchHall.tsx');
    expect(hall).not.toContain('nearly all of the free floor');
    expect(hall).toContain('more than half of the free floor');
  });
});

describe('Found by the v8.0.1 fourth look', () => {
  it('Download the data promises what it holds: results, not the recorded drives', () => {
    expect(TABS.find((t) => t.id === 'datasets')!.says).not.toMatch(/recordings/);
  });
  it('Research’s legend says a block is one route that both methods drove, and whose colour orange is where nobody wins', () => {
    const html = renderToStaticMarkup(<ResearchHome />).replace(/<[^>]+>/g, '');
    expect(html).not.toContain('Each block is one run');
    expect(html).toContain('Each block is one route, drive or round, done both ways');
    expect(html).toContain('where neither wins, the first one');
  });
  it('a less perfect robot is described in words, not by its internal name', () => {
    expect(fidelityText({ odom_preset: 'stack_uncalibrated' })).toBe('odometry Gazebo, uncalibrated');
  });
});

describe('Set up an experiment: the order of the runs', () => {
  it('takes the methods in turn, so the time left and a stopped run count both of them', () => {
    // run index = (point * methods + method) * routes + route (coco_lab.experiments.plan)
    expect(fairOrder(1, 2, 3)).toEqual([0, 3, 1, 4, 2, 5]);
    const order = fairOrder(2, 3, 4);
    expect([...order].sort((a, b) => a - b)).toEqual([...Array(24).keys()]);
    const method = (i: number) => Math.floor(i / 4) % 3;
    const half = order.slice(0, 12).map(method);
    expect([0, 1, 2].map((m) => half.filter((x) => x === m).length)).toEqual([4, 4, 4]);
  });
  it('keeps every index when the counts do not multiply out (any other plan)', () => {
    expect(fairOrder(1, 2, 2.5 as number)).toEqual([0, 1, 2, 3, 4]);
  });
  it('is the order the page runs in', () => {
    expect(src('workbench/useExperiment.ts')).toMatch(/order \?\? fairOrder\(/);
  });
});

describe('Set up an experiment: what the planner refuses', () => {
  it('is shown as its reason, not as a Python traceback', async () => {
    let onMessage: ((ev: { data: unknown }) => void) | null = null;
    const worker = {
      addEventListener: (type: string, f: (ev: { data: unknown }) => void) => { if (type === 'message') onMessage = f; },
      postMessage: (m: { type: string; id?: number }) => {
        if (m.type === 'warm') queueMicrotask(() => onMessage!({ data: { type: 'mark', name: 'model_warm' } }));
        else queueMicrotask(() => onMessage!({ data: { type: 'experiment_done', id: m.id, error: 'Traceback (most recent call last):\n  File "glue.py", line 3, in plan\ncoco_lab.experiments.SpecError: n is 1 to 1000' } }));
      },
      terminate: () => {},
    } as unknown as Worker;
    const pool = new ExperimentPool(1, () => worker, '/');
    await expect(pool.plan('{}', 'coco_depot_v1')).rejects.toThrow(/^SpecError: n is 1 to 1000$/);
    pool.close();
  });
  it('gets a half-typed number in "Make the robot less perfect", so ".5" can be typed and a typing error is refused', () => {
    const base: ExperimentSpec = { schema: 'coco.experiment.v1', family: 'control', algorithms: [{ name: 'rpp' }], scenarios: { kind: 'sampled', n: 2, seed: 1 } };
    expect(Number.isNaN(setKnob(base, 'linear_accel', Number.NaN).fidelity?.linear_accel)).toBe(true);
    expect(setKnob(base, 'linear_accel', undefined).fidelity).toBeUndefined();
  });
});

describe('Set up an experiment: the words', () => {
  it('says "run" for one run checked again', () => {
    expect(verifyWords(1, [5])).toBe('1 of 1 came out different (run 5). Please report this.');
    expect(verifyWords(4, [5, 9])).toBe('2 of 4 came out different (runs 5, 9). Please report this.');
    expect(verifyWords(1, [])).toBe('1 run chosen at random came out the same: every hash chain and count matches.');
  });
  it('a download that fails says so, and the button does not start it again meanwhile', () => {
    const page = src('workbench/Experiments.tsx'), hook = src('workbench/useExperiment.ts');
    expect(page).not.toMatch(/downloadExport\(/);
    expect(hook).toMatch(/try \{ await downloadExport\(.*\} catch \(e\) \{ setSaving\(\{ says: `Nothing was saved\. /);
    // neither the two downloads nor another run begins while the files are written
    expect(page.match(/disabled=\{running \|\| writing\}/g)).toHaveLength(3);
    expect(page).toMatch(/if \(running \|\| writing\) return;/);
  });
});

describe('The tab says which page it is', () => {
  const page = (path: string) => publicPageFor(BASE + path);
  it('on the page of COCO’s ROS 2, live', () => {
    expect(pageTitle('live', new URLSearchParams('view=live&setup=docker'), undefined)).toBe('COCO’s ROS 2, live · COCO Lab');
    expect(pageTitle('live', new URLSearchParams('view=live&robot=external'), undefined)).toBe('Connect your own robot · COCO Lab');
  });
  it('on the home page reached with more in its address', () => {
    expect(pageTitle('title', new URLSearchParams('utm_source=x'), undefined)).toBe(pageTitle('title', new URLSearchParams(), page('')));
    expect(pageTitle('title', new URLSearchParams(), page(''))).not.toBe('COCO Lab');
  });
  it('is what main.tsx gives the tab', () => {
    expect(src('main.tsx')).toMatch(/document\.title = pageTitle\(/);
  });
});

describe('Links and menus', () => {
  it('the fleet tool’s way back to Research lands on the fleet question', () => {
    const html = renderToStaticMarkup(<ResearchHome />);
    for (const t of TABS) {
      const hash = t.up?.href.split('#')[1];
      if (hash) expect(html).toContain(`id="${hash}"`);
    }
  });
  it('Everything on this site lists Draw a world under Drive, where the header and its own way back put it', () => {
    const group = PAGES.find((g) => g.of.some((e) => e.href.endsWith('tab=editor')))!;
    expect(group.title).toMatch(/^Drive/);
  });
  it('Privacy’s clear buttons keep the keyboard’s place, on Keep it rather than on the button that clears', () => {
    const page = src('pages/Small.tsx');
    expect(page).toMatch(/\.current\?\.focus\(\)/);
    expect(page).toMatch(/<button ref=\{next\}.{0,120}>Keep it</);
  });
  it('the phone menu closes when the browser goes back or forward', () => {
    expect(src('design/SiteHeader.tsx')).toMatch(/addEventListener\('popstate'/);
  });
});

describe('Home: "Watch it search for a way"', () => {
  const box = (top: number, h: number) => ({ top, bottom: top + h });
  it('on a phone, where A* stands above Dijkstra, begins once A* is half in sight', () => {
    // 412 × 915: each picture 272 px high, one above the other
    expect(beginsNow(['yes', 'part'], [box(100, 272), box(536, 272)], 915)).toBe(true);
    expect(beginsNow(['part', 'no'], [box(700, 272), box(1136, 272)], 915)).toBe(false);
  });
  it('side by side, still waits until both are half in sight', () => {
    expect(beginsNow(['yes', 'yes'], [box(300, 634), box(300, 634)], 900)).toBe(true);
    expect(beginsNow(['part', 'part'], [box(600, 634), box(600, 634)], 900)).toBe(false);
  });
});
