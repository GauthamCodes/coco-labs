// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V6.5 (browser half): a hosted ROS 2 session from the session broker (hosting/broker, docs/v6/HOSTING.md).
 *
 *   1 GET  /api/challenge            a proof of work (no account, no third party)
 *   2 POST /api/sessions             {pow: {challenge, nonce}} -> a ticket and its token
 *   3 GET  /api/sessions/<id>        polled every 2 s (the broker drops a visitor silent for 30 s): queue
 *                                    position and wait, then READY with the proxied bridge and gateway URLs
 *   4 DELETE /api/sessions/<id>      when the visitor leaves
 *
 * The token is held in memory only (never stored). Nothing here runs until HOSTED_SESSIONS is configured.
 */

export interface Ticket {
  id: string; state: 'queued' | 'starting' | 'ready' | 'ended' | string; position: number | null; eta_s: number | null;
  renewals: number; remaining_s?: number; end_reason?: string; token?: string;
  bridge?: string; gateway?: string; control_code?: string;
}
export type HostedPhase =
  | { kind: 'checking' }                                   // solving the proof of work
  | { kind: 'queued'; position: number; eta_s: number | null }
  | { kind: 'starting'; eta_s: number | null }
  | { kind: 'ready'; bridge: string; gateway: string; code: string; remaining_s: number }
  | { kind: 'refused'; code: string; words: string };

/** What the visitor reads when there is no session for them: the MODEL keeps running (HOSTING.md §1). */
export function refusedWords(code: string, message?: string): string {
  const fallback = "you're in the browser model";
  switch (code) {
    case 'busy': return `Real ROS 2 is busy; ${fallback}. Try again in a few minutes.`;
    case 'closed': return `Real ROS 2 is closed right now; ${fallback}.`;
    // one per public address: it may be this visitor's other tab, or someone else on the same network
    case 'limit': return `A session is already open from your network (one per address, so another tab or someone nearby has it); ${fallback}.`;
    case 'bot_check': return `The check that you're a person did not pass; ${fallback}. Try again.`;
    case 'offline': return `Real ROS 2 is switched off right now (it runs on demand, to save credit); ${fallback}.`;
    case 'ended': return `The session ended${message ? ` (${message})` : ''}; ${fallback}.`;
    default: return `Real ROS 2 is not available (${code}); ${fallback}.`;
  }
}

function leadingZeroBits(d: Uint8Array): number {
  let n = 0;
  for (const b of d) { if (b === 0) { n += 8; continue; } n += Math.clz32(b) - 24; break; }
  return n;
}

/** SHA-256(challenge ":" nonce) with `bits` leading zero bits; the nonce counts up from 0 in hex, exactly as botcheck.solve. */
export async function solvePow(challenge: string, bits: number, signal?: AbortSignal,
  digest: (b: Uint8Array) => Promise<ArrayBuffer> = (b) => crypto.subtle.digest('SHA-256', b as BufferSource)): Promise<string> {
  const enc = new TextEncoder();
  for (let n = 0; ; n++) {
    if (n % 4096 === 0) { if (signal?.aborted) throw new DOMException('aborted', 'AbortError'); await new Promise((r) => setTimeout(r, 0)); }
    const nonce = n.toString(16);
    if (leadingZeroBits(new Uint8Array(await digest(enc.encode(`${challenge}:${nonce}`)))) >= bits) return nonce;
  }
}

/** How long the first request may wait. A deallocated host's address does not answer at all (no refusal), so
 *  without a limit the browser would wait for its own TCP timeout before saying the host is switched off. */
