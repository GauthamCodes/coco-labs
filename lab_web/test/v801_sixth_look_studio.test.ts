// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1, sixth look: "Test your own method" and Live ROS 2.
 * S1 a stack that goes away is asked again, not reconnected blindly; S4 a drawing loop keeps no call alive;
 * S6 the last minute; S7 the rate in the first seconds; S8 which contract a file implements.
 */
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { LiveClient } from '../src/live/client';
import { openWhenReachable, RETRY_FIRST_MS, type ProbeReport, type Timers } from '../src/live/gate';
import { connection } from '../src/live/InsideRos2';
import { endsIn } from '../src/live/labels';
import { Sandbox } from '../src/studio/sandbox';
import { kindOf } from '../src/studio/templates';

const WS = 'ws://localhost:8080/ws';

class StubSocket {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static created: StubSocket[] = [];
  readyState = StubSocket.CONNECTING;
  binaryType = 'blob';
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(readonly url: string) { StubSocket.created.push(this); }
  send(d: string) { this.sent.push(d); }
  close() { this.readyState = 3; }
  accept() { this.readyState = StubSocket.OPEN; this.onopen?.(); }
  /** The server goes away. */
  drop() { this.readyState = 3; this.onclose?.(); }
}

const realWebSocket = globalThis.WebSocket;
beforeAll(() => { (globalThis as { location?: unknown }).location ??= { href: 'https://example.test/coco-labs/' }; });
beforeEach(() => { StubSocket.created = []; (globalThis as { WebSocket: unknown }).WebSocket = StubSocket; });
afterEach(() => { (globalThis as { WebSocket: unknown }).WebSocket = realWebSocket; vi.useRealTimers(); });

describe('S1: a stack that goes away', () => {
  it('a connection that had opened and drops is handed back to the page, which closes it: no blind reconnects', async () => {
    vi.useFakeTimers();
    const states: string[] = [];
    let dropped = 0;
    const c: LiveClient = new LiveClient(WS, { onState: (s) => states.push(s), onDropped: () => { dropped += 1; c.close(); } });
    c.connect();
    StubSocket.created[0].accept();
    StubSocket.created[0].drop();
    expect(dropped).toBe(1);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(StubSocket.created).toHaveLength(1);   // no socket was tried again
    expect(states.at(-1)).toBe('closed');
  });
  it('a socket that never opened is not a drop, and the page closing it is not one either', async () => {
    vi.useFakeTimers();
    let dropped = 0;
    const c = new LiveClient(WS, { onDropped: () => { dropped += 1; } });
    c.connect();
    StubSocket.created[0].drop();                  // refused before it opened: the client's own backoff, as before
    expect(dropped).toBe(0);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(StubSocket.created).toHaveLength(2);
    StubSocket.created[1].accept();
    c.close();
    StubSocket.created[1].onclose?.();
    expect(dropped).toBe(0);
  });
  it('after a drop the page asks /healthz again, after a pause, and says it is asking, not that something answers', async () => {
    const t = { now: 0, q: [] as { at: number; fn: () => void; id: number }[], n: 0 };
    const timers: Timers = {
      setTimeout: (fn, ms) => { t.q.push({ at: t.now + ms, fn, id: ++t.n }); return t.n; },
      clearTimeout: (h) => { t.q = t.q.filter((e) => e.id !== h); },
      now: () => t.now,
    };
    let asked = 0;
    const reports: ProbeReport[] = [];
    const cancel = openWhenReachable(WS, async () => { asked += 1; throw new TypeError('Failed to fetch'); }, () => {}, (r) => reports.push(r), timers, RETRY_FIRST_MS);
    await Promise.resolve();
    expect(asked).toBe(0);                          // not at once: a server that accepts and closes is not hammered
    t.now = RETRY_FIRST_MS; t.q.shift()!.fn();
    for (let i = 0; i < 5; i++) await Promise.resolve();
    expect(asked).toBe(1);
    cancel();
    expect(t.q).toHaveLength(0);
    expect(connection(WS, true, null, 'closed', null)).toEqual({ state: 'checking', says: 'Asking localhost:8080 …' });
  });
  it('the page restarts its check when the connection drops', () => {
    const tsx = readFileSync(new URL('../src/live/InsideRos2.tsx', import.meta.url), 'utf-8');
    expect(tsx).toMatch(/onDropped: \(\) => \{ if \(alive\) \{ afterDrop\.current = true; setAttempt\(\(n\) => n \+ 1\); \} \}/);
  });
});

describe('S7: the telemetry rate in the first seconds', () => {
  it('divides by the time since the first telemetry, not by the whole window', () => {
    const c = new LiveClient(WS, {});
    c.connect();
    StubSocket.created[0].accept();
    const now = performance.timeOrigin + performance.now();
    // ten frames over the last second, at 10 Hz
    for (let i = 0; i < 10; i++) c.telemetryRx.push(now - 1000 + i * 100);
    (c as unknown as { firstTelemetry: number }).firstTelemetry = now - 1000;
    expect(c.telemetryRate()).toBeGreaterThan(9);
    expect(c.telemetryRate()).toBeLessThan(11);
    c.close();
  });
  it('still counts over the whole window once it has run that long, and is 0 with nothing', () => {
    const c = new LiveClient(WS, {});
    expect(c.telemetryRate()).toBe(0);
    const now = performance.timeOrigin + performance.now();
    for (let i = 0; i < 100; i++) c.telemetryRx.push(now - 9900 + i * 100);
    (c as unknown as { firstTelemetry: number }).firstTelemetry = now - 9900;
    expect(c.telemetryRate()).toBeCloseTo(10, 0);
  });
});

