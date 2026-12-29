// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1: what a second reader found in the pull requests of 28 and 29 December when they were put together (integrate/overnight). Each test failed before its repair.
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { Instruments } from '../src/drive/Hud';
import { assistWords } from '../src/drive/notices';
import { costWords } from '../src/arena/inspect_words';
import { EchoPanel, WHEELS_NOTE, WHEELS_NOTE_LIVE } from '../src/game/panels/Panels';
import { LEARN } from '../src/game/panels/learn';
import { DISPLAYS } from '../src/ros/displays';
import { PadInUse, PadStop } from '../src/drive/pad';
import { HelpSheet } from '../src/drive/PauseSheet';
import { Builder } from '../src/workbench/Builder';
import { ResearchHome } from '../src/workbench/ResearchHome';
import { Results } from '../src/workbench/Results';
import { defaultSpec, empty, KNOB_NAMES, type ExperimentSpec } from '../src/workbench/spec';

const src = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf-8');

describe('two gamepads, and one that is gone', () => {
  const pad = (index: number, o: { t?: number; axes?: number[]; down?: number[] } = {}) => ({ index, connected: true, mapping: 'standard' as const, timestamp: o.t ?? 0, axes: o.axes ?? [0, 0],
    buttons: Array.from({ length: 17 }, (_, k) => ({ touched: false, pressed: !!o.down?.includes(k), value: o.down?.includes(k) ? 1 : 0 })) });
  it('the one that is held keeps the wheel, whatever trembles on the other one', () => {
    const use = new PadInUse<ReturnType<typeof pad>>();
    expect(use.pick([pad(0, { t: 100, axes: [0, -1] }), pad(1, { t: 50 })])).toMatchObject({ pad: { index: 0 }, other: true });
    expect(use.pick([pad(0, { t: 100, axes: [0, -1] }), pad(1, { t: 900, axes: [0.03, 0] })])).toMatchObject({ pad: { index: 0 }, other: false });   // (a stick held still has an old time)
    // B held on the first pad to drive again, and the second one is picked up: the hold goes on
    expect(use.pick([pad(0, { t: 100, down: [1] }), pad(1, { t: 1000, axes: [1, 0] })])).toMatchObject({ pad: { index: 0 }, other: false });
  });
  it('another one takes over when the first is at rest and it is really used, and that is said', () => {
    const use = new PadInUse<ReturnType<typeof pad>>(); use.pick([pad(0, { t: 10, axes: [0, -1] }), pad(1)]);
    expect(use.pick([pad(0, { t: 20 }), pad(1, { t: 30, axes: [0.05, 0.05] })])).toMatchObject({ pad: { index: 0 }, other: false });
    expect(use.pick([pad(0, { t: 20 }), pad(1, { t: 40, down: [0] })])).toMatchObject({ pad: { index: 1 }, other: true });
    expect(use.pick([pad(0, { t: 20 }), pad(1, { t: 40 })])).toMatchObject({ pad: { index: 1 }, other: false });
  });
  it('one that is gone is told once, so that nothing it held goes on', () => {
    const use = new PadInUse<ReturnType<typeof pad>>(); use.pick([pad(0, { t: 10, down: [1] })]);
    expect(use.pick([null])).toEqual({ pad: null, other: true });
    expect(use.pick([null])).toEqual({ pad: null, other: false });
    expect(use.pick([pad(0, { t: 90 })])).toMatchObject({ pad: { index: 0 }, other: true });
    expect(use.pick(undefined)).toEqual({ pad: null, other: true });
  });
  it('B held on a pad that drops out does not let COCO drive when it comes back', () => {
    // what the page does (PlayGame.tsx): on a change of pad, B begins anew
    const page = src('game/PlayGame.tsx');
    expect(page).toMatch(/if \(other\) \{[^}]*P\.was = \[\];[^}]*P\.b = new PadStop\(\); setHoldStart\(null\);/);
    const b = new PadStop(); b.press(0, true);
    expect(b.lift(60_000, true)).toBe('release');              // (what the old hold would do)
    expect(new PadStop().lift(60_000, true)).toBeNull();
  });
});

