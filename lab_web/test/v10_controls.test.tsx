// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * The controls of Drive, after the look and the faults of 2026-12-28: a gamepad's stick with a scaled radial dead zone, the
 * pad that was used last, keys that were held when a page or the map opened, and the instruments over the world. MODEL.
 */
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ActionButton, Corner, DIAL_ARC, goalReadout, Instruments, ThumbButton, yawDegrees } from '../src/drive/Hud';
import { HeldKeys } from '../src/drive/held';
import { PAD_DEAD, PadDrive, PadStop, padDrive, pickPad, scaledRadial } from '../src/drive/pad';
import { Stick, stickVector } from '../src/drive/Stick';

type Pad = Parameters<typeof padDrive>[0];
const pad = (axes: number[], o: { rt?: number; lt?: number; t?: number; pressed?: number[] } = {}): Pad => ({
  axes, timestamp: o.t ?? 0, connected: true, mapping: 'standard',
  buttons: Array.from({ length: 17 }, (_, k) => ({ touched: false, pressed: !!o.pressed?.includes(k), value: k === 7 ? o.rt ?? 0 : k === 6 ? o.lt ?? 0 : o.pressed?.includes(k) ? 1 : 0 })),
});

describe('a gamepad: scaled radial dead zone (gamedeveloper.com, "Doing thumbstick dead zones right")', () => {
  it('a stick resting a little off centre does not drive', () => {
    expect(scaledRadial(0.1, -0.1)).toEqual([0, 0]);
    expect(padDrive(pad([0.08, 0.09]))).toMatchObject({ forward: 0, turn: 0 });
  });
  it('a stick pushed slightly diagonally drives both ways: no snapping to forward or to turning only', () => {
    // axis by axis with 0.12, (0.1, -0.2) turned nothing and drove forward only
    const d = padDrive(pad([0.1, -0.2]));
    expect(d.forward).toBeGreaterThan(0);
    expect(d.turn).toBeLessThan(0);
    expect(d.turn / d.forward).toBeCloseTo(-0.5, 5);
  });
  it('ramps smoothly from the edge of the dead zone and reaches exactly 1 at full deflection', () => {
    const just = scaledRadial(0, -(PAD_DEAD + 0.01));
    expect(Math.hypot(...just)).toBeLessThan(0.02);
    expect(scaledRadial(0, -1)).toEqual([0, -1]);
    const corner = scaledRadial(1, 1);   // a square gate's corner is not more than full
    expect(Math.hypot(...corner)).toBeCloseTo(1, 6);
  });
  it('forward is up, a left push turns left (positive), and the triggers are throttle and brake', () => {
    expect(padDrive(pad([0, -1]))).toMatchObject({ forward: 1, turn: 0 });
    expect(padDrive(pad([-1, 0]))).toMatchObject({ forward: 0, turn: 1 });
    expect(padDrive(pad([0, 0], { rt: 0.6, lt: 0.1 })).forward).toBeCloseTo(0.5, 6);
    expect(padDrive(pad([0, 0], { lt: 1 })).forward).toBe(-1);
  });
});

describe('which gamepad drives', () => {
  it('the one used last, not the first in the list', () => {
    const idle = pad([0, 0], { t: 10 }), used = pad([0, -1], { t: 500 });
    expect(pickPad([idle, used])).toBe(used);
    expect(pickPad([null, idle, null])).toBe(idle);
    expect(pickPad([null])).toBeNull();
    expect(pickPad([{ ...used, connected: false }, idle])).toBe(idle);
  });
});

describe("a gamepad's B: STOP at once, and driving again only after a hold, as STOP on a touch screen", () => {
  it('a panicked double press stops and stays stopped (B used to let go on the second press)', () => {
    const b = new PadStop();
    expect(b.press(1000, false)).toBe('stop');
    expect(b.lift(1080, true)).toBeNull();
    expect(b.press(1150, true)).toBeNull();
    expect(b.lift(1230, true)).toBeNull();
  });
  it('held for 0.6 s while stopped, it lets COCO drive again when it is let go', () => {
    const b = new PadStop();
    b.press(0, false); b.lift(100, true);
    expect(b.press(2000, true)).toBeNull();
    expect(b.held(2700)).toBe(true);
    expect(b.lift(2700, true)).toBe('release');
    expect(b.held(2800)).toBe(false);
  });
  it('a stop by another hand in the middle of a hold is not undone by the lift', () => {
    const b = new PadStop();
    expect(b.press(0, true)).toBeNull();       // stopped already (the keyboard), and B goes down to drive again
    expect(b.lift(900, false)).toBeNull();     // somebody let it go meanwhile: B's lift does nothing
  });
});