describe('S6: the last minute', () => {
  it('says less than a minute, never 0 minutes', () => {
    expect(endsIn(45)).toBe(' The session ends in less than a minute.');
    expect(endsIn(0)).toBe(' The session ends in less than a minute.');
    expect(endsIn(60)).toBe(' The session ends in 1 minute.');
    expect(endsIn(150)).toBe(' The session ends in 2 minutes.');
    expect(endsIn(3 * 3600)).toBe(' The session ends in 3 hours.');
    expect(endsIn(null)).toBe('');
  });
});

/** A worker the test drives. */
class FakeWorker {
  listeners: Record<string, ((e: unknown) => void)[]> = {};
  posted: Record<string, unknown>[] = [];
  terminated = false;
  addEventListener(t: string, f: (e: unknown) => void) { (this.listeners[t] ??= []).push(f); }
  removeEventListener(t: string, f: (e: unknown) => void) { this.listeners[t] = (this.listeners[t] ?? []).filter((x) => x !== f); }
  postMessage(m: Record<string, unknown>) {
    this.posted.push(m);
    if (m.type === 'boot') queueMicrotask(() => this.emit({ type: 'ready', memory: 100 * 2 ** 20, removed: [] }));
  }
  emit(data: unknown) { for (const f of this.listeners.message ?? []) f({ data }); }
  terminate() { this.terminated = true; }
}

describe('S4: a call that keeps drawing is still one call', () => {
  it('chunks drawn during the reader’s call do not re-arm its limit', async () => {
    vi.useFakeTimers();
    const made: FakeWorker[] = [];
    const sb = new Sandbox(() => { const w = new FakeWorker(); made.push(w); return w as unknown as Worker; }, '/');
    const run = sb.run({ op: 'check' }, 'planning');
    await vi.advanceTimersByTimeAsync(0);
    const id = (made[0].posted.find((m) => m.type === 'run') as { id: number }).id;
    made[0].emit({ type: 'beat', calls: 1, own: false });
    for (let k = 0; k < 7; k++) { await vi.advanceTimersByTimeAsync(5_000); made[0].emit({ type: 'chunk', id, events: {}, frames: [] }); }
    expect(await run).toMatchObject({ ok: false, reason: 'time_limit', message: expect.stringMatching(/ran longer than 30 s/) });
    expect(made[0].terminated).toBe(true);
  });
  it('the model’s own drawing still keeps its long limit fresh', async () => {
    vi.useFakeTimers();
    const made: FakeWorker[] = [];
    const sb = new Sandbox(() => { const w = new FakeWorker(); made.push(w); return w as unknown as Worker; }, '/');
    const run = sb.run({ op: 'runs' }, 'control');
    await vi.advanceTimersByTimeAsync(0);
    const id = (made[0].posted.find((m) => m.type === 'run') as { id: number }).id;
    for (let k = 0; k < 4; k++) { await vi.advanceTimersByTimeAsync(600_000); made[0].emit({ type: 'chunk', id, events: {}, frames: [] }); }
    expect(made[0].terminated).toBe(false);
    made[0].emit({ type: 'done', id, result: '{"ok":true}', ms: 1 });
    expect(await run).toMatchObject({ ok: true });
  });
});

describe('S8: which contract a file implements', () => {
  it('a docstring that mentions another function is not that function', () => {
    const src = '"""A planner.\n\nUnlike a controller, it has no\ndef control(state, scan, path, ctx):\n"""\n\ndef plan(costmap, start, goal, ctx):\n    return None\n';
    expect(kindOf(src)).toBe('planner');
    expect(kindOf("'''\ndef plan(a, b, c, ctx):\n'''\ndef localise(odom, scan, map, ctx):\n    return None\n")).toBe('localiser');
  });
  it('a function bound at the top by assignment, or defined inside an if, counts as the guard counts it', () => {
    expect(kindOf('def _astar(costmap, start, goal, ctx):\n    return None\n\nplan = _astar\n')).toBe('planner');
    expect(kindOf('FAST = True\nif FAST:\n    def control(state, scan, path, ctx):\n        return (0.0, 0.0)\nelse:\n    def control(state, scan, path, ctx):\n        return (0.1, 0.0)\n')).toBe('controller');
  });
  it('is no looser than before: a method, a comparison or two contracts is not a file of one kind', () => {
    expect(kindOf('class P:\n    def plan(self, a, b, c):\n        return None\n')).toBeNull();
    expect(kindOf('def plan(a, b, c, ctx):\n  pass\ndef control(a, b, c, ctx):\n  pass\n')).toBeNull();
    expect(kindOf('x = 1\nplan == x\n')).toBeNull();
    expect(kindOf('def control(state, scan, path, ctx):\n    plan = path\n    return (0.0, 0.0)\n')).toBe('controller');
    expect(kindOf('def control(state, scan, path, ctx):\n    return (0.0, 0.0)\nplan = []\n')).toBe('controller');   // a def decides
    expect(kindOf('# def plan(a, b, c, ctx):\ndef control(state, scan, path, ctx):\n    return 0\n')).toBe('controller');
  });
});

describe('S8: lines inside brackets go on the line before', () => {
  it('a keyword argument on a continued line is not an assignment, and a broken signature is still the def', () => {
    expect(kindOf('x = dict(a=1,\nplan=2)\ndef _f(a, b, c, ctx):\n    return None\n')).toBeNull();
    expect(kindOf('def plan(costmap, start,\n         goal, ctx):\n    return None\n')).toBe('planner');
    expect(kindOf('@staticmethod\ndef localise(odom, scan, map, ctx):\n    return None\n')).toBe('localiser');
  });
});
