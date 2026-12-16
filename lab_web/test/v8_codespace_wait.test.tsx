// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it, vi } from 'vitest';
import {
  advance, clock, initialWait, listenForLink, offerLink, probeGateway, stageFromStack, waitForCodespace,
  type ProbeResult, type WaitState,
} from '../src/live/codespace_wait';

const NAME = 'fuzzy-space-train-x7g9q4w5';

/** A WebSocket stand-in that answers with the given frames (or fails). */
function fakeWS(frames: string[] | 'fail', sent: string[] = []) {
  return class {
    onopen: (() => void) | null = null; onmessage: ((e: { data: string }) => void) | null = null;
    onerror: (() => void) | null = null; onclose: (() => void) | null = null;
    constructor(readonly url: string) {
      setTimeout(() => {
        if (frames === 'fail') { this.onerror?.(); return; }
        this.onopen?.();
        for (const f of frames) this.onmessage?.({ data: f });
      }, 0);
    }
    send(s: string) { sent.push(s); }
    close() { /* nothing */ }
  } as unknown as typeof WebSocket;
}

describe('V8.3 waiting for a Codespace: real stages only', () => {
  it('maps the stack\'s own stages (entrypoint stage names) to the five shown', () => {
    expect(['container', 'gazebo', 'robot', 'nav2', 'gateway', undefined].map(stageFromStack))
      .toEqual(['container', 'gazebo', 'gazebo', 'nav2', 'nav2', 'container']);
  });

  it('probe: welcome is ready, starting gives the stage, nothing answering is down; it never sends a code or a command', async () => {
    const sent: string[] = [];
    expect(await probeGateway('wss://x/ws', 500, fakeWS(['{"type":"welcome","protocol":"coco.v1"}'], sent))).toEqual({ kind: 'ready' });
    expect(await probeGateway('wss://x/ws', 500, fakeWS(['{"type":"starting","stage":"nav2"}'], sent)))
      .toEqual({ kind: 'starting', stage: 'nav2', detail: 'nav2' });
    expect(await probeGateway('wss://x/ws', 500, fakeWS('fail'))).toEqual({ kind: 'down' });
    expect(await probeGateway('wss://x/ws', 50, fakeWS([]))).toEqual({ kind: 'down' });    // silent: time out
    for (const s of sent) expect(JSON.parse(s)).toEqual({ type: 'hello', client: 'coco-lab-wait', binary: false });
  });

  it('a stage never goes backwards, and stages passed between probes are marked when first seen', () => {
    let s: WaitState = initialWait();
    s = advance(s, { kind: 'down' }, 1000);
    expect(s.stage).toBe('container');
    s = advance(s, { kind: 'starting', stage: 'nav2', detail: 'nav2' }, 5000);
    expect(s.stage).toBe('nav2');
    expect(s.seenAt).toEqual({ creating: 0, container: 1000, gazebo: 5000, nav2: 5000 });
    const back = advance(s, { kind: 'down' }, 6000);        // the status server stopped, the gateway not up yet
    expect(back).toBe(s);
    expect(advance(s, { kind: 'ready' }, 9000).stage).toBe('connected');
  });

  it('polls until welcome, then calls onReady once and stops', async () => {
    vi.useFakeTimers();
    const answers: ProbeResult[] = [{ kind: 'down' }, { kind: 'starting', stage: 'gazebo', detail: 'gazebo' }, { kind: 'ready' }];
    const urls: string[] = [];
    const states: string[] = [];
    let ready = 0;
    let t = 0;
    waitForCodespace({ name: NAME, domain: 'app.github.dev' },
      { onState: (s) => states.push(s.stage), onReady: () => { ready++; } },
      { everyMs: 3000, now: () => t, probe: async (u) => { urls.push(u); return answers.shift() ?? { kind: 'ready' }; } });
    for (let k = 0; k < 4; k++) { t += 3000; await vi.advanceTimersByTimeAsync(3000); }
    vi.useRealTimers();
    expect(urls[0]).toBe(`wss://${NAME}-8766.app.github.dev/ws`);
    expect(urls.length).toBe(3);
    expect(states).toEqual(['container', 'gazebo', 'connected']);
    expect(ready).toBe(1);
  });

  it('m:ss', () => { expect([0, 59_400, 61_000, 605_000].map(clock)).toEqual(['0:00', '0:59', '1:01', '10:05']); });
});

