// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: the old puzzles had links with somebody's answer in them ("challenge a friend": ?view=play&c=…&l=…&z=…). Such a
 * link opens the part of the chapter that the puzzle is now (chapters.ts, moved), and its answer is scored there again.
 */
import { lazy, Suspense, useMemo } from 'react';

export type Puzzle = 'next-node' | 'beat-the-planner' | 'search-the-bays' | 'case-file-detective';
const Answer = lazy(() => import('./SentAnswer'));

/** Nothing, unless the address holds an answer to this puzzle. */
export function Sent({ puzzle }: { puzzle: Puzzle }) {
  const sent = useMemo(() => { const q = new URLSearchParams(window.location.search); return q.get('c') === puzzle && (q.has('z') || q.has('s')) ? q : null; }, [puzzle]);
  return sent && <Suspense fallback={null}><Answer link={sent} /></Suspense>;
}
/** The level of a puzzle that the address asks for. */
export const levelAsked = (puzzle: Puzzle): string | null => { const q = new URLSearchParams(window.location.search); return q.get('c') === puzzle ? q.get('l') : null; };
