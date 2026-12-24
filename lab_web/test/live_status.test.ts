// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

// Whether a coco.v1 server answers (src/live/status.ts), the session roles the page reads, and the site configuration
// behind both. Every network answer is injected; nothing here touches the network.

import { describe, expect, it } from 'vitest';

import {
  CODESPACES, codespacesConnectSrc, LIVE_CONNECT_SRC_LOCAL, LIVE_REMOTE, liveConnectSrc, remoteConnectSrc,
} from '../site.config';
import { controlHolder, refusalWords, role } from '../src/live/labels';
import type { Telemetry } from '../src/live/protocol';
import { check, healthUrl } from '../src/live/status';

const WS = 'wss://coco.example.net/ws';

/** A /healthz body as coco_web's HealthHandler builds it. */
function health(live: Record<string, unknown> | undefined, protocol = 'coco.v1') {
  return { state: 'ready', protocol, ...(live ? { live } : {}) };
}
const LIVE = { access: 'code', driver: false, clients: 2, max_clients: 25, session_left_s: 900, over: null };

function answering(status: number, body: unknown) {
  const calls: string[] = [];
  const f = async (url: string) => {
    calls.push(url);
    return { status, json: async () => body };
  };
  return { f, calls };
}

describe('a server is there only when it answers as coco.v1', () => {
  it('any coco.v1 answer counts: ready, still starting, with or without a code', async () => {
    for (const [status, body] of [[200, health(LIVE)], [503, health(LIVE)], [200, health(undefined)]] as const) {
      const { f, calls } = answering(status, body);
      expect(await check(WS, f)).toEqual({ reachable: true });
      expect(calls).toEqual(['https://coco.example.net/healthz']);
    }
  });

  it.each([
    ['not JSON', 200, Symbol('unparseable')],
    ['not an object', 200, 'ready'],
    ['another protocol', 200, health(LIVE, 'coco.v2')],
    ['an HTML error page', 502, null],
  ])('an answer that is something else (%s) does not', async (_label, status, body) => {
    const f = async () => ({ status, json: async () => { if (typeof body === 'symbol') throw new SyntaxError('bad'); return body; } });
    expect(await check(WS, f)).toEqual({ reachable: false });
  });

  it('a network error is no answer, and never throws', async () => {
    expect(await check(WS, async () => { throw new TypeError('Failed to fetch'); })).toEqual({ reachable: false });
  });

  it('an endpoint that never answers times out', async () => {
    const hang = (_u: string, init?: { signal?: AbortSignal }) => new Promise<never>((_r, reject) => { init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))); });
    expect(await check(WS, hang, 20)).toEqual({ reachable: false });
  });

  it.each(['', 'not a url', 'http://coco.example.net/ws', 'ftp://x/ws', 'wss://user:pw@coco.example.net/ws'])('a malformed address %j is never asked', async (bad) => {
    const { f, calls } = answering(200, health(LIVE));
    expect(await check(bad, f)).toEqual({ reachable: false });
    expect(calls).toEqual([]);
  });

  it('healthz sits on the same host as the socket', () => {
    expect(healthUrl('wss://a.example:8443/ws')).toBe('https://a.example:8443/healthz');
    expect(healthUrl('ws://localhost:8080/ws')).toBe('http://localhost:8080/healthz');
    expect(healthUrl('https://a.example/ws')).toBeNull();
  });
});

describe('the endpoint and the CSP', () => {
  it('no laptop endpoint (V7, 2026-12-15); Codespaces\' forwarded ports; the CSP gains exactly their origins', () => {
    // The owner's Funnel worked only while the laptop served it; Gautham asked to stop offering it.
    expect(LIVE_REMOTE).toBeNull();
    expect(liveConnectSrc()).toEqual([
      ...LIVE_CONNECT_SRC_LOCAL,
      // V7: no hosted server (V6.5's is parked); V7.2: a visitor's own Codespace, sockets only
      'wss://*.app.github.dev']);
    expect(codespacesConnectSrc(CODESPACES)).toEqual(['wss://*.app.github.dev']);
    expect(() => codespacesConnectSrc({ domain: 'evil.example/x' })).toThrow();
  });

  it('a configured endpoint adds exactly its own wss: and https: origins', () => {
    expect(remoteConnectSrc({ ws: 'wss://coco.example.net/ws' }))
      .toEqual(['wss://coco.example.net', 'https://coco.example.net']);
    expect(() => remoteConnectSrc({ ws: 'ws://coco.example.net/ws' })).toThrow();
  });
});

describe('roles are read from the server, never decided here', () => {
  const tele = (control: unknown) => ({ platform: { pilot: null, arbiter: { active: null }, control } }) as unknown as Telemetry;

  it('open, driver, spectator', () => {
    expect(role(tele(undefined), 'me')).toBe('open');
    expect(role(tele({ access: 'open', over: null }), 'me')).toBe('open');
    expect(role(tele({ access: 'code', over: null, driver: true, driver_id: 'me' }), 'me')).toBe('driver');
    expect(role(tele({ access: 'code', over: null, driver: true, driver_id: 'other' }), 'me')).toBe('spectator');
    expect(role(tele({ access: 'code', over: null, driver: false, driver_id: null }), undefined)).toBe('spectator');
  });

  it('names the holder in a code session', () => {
    expect(controlHolder(tele({ access: 'code', over: null, driver: true, driver_id: 'me' }), 'me')).toBe('you');
    expect(controlHolder(tele({ access: 'code', over: null, driver: true, driver_id: 'x' }), 'me')).toBe('somebody else');
    expect(controlHolder(tele({ access: 'code', over: null, driver: false, driver_id: null }), 'me')).toBe('whoever enters the code');
    expect(controlHolder(tele({ access: 'code', over: 'killed' }), 'me')).toMatch(/ended/);
  });

  it('every server refusal code has words', () => {
    for (const code of ['spectator', 'bad_code', 'driver_present', 'rate_limited', 'session_over', 'session_full', 'stopped']) {
      expect(refusalWords(code, 'raw')).not.toBe('raw');
    }
    expect(refusalWords('something_new', 'raw')).toBe('raw');
  });
});
