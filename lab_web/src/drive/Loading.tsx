// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: getting a world ready. COCO, the world's name, one message and one line of progress. The message changes; a
 * second one never joins it. Reading surface: nothing runs yet.
 */
import type { ReactNode } from 'react';

const BASE = import.meta.env.BASE_URL;

export interface LoadingProps {
  name: string;
  /** what is happening now, or what went wrong */
  message: ReactNode;
  /** 0..1 */
  done: number;
  ready: boolean;
  /** the wait is long, or something failed: offer a way out */
  stuck: boolean; failed: boolean;
  onDrive(): void; onAgain(): void;
  testId?: string;
}

export function Loading(p: LoadingProps) {
  return <section className="dr-load" data-testid="g1-loading" aria-labelledby="dr-load-name">
    <img src={`${BASE}home/coco.webp`} width="1500" height="1000" alt="" draggable={false} />
    <div>
      <h1 id="dr-load-name">{p.name}</h1>
      <p role={p.failed ? 'alert' : 'status'} data-testid={p.testId ?? 'dr-load-message'}>{p.message}</p>
      <div className="dr-line" role="progressbar" aria-label={`Getting ${p.name} ready`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p.done * 100)} hidden={p.failed}><i style={{ transform: `scaleX(${p.done})` }} /></div>
      <nav>
        {p.ready && <button type="button" className="cl-btn" data-testid="g1-play" onClick={p.onDrive}>Drive</button>}
        {p.stuck && !p.ready && <button type="button" className="cl-btn" onClick={p.onAgain}>Start again</button>}
        <a className="cl-link" href={`${BASE}?view=play`}>Choose another world</a>
      </nav>
    </div>
  </section>;
}