describe('what is said about picking up and putting down', () => {
  const a = (phase: string, reason = '') => ({ phase, reason });
  it('a grab is a grab; letting go that was broken off is not', () => {
    expect(assistWords(a('carry'), a('reach'), false)).toEqual({ says: 'COCO has it.', grabbed: true });
    // STOP or a drive key while COCO lets go: it goes on holding (coco_lab.grasp_assist), and STOP's own words stay
    expect(assistWords(a('carry', 'the person took the wheels, or STOP: still holding obj_dock'), a('release'), true)).toBeNull();
    expect(assistWords(a('carry', 'the person took the wheels, or STOP: still holding obj_dock'), a('release'), false)).toEqual({ says: 'COCO still holds it.' });
  });
  it('a grab that did not work says why, and an ordinary end says nothing', () => {
    expect(assistWords(a('idle', 'nothing within reach'), a('align'), false)).toEqual({ says: 'nothing within reach', refused: true });
    expect(assistWords(a('idle', 'x'.repeat(60)), a('align'), false)!.says).toBe(`${'x'.repeat(44)}…`);
    expect(assistWords(a('idle', 'put down'), a('release'), false)).toBeNull();
    expect(assistWords(a('idle'), a('align'), false)).toBeNull();
    expect(assistWords(a('carry'), a('carry'), false)).toBeNull();
    expect(assistWords(undefined, a('carry'), false)).toBeNull();
  });
});

