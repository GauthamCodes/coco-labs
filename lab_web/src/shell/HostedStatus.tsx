// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V6.1: the status page of the hosted ROS 2 sessions (?view=status). It reads the broker's public
 * /api/status (docs/v6/HOSTING.md) every 10 s. Before the service is deployed (HOSTED_SESSIONS is
 * null) it fetches nothing and says so: no invented availability.
 */
import { useEffect, useState } from 'react';
import { HOSTED_SESSIONS, REPO_BLOB_URL } from '../../site.config';
import { ModeNav } from '../ui/ModeNav';

export type BrokerStatus = {
  open: boolean; closed_reason: string | null; cap: number; active: number; queued: number;
  session_s: number; wait_estimate_s: number | null; next_slot_s: number | null; version: string; utc: string;
  budget?: { spent_usd: number; cap_usd: number; fraction: number | null; warning: boolean; capped: boolean };
};

type View = { kind: 'unconfigured' } | { kind: 'loading' } | { kind: 'offline'; why: string } | { kind: 'ok'; s: BrokerStatus };

export function minutes(s: number | null): string {
  if (s === null) return 'unknown';
  if (s < 60) return 'under a minute';
  const m = Math.round(s / 60);
  return m === 1 ? 'about 1 minute' : `about ${m} minutes`;
}

/** One plain sentence for a visitor: can I drive real ROS 2 now, and if not, why. */
export function headline(v: View): string {
  if (v.kind === 'unconfigured') return 'Hosted real ROS 2 sessions are not running yet. Play uses the browser model, and you can still connect your own ROS 2 under Advanced.';
  if (v.kind === 'loading') return 'Checking the session server…';
  if (v.kind === 'offline') return 'The session server is switched off right now (it runs on demand, to save credit), so Play uses the browser model.';
  const s = v.s;
  if (!s.open) return `Real ROS 2 sessions are closed: ${s.closed_reason ?? 'no reason given'}. Play uses the browser model.`;
  if (s.active < s.cap) return 'A real ROS 2 session is free now.';
  return `All ${s.cap} session${s.cap === 1 ? ' is' : 's are'} in use; the wait is ${minutes(s.wait_estimate_s)}.`;
}

export function HostedStatusPage() {
  const [view, setView] = useState<View>(HOSTED_SESSIONS ? { kind: 'loading' } : { kind: 'unconfigured' });
  useEffect(() => {
    if (!HOSTED_SESSIONS) return;
    const statusUrl = new URL('/api/status', HOSTED_SESSIONS.base);
    let alive = true;
    const poll = async () => {
      try {
        const r = await fetch(statusUrl, { credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(8000) });   // a switched-off host never answers
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const s = await r.json() as BrokerStatus;
        if (alive) setView({ kind: 'ok', s });
      } catch (e) {
        if (alive) setView({ kind: 'offline', why: String((e as Error).message ?? e) });
      }
    };
    void poll();
    const t = window.setInterval(poll, 10_000);
    return () => { alive = false; window.clearInterval(t); };
  }, []);
  return <main className="about-page" data-testid="hosted-status">
    <ModeNav current="connect" evidence="LIVE" />
    <h1>Real ROS 2 sessions: status</h1>
    <p data-testid="hosted-status-headline" role="status">{headline(view)}</p>
    {view.kind === 'ok' && <dl className="hosted-status">
      <dt>Sessions in use</dt><dd>{view.s.active} of {view.s.cap}</dd>
      <dt>Waiting</dt><dd>{view.s.queued}</dd>
      <dt>Session length</dt><dd>{Math.round(view.s.session_s / 60)} minutes</dd>
      {view.s.budget && <><dt>This month's budget</dt>
        <dd>{Math.round((view.s.budget.fraction ?? 0) * 100)}% used{view.s.budget.capped ? ' (closed until next month)' : ''}</dd></>}
      <dt>Checked</dt><dd>{view.s.utc}</dd>
    </dl>}
    {view.kind === 'offline' && <p className="muted">The server did not answer ({view.why}).</p>}
    <p>Each session is one real Gazebo simulation with Nav2 and COCO's safety arbiter, running on a server for you
      alone for 10 minutes. It is a simulation (LIVE), never a physical robot. How it is built, what it costs and how
      it is isolated: <a href={`${REPO_BLOB_URL}docs/v6/HOSTING.md`} rel="noopener">HOSTING.md</a>.</p>
  </main>;
}
