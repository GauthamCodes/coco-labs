// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
// QA 2026-12-12: Play's floating joystick keeps its base where the thumb landed (it used to slide after the thumb).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { JOY, stickVector } from '../src/drive/Stick';

describe('QA 2026-12-12 Play joystick', () => {
  it('clamps the knob to the ring instead of moving the base', () => {
    const v = stickVector(0, -200);                       // the thumb 200 px above the base, travel 60
    expect(v.knob).toEqual([0, -JOY.travel]);
    expect(v.forward).toBeCloseTo(1, 9);
    expect(v.turn).toBe(0);
    const diag = stickVector(300, 300);
    expect(Math.hypot(...diag.knob)).toBeCloseTo(JOY.travel, 9);
    expect(Math.hypot(diag.forward, diag.turn)).toBeCloseTo(1, 9);
  });
  it('a dragged-back thumb returns the command towards zero at once (no wandering base to drag back)', () => {
    stickVector(0, -400);                                 // stateless: dragging far never changes where the base is
    expect(stickVector(0, -30).forward).toBeCloseTo((0.5 - JOY.dead) / (1 - JOY.dead), 9);
    expect(stickVector(0, -3)).toMatchObject({ forward: 0, turn: 0 });   // inside the 8 % dead zone
  });
  it('scales with the drawn ring (HUD scale --g1-s) and the component no longer nudges the base', () => {
    expect(stickVector(0, -90, 90).forward).toBeCloseTo(1, 9);
    const src = readFileSync('src/drive/Stick.tsx', 'utf-8');
    expect(src).not.toMatch(/bx \+=|by \+=/);
    expect(src).toMatch(/onLostPointerCapture/);
    expect(src).toMatch(/visibilitychange/);
  });
});

describe('QA 2026-12-12 LIVE entry points', () => {
  it('&live=1 opens the page that connects as the drive starts, and a round, which is the model’s own, leads there too', () => {
    expect(readFileSync('src/game/GameApp.tsx', 'utf-8')).toMatch(/get\('live'\) === '1'/);
    expect(readFileSync('src/game/PlayGame.tsx', 'utf-8')).toMatch(/if \(round\) open\('game=free&world=depot&live=1'\)/);
    expect(readFileSync('src/live/ConnectChecklist.tsx', 'utf-8')).toMatch(/live-open-play/);
  });
});