describe('Drive’s instruments, held against docs/v10/DESIGN.md', () => {
  const css = src('drive/drive.css'), rule = (sel: string) => css.split('}').filter((r) => r.split('{')[0].split(',').some((s) => s.trim().endsWith(sel))).map((r) => r.split('{').at(-1)!).join(';');
  it('orange is COCO, its path and the main button: not the arrow to the goal, not a key', () => {
    for (const sel of ['.dr-goal > i', '.dr-joy kbd[data-down]', '.dr-joy.is-ghost[data-held] i', '.dr-joy.is-active[data-on] i', '.dr-throw']) expect([sel, /var\(--go\)/.test(rule(sel)), rule(sel).length > 0]).toEqual([sel, false, true]);
    expect(rule(".dr-mode[data-mode='auto'] i")).toMatch(/var\(--go\)/);   // (who drives then is COCO)
  });
  it('no button gets smaller under the mouse: a press at its edge would be let go beside it', () => {
    expect(css).not.toMatch(/:active[^{]*\{[^}]*(scale|transform: scale)\(/);
  });
  it('yaw is explained where it is shown: with a keyboard, in “How to drive”', () => {
    vi.stubGlobal('document', { activeElement: null });
    const help = (keys: boolean) => renderToStaticMarkup(h(HelpSheet, { keys, onBack: () => {}, onClose: () => {} }));
    expect(help(true)).toMatch(/Yaw is which way COCO faces/);
    expect(help(false)).not.toMatch(/Yaw/);
    vi.unstubAllGlobals();
    expect(css).toMatch(/@media \(pointer: coarse\) \{ \.dr-yaw \{ display: none; \} \}/);
    expect(renderToStaticMarkup(h(Instruments, { v: 0, max: 0.5, pose: [0, 0, 0], goal: null, mode: 'idle' }))).toContain('Yaw');
  });
  it('the design has them in its list of what stands over the world', () => {
    const drive = readFileSync(new URL('../../docs/v10/DESIGN.md', import.meta.url), 'utf-8');
    expect(drive).toMatch(/speed with its bar, who drives, yaw \(with a keyboard\) and how far the goal is and which way/);
  });
});

describe('Set up an experiment, after #141 and #145 were joined', () => {
  const text = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el).replace(/<[^>]+>/g, '|');
  const form = (spec: ExperimentSpec) => text(h(Builder, { spec, onSpec: () => {}, onRun: () => {}, start: null, run: null }));
  it('a number under “Make the robot less perfect” that cannot be read is named, as every other one is', () => {
    for (const [k, name] of Object.entries(KNOB_NAMES)) {
      const spec = { ...defaultSpec('control'), fidelity: { [k]: Number.NaN } } as ExperimentSpec;
      expect(empty(spec)).toBe(`“${name}” needs a number, or nothing.`);
      expect(form(spec)).toContain(name);
    }
    expect(empty(defaultSpec('control'))).toBe('');
  });
  it('the random seed stands only where it changes something: routes of one’s own', () => {
    const base = defaultSpec('planning'), own: ExperimentSpec = { ...base, scenarios: { kind: 'pairs', pairs: [] } }, set: ExperimentSpec = { ...base, scenarios: { kind: 'suite', id: 'depot-nav-100', version: 1 } };
    expect(form(own)).toMatch(/Name and seed\|.*\|Random seed\|/);
    for (const spec of [base, set, defaultSpec('fulltask')]) expect([form(spec).includes('|Random seed|'), /Name and seed|Name, seed/.test(form(spec))]).toEqual([false, false]);
  });
  it('a full task has nothing to watch again, so the column says what stands in it; a fleet starts from the beginning', () => {
    const run = (o: object) => ({ index: 0, algorithm: 'astar', scenario: 's', sweep: {}, success: true, status: 'delivered', metrics: {}, chain: 'c', fail_tick: null, ...o }) as never;
    const table = (family: 'fulltask' | 'multirobot', o: object, compareHref?: () => string) => {
      const spec = defaultSpec(family), plan = { spec: { ...spec, sweep: { params: [] }, metrics: [] }, scenarios: [{ id: 's' }], scenario_info: { kind: 'rounds' }, sweep_points: [], n_runs: 1 } as never;
      return text(h(Results, { spec, plan, records: [run(o)], summary: null, compareHref }));
    };
    expect(table('fulltask', {})).toContain('|Why it failed|');
    expect(table('fulltask', {})).not.toContain('Watch it');
    const fleet = table('multirobot', { success: false, status: 'deadlock', fail_tick: 120 }, () => '#');
    expect(fleet).toContain('|Watch it|'); expect(fleet).toContain('|Replay|'); expect(fleet).not.toContain('Replay from');
  });
  it('Research says what a block is, for routes, drives and rounds alike', () => {
    expect(text(h(ResearchHome))).toContain('Each block is one route, drive or round, done both ways:');
  });
});

describe('the speed COCO moves at is no command, and LIVE is no browser model', () => {
  const frame = { tick: 1, t: 1, pose: [0, 0, 0], v: 0.2, w: 0, source: 'goal', tf: null, ranges: new Float32Array(1), plan: null, goal: null, teleop: null, arm: null };
  const panel = (live: object | null) => renderToStaticMarkup(h(EchoPanel, { frame, info: { graph: { topics: [{ name: '/cmd_vel', type: 't' }], nodes: [] } }, echo: '/cmd_vel', onEcho: () => {}, map: null, occupancy: null, live } as never));
  it('under /cmd_vel stands where its numbers are from, in the model and in ROS 2', () => {
    expect(panel(null)).toContain(WHEELS_NOTE.slice(0, 40)); expect(panel({ graph: null })).not.toContain('browser model');
    expect(panel({ graph: null })).toContain(WHEELS_NOTE_LIVE);
  });
  it('the Plot and the local plan, too', () => {
    expect(LEARN.plot.live).toMatch(/\/odom/); expect(LEARN.plot.live).not.toMatch(/browser|the model/);
    expect(src('drive/Data.tsx')).toContain('live && LEARN[tab].live || LEARN[tab].text');
    const plan = DISPLAYS.find((d) => d.id === 'local_plan')!;
    expect([plan.source, /command/.test(plan.what.split('.')[0])]).toEqual(['/odom', false]);
    expect(src('drive/Data.tsx')).toContain('/cmd_vel in it is the speed COCO moved at');
  });
});

describe('Compare and “Look inside COCO”', () => {
  it('a method alone gets a second one also when one goes back to a goal of one’s own', () => {
    expect(src('compare/useCompare.ts')).toMatch(/if \(src\.kind === 'live'\) \{ setRoute\(null\); const nm = fitNames\(nextFamily, nextNames\); setNames\(nm\); run\(nm, /);
  });
  it('one move is one move', () => {
    const at = (f: number) => costWords({ kind: 'closed', h: null, f } as never, 'bfs');
    expect(at(1)).toContain('It is 1 move from the start'); expect(at(2)).toContain('It is 2 moves from the start');
  });
  it('a tab opens with what the model was really told, from whichever tab', () => {
    // “Make it believe it is 4 metres south” switches localisation off, and the Localise tab went on saying “Both ways, side by side”
    const scene = src('arena/sceneCore.ts');
    expect(scene).toMatch(/const sendConfig = useCallback\(\(choice: string\) => \{\n    told\.current\[choice\.slice\(0, choice\.indexOf\('='\)\)\] = choice\.slice\(choice\.indexOf\('='\) \+ 1\);/);
    expect(scene).toMatch(/if \(told\.current\['localise\.filter'\] === undefined\) sendConfig\('localise\.filter=both'\);/);
    expect(src('arena/InspectPage.tsx')).toMatch(/<LensControls key=\{m\.lens\} lens=\{m\.lens\} send=\{m\.sendConfig\} initial=\{m\.told\} \/>/);
  });
});
