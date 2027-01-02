// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9: the one dialog of the pages that are read (Drive has its own pages behind Pause). Escape and a press beside it close it, and the focus goes back to where it was. */
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { besideDialog, trapDialogTab } from '../ui/dialog';

export function Dialog({ title, testId, onClose, children }: { title: string; testId?: string; onClose(): void; children: ReactNode }) {
  const box = useRef<HTMLDialogElement>(null), id = useId();
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null, d = box.current;
    d?.showModal();
    return () => { d?.close(); if (before?.isConnected) before.focus(); };
  }, []);
  return <dialog ref={box} className="cl-dialog" aria-labelledby={id} data-testid={testId} onKeyDown={trapDialogTab}
    onCancel={(e) => { e.preventDefault(); onClose(); }} onPointerDown={(e) => { if (e.target === e.currentTarget && besideDialog(e.currentTarget.getBoundingClientRect(), e.clientX, e.clientY)) onClose(); }}>
    <div><div className="cl-dialog-top"><h2 id={id}>{title}</h2><button type="button" className="cl-btn cl-btn--line" onClick={onClose}>Close</button></div>{children}</div>
  </dialog>;
}
