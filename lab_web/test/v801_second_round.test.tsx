// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1, 30 December 2026: the second round of #142 (Drive in the game look of G1, sideways only on a phone), joined with the rest. What was wrong between the two,
 * and on the tablets and small windows that nobody had tried it on. The same in a real browser, at twenty sizes: tools/v801/controls_check.mjs.
 */
import { createElement as h } from 'react';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Instruments, ThumbButton } from '../src/drive/Hud';
import { HelpSheet } from '../src/drive/PauseSheet';
import { press } from '../src/drive/press';
import { TurnPhone } from '../src/drive/Turn';
import { linesFor } from '../src/ros/rosout';

const src = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf-8');
const css = src('drive/drive.css'), game = src('game/PlayGame.tsx');

describe('the second round of Drive’s look, joined', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('nobody drives upright any more, so nothing remembers it', () => {
    expect(src('play/phone.ts')).not.toMatch(/driveUpright|drivesUpright/);
    expect(css).not.toMatch(/dr-turn-up|dr-bar/);
  });
  it('a phone turned upright while driving: neither Pause nor the map shows through the words that ask to turn it back', () => {
    expect(css).toMatch(/\.dr\[data-wait\] :is\(\.dr-hud, \.dr-scrim, \.dr-sheet, \.dr-plan\) \{ visibility: hidden; opacity: 0; \}/);
  });
  it('what loads stands where the line stands, between the instruments and the label, and not over “Browser model”', () => {
    expect(css).toMatch(/\.dr-get, \.dr-notes \{ top: var\(--mid-top\); right: var\(--mid-right\); left: var\(--mid-left\); \}/);
    expect(css).not.toMatch(/\.dr-get \{[^}]*(left: 50%|translateX)/);
  });
  it('the dial does not jump when the words under it change: their column has a width of its own', () => {
    expect(css).toMatch(/\.dr-gauge \{ display: grid; grid-template-columns: var\(--map\) var\(--inst\);/);
  });
  it('View, C and a gamepad’s Y do the same, also in the view that RViz has', () => {
    expect(game).toMatch(/const changeView = \(\) => \{ if \(view === 'sim'\) toggleView\(\); else cycleCam\(\); \};/);
    expect(game).toMatch(/e\.code === 'KeyC'\) changeView\(\)/);
    expect(game).toMatch(/if \(edge\(3\)\) changeView\(\)/);
    expect(game).toMatch(/kind="view"[^\n]*onPress=\{changeView\}/);
  });
  it('how fast Gazebo runs stands under who drives, not in the dial, where it ran into the map', () => {
    const html = renderToStaticMarkup(h(Instruments, { v: 0.1, max: 0.5, pose: [0, 0, 0], goal: null, mode: 'manual', live: 'Simulation running at 0.5× real time' })).replace(/<!--.*?-->/g, '');
    expect(html.indexOf('data-testid="v8-sim-speed"')).toBeGreaterThan(html.indexOf('data-testid="mode-chip"'));
    expect(html.slice(html.indexOf('class="dr-dial"'), html.indexOf('class="dr-read"'))).not.toContain('Simulation running');
    // the real stack showed it: on a phone the whole sentence took four lines and reached the stick
    expect(html).toContain('<span>Simulation running at </span>0.5× real time</li>');
    expect(css).toMatch(/\.dr-sim > span \{ position: absolute; width: 1px;/);
  });
  it('“How to drive” names what stands on the screen now: the dial beside the map, View, and ROS 2', () => {
    vi.stubGlobal('document', { activeElement: null });
    const help = (keys: boolean) => renderToStaticMarkup(h(HelpSheet, { keys, onBack: () => {}, onClose: () => {} }));
    expect(help(true)).toMatch(/Beside the map is COCO’s speed, on a dial that is full at its top speed, and under it who drives\./);
    expect(help(true)).toMatch(/View, or C, looks from behind COCO, from above, or freely\./);
    expect(help(true)).toMatch(/<dt>ROS 2<\/dt><dd>[^<]*P opens it, too\./);
    for (const said of [help(true), help(false)]) { expect(said).not.toMatch(/with a bar|upright/i); expect(said).toMatch(/View/); expect(said).toMatch(/<dt>ROS 2<\/dt>/); }
    expect(help(false)).not.toMatch(/P opens it/);
  });

  // what two readers found who had not seen it before (31 December)
  it('View, Map and ROS 2 are called what is written on them, for whoever steers by voice, and the camera has the name that Pause gives it', () => {
    const name = (kind: 'view' | 'map', keys: boolean, cam?: string) => renderToStaticMarkup(h(ThumbButton, { kind, keys, cam, onPress: () => {} })).replace(/<svg.*?<\/svg>|<!--.*?-->|<[^>]+>/g, '');
    expect(name('view', false)).toBe('View: change the camera (now behind COCO)');
    expect(name('view', true, 'sim')).toBe('View C: change the camera (now the engineer’s view)');   // (its key stands on it, too)
    expect(name('map', false)).toMatch(/^Map: /);
  });
  it('the unit of the speed is said once', () => {
    const html = renderToStaticMarkup(h(Instruments, { v: 0, max: 0.5, pose: null, goal: null, mode: 'idle' }));
    expect(html).toContain('metres a second</span>');
    expect(html).toMatch(/<abbr title="metres a second" aria-hidden="true">m\/s<\/abbr>/);
  });
  it('while a phone is to be turned only STOP does anything: Esc and Start opened the drive again behind the words', () => {
    expect(game).toMatch(/stop\(\);\n\s+return;\n\s+\}\n\s+if \(asked\) return;\n\s+if \(e\.code === 'Escape'\)/);
    expect(game).toMatch(/if \(edge\(9\) && !asked\)/);
    expect(game).toMatch(/turn\.wait === 'ask' && !p\.paused\) openPage\('pause'\); \}, \[turn\.wait, p\.paused, started\]\)/);
  });
  it('and a screen reader hears that the phone is to be turned', () => {
    const html = renderToStaticMarkup(h(TurnPhone, { turn: { wait: 'ask', refused: false, again: () => {} } }));
    expect(html).toMatch(/<section class="dr-turn" role="dialog" tabindex="-1" aria-labelledby="turn-title" aria-describedby="turn-says"/);
    expect(src('drive/Turn.tsx')).toMatch(/box\.current\?\.focus/);
  });
  it('a race takes no goal, by M neither', () => {
    expect(game).toMatch(/e\.code === 'KeyM'\) \{ if \(racing\) say\('This is a race: you drive\.'\); else setMapOpen/);
  });
  it('a long name of one’s own world stays between the dial and the label', () => {
    expect(css).toMatch(/\.dr-obj \{ pointer-events: none; box-sizing: border-box; max-width: 100%; margin: 0; overflow: hidden; text-overflow: ellipsis;/);
  });
  it('the map can be closed with its button on every tablet: the legend takes no presses, and stands under the map where there is no room beside it', () => {
    expect(css).toMatch(/\.dr-legend \{ pointer-events: none;/);
    expect(css).toMatch(/@media \(max-width: 1130px\) and \(min-height: 481px\) and \(orientation: landscape\) \{[^@]*\.dr-legend \{ top: auto;/);
  });
  it('Help says how a phone is held', () => {
    expect(src('pages/Help.tsx')).toContain('Hold a phone sideways, put your left thumb down on the left half of the screen and drag.');
  });

  // what the testers found: with real ROS 2, by keyboard, and on enlarged pages (31 December)
  it('with real ROS 2 the page says that COCO does not answer, above every other message, in Pause and while a phone is to be turned', () => {
    expect(game).toMatch(/unheard \? <p data-testid="live-unheard">\{unheard\}<\/p> : busy \?/);
    expect(game).toContain('COCO has not answered STOP. It is sent again when the connection is back.');
    expect(game).toMatch(/<PauseSheet live=\{liveOn\} note=\{goesOn\}/);
    const upright = renderToStaticMarkup(h(TurnPhone, { turn: { wait: 'ask', refused: false, again: () => {} }, note: 'COCO keeps going in Gazebo while this page is open. Press STOP to stop it.' }));
    expect(upright).toContain('<p role="note">COCO keeps going in Gazebo');
  });
  it('STOP pressed right after it was let go is sent, and what is held then drives as soon as Gazebo says that it is off', () => {
    expect(game).toMatch(/return L \? L\.latched && !L\.releasing : stopFirst\.current/);
    expect(game).toMatch(/if \(!latched \|\| !isStopped\(\)\) stop\(\);/);
    expect(game).toMatch(/if \(heldBack\.current\) \{ if \(stick\.current\[0\]/);
    expect(game).toMatch(/L\.latched && !L\.releasing && performance\.now\(\) - stopHint/);   // ("COCO is stopped" only when it is)
  });
  it('one path of Nav2’s is one line in the log, however many ticks carry it', () => {
    const way: [number, number][] = [[0, 0], [1, 0]], plan = { search_id: 0, planner: 'Nav2', goal: [1, 0] as [number, number], tick: 0, status: 'found', summary: {}, waypoints: way };
    const at = (k: number, plans: (typeof plan)[]) => ({ tick: k, t_world: k / 10, source: 'planner', blocked: false, arrived: false, stopLatched: false, plans, pose: [0, 0, 0] as [number, number, number] });
    const found = (prev: Parameters<typeof linesFor>[0], cur: Parameters<typeof linesFor>[1]) => linesFor(prev, cur, null, null, { resolution: 0.05 }).filter((l) => /path found/.test(l.msg)).length;
    expect(found(null, at(0, [plan]))).toBe(1);
    expect(found(at(0, [plan]), at(1, [{ ...plan, tick: 1 }]))).toBe(0);
    expect(found(at(1, [plan]), at(2, [{ ...plan, waypoints: [[0, 0], [2, 0]] }]))).toBe(1);
  });
  it('the dial says 0 while COCO is stopped and after a round, and the words name the gamepad’s own button', () => {
    expect(game).toMatch(/const v = !liveOn && \(latched \|\| over\) \? 0 : tick\?\.v \?\? 0;/);
    expect(game).toContain("padOn ? 'COCO is stopped. Hold B for a moment to drive again.'");
  });
  it('R lets COCO drive again beside an open page too, as the sign says', () => {
    expect(game.indexOf("if (e.code === 'KeyR' && started && latched)")).toBeGreaterThan(0);
    expect(game.indexOf("if (e.code === 'KeyR' && started && latched)")).toBeLessThan(game.indexOf("if (started && p.paused && page === 'pause' && !e.repeat)"));
  });
  it('the map can be used without a mouse, and how is said', () => {
    const plan = src('drive/Plan.tsx');
    expect(plan).toMatch(/tabIndex=\{0\} role="application" aria-label="[^"]*With the arrow keys a cross moves, and Enter chooses its place"/);
    expect(plan).toMatch(/e\.preventDefault\(\); e\.stopPropagation\(\);/);
    vi.stubGlobal('document', { activeElement: null });
    expect(renderToStaticMarkup(h(HelpSheet, { keys: true, onBack: () => {}, onClose: () => {} }))).toMatch(/with a click, or with the arrow keys and Enter\. Then press G/);
  });
  it('no key of Pause is wider than its page: its columns may shrink, and the cameras go on in a second row', () => {
    expect(css).not.toMatch(/\.dr-list\[data-pause\] \{[^}]*1fr 1fr/);
    expect(css).toMatch(/\.dr-list\[data-pause\] \.dr-camera \{ flex-wrap: wrap;/);
  });

  // what the phone's tester found (31 December)
  it('a second finger presses a button while the first one holds the stick: it counts when it lifts on the button it went down on, once', () => {
    let hits = 0; const b = press(() => { hits += 1; }), stopped = vi.fn();
    const lift = (x: number, y: number) => b.onTouchEnd({ changedTouches: [{ clientX: x, clientY: y }], currentTarget: { getBoundingClientRect: () => ({ left: 100, top: 50, right: 160, bottom: 110 }) }, cancelable: true, preventDefault: stopped } as unknown as Parameters<typeof b.onTouchEnd>[0]);
    lift(130, 80); expect([hits, stopped.mock.calls.length]).toEqual([1, 1]);   // (and the browser makes no click of it)
    lift(170, 80); lift(130, 120); expect([hits, stopped.mock.calls.length]).toEqual([1, 1]);   // slid off
    b.onClick(); expect(hits).toBe(2);   // a mouse, a key, an assistive click
    const hud = src('drive/Hud.tsx');
    for (const act of ['onData', 'onPause', 'onPress']) expect(hud).toContain(`{...press(${act})}`);
    expect(hud.match(/onClick=\{(\w+)\}/g)).toEqual(['onClick={onAgain}']);   // ("Start again" when a start takes long: nobody drives then)
  });
  it('Map does nothing while COCO is getting ready: there is no map yet, and a start that fails has to be seen', () => {
    expect(game).toMatch(/kind="map" keys=\{keys\} onPress=\{\(\) => \{ if \(started\) setMapOpen\(true\);/);
  });
  it('each part of the ROS 2 data begins at its top, and a small phone leaves the long half of a result out', () => {
    expect(src('drive/Data.tsx')).toMatch(/<div key=\{tab\} className="dr-data-body"/);
    expect(src('drive/Challenges.tsx')).toMatch(/<span className="dr-extra"> \{resultMore\(a\)\}<\/span>/);
  });

  // what the tester of tablets and small windows found (31 December); measured at twenty-one sizes by tools/v801/controls_check.mjs
  it('the data beside the world covers the instruments whole, shows all its five parts on a tablet, and a result beside it is short', () => {
    expect(css).toMatch(/\.dr-hud\[data-dock\] \.dr-gauge \{ visibility: hidden; \}/);
    expect(css).toMatch(/@media \(min-width: 761px\) and \(max-width: 900px\) \{ \.dr-data header \{ gap: 10px; padding: 0 12px; \} \.dr-data \[role='tablist'\] \{ gap: 9px; \} \}/);
    expect(css).toMatch(/\.dr-hud\[data-dock\] \.dr-note\[data-wide\] \.dr-extra \{ display: none; \}/);
  });
  it('in a narrow window View and Map stand above STOP, not on COCO', () => {
    expect(css).toMatch(/@media \(max-width: 640px\) and \(orientation: portrait\) \{\n\s+\.dr-thumb\[data-kind='view'\] \{[^}]*bottom: calc\(var\(--foot\) \+ 14px\);/);
  });
  it('a map that showed the whole floor shows the whole floor when the window gets smaller', () => {
    expect(src('drive/Plan.tsx')).toMatch(/const again = \(\) => \{ const was = all\.current; setView\(\(v\) => \(was \? whole\(\) : v\)\); \};/);
  });

  it('the new look costs no time at the start of a drive: the dial is drawn on a sheet of its own, and the little map in ordinary memory', () => {
    expect(css).toMatch(/\.dr-dial \{ will-change: transform;/);
    const plan = src('drive/Plan.tsx'), mini = plan.slice(plan.indexOf('export function MiniPlan'), plan.indexOf('export function FullPlan'));
    expect(mini).toContain("c.getContext('2d', { willReadFrequently: true })");
  });
});
