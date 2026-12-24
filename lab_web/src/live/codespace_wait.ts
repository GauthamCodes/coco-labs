// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V8.3: while a visitor's Codespace starts, show how far it has got and keep the browser model playing; switch
 * to LIVE only when COCO's control gateway answers.
 *
 * What is known, and from where (nothing is guessed):
 *   - before the terminal's link reaches this page: only the time since the visitor asked GitHub for a Codespace
 *     (GitHub tells this page nothing); the page shows it against the times we measured;
 *   - after the link: the Codespace's gateway port (8766). Nothing answering = the container or its ports are
 *     not up yet; stack_status.py's {"type":"starting","stage":...} frame = the stack's own stage (V8 images);
 *     the gateway's {"type":"welcome"} = ready (then Play connects as before, and the views say LIVE).
 *
 * A probe opens the gateway's WebSocket, says hello, reads one frame and closes. It never claims control and
 * sends no command. The control code is not sent by the probe.
 */
import { codespaceUrls, type CodespaceTarget } from './codespace';

/** The stages Play shows, in order. */
export const WAIT_STAGES = ['creating', 'container', 'gazebo', 'nav2', 'connected'] as const;
export type WaitStage = typeof WAIT_STAGES[number];

export const STAGE_WORDS: Record<WaitStage, string> = {
  creating: 'GitHub gets the computer ready',
  container: 'COCO’s software starts',
  gazebo: 'Gazebo, the simulator, starts',
  nav2: 'Nav2, which finds the way, starts',
  connected: 'Connected',
};

/** stack_status.py's stage names (docker/coco-ros2/entrypoint.sh) to Play's stages. */
export function stageFromStack(stage: string | undefined): WaitStage {
  switch (stage) {
    case 'gazebo': case 'robot': return 'gazebo';
    case 'nav2': case 'gateway': return 'nav2';
    default: return 'container';
  }
}

export type ProbeResult =
  | { kind: 'down' }                                    // nothing answered (yet)
  | { kind: 'starting'; stage: WaitStage; detail: string }
  | { kind: 'ready' };

/** Read one frame from the gateway: welcome = ready, starting = the stack's stage. */
export function probeGateway(url: string, timeoutMs = 4000, WS: typeof WebSocket = WebSocket): Promise<ProbeResult> {
  return new Promise((resolve) => {
    let done = false;
    let ws: WebSocket | null = null;
    const finish = (r: ProbeResult) => { if (done) return; done = true; clearTimeout(t); try { ws?.close(); } catch { /* closed */ } resolve(r); };
    const t = setTimeout(() => finish({ kind: 'down' }), timeoutMs);
    try { ws = new WS(url); } catch { finish({ kind: 'down' }); return; }
    ws.onopen = () => { try { ws?.send(JSON.stringify({ type: 'hello', client: 'coco-lab-wait', binary: false })); } catch { /* onclose follows */ } };
    ws.onmessage = (e) => {
      let f: { type?: string; stage?: string } = {};
      try { f = JSON.parse(String(e.data)); } catch { return; }
      if (f.type === 'welcome') finish({ kind: 'ready' });
      else if (f.type === 'starting') finish({ kind: 'starting', stage: stageFromStack(f.stage), detail: String(f.stage ?? '') });
    };
    ws.onerror = () => finish({ kind: 'down' });
    ws.onclose = () => finish({ kind: 'down' });
  });
}

export interface WaitState {
  stage: WaitStage;
  /** when each stage was first seen (ms since the wait began); creating is 0 */
  seenAt: Partial<Record<WaitStage, number>>;
  /** the stack's own stage name, if a V8 image said it */
  detail: string;
}

/** Fold one probe into the state; a stage never goes backwards (a probe can miss the status server's last frame). */
export function advance(s: WaitState, r: ProbeResult, nowMs: number): WaitState {
  const next: WaitStage = r.kind === 'ready' ? 'connected' : r.kind === 'starting' ? r.stage : 'container';
  const at = WAIT_STAGES.indexOf(next);
  if (at < WAIT_STAGES.indexOf(s.stage)) return s;
  const detail = r.kind === 'starting' ? r.detail : s.detail;
  if (next === s.stage && detail === s.detail) return s;
  const seenAt = { ...s.seenAt };
  for (const st of WAIT_STAGES.slice(0, at + 1)) if (seenAt[st] === undefined) seenAt[st] = nowMs;
  return { stage: next, seenAt, detail };
}

