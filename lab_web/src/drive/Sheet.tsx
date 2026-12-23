// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: every page behind Pause. It is pale because the model is standing still while it is open. It never reaches the
 * edge STOP is on, and it is not modal: STOP stays in reach of a finger, a key and a screen reader.
 */
import { createContext, useContext, useEffect, useId, useRef, type ReactNode } from 'react';

/** COCO is stopped: closing the page does not make it drive. */
export const Stopped = createContext(false);

export function Sheet({ title, onClose, onBack, main = false, testId, children }: {
  title: string; onClose(): void; onBack?(): void;
  /** Keep driving is this sheet's main action (orange) */
  main?: boolean; testId?: string; children: ReactNode;
}) {
  const box = useRef<HTMLElement>(null);
  const id = useId(), stopped = useContext(Stopped);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus({ preventScroll: true });
    return () => { if (before?.isConnected) before.focus({ preventScroll: true }); };
  }, []);
  return <section ref={box} className="dr-sheet" role="dialog" aria-labelledby={id} tabIndex={-1} data-testid={testId}>
    <header>
      <h2 id={id}>{title}</h2>
      {onBack && <button type="button" className="cl-btn cl-btn--line" onClick={onBack}>Back</button>}
      <button type="button" className={main ? 'cl-btn' : 'cl-btn cl-btn--line'} data-testid="dr-resume" onClick={onClose}>{stopped ? 'Close' : 'Keep driving'}</button>
    </header>
    <div className="dr-sheet-body">{children}</div>
  </section>;
}
