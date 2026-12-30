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
import { Instruments } from '../src/drive/Hud';
import { HelpSheet } from '../src/drive/PauseSheet';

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
    const html = renderToStaticMarkup(h(Instruments, { v: 0.1, max: 0.5, pose: [0, 0, 0], goal: null, mode: 'manual', live: 'Simulation running at 0.5× real time' }));
    expect(html.indexOf('data-testid="v8-sim-speed"')).toBeGreaterThan(html.indexOf('data-testid="mode-chip"'));
    expect(html.slice(html.indexOf('class="dr-dial"'), html.indexOf('class="dr-read"'))).not.toContain('Simulation running');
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
});
