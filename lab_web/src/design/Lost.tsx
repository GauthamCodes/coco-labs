// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** Something this page needs did not come: which thing, why as far as we know, and one way to try again. Learn's pictures say it in their own place (src/lesson/Trouble.tsx). */
import type { ReactNode } from 'react';

const LINE = /check your connection|failed to fetch|networkerror|load failed|importing a module script failed|dynamically imported module|^\d{3}$|\bhttp \d{3}/i;

/** A link that carries something, such as a run, and cannot be read. What the decoder says about it helps nobody. */
export const BROKEN_LINK = 'We cannot read this link. It is incomplete, or it was changed. Copy all of it and try again.';
export const lineLost = (error: unknown) => LINE.test(String((error as Error)?.message ?? error));
/** Every browser has its own words for a lost connection, and none of them is a person's. Anything else says what it says. */
export function why(error: unknown): string {
  const said = String((error as Error)?.message ?? error).trim();
  return lineLost(said) ? (/connection\.$/.test(said) ? said : 'Check your connection.') : /[.!?]$/.test(said) ? said : `${said}.`;
}

/** `error`: what the program said. A lost connection may come back, so the page offers to try again; anything else would only fail again. */
export function Lost({ children, error, again = () => window.location.reload() }: { children?: ReactNode; error?: unknown; again?: () => void }) {
  const said = error === undefined ? null : why(error);
  return <div className="cl-lost" role="alert"><p>{children}{children && said && ' '}{said}</p>{(said === null || lineLost(said)) && <button type="button" className="cl-btn cl-btn--line" onClick={again}>Try again</button>}</div>;
}
