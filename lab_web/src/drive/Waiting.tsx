// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: while a visitor's Codespace starts (V8.3). One line at the top of the world says how far it is; a tap opens the
 * five stages. A stage is marked done only when it was really seen (live/codespace_wait.ts says from where).
 */
import { useEffect, useState } from 'react';
import { clock, STAGE_WORDS, WAIT_STAGES, type WaitState } from '../live/codespace_wait';
import { READY_IN } from '../live/codespace_times';
import { Sheet } from './Sheet';

const useSeconds = () => { const [, set] = useState(0); useEffect(() => { const t = setInterval(() => set((k) => k + 1), 1000); return () => clearInterval(t); }, []); };

export function WaitingNote({ wait, startedAt, onOpen }: { wait: WaitState; startedAt: number; onOpen(): void }) {
  useSeconds();
  return <section className="dr-note" data-testid="v8-wait-note" aria-label="Real ROS 2 is starting">
    <p><b>{STAGE_WORDS[wait.stage]}</b> {clock(performance.now() - startedAt)}</p>
    <button type="button" onClick={onOpen}>Details</button>
  </section>;
}

export function WaitingSteps({ wait, startedAt, now = () => performance.now() }: { wait: WaitState; startedAt: number; now?: () => number }) {
  useSeconds();
  const elapsed = now() - startedAt, cur = WAIT_STAGES.indexOf(wait.stage);
  return <>
    <ol className="dr-steps">{WAIT_STAGES.map((st, k) => {
      const at = wait.seenAt[st], next = wait.seenAt[WAIT_STAGES[k + 1]];
      const state = k < cur ? 'done' : k === cur ? 'now' : 'next';
      const time = state === 'done' && at !== undefined && next !== undefined ? next - at : state === 'now' && at !== undefined && st !== 'connected' ? elapsed - at : null;
      return <li key={st} data-testid={`v8-stage-${st}`} data-state={state} aria-current={state === 'now' ? 'step' : undefined}>
        <span>{STAGE_WORDS[st]}{state === 'done' && <span className="cl-sr">, done</span>}</span>{time !== null && <time>{clock(time)}</time>}</li>;
    })}</ol>
    <p>It takes {READY_IN}.</p>
    <p>{wait.stage === 'creating' ? 'GitHub’s editor asks two things. Press Trust Folder & Continue, then Open. This tab carries on by itself.' : 'Until it is ready you are driving the model. This page changes over by itself.'}</p>
  </>;
}

export function WaitingSheet(p: { wait: WaitState; startedAt: number; onStop(): void; onBack(): void; onClose(): void }) {
  return <Sheet title="Starting up" main testId="v8-wait" onBack={p.onBack} onClose={p.onClose}>
    <WaitingSteps wait={p.wait} startedAt={p.startedAt} />
    <button type="button" className="cl-btn cl-btn--line" data-testid="v8-wait-cancel" onClick={p.onStop}>Stop waiting for it</button>
  </Sheet>;
}
