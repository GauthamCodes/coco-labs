// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * Does a coco.v1 server answer behind this address? Pure: the fetch is injected, so every answer is tested
 * (`test/live_status.test.ts`). Who may drive is decided by the server (coco_web/control.py); nothing here grants or
 * refuses control. (The card for a scheduled public session went with V9; V7 had stopped offering one.)
 */

/** The /healthz URL on the same host as a wss:// coco.v1 endpoint, or null. */
export function healthUrl(ws: string | null | undefined): string | null {
  if (!ws) return null;
  let u: URL;
  try {
    u = new URL(ws);
  } catch {
    return null;
  }
  if (u.protocol !== 'wss:' && u.protocol !== 'ws:') return null;
  if (u.username || u.password) return null;
  return `${u.protocol === 'wss:' ? 'https:' : 'http:'}//${u.host}/healthz`;
}

export type FetchLike = (url: string, init?: {
  signal?: AbortSignal; cache?: RequestCache; credentials?: RequestCredentials; mode?: RequestMode;
})
  => Promise<{ status: number; json(): Promise<unknown> }>;

/** What one /healthz check found. */
export interface CheckResult { reachable: boolean }

/** A /healthz body from a coco.v1 server, whatever its session state: the stack is there. */
export function isCocoHealth(body: unknown): boolean {
  return !!body && typeof body === 'object' && (body as Record<string, unknown>).protocol === 'coco.v1';
}

/** A server on the visitor's own machine (the Docker quickstart's stack). */
export function isLoopback(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return h === 'localhost' || h.endsWith('.localhost') || h === '[::1]' || /^127(\.\d{1,3}){3}$/.test(h);
}

/**
 * Check the endpoint once. Never throws; anything unexpected is "not reachable". It is reachable for ANY coco.v1 answer
 * (200 or 503, open or code access): the page opens its socket only then.
 *
 * A loopback endpoint is asked with an OPAQUE request (`no-cors`): a local platform_server has no `origins` allowlist, so
 * it sends no CORS header (coco_web HealthHandler, frozen) and a readable request would be refused by the browser even
 * with the stack up. There, any answer at all means "something is listening"; the socket then speaks coco.v1 as before.
 */
export async function check(ws: string | null | undefined, fetchFn: FetchLike, timeoutMs = 4000): Promise<CheckResult> {
  const url = healthUrl(ws);
  if (!url) return { reachable: false };
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    if (isLoopback(new URL(url).hostname)) { await fetchFn(url, { signal: ctl.signal, cache: 'no-store', credentials: 'omit', mode: 'no-cors' }); return { reachable: true }; }
    const r = await fetchFn(url, { signal: ctl.signal, cache: 'no-store', credentials: 'omit' });
    return { reachable: isCocoHealth(await r.json()) };
  } catch { return { reachable: false }; } finally { clearTimeout(timer); }
}
