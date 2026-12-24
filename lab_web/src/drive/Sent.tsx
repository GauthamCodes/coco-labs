// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: the old "challenge a friend" links for the two challenges that are driven (?view=play&c=race-the-ghost and
 * c=map-the-arena, with &z= or &s=) open that challenge on the Proving Ground, and say how the friend did, worked out
 * again from the drive in the link.
 */
import { lazy, Suspense, useState } from 'react';
import { Note } from './Hud';

const Answer = lazy(() => import('../lesson/SentAnswer'));

export function SentNote() {
  const [sent, setSent] = useState(() => { const q = new URLSearchParams(window.location.search); return ['race-the-ghost', 'map-the-arena'].includes(q.get('c') ?? '') && (q.has('z') || q.has('s')) ? q : null; });
  return sent && <Suspense fallback={null}><Note testId="dr-sent" wide><Answer link={sent} /><nav><button type="button" onClick={() => setSent(null)}>Close</button></nav></Note></Suspense>;
}
