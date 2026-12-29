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
import { bot, of, one } from './bot';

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
    expect(help(true)).toMatch(/The arrow shows where the goal is, seen from COCO: up is straight ahead\./);   // (not from the camera)
    expect(help(true)).toMatch(/Start pauses, and closes the map\./);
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

describe('Build: an inertia at the edge of what a real body can have', () => {
  // what check_urdf and gz sdf -p said about these very files: docs/v8.0.1/data/urdf_readers.txt; how often gz-math refuses one: data/gz_edge.txt
  const inertia = (k: Record<string, number>, mass = 1) => `<inertial><mass value="${mass}"/><inertia ixx="${k.ixx}" iyy="${k.iyy}" izz="${k.izz}" ixy="${k.ixy ?? 0}" ixz="${k.ixz ?? 0}" iyz="${k.iyz ?? 0}"/></inertial>`;
  const shape = '', readers = readFileSync(new URL('../../docs/v8.0.1/data/urdf_readers.txt', import.meta.url), 'utf-8').split('\n');
  const gazebo = (name: string) => readers.find((l) => l.startsWith(name))!.split('| gz ')[1].split(' ')[0];
  const rod = { ixx: 0.7696, iyy: 0.64, izz: 0.5904, ixy: -0.288, ixz: -0.3072, iyz: -0.384 };   // a rod along (0.48, 0.6, 0.64)
  it('a rod along the link’s axes is taken by both', () => {
    expect(gazebo('rod along an axis (0 1 1)')).toBe('ok');
    one(bot({ b: inertia({ ixx: 0, iyy: 1, izz: 1 }) + shape }), 'warning', 4, /one of its principal moments is zero, as for a thin rod\. ROS and Gazebo take it/);
  });
  it('a rod that stands aslant may be refused by Gazebo, and what helps is said', () => {
    expect(gazebo('rod turned, 0.48 0.6 0.64')).toBe('ERROR');
    one(bot({ b: inertia(rod) + shape }), 'warning', 4, /one of its principal moments is zero.*ROS takes it, but Gazebo works the moments out with some rounding, and refuses about every second robot like this\. A small moment instead of zero helps: a millionth of the largest is enough/);
    // with that little moment nothing is said any more (I + t·uuᵀ)
    const u = [0.48, 0.6, 0.64], t = 1e-6, more = { ixx: rod.ixx + t * u[0] ** 2, iyy: rod.iyy + t * u[1] ** 2, izz: rod.izz + t * u[2] ** 2, ixy: rod.ixy + t * u[0] * u[1], ixz: rod.ixz + t * u[0] * u[2], iyz: rod.iyz + t * u[1] * u[2] };
    expect(of(bot({ b: inertia(more) + shape }))).toEqual([]);
  });
  it('a plate without thickness, too: its largest moment is the other two together', () => {
    one(bot({ b: inertia({ ixx: 1.2304, iyy: 1.36, izz: 1.4096, ixy: 0.288, ixz: 0.3072, iyz: 0.384 }) + shape }), 'warning', 4, /its largest principal moment is as large as the other two together, as for a plate without thickness.*Gazebo works the moments out.*A little less helps/);
    expect(of(bot({ b: inertia({ ixx: 1, iyy: 1, izz: 2 }) + shape }))).toEqual([]);   // (along the axes both take it: “inertia 1 1 2”)
    expect(gazebo('inertia 1 1 2 ')).toBe('ok');
  });
  it('two weights at points, fixed together: by where the second one stands', () => {
    const pair = (at: string) => of(bot({ a: inertia({ ixx: 0, iyy: 0, izz: 0 }) + shape, b: inertia({ ixx: 0, iyy: 0, izz: 0 }, 0.1) + shape, type: 'fixed', axis: '', limit: '', joint: `<origin xyz="${at}"/>` })).filter(([, , m]) => /principal moment/.test(m as string)).map(([level, , m]) => [level, /ROS takes it, but Gazebo/.test(m as string)]);
    expect([gazebo('weights of 1 and 0.1 kg, 0.15 0 0 '), pair('0.15 0 0')]).toEqual(['ok', [['warning', false]]]);
    expect([gazebo('weights of 1 and 0.1 kg, 0.12 0.03 0.05'), pair('0.12 0.03 0.05')]).toEqual(['ERROR', [['warning', true]]]);
  });
  it('limits the wrong way round are swapped by Gazebo for a sliding joint as for a turning one', () => {
    expect(readers.find((l) => l.startsWith('prismatic, lower above upper'))).toMatch(/gz ok .*switching the two/);
    for (const type of ['prismatic', 'revolute']) one(bot({ type, limit: '<limit lower="0.2" upper="0.1" effort="1" velocity="1"/>' }), 'warning', 7, /lower limit 0\.2 is above upper limit 0\.1\. ROS takes the file, and Gazebo swaps the two/);
  });
  it('the other sizes that Build only warns about are read by both', () => {
    for (const k of ['box side zero', 'ball of radius zero', 'ball of a negative radius', 'cylinder of a negative radius', 'cylinder of length zero', 'negative box']) expect([k, /check_urdf ok/.test(readers.find((l) => l.startsWith(k))!), gazebo(k)]).toEqual([k, true, 'ok']);
  });
});