export const FIRST_ANSWER_MS = 8000;
/** The caller's signal (Cancel) and a timeout together; a timeout aborts with TimeoutError, not AbortError. */
export function withTimeout(signal: AbortSignal | undefined, ms: number): AbortSignal {
  const t = AbortSignal.timeout(ms);
  if (!signal) return t;
  const any = (AbortSignal as unknown as { any?: (s: AbortSignal[]) => AbortSignal }).any;
  return any ? any([signal, t]) : t;
}
export interface HostedDeps { fetch: typeof fetch; sleep(ms: number, signal?: AbortSignal): Promise<void>; solve: typeof solvePow; firstAnswerMs?: number }
const defaults: HostedDeps = {
  fetch: (...a) => fetch(...a),
  sleep: (ms, signal) => new Promise((res, rej) => { const t = setTimeout(res, ms); signal?.addEventListener('abort', () => { clearTimeout(t); rej(new DOMException('aborted', 'AbortError')); }, { once: true }); }),
  solve: solvePow,
};

export class HostedSession {
  ticket: Ticket | null = null;
  private token = '';
  constructor(readonly base: string, private deps: HostedDeps = defaults) {}
  private url(path: string) { return new URL(path, this.base).toString(); }

  /** Run until READY (resolves with it) or refused/ended (resolves with that); every change goes to onPhase. */
  async start(onPhase: (p: HostedPhase) => void, signal?: AbortSignal): Promise<HostedPhase> {
    const done = (p: HostedPhase) => { onPhase(p); return p; };
    const f = this.deps.fetch;
    try {
      onPhase({ kind: 'checking' });
      const ch = await (await f(this.url('/api/challenge'), { signal: withTimeout(signal, this.deps.firstAnswerMs ?? FIRST_ANSWER_MS), credentials: 'omit' })).json();
      if (ch.kind !== 'pow') return done({ kind: 'refused', code: 'unsupported', words: refusedWords('unsupported') });
      const nonce = await this.deps.solve(ch.challenge, ch.bits, signal);
      const r = await f(this.url('/api/sessions'), { method: 'POST', signal, credentials: 'omit', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pow: { challenge: ch.challenge, nonce } }) });
      let t = await r.json();
      if (!r.ok) return done({ kind: 'refused', code: t.error ?? String(r.status), words: refusedWords(t.error ?? String(r.status), t.message) });
      this.token = t.token;
      for (;;) {
        this.ticket = t;
        if (t.state === 'ready' && t.bridge && t.gateway && t.control_code) {
          return done({ kind: 'ready', bridge: t.bridge, gateway: t.gateway, code: t.control_code, remaining_s: t.remaining_s ?? 0 });
        }
        if (t.state === 'ended') return done({ kind: 'refused', code: 'ended', words: refusedWords('ended', t.end_reason) });
        onPhase(t.state === 'queued' ? { kind: 'queued', position: t.position ?? 1, eta_s: t.eta_s } : { kind: 'starting', eta_s: t.eta_s });
        await this.deps.sleep(2000, signal);
        const g = await f(this.url(`/api/sessions/${t.id}`), { signal, credentials: 'omit', headers: { 'X-Session-Token': this.token } });
        const body = await g.json();
        if (!g.ok) return done({ kind: 'refused', code: body.error ?? String(g.status), words: refusedWords(body.error ?? String(g.status), body.message) });
        t = body;
      }
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') throw e;
      return done({ kind: 'refused', code: 'offline', words: refusedWords('offline') });
    }
  }

  /** The session's state now (time left while driving). */
  async poll(): Promise<Ticket | null> {
    if (!this.ticket) return null;
    try {
      const g = await this.deps.fetch(this.url(`/api/sessions/${this.ticket.id}`), { credentials: 'omit', headers: { 'X-Session-Token': this.token } });
      if (!g.ok) return null;
      this.ticket = await g.json();
      return this.ticket;
    } catch { return null; }
  }

  async end(): Promise<void> {
    if (!this.ticket) return;
    const id = this.ticket.id; this.ticket = null;
    try { await this.deps.fetch(this.url(`/api/sessions/${id}`), { method: 'DELETE', credentials: 'omit', headers: { 'X-Session-Token': this.token }, keepalive: true }); } catch { /* the broker ends it on idle anyway */ }
  }
}
