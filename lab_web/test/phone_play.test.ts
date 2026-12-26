// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { opensDrive } from '../src/drive/start';
import { ALSO, challenges } from '../src/game/challenges';
import { haptic } from '../src/game/sound';
import { FrameGate } from '../src/play/phone';
describe('phone Play presentation',()=>{
 it('caps 120 Hz and 144 Hz callbacks at 60 rendered frames per second',()=>{
  for(const hz of [120,144]){
   const gate=new FrameGate();let drawn=0;
   for(let i=0;i<hz*10;i++)if(gate.due(i*1000/hz,60))drawn++;
   expect(drawn).toBe(600);
  }
 });
 it('allows 120 and resets after a hidden tab without a catch-up burst',()=>{
  const gate=new FrameGate();let drawn=0;
  for(let i=0;i<120;i++)if(gate.due(i*1000/120,120))drawn++;
  expect(drawn).toBe(120);gate.reset();
  expect(gate.due(100000,60)).toBe(true);
  expect(gate.due(100001,60)).toBe(false);
 });
});

/** A phone as a page sees it, held upright: what the page asked of it, in order, and what it gave. */
function phone({ touch = 5, short = 412, whole = true, turns = true }: { touch?: number; short?: number; whole?: boolean; turns?: boolean } = {}) {
  const asked: string[] = [], hear = new Set<() => void>();
  let upright = true, full: object | null = null;
  const turn = (to: boolean) => { if (upright === to) return; upright = to; for (const f of [...hear]) f(); };
  const orientation = {
    lock: vi.fn(async (to: string) => { asked.push(`lock ${to}`); if (!turns || (to === 'landscape' && !full)) throw new Error('refused'); if (to === 'landscape') turn(false); }),
    unlock: vi.fn(() => { asked.push('unlock'); }),
  };
  const doc = {
    get fullscreenElement() { return full; },
    documentElement: { requestFullscreen: vi.fn(async () => { asked.push('whole screen'); if (!whole) throw new TypeError('refused'); full = {}; }) },
    exitFullscreen: vi.fn(async () => { asked.push('out'); full = null; turn(true); }),   // the lock ends with the whole screen
  };
  vi.stubGlobal('navigator', { maxTouchPoints: touch, vibrate: vi.fn() });
  vi.stubGlobal('screen', { width: short, height: short * 2.2, orientation });
  vi.stubGlobal('document', doc);
  vi.stubGlobal('window', { localStorage: { getItem: () => null } });
  vi.stubGlobal('matchMedia', (q: string) => ({ get matches() { return q.includes('portrait') ? upright : touch > 0; }, addEventListener: (_: string, f: () => void) => hear.add(f), removeEventListener: (_: string, f: () => void) => hear.delete(f) }));
  return { asked, doc, orientation, upright: () => upright, full: () => !!full };
}
let play: typeof import('../src/play/phone');
beforeEach(async () => { vi.resetModules(); play = await import('../src/play/phone'); });
afterEach(() => vi.unstubAllGlobals());

describe('V10: driving on a phone held sideways', () => {
  it('one tap takes the whole screen and then turns it', async () => {
    const p = phone();
    await expect(play.enterPhonePlay()).resolves.toBe(true);
    expect(p.asked).toEqual(['whole screen', 'lock landscape']);
    expect([p.upright(), play.isTurning()]).toEqual([false, null]);
  });
  it('both are asked for in the tap itself, before anything else can happen', () => {
    const p = phone();
    void play.enterPhonePlay();
    expect(p.asked).toEqual(['whole screen']);   // (a browser allows it only while the tap is being heard)
    expect(play.isTurning()).not.toBeNull();
  });
  it('a browser that refuses, or cannot, leaves the phone as it is and the drive is told so', async () => {
    const p = phone({ whole: false, turns: false });
    await expect(play.enterPhonePlay()).resolves.toBe(false);
    expect(p.asked).toEqual(['whole screen', 'lock landscape']);
    const old = phone();
    Object.assign(old.doc.documentElement, { requestFullscreen: undefined }); Object.assign(old.orientation, { lock: undefined });
    await expect(play.enterPhonePlay()).resolves.toBe(false);
  });
  it('a tablet gets the whole screen and is not turned, a computer neither', async () => {
    const tablet = phone({ short: 768 });
    await expect(play.enterPhonePlay()).resolves.toBe(true);
    expect([tablet.asked, tablet.upright(), play.isHandset()]).toEqual([['whole screen'], true, false]);
    const desk = phone({ touch: 0, short: 900 });
    await expect(play.enterPhonePlay()).resolves.toBe(true);
    expect(desk.asked).toEqual([]);
  });
  it('who would rather drive upright is not turned any more', async () => {
    const p = phone();
    play.driveUpright();
    await expect(play.enterPhonePlay()).resolves.toBe(true);
    expect([p.asked, p.upright()]).toEqual([['whole screen'], true]);
  });
  it('a page to read gives both back, and one where nobody has driven asks for nothing', async () => {
    const p = phone();
    await play.leavePhonePlay();
    expect(p.asked).toEqual([]);
    await play.enterPhonePlay(); p.asked.length = 0;
    await play.leavePhonePlay();
    expect(p.asked).toEqual(['out', 'lock any']);
    expect([p.upright(), p.full()]).toEqual([true, false]);
    // the app on a home screen turns without the whole screen; where not even 'any' is granted, the lock is given up
    p.orientation.lock.mockRejectedValue(new Error('no')); p.asked.length = 0;
    await play.leavePhonePlay();
    expect(p.asked).toEqual(['unlock']);
  });
  it('leaving while it is still on its way does not leave the phone stuck sideways', async () => {
    const p = phone();
    const going = play.enterPhonePlay(), left = play.leavePhonePlay();
    await expect(going).resolves.toBe(false); await left;
    expect(p.asked).not.toContain('lock landscape');
    expect([p.upright(), p.full()]).toEqual([true, false]);
    // and one drive after another needs no way out in between
    await play.enterPhonePlay(); p.asked.length = 0;
    await play.enterPhonePlay();
    expect([p.asked, p.upright()]).toEqual([['lock landscape'], false]);
  });
  it('every page asks for it in one place, whichever way it was reached, and so does every link into a drive', () => {
    const main = readFileSync('src/main.tsx', 'utf-8');
    expect(main).toContain('if (!opensDrive(params)) void leavePhonePlay();');
    expect(main).toContain('if (opensDrive(entryRoute(url))) void enterPhonePlay();');
    const words = (q: string) => opensDrive(new URLSearchParams(q));
    for (const drive of [...challenges('').map((c) => c.href.slice(1)), ...ALSO('').map((c) => c.href.slice(1)), 'view=play&game=free&world=depot', 'view=play&game=free&live=1']) expect(words(drive), drive).toBe(true);
    for (const page of ['', 'view=play', 'view=learn', 'view=learn&lesson=drift-and-kidnap', 'view=ros2', 'view=fleet']) expect(words(page), page).toBe(false);
  });
});

it('COCO makes the phone vibrate only when the setting allows it, and draws 60 pictures a second unless more are chosen', () => {
  phone();
  haptic('grab', true); expect(navigator.vibrate).toHaveBeenCalledTimes(1);
  haptic('contact', false); expect(navigator.vibrate).toHaveBeenCalledTimes(1);
  expect(play.phoneFrameCap()).toBe(60);
});
