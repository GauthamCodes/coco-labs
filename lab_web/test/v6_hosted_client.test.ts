// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { webcrypto } from 'node:crypto';
import { HostedSession, refusedWords, solvePow, type HostedPhase } from '../src/live/hosted';

const digest = (b: Uint8Array) => webcrypto.subtle.digest('SHA-256', b);

describe('V6.5 browser half: the hosted session client', () => {
  it('solves the proof of work exactly as the broker\'s botcheck.solve (vector from Python)', async () => {
    // PYTHONPATH=hosting/broker python -c "from coco_broker.botcheck import solve; print(solve('abc123.1999999999.12.deadbeef', 12))" -> af5
    expect(await solvePow('abc123.1999999999.12.deadbeef', 12, undefined, digest)).toBe('af5');
  });

  const json = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body }) as Response;
  function broker(script: Array<[RegExp, string, (init?: RequestInit) => Response]>) {
    const calls: string[] = [];
    const f = (async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      calls.push(`${method} ${new URL(url).pathname}`);
      const i = script.findIndex(([re, m]) => m === method && re.test(url));
      if (i < 0) throw new Error(`unexpected ${method} ${url}`);
      const [, , reply] = script[i];
      if (script.length > 1 && !/sessions\/s1$/.test(url)) script.splice(i, 1);
      return reply(init);
    }) as unknown as typeof fetch;
    return { f, calls };
  }
  const deps = (f: typeof fetch) => ({ fetch: f, sleep: async () => {}, solve: async () => 'n0' });

  it('queues, starts, then hands over the proxied bridge, gateway and code; the token goes only in a header', async () => {
    const polls = [{ id: 's1', state: 'starting', position: null, eta_s: 60 },
      { id: 's1', state: 'ready', position: null, eta_s: null, remaining_s: 600, bridge: 'wss://h/s/s1/bridge?t=T', gateway: 'wss://h/s/s1/ws?t=T', control_code: 'CODE1234' }];
    let tokenSeen = '';
    const { f, calls } = broker([
      [/\/api\/challenge$/, 'GET', () => json(200, { kind: 'pow', challenge: 'c', bits: 18 })],
      [/\/api\/sessions$/, 'POST', (init) => { expect(JSON.parse(String(init!.body))).toEqual({ pow: { challenge: 'c', nonce: 'n0' } });
        return json(200, { id: 's1', state: 'queued', position: 2, eta_s: 400, token: 'tok-9f3a' }); }],
      [/\/api\/sessions\/s1$/, 'GET', (init) => { tokenSeen = (init!.headers as Record<string, string>)['X-Session-Token']; return json(200, polls.shift()); }],
    ]);
    const phases: HostedPhase['kind'][] = [];
    const end = await new HostedSession('https://h/', deps(f)).start((p) => phases.push(p.kind));
    expect(phases).toEqual(['checking', 'queued', 'starting', 'ready']);
    expect(end).toEqual({ kind: 'ready', bridge: 'wss://h/s/s1/bridge?t=T', gateway: 'wss://h/s/s1/ws?t=T', code: 'CODE1234', remaining_s: 600 });
    expect(tokenSeen).toBe('tok-9f3a');
    expect(calls.every((c) => !c.includes('tok-9f3a'))).toBe(true);   // never in a URL the client builds
  });

  it('busy, closed, a failed bot check and an unreachable broker all fall back to the browser model, in words', async () => {
    for (const [status, error] of [[503, 'busy'], [503, 'closed'], [403, 'bot_check'], [409, 'limit']] as const) {
      const { f } = broker([
        [/\/api\/challenge$/, 'GET', () => json(200, { kind: 'pow', challenge: 'c', bits: 18 })],
        [/\/api\/sessions$/, 'POST', () => json(status, { error })],
      ]);
      const end = await new HostedSession('https://h/', deps(f)).start(() => {});
      expect(end).toMatchObject({ kind: 'refused', code: error });
      expect((end as { words: string }).words).toContain("you're in the browser model");
    }
    const down = (async () => { throw new TypeError('Failed to fetch'); }) as unknown as typeof fetch;
    expect(await new HostedSession('https://h/', deps(down)).start(() => {})).toMatchObject({ kind: 'refused', code: 'offline' });
    expect(refusedWords('busy')).toBe("Real ROS 2 is busy; you're in the browser model. Try again in a few minutes.");
  });

  it('a switched-off host (its address never answers) is reported within the first-answer limit, and Cancel still cancels', async () => {
    // a deallocated VM's address drops packets: the request hangs until something aborts it
    const silent = ((_u: string, init?: RequestInit) => new Promise((_res, rej) => {
      init?.signal?.addEventListener('abort', () => rej(init.signal!.reason), { once: true });
    })) as unknown as typeof fetch;
    const t0 = Date.now();
    const end = await new HostedSession('https://h/', { ...deps(silent), firstAnswerMs: 50 }).start(() => {});
    expect(end).toMatchObject({ kind: 'refused', code: 'offline' });
    expect((end as { words: string }).words).toMatch(/switched off .* on demand/);
    expect(Date.now() - t0).toBeLessThan(2000);
    const ac = new AbortController();
    const p = new HostedSession('https://h/', { ...deps(silent), firstAnswerMs: 60_000 }).start(() => {}, ac.signal);
    ac.abort();
    await expect(p).rejects.toMatchObject({ name: 'AbortError' });
  });
});

import { hostedConnectSrc, localHostedOverride } from '../site.config';
describe('V6.5: the hosted broker in the CSP, exactly', () => {
  it('adds only the broker\'s https: and wss: origins; a local test override cannot point anywhere else', () => {
    expect(hostedConnectSrc(null)).toEqual([]);
    expect(hostedConnectSrc({ base: 'https://coco-ros2.example.org' })).toEqual(['https://coco-ros2.example.org', 'wss://coco-ros2.example.org']);
    expect(() => hostedConnectSrc({ base: 'http://evil.example' })).toThrow();
    expect(localHostedOverride(undefined)).toBeNull();
    expect(localHostedOverride('http://127.0.0.1:8780/x')).toEqual({ base: 'http://127.0.0.1:8780' });
    expect(() => localHostedOverride('https://coco-ros2.example.org')).toThrow();
    expect(() => localHostedOverride('http://10.0.0.5:8780')).toThrow();
  });
});