/** Waiting for GitHub (no link yet): only the time since the visitor asked is known. */
export function initialWait(): WaitState {
  return { stage: 'creating', seenAt: { creating: 0 }, detail: '' };
}

/**
 * Poll a Codespace's gateway every `everyMs` until it answers welcome (then `onReady`) or `stop()` is called.
 * `onState` gets every change.
 */
export function waitForCodespace(t: CodespaceTarget, ev: { onState(s: WaitState): void; onReady(): void },
  opts: { everyMs?: number; probe?: (url: string) => Promise<ProbeResult>; now?: () => number; startedMs?: number } = {}): { stop(): void } {
  const every = opts.everyMs ?? 3000;
  const probe = opts.probe ?? ((u: string) => probeGateway(u));
  const now = opts.now ?? (() => performance.now());
  const t0 = opts.startedMs ?? now();
  const url = codespaceUrls(t).gateway;
  let state: WaitState = { stage: 'container', seenAt: { creating: 0, container: now() - t0 }, detail: '' };
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  ev.onState(state);
  const tick = async () => {
    if (stopped) return;
    const r = await probe(url);
    if (stopped) return;
    const next = advance(state, r, now() - t0);
    if (next !== state) { state = next; ev.onState(state); }
    if (r.kind === 'ready') { stopped = true; ev.onReady(); return; }
    timer = setTimeout(() => void tick(), every);
  };
  void tick();
  return { stop() { stopped = true; if (timer) clearTimeout(timer); } };
}

/** "m:ss" */
export const clock = (ms: number) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

/**
 * V8.3: the tab where the visitor asked for a Codespace (and plays the model meanwhile) and the tab the terminal's
 * link opens find each other on one same-origin BroadcastChannel; the waiting tab takes the link, the link's tab
 * says so. No storage is used; nothing leaves this browser.
 */
export const HANDOFF_CHANNEL = 'coco-lab-codespace';
export type HandoffMsg =
  | { type: 'link-here'; name: string; domain: string; code: string; nonce: string }
  | { type: 'taken'; nonce: string };

/** The link's tab: offer the link; resolves true if a waiting tab took it within `ms`. */
export function offerLink(link: { name: string; domain: string; code: string }, ms = 1500,
  make: (n: string) => BroadcastChannel | null = (n) => (typeof BroadcastChannel === 'function' ? new BroadcastChannel(n) : null)): Promise<boolean> {
  return new Promise((resolve) => {
    const ch = make(HANDOFF_CHANNEL);
    if (!ch) { resolve(false); return; }
    const nonce = Array.from(crypto.getRandomValues(new Uint32Array(2)), (v) => v.toString(36)).join('');
    const t = setTimeout(() => { ch.close(); resolve(false); }, ms);
    ch.onmessage = (e: MessageEvent<HandoffMsg>) => {
      if (e.data?.type === 'taken' && e.data.nonce === nonce) { clearTimeout(t); ch.close(); resolve(true); }
    };
    ch.postMessage({ type: 'link-here', ...link, nonce } satisfies HandoffMsg);
  });
}

/** The waiting tab: take the first valid link offered. Returns a function that stops listening. */
export function listenForLink(onLink: (l: { name: string; domain: string; code: string }) => void,
  valid: (l: { name: string; domain: string; code: string }) => boolean,
  make: (n: string) => BroadcastChannel | null = (n) => (typeof BroadcastChannel === 'function' ? new BroadcastChannel(n) : null)): () => void {
  const ch = make(HANDOFF_CHANNEL);
  if (!ch) return () => undefined;
  let taken = false;
  ch.onmessage = (e: MessageEvent<HandoffMsg>) => {
    const m = e.data;
    if (taken || m?.type !== 'link-here') return;
    const l = { name: m.name, domain: m.domain, code: m.code };
    if (!valid(l)) return;
    taken = true;
    ch.postMessage({ type: 'taken', nonce: m.nonce } satisfies HandoffMsg);
    onLink(l);
  };
  return () => ch.close();
}