describe('keys held when a page, the map or the data opened', () => {
  it("a key's own repeats do not drive again under the map; lifting it and pressing it again does", () => {
    const h = new HeldKeys();
    expect(h.press('KeyW', false)).toBe(true);
    expect(h.dirs()).toEqual({ forward: 1, turn: 0 });
    h.drop();                                   // the map opens: let go of everything
    expect(h.dirs()).toEqual({ forward: 0, turn: 0 });
    expect(h.press('KeyW', true)).toBe(false);  // the key is still down, and repeats
    expect(h.dirs()).toEqual({ forward: 0, turn: 0 });
    h.release('KeyW');
    expect(h.press('KeyW', false)).toBe(true);
    expect(h.dirs()).toEqual({ forward: 1, turn: 0 });
  });
  it('a key pressed fresh after the drop drives, and the arrows mean the same as WASD', () => {
    const h = new HeldKeys();
    h.press('KeyW', false); h.drop();
    expect(h.press('ArrowLeft', false)).toBe(true);
    expect(h.dirs()).toEqual({ forward: 0, turn: 1 });
    expect(h.press('KeyQ', false)).toBe(false);
    expect(h.letters()).toEqual(['A']);
  });
  it('W and the up arrow held together: letting go of one keeps COCO driving on the other', () => {
    const h = new HeldKeys();
    h.press('KeyW', false); h.press('ArrowUp', false); h.release('ArrowUp');
    expect(h.dirs()).toEqual({ forward: 1, turn: 0 });   // the set of directions forgot that W was still down
  });
  it('a key that misses its release (the window lost the focus) is not stuck', () => {
    const h = new HeldKeys();
    h.press('KeyD', false); h.clear();
    expect(h.size).toBe(0);
    expect(h.press('KeyD', true)).toBe(true);   // a repeat after a clear is a key that is down: it was not dropped
  });
});

describe('the instruments over the world', () => {
  it('yaw is ROS’s: 0° along x, counter-clockwise positive, shown from 0 to 359', () => {
    expect(yawDegrees(0)).toBe(0);
    expect(yawDegrees(Math.PI / 2)).toBe(90);
    expect(yawDegrees(-Math.PI / 2)).toBe(270);
    expect(yawDegrees(2 * Math.PI - 0.001)).toBe(0);
  });
  it('the goal: how far, and which way from where COCO faces (up is straight ahead, positive is to the left)', () => {
    expect(goalReadout([0, 0, 0], null)).toBeNull();
    const ahead = goalReadout([1, 1, Math.PI / 2], [1, 5])!;
    expect(ahead.metres).toBeCloseTo(4, 6);
    expect(ahead.turn).toBeCloseTo(0, 6);
    const left = goalReadout([0, 0, 0], [0, 3])!;
    expect(left.turn).toBeCloseTo(90, 6);
    const behind = goalReadout([0, 0, 0], [-2, 0])!;
    expect(Math.abs(behind.turn)).toBeCloseTo(180, 6);
  });
  it('shows speed against COCO’s real limit, yaw, who drives and the goal, each with words for a screen reader', () => {
    const html = renderToStaticMarkup(<Instruments v={0.25} max={0.5} pose={[0, 0, Math.PI / 2]} goal={[0, 2]} mode="manual" />);
    expect(html).toContain('data-testid="speed"');
    expect(html).toContain('0.25');
    expect(html).toMatch(/aria-valuenow="50"/);
    expect(html).toContain('aria-valuetext="half of COCO’s top speed"');
    expect(html).toContain('90°');
    expect(html).toMatch(/You drive/);
    expect(html).toMatch(/2\.0\s*m/);
    expect(html).toContain('data-testid="mode-chip"');
    expect(html).toContain('data-mode="manual"');
  });
  it('invents nothing the model does not have: no battery, no goal when there is none', () => {
    const html = renderToStaticMarkup(<Instruments v={0} max={0.5} pose={null} goal={null} mode="idle" />);
    expect(html).not.toMatch(/battery|charge|%/i);
    expect(html).not.toContain('data-testid="goal-readout"');
    expect(html).not.toMatch(/\d+°/);
  });
  it('a speed past the limit (a slope, LIVE) fills the bar and no more', () => {
    const html = renderToStaticMarkup(<Instruments v={-0.9} max={0.5} pose={null} goal={null} mode="manual" />);
    expect(html).toMatch(/aria-valuenow="100"/);
    expect(html).toContain('aria-valuetext="COCO’s top speed"');
    expect(html).toMatch(/back/);
  });
});

