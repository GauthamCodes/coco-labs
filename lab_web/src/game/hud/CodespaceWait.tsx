// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V8.3: the waiting card while a visitor's Codespace starts. Five stages, each ticked when it was actually seen
 * (src/live/codespace_wait.ts says from where); the current one shows its own clock. The browser model keeps
 * playing behind it, labelled MODEL, until the gateway answers and Play switches to LIVE by itself.
 * The typical times are the ones measured in a real 2-core Codespace (docs/v7/data/codespace-real/timings.json).
 */
import { useEffect, useState } from 'react';
import { clock, STAGE_WORDS, WAIT_STAGES, type WaitState } from '../../live/codespace_wait';

/** Measured once, 2026-12-15, a real 2-core Codespace (docs/v7/data/codespace-real/timings.json). */
export const MEASURED = { creating_s: 348, stack_s: 167, when: '2026-12-16' };   // docs/v8/data/codespace-real/timings.json

export function CodespaceWait({ wait, startedAt, onCancel, now = () => performance.now() }:
  { wait: WaitState; startedAt: number; onCancel(): void; now?: () => number }) {
  const [, setTick] = useState(0);
  useEffect(() => { const t = setInterval(() => setTick((k) => k + 1), 1000); return () => clearInterval(t); }, []);
  const elapsed = now() - startedAt;
  const cur = WAIT_STAGES.indexOf(wait.stage);
  return (
    <section className="g1-sheet g1-glass v8-wait" data-testid="v8-wait" aria-label="Your Codespace is starting" aria-live="polite">
      <h3>Your Codespace is starting <small>{clock(elapsed)}</small></h3>
      <ol className="v8-stages">
        {WAIT_STAGES.map((st, k) => {
          const at = wait.seenAt[st];
          const state = k < cur ? 'done' : k === cur ? 'now' : 'next';
          const nextAt = wait.seenAt[WAIT_STAGES[k + 1]];
          const took = at !== undefined && nextAt !== undefined ? nextAt - at : null;
          return (
            <li key={st} className={`v8-stage v8-${state}`} data-testid={`v8-stage-${st}`} data-state={state}>
              <span className="v8-mark" aria-hidden>{state === 'done' ? '✓' : state === 'now' ? '•' : ''}</span>
              {STAGE_WORDS[st]}
              {state === 'done' && took !== null && <small> {clock(took)}</small>}
              {state === 'now' && at !== undefined && st !== 'connected' && <small> {clock(elapsed - at)}…</small>}
            </li>
          );
        })}
      </ol>
      {wait.stage === 'creating'
        ? <p className="r5-note">When VS Code opens, it opens COCO Lab in a new tab by itself (if VS Code asks, choose Open), and this tab carries on from there.
          In our test GitHub took {clock(MEASURED.creating_s * 1000)} to build the container ({MEASURED.when}).</p>
        : <p className="r5-note">COCO's real stack is starting in your Codespace. In our test it took {clock(MEASURED.stack_s * 1000)} on 2 cores ({MEASURED.when}).</p>}
      <p className="r5-note"><b>Meanwhile you are driving the browser model (MODEL · kinematic)</b>, in the same world. Play switches to LIVE by itself when ROS 2 is ready.</p>
      <button className="x" aria-label="Stop waiting for the Codespace" data-testid="v8-wait-cancel" onClick={onCancel}>✕</button>
    </section>
  );
}
