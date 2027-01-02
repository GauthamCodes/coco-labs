// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * G1.13: the session's tick pacing (src/game/session.ts). The worker is replaced by a fake
 * client whose step takes a scripted time; the clock is vitest's.
 *
 * - ordinary ticks reach the game exactly every 100 ms when steps vary but fit the lead
 *   (before G1.13 a 60 ms step after a 20 ms one made a 140 ms gap);
 * - a tick an input starts is sent at once and shown on arrival (no added wait);
 * - a held tick is shown before the tick an input starts, in tick order;
 * - a step longer than the lead is shown late, never early, and the schedule restarts;
 * - v8.0.1 D2: a stick that keeps moving does not make the world run faster (one tick per
 *   0.1 s), and a STOP still goes at once.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sent: { at: number; inputs: unknown[]; ticks: number }[] = [];
let deliver: ((t: unknown, r: Float32Array) => void) | null = null;
let stepMs: (k: number) => number = () => 20;

vi.mock('../src/arena/client', () => ({
  ArenaClient: class {
    worker = { addEventListener() {} };
    constructor(ev: { onTick: (t: unknown, r: Float32Array) => void }) { deliver = ev.onTick; }
    step(inputs: unknown[] = [], ticks = 1) {
      const k = sent.reduce((n, x) => n + x.ticks, 0) + ticks - 1;   // the last of them is the one it reports
      sent.push({ at: performance.now(), inputs, ticks });
      setTimeout(() => deliver?.({ tick: k, mode: 'idle' }, new Float32Array(0)), stepMs(k));
      return [];
    }
    amend() {}
    close() {}
    whenReady() { return Promise.resolve(); }
    game() { return Promise.resolve(null); }
  },
}));

const { GameSession } = await import('../src/game/session');

function session() {
  const shown: { tick: number; at: number }[] = [];
  const s = new GameSession('depot', 'free', 1, {
    onWorld() {}, onTick() {}, onError() {},
  });
  (s as unknown as { world: unknown }).world = { game: { setup: [] }, limits: { teleop_linear: 0.3, teleop_angular: 1 } };
  s.presentHook = (t, at) => shown.push({ tick: (t as unknown as { tick: number }).tick, at });
  return { s, shown };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance'] });
  (globalThis as unknown as { window: unknown }).window = globalThis;
  sent.length = 0;
});
afterEach(() => { vi.useRealTimers(); });