describe('the stick', () => {
  it('keeps its dead zone and its full deflection (unchanged)', () => {
    expect(stickVector(2, 2)).toMatchObject({ forward: 0, turn: 0 });
    expect(stickVector(0, -200)).toMatchObject({ forward: 1, turn: 0 });
  });
  it('lights the keys that are held, and says so for a screen reader only once', () => {
    const html = renderToStaticMarkup(<Stick enabled keys pressed={['W', 'D']} onChange={() => {}} />);
    expect((html.match(/data-down="true"/g) ?? []).length).toBe(2);
  });
});

describe('the look stays in the one design', () => {
  const css = readFileSync(new URL('../src/drive/drive.css', import.meta.url), 'utf8');
  it('pressed states darken, never glow, and the button stays as large as it was', () => {
    // (they shrank to 95 %: a mouse that pressed at the edge let go beside the button, and nothing happened)
    expect(css).toMatch(/\.dr-act:not\(\[aria-disabled='true'\]\):active, \.dr-pause:active, \.dr-stop:active \{ filter: brightness\(\.8\); \}/);
    expect(css).not.toMatch(/0 0 \d+px var\(--(go|text|stop-red)\)/);
  });
});

describe('the buttons name the gamepad’s buttons once a gamepad is used (Apple HIG, Game controls)', () => {
  const a = { kind: 'go', label: 'Go', can: true } as unknown as Parameters<typeof ActionButton>[0]['a'];
  it('the action button says A, and Pause says Start', () => {
    expect(renderToStaticMarkup(<ActionButton a={a} keys quiet={false} onPress={() => {}} />)).toContain('<kbd>G</kbd>');
    const pad = renderToStaticMarkup(<ActionButton a={a} keys quiet={false} pad onPress={() => {}} />);
    expect(pad).toContain('<kbd>A</kbd>');
    expect(pad).not.toContain('<kbd>G</kbd>');
    expect(renderToStaticMarkup(<Corner evidence="MODEL" keys={false} pad onPause={() => {}} />)).toContain('<kbd>Start</kbd>');
  });
});

describe('a gamepad drives only what it started (2026-12-29)', () => {
  it('a pad lying idle never stops a drive by the touch stick or the keys: it sends nothing', () => {
    const d = new PadDrive();
    for (let k = 0; k < 5; k++) expect(d.step({ forward: 0, turn: 0 }, true)).toBeNull();   // used to send (0, 0) each picture
  });
  it('its own drive ends when its stick comes back to the middle', () => {
    const d = new PadDrive();
    expect(d.step({ forward: 0.8, turn: 0 }, true)).toEqual([0.8, 0]);
    expect(d.step({ forward: 0.8, turn: 0.1 }, true)).toEqual([0.8, 0.1]);
    expect(d.step({ forward: 0, turn: 0 }, true)).toEqual([0, 0]);
    expect(d.step({ forward: 0, turn: 0 }, true)).toBeNull();
  });
  it('a pad that is lost while it drives (unplugged, its battery flat) stops COCO, once', () => {
    const d = new PadDrive();
    d.step({ forward: 1, turn: 0 }, true);
    expect(d.step(null, true)).toEqual([0, 0]);   // used to leave the last command running
    expect(d.step(null, true)).toBeNull();
  });
  it('a page or the map that opens stops its drive, and its stick has to come back to the middle first', () => {
    const d = new PadDrive();
    d.step({ forward: 1, turn: 0 }, true);
    expect(d.step({ forward: 1, turn: 0 }, false)).toEqual([0, 0]);
    expect(d.step({ forward: 1, turn: 0 }, false)).toBeNull();
    expect(d.step({ forward: 1, turn: 0 }, true)).toBeNull();      // still held from before: not yet
    expect(d.step({ forward: 0, turn: 0 }, true)).toBeNull();
    expect(d.step({ forward: 0.5, turn: 0 }, true)).toEqual([0.5, 0]);
  });
  it('let go (the window lost the focus) forgets its drive, so a pad at rest sends nothing after', () => {
    const d = new PadDrive();
    d.step({ forward: 1, turn: 0 }, true);
    d.letGo();
    expect(d.step({ forward: 0, turn: 0 }, true)).toBeNull();
    expect(d.driving).toBe(false);
  });
});

