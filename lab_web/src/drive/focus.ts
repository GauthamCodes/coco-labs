// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * Where the keyboard was, while something stands over the drive (a page behind Pause, the map): it goes back there when that closes. A page that follows another one at once
 * (Pause, then Settings) takes over what the first one kept: the button that led to it is gone by then, and the keyboard would land nowhere.
 */
import { useEffect, type RefObject } from 'react';

let kept: HTMLElement | null = null;

/** `first`: what the keyboard is on while it is open. */
export function useFocusBack(first: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const at = document.activeElement as HTMLElement | null, before = kept ?? (at && at !== document.body ? at : null);
    kept = null;
    first.current?.focus({ preventScroll: true });
    return () => {
      kept = before; setTimeout(() => { if (kept === before) kept = null; }, 0);
      if (before?.isConnected) before.focus({ preventScroll: true });
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}
