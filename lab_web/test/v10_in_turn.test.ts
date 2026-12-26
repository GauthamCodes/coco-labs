// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V10: one worker at a time fetches Python (src/arena/in_turn.ts). The browser's lock and its list of what has arrived are stood in for here; tools/v4/phone_research.mjs and tools/r1/link_e2e.mjs use the real ones. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { inTurn } from '../src/arena/in_turn';

/** The browser's lock: one holder at a time, in order. */
function locks() {
  let last: Promise<unknown> = Promise.resolve();
  return { request: (_: string, hold: () => Promise<void>) => { const mine = last.then(hold); last = mine.catch(() => {}); return mine; } };
}
let tell: ((name: string) => void)[] = [];
class Observer { constructor(on: (l: unknown, me: Observer) => void) { tell.push((name) => on({ getEntries: () => [{ name }] }, this)); } observe() {} disconnect() {} }
const turns = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
/** A worker that starts Python: when it began, and how to end it. */
const start = (log: string[], name: string, most?: number) => {
  let end: () => void = () => {};
  const done = inTurn(() => { log.push(name); return new Promise<string>((r) => { end = () => r(name); }); }, most);
  return { done, end: () => end() };
};

beforeEach(() => { tell = []; vi.stubGlobal('PerformanceObserver', Observer); vi.stubGlobal('navigator', { locks: locks() }); });
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('V10: one worker at a time fetches Python', () => {
  it('the second waits until the first has the file, not until it has started', async () => {
    const log: string[] = [], a = start(log, 'a'), b = start(log, 'b');
    await turns(); expect(log).toEqual(['a']);
    tell[0]('https://site/generated/pyodide/pyodide.asm.mjs'); await turns(); expect(log).toEqual(['a']);
    tell[0]('https://site/generated/pyodide/pyodide.asm.wasm'); await turns(); expect(log).toEqual(['a', 'b']);
    a.end(); b.end(); expect(await Promise.all([a.done, b.done])).toEqual(['a', 'b']);
  });
  it('a first one that fails lets the next one go, and says why it failed', async () => {
    const log: string[] = [], bad = inTurn(() => Promise.reject(new Error('no line'))), b = start(log, 'b');
    await expect(bad).rejects.toThrow('no line'); await turns(); expect(log).toEqual(['b']); b.end(); await b.done;
  });
  it('nobody waits for ever for one that stands still', async () => {
    vi.useFakeTimers();
    const log: string[] = []; start(log, 'a'); start(log, 'b', 5000);
    await vi.advanceTimersByTimeAsync(4900); expect(log).toEqual(['a']);
    await vi.advanceTimersByTimeAsync(200); expect(log).toEqual(['a', 'b']);
  });
  it('without locks (an old browser, an address without https) both start at once', async () => {
    vi.stubGlobal('navigator', {}); const log: string[] = []; start(log, 'a'); start(log, 'b'); await turns(); expect(log).toEqual(['a', 'b']);
  });
});