describe('the G1 game look, back (Gautham, 2026-12-29)', () => {
  it('the speed is a dial: three quarters of a circle, filled as far as the speed goes, and still a meter for a screen reader', () => {
    const html = renderToStaticMarkup(<Instruments v={0.25} max={0.5} pose={null} goal={null} mode="manual" />);
    expect(html).toContain('class="dr-dial" role="meter"');
    expect(html).toContain('stroke-dasharray="50.0 100"');
    expect(html).toContain(`d="${DIAL_ARC}"`);
    const still = renderToStaticMarkup(<Instruments v={0} max={0.5} pose={null} goal={null} mode="idle" />);
    expect(still).toContain('stroke-dasharray="0.0 100"');
  });
  it('View and Map sit under the right thumb, each named for what it does, with its key once there is a keyboard', () => {
    const view = renderToStaticMarkup(<ThumbButton kind="view" keys cam="tactical" onPress={() => {}} />);
    expect(view.replace(/<svg.*?<\/svg>|<!--.*?-->|<[^>]+>/g, '')).toBe('View C: change the camera (now above COCO)');
    expect(view).toContain('data-testid="dr-view"');
    expect(view).toContain('<kbd>C</kbd>');
    expect(renderToStaticMarkup(<ThumbButton kind="view" keys pad onPress={() => {}} />)).toContain('>Y</kbd>');
    const map = renderToStaticMarkup(<ThumbButton kind="map" keys={false} onPress={() => {}} />);
    expect(map.replace(/<svg.*?<\/svg>|<!--.*?-->|<[^>]+>/g, '')).toBe('Map: choose a place on it');
    expect(map).not.toContain('<kbd');
  });
  it('the ROS 2 button stands beside Pause, says whether the data is open, and names its key', () => {
    const html = renderToStaticMarkup(<Corner evidence="MODEL" keys onPause={() => {}} onData={() => {}} data />);
    expect(html).toContain('data-testid="dr-ros"');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toMatch(/ROS 2<span class="cl-sr"> data<\/span>/);
    expect(html).toContain('<kbd>P</kbd>');
    expect(html.indexOf('dr-ros')).toBeLessThan(html.indexOf('g1-pause'));
    expect(renderToStaticMarkup(<Corner evidence="MODEL" keys onPause={() => {}} />)).not.toContain('dr-ros');
  });
  it('words that are read keep their case: only the captions under icons are drawn in capitals (a check read SET GOAL for Set goal)', () => {
    const css = readFileSync(new URL('../src/drive/drive.css', import.meta.url), 'utf8');
    const upper = [...css.matchAll(/([^{}]+)\{[^}]*text-transform: uppercase/g)].map((m) => m[1].trim().split('\n').pop()!.trim());
    expect(upper.sort()).toEqual(['.dr-ros', '.dr-thumb']);
  });
  it('View, Map and ROS 2 darken when pressed and keep their size, as the other buttons do on integrate/overnight', () => {
    const css = readFileSync(new URL('../src/drive/drive.css', import.meta.url), 'utf8');
    expect(css).toMatch(/\.dr-ros:active \{ filter: brightness\(\.8\); \}/);
    expect(css).toMatch(/\.dr-thumb:active \{ filter: brightness\(\.8\); \}/);
    expect(css).not.toMatch(/\.dr-(ros|thumb):active[^{]*\{[^}]*scale/);
  });
});
