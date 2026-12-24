// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9: a row of tabs by keyboard. Tab reaches the open one; the arrows, Home and End move along the row and open what they reach. */
import type { KeyboardEvent } from 'react';

const STEP: Record<string, (at: number, n: number) => number> = { ArrowRight: (at, n) => (at + 1) % n, ArrowLeft: (at, n) => (at + n - 1) % n, Home: () => 0, End: (_, n) => n - 1 };

export function alongTabs(e: KeyboardEvent<HTMLElement>) {
  const step = STEP[e.key], tabs = [...e.currentTarget.querySelectorAll<HTMLElement>('[role=tab]')], at = tabs.indexOf(document.activeElement as HTMLElement);
  if (!step || at < 0) return;
  e.preventDefault();
  const next = tabs[step(at, tabs.length)];
  next.focus();
  next.click();
}
/** for each tab of such a row */
export const tab = (open: boolean) => ({ role: 'tab', 'aria-selected': open, tabIndex: open ? 0 : -1 }) as const;