describe('G1.13 tick pacing', () => {
  it('shows ordinary ticks every 100 ms although the steps vary', () => {
    // steps of 20 and 60 ms alternate (G1.13's laptop: a 25-62 ms longer step made a 130-168 ms gap)
    stepMs = (k) => (k % 2 ? 60 : 20);
    const { s, shown } = session();
    s.start();
    vi.advanceTimersByTime(5000);
    const gaps = shown.slice(10).map((x, i) => x.at - shown[9 + i].at);
    expect(gaps.length).toBeGreaterThan(30);
    expect(Math.max(...gaps)).toBeLessThanOrEqual(100 + 10); // the 10 ms pump
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(100 - 10);
    expect(shown.map((x) => x.tick)).toEqual(shown.map((_, i) => i)); // in order
    s.close();
  });

  it('sends and shows an input tick at once', () => {
    stepMs = () => 20;
    const { s, shown } = session();
    s.start();
    vi.advanceTimersByTime(1000);
    const before = sent.length;
    const t0 = performance.now();
    s.goal(1, 2);
    vi.advanceTimersByTime(15); // the next pump (10 ms) sends it
    expect(sent.length).toBe(before + 1);
    expect(sent[sent.length - 1].inputs).toEqual([{ kind: 'goal', x: 1, y: 2 }]);
    expect(sent[sent.length - 1].at - t0).toBeLessThanOrEqual(10);
    vi.advanceTimersByTime(25);
    const last = shown[shown.length - 1];
    expect(last.tick).toBe(before);
    expect(last.at - sent[before].at).toBe(20); // shown on arrival
    s.close();
  });

  it('shows a held tick before the tick an input starts', () => {
    // 5 ms steps: the lead is 10 ms, the 10 ms pump sends 10 ms early, so each tick waits 5 ms
    stepMs = () => 5;
    const { s, shown } = session();
    s.start();
    vi.advanceTimersByTime(1000);
    // find a moment when a tick is held (arrived, not yet due)
    for (let i = 0; i < 100 && !(s as unknown as { held: unknown }).held; i++) vi.advanceTimersByTime(1);
    expect((s as unknown as { held: unknown }).held).not.toBeNull();
    s.goal(3, 4);
    vi.advanceTimersByTime(40);
    const ticks = shown.map((x) => x.tick);
    expect(ticks).toEqual(ticks.map((_, i) => i));
    s.close();
  });

  it('G2.9: an input with nothing in flight is sent at once, not at the next 10 ms pump', () => {
    stepMs = () => 20;
    const { s } = session();
    s.start();
    vi.advanceTimersByTime(1000);
    // wait for a moment with nothing in flight
    for (let i = 0; i < 200 && (s as unknown as { inFlight: boolean }).inFlight; i++) vi.advanceTimersByTime(1);
    const before = sent.length, t0 = performance.now();
    s.drive(1, 0);
    expect(sent.length).toBe(before + 1);
    expect(sent[before].at).toBe(t0);
    s.close();
  });

  it('G2.9: after an input amended into the tick in flight, the next tick is sent when that one arrives', () => {
    // 60 ms steps: an input during one may miss it in the worker (its last look), so the next must not wait for the schedule
    stepMs = () => 60;
    const { s, shown } = session();
    s.start();
    vi.advanceTimersByTime(1000);
    for (let i = 0; i < 200 && !(s as unknown as { inFlight: boolean }).inFlight; i++) vi.advanceTimersByTime(1);
    const k = sent.length - 1;            // the step in flight
    s.drive(1, 0);                        // amended into it
    vi.advanceTimersByTime(80);
    const arrivedAt = sent[k].at + 60;
    expect(shown.find((x) => x.tick === k)?.at).toBe(arrivedAt);    // shown on arrival, not held to its due time
    expect(sent[k + 1].at - arrivedAt).toBeLessThanOrEqual(0);      // the next step at once
    s.close();
  });

  it('shows a step longer than the lead late, then keeps the schedule from it', () => {
    stepMs = (k) => (k === 30 ? 250 : 20);
    const { s, shown } = session();
    s.start();
    vi.advanceTimersByTime(6000);
    const i = shown.findIndex((x) => x.tick === 30);
    expect(shown[i].at - shown[i - 1].at).toBeGreaterThan(200); // late, as measured
    const after = shown.slice(i + 2, i + 20).map((x, j) => x.at - shown[i + 1 + j].at);
    expect(Math.max(...after)).toBeLessThanOrEqual(110);
    s.close();
  });

  it('V10: what is asked for while the first ticks go by unseen counts from the first tick that is shown', () => {
    stepMs = () => 20;
    const shown: number[] = [], s = new GameSession('depot', 'free', 1, { onWorld() {}, onTick(t) { shown.push(t.tick); }, onError() {} }, 'phone', 'astar', 'red', undefined, { x: 17, y: 17, theta: 0, ticks: 19 });
    (s as unknown as { world: unknown }).world = { game: { setup: [{ kind: 'config', choice: 'x' }] }, limits: { teleop_linear: 0.3, teleop_angular: 1 } };
    s.goal(20, 20);   // before the model is there
    s.start(); s.start();
    vi.advanceTimersByTime(15);
    expect(shown).toEqual([]);
    s.drive(1, 0); s.stop();   // while the ticks go by
    vi.advanceTimersByTime(1000);
    const kinds = sent.map((x) => (x.inputs as { kind: string }[]).map((r) => r.kind).join(' '));
    expect(kinds[0]).toBe('kidnap config');   // once, although it was started twice
    expect(sent.slice(0, 3).map((x) => x.ticks)).toEqual([18, 1, 1]);   // eighteen of them in one request
    expect(kinds[1]).toBe('goal teleop stop');
    expect(shown[0]).toBe(18);   // and that one is the first to be shown
    s.close();
  });
  it('V10: a round stands still after its first picture until its driver does something; STOP is no start, and a free drive waits for nobody', () => {
    stepMs = () => 20;
    const round = () => { const shown: number[] = [], s = new GameSession('depot', 'fetch_colour', 1, { onWorld() {}, onTick(t) { shown.push(t.tick); }, onError() {} }); (s as unknown as { world: unknown }).world = { game: { setup: [] }, limits: { teleop_linear: 0.3, teleop_angular: 1 } }; return { s, shown }; };
    const { s, shown } = round();
    s.start();
    vi.advanceTimersByTime(3000);
    expect([shown, s.waits]).toEqual([[0], true]);
    s.stop();
    vi.advanceTimersByTime(1000);
    expect([shown, s.waits]).toEqual([[0, 1], true]);   // STOP is seen, and then it waits again
    s.pause(); s.resume(); s.release();
    vi.advanceTimersByTime(1000);
    expect(shown).toEqual([0, 1]);
    s.drive(1, 0);
    vi.advanceTimersByTime(1000);
    expect(s.waits).toBe(false);
    expect(shown.length).toBeGreaterThan(10);
    expect(shown).toEqual(shown.map((_, i) => i));   // and none is left out
    s.close();
    const free = session();
    expect(free.s.waits).toBe(false);
    free.s.close();
  });
  it('V10: what is pressed before a drive without unseen ticks starts does not cost it its setup', () => {
    stepMs = () => 20;
    const { s } = session();
    (s as unknown as { world: { game: { setup: unknown[] } } }).world.game.setup = [{ kind: 'config', choice: 'x' }];
    s.stop(); s.start();
    vi.advanceTimersByTime(300);
    expect((sent[0].inputs as { kind: string }[]).map((r) => r.kind)).toEqual(['config', 'stop']);
    s.close();
  });

  // v8.0.1: every small movement of the stick started a step of 0.1 s at once, and nothing gave that time back: the whole world ran up to four times as fast while somebody steered
  describe('the world keeps its pace, however busy the stick is', () => {
    const steer = (s: InstanceType<typeof GameSession>, ms: number, every = 16) => { for (let t = 0; t < ms; t += every) { s.drive(Math.sin(t / 300), Math.cos(t / 170)); vi.advanceTimersByTime(every); } };
    it.each([10, 20, 35, 60])('steering all the time, steps of %i ms: ten steps a second, and never more than two ahead', (ms) => {
      stepMs = () => ms;
      const { s, shown } = session();
      s.start();
      vi.advanceTimersByTime(1000);
      const from = shown.length, t0 = performance.now();
      for (let k = 1; k <= 8; k++) { steer(s, 1000); expect(Math.abs(shown.length - from - (performance.now() - t0) / 100)).toBeLessThanOrEqual(3); }
      s.close();
    });
    it('and gives the time back when nobody steers, without a jump that one could see', () => {
      stepMs = (k) => (k % 2 ? 45 : 20);
      const { s, shown } = session();
      s.start();
      vi.advanceTimersByTime(1000);
      const from = shown.length, t0 = performance.now();
      steer(s, 2000);
      vi.advanceTimersByTime(4000);
      expect(Math.abs(shown.length - from - (performance.now() - t0) / 100)).toBeLessThanOrEqual(1.5);
      const gaps = shown.slice(from + 1).map((x, i) => x.at - shown[from + i].at);
      expect(Math.max(...gaps)).toBeLessThanOrEqual(125);                               // a tenth of a second, and a little
      expect(gaps.slice(5, 18).every((g) => g >= 85 && g <= 115)).toBe(true);           // an even beat while the stick moves
      expect(shown.map((x) => x.tick)).toEqual(shown.map((_, i) => i));
      s.close();
    });
    it('one press after another is still answered at once', () => {
      stepMs = () => 20;
      const { s } = session();
      s.start();
      vi.advanceTimersByTime(1000);
      for (let k = 0; k < 12; k++) {
        const t0 = performance.now(), before = sent.length;
        s.drive(k % 2 ? 0 : 1, 0);
        for (let i = 0; i < 40 && !sent.slice(before).some((x) => x.at >= t0); i++) vi.advanceTimersByTime(1);
        expect(sent[sent.length - 1].at - t0).toBeLessThanOrEqual(30);                    // (at most the step that is under way)
        vi.advanceTimersByTime(500);
      }
      s.close();
    });
    it('STOP waits for nothing, also in the middle of it', () => {
      stepMs = () => 20;
      const { s } = session();
      s.start();
      vi.advanceTimersByTime(1000);
      steer(s, 3000);
      for (let i = 0; i < 200 && (s as unknown as { inFlight: boolean }).inFlight; i++) vi.advanceTimersByTime(1);
      const t0 = performance.now();
      s.stop();
      expect(sent[sent.length - 1].at).toBe(t0);
      expect((sent[sent.length - 1].inputs as { kind: string }[]).at(-1)!.kind).toBe('stop');
      s.release(); steer(s, 1000);
      for (let i = 0; i < 200 && !(s as unknown as { inFlight: boolean }).inFlight; i++) vi.advanceTimersByTime(1);
      const k = sent.length - 1, t1 = performance.now();
      s.stop();                                                                           // while a step is under way
      vi.advanceTimersByTime(25);
      expect(sent[k + 1].at - t1).toBeLessThanOrEqual(20);
      s.close();
    });
    it('of the stick’s places within one step only the last is sent', () => {
      stepMs = () => 20;
      const { s } = session();
      s.start();
      vi.advanceTimersByTime(1000);
      const before = sent.length;
      steer(s, 3000);
      expect(Math.max(...sent.slice(before).map((x) => x.inputs.length))).toBe(1);
      s.close();
    });
  });

  it('v8.0.1 D2: a stick changed every 16 ms for 4 s gives about 40 ticks, not one per step', () => {
    // before: every change of 0.02 or more started a tick at once and the schedule restarted from it,
    // so with 20 ms steps the world ran up to four times too fast while somebody steered
    stepMs = () => 20;
    const { s, shown } = session();
    s.start();
    vi.advanceTimersByTime(1000);
    const from = shown.length;
    for (let i = 0; i < 250; i++) {   // 250 x 16 ms = 4 s
      s.drive(i % 2 ? 0.6 : 0.5, i % 3 ? 0.1 : -0.1);
      vi.advanceTimersByTime(16);
    }
    const ticks = shown.length - from;
    expect(ticks).toBeGreaterThanOrEqual(38);
    expect(ticks).toBeLessThanOrEqual(42);
    expect(shown.map((x) => x.tick)).toEqual(shown.map((_, i) => i));   // none left out, in order
    // and the stick's inputs did reach the model (they were not dropped while they waited)
    const teleops = sent.filter((x) => (x.inputs as { kind: string }[]).some((r) => r.kind === 'teleop')).length;
    expect(teleops).toBeGreaterThanOrEqual(ticks - 2);
    s.close();
  });

  // (of the two repairs of this fault the one that gives the time back bit by bit was kept: it lets the game be two steps ahead, where the other one allowed one)
  it('v8.0.1: a computer too slow for ten steps a second runs as fast at rest as while somebody steers', () => {
    // GitHub's machine, 30 December: a step took a quarter of a second, and its timers came only between two pictures (here every 180 ms).
    // At rest each step waited for the next of those, and the world made 3.7 steps a second; with the stick moving, 6.6
    stepMs = () => 250;
    const real = window.setInterval.bind(window), slow = vi.spyOn(window, 'setInterval').mockImplementation(((f: () => void) => real(f, 180)) as never);
    const count = (move: boolean) => {
      sent.length = 0;
      const { s, shown } = session(); s.start(); vi.advanceTimersByTime(3000);
      const from = shown.length;
      for (let t = 0; t < 10000; t += 20) { if (move) s.drive(.5 + .4 * Math.sin(t / 90), .4 * Math.cos(t / 70)); vi.advanceTimersByTime(20); }
      s.close(); return shown.length - from;
    };
    const rest = count(false), steering = count(true);
    expect(steering).toBeGreaterThanOrEqual(39);            // one after the other: as fast as it can
    expect(rest).toBeGreaterThanOrEqual(steering - 1);
    slow.mockRestore();
  });
  it('v8.0.1: and one slow step on a quick computer is not made up for in a hurry', () => {
    stepMs = (k) => (k === 60 ? 260 : 20);
    const { s, shown } = session(); s.start(); vi.advanceTimersByTime(9000);
    const at = shown.find((x) => x.tick === 60)!.at, next = shown.find((x) => x.tick === 61)!.at;
    expect(next - at).toBeGreaterThanOrEqual(90);
    s.close();
  });

  it('v8.0.1: letting go always counts, however little was pushed last', () => {
    // changes of less than 0.02 are left out; of a stick that springs back that was now and then the last (0, 0), and COCO crept on at a centimetre a second
    const { s } = session();
    s.start();
    vi.advanceTimersByTime(1000);
    const last = () => sent.flatMap((x) => x.inputs as { kind: string; linear?: number; angular?: number }[]).filter((r) => r.kind === 'teleop').at(-1);
    s.drive(1, 0); vi.advanceTimersByTime(300);
    s.drive(0.0176, 0); vi.advanceTimersByTime(300);
    expect(last()).toMatchObject({ linear: expect.closeTo(0.0176 * 0.3, 9) });
    s.drive(0, 0); vi.advanceTimersByTime(300);
    expect(last()).toMatchObject({ linear: 0, angular: 0 });
    const n = sent.flatMap((x) => x.inputs).length;
    s.drive(0, 0); s.drive(0.01, 0); vi.advanceTimersByTime(300);     // (nothing new, and a tremble at rest)
    expect(sent.flatMap((x) => x.inputs).length).toBe(n);
    s.close();
  });

  it('v8.0.1 D2: inputs bring ticks forward by two periods at most; a STOP goes at once all the same', () => {
    stepMs = () => 20;
    const { s } = session();
    s.start();
    vi.advanceTimersByTime(1000);
    for (let i = 0; i < 200 && (s as unknown as { inFlight: boolean }).inFlight; i++) vi.advanceTimersByTime(1);
    const a = sent.length, t0 = performance.now();
    s.drive(1, 0);                      // the first press acts at once
    expect(sent.length).toBe(a + 1);
    vi.advanceTimersByTime(30);         // its tick is back and shown
    s.drive(0.5, 0);                    // a second change straight after is still answered at once ...
    expect(sent.length).toBe(a + 2);
    vi.advanceTimersByTime(30);
    s.drive(1, 0);                      // ... and a third one waits for its scheduled tick
    expect(sent.length).toBe(a + 2);
    vi.advanceTimersByTime(200);
    expect(sent[a + 2].at - t0).toBeGreaterThanOrEqual(100);   // not at once: the time gained is given back
    vi.advanceTimersByTime(2500);       // (all the time gained is given back)
    for (let i = 0; i < 200 && (s as unknown as { inFlight: boolean }).inFlight; i++) vi.advanceTimersByTime(1);
    s.drive(0, 0.5);                    // brought forward ...
    vi.advanceTimersByTime(30);
    const b = sent.length, t1 = performance.now();
    s.stop();                           // ... and a STOP straight after it still goes at once
    expect(sent.length).toBe(b + 1);
    expect(sent[b].at).toBe(t1);
    expect((sent[b].inputs as { kind: string }[]).map((r) => r.kind)).toEqual(['stop']);
    s.close();
  });
});
