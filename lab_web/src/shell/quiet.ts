// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V10: preparing a drive while somebody reads: when that may begin, and for whom it must not. */
interface Line { saveData?: boolean; effectiveType?: string; downlink?: number }
/** Somebody who saves data, or whose line would be busy for long: nothing large is fetched before it is asked for. */
export const waits = () => { const c = (navigator as Navigator & { connection?: Line }).connection; return !!c && (!!c.saveData || /2g|3g/.test(c.effectiveType ?? '') || (c.downlink ?? 10) < 1.5); };
/** Once all that the page shows is there and nothing happens on it. */
export function whenQuiet(go: () => void): () => void {
  let id = 0;
  const idle = window.requestIdleCallback ?? ((f: () => void) => window.setTimeout(f, 200)), soon = () => { id = idle(go, { timeout: 1000 }) as number; };
  if (document.readyState === 'complete') soon(); else window.addEventListener('load', soon, { once: true });
  return () => { window.removeEventListener('load', soon); (window.cancelIdleCallback ?? window.clearTimeout)(id); };
}