describe('V8.3 the link\'s tab hands the Codespace to the waiting tab (one same-origin channel, no storage)', () => {
  /** an in-memory BroadcastChannel pair */
  function bus() {
    const chans = new Set<{ onmessage: ((e: MessageEvent) => void) | null; postMessage(m: unknown): void; close(): void }>();
    return (_name: string) => {
      const c = {
        onmessage: null as ((e: MessageEvent) => void) | null,
        postMessage(m: unknown) { for (const o of chans) if (o !== c) setTimeout(() => o.onmessage?.({ data: m } as MessageEvent), 0); },
        close() { chans.delete(c); },
      };
      chans.add(c);
      return c as unknown as BroadcastChannel;
    };
  }

  it('a waiting tab takes a valid link and the link\'s tab hears so', async () => {
    const make = bus();
    const got: unknown[] = [];
    const stop = listenForLink((l) => got.push(l), (l) => l.name === NAME, make);
    expect(await offerLink({ name: NAME, domain: 'app.github.dev', code: 'AB12CD34' }, 200, make)).toBe(true);
    expect(got).toEqual([{ name: NAME, domain: 'app.github.dev', code: 'AB12CD34' }]);
    stop();
  });

  it('with no waiting tab (or an invalid link) the link\'s tab carries on itself', async () => {
    const make = bus();
    expect(await offerLink({ name: NAME, domain: 'app.github.dev', code: '' }, 50, make)).toBe(false);
    const stop = listenForLink(() => undefined, () => false, make);
    expect(await offerLink({ name: 'x', domain: 'evil.example', code: '' }, 50, make)).toBe(false);
    stop();
    expect(await offerLink({ name: NAME, domain: 'app.github.dev', code: '' }, 50, () => null)).toBe(false);
  });
});

describe('V8.3 the waiting card', () => {
  it('ticks only stages actually seen, clocks the current one, and says the model is driving meanwhile', async () => {
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { createElement } = await import('react');
    const { CodespaceWait, MEASURED } = await import('../src/game/hud/CodespaceWait');
    const w: WaitState = { stage: 'gazebo', seenAt: { creating: 0, container: 300_000, gazebo: 320_000 }, detail: 'gazebo' };
    const html = renderToStaticMarkup(createElement(CodespaceWait, { wait: w, startedAt: 0, onCancel: () => undefined, now: () => 335_000 }));
    expect(html).toContain('data-testid="v8-stage-creating" data-state="done"');
    expect(html).toContain('data-testid="v8-stage-container" data-state="done"');
    expect(html).toContain('data-testid="v8-stage-gazebo" data-state="now"');
    expect(html).toContain('data-testid="v8-stage-nav2" data-state="next"');
    expect(html).toContain('5:00');            // creating took 0:00 → 5:00
    expect(html).toContain('0:15…');           // Gazebo for 15 s so far
    expect(html).toContain('MODEL · kinematic');
    expect(html).toContain('2:47');            // the measured stack time, 167 s (2026-12-16)
    expect(MEASURED).toEqual({ creating_s: 348, stack_s: 167, when: '2026-12-16' });
  });
});

describe('V8.4 How did it go?', () => {
  it('links the guide to GitHub\'s new-issue page with the first-visit form, and the form exists', async () => {
    const { firstVisitIssueUrl } = await import('../src/live/codespace');
    const { readFileSync } = await import('node:fs');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { createElement } = await import('react');
    const { RunRealRos2Page } = await import('../src/shell/RunRealRos2');
    expect(firstVisitIssueUrl()).toBe('https://github.com/GauthamCodes/coco-labs/issues/new?template=first-visit.yml');
    const form = readFileSync(new URL('../../.github/ISSUE_TEMPLATE/first-visit.yml', import.meta.url), 'utf8');
    expect(form).toContain('do **not** paste your control code');
    const html = renderToStaticMarkup(createElement(RunRealRos2Page));
    expect(html).toContain('data-testid="v8-how-did-it-go"');
    expect(html).toContain('issues/new?template=first-visit.yml');
  });
});
