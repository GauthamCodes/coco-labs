// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: one worker at a time fetches Python. All of them need the same large file, and a page with several workers starts them together. When two ask
 * for it at the same moment and the browser keeps its cache in memory only (a private window), Chrome can lose both: one request ends with
 * ERR_CACHE_WRITE_FAILURE, and the model starts late or never. Going from Home to a question and repeating it, on an emulated phone, it had not
 * started after 20 seconds in 6 of 8 tries, and in 1 of 3 with V9 (2026-12-26; with this, in 0 of 3). So the second one waits until the first has the
 * file, and then finds it in the cache. It is a lock of the browser's own: it holds for every worker and every tab of this site, and it is let go when
 * its worker ends. Nobody waits longer than `most` for another one, because a tab in the background may stand still with it.
 */
export const MOST_MS = 15000;

export async function inTurn<T>(load: () => Promise<T>, most = MOST_MS): Promise<T> {
  let have: () => void = () => {};
  const arrived = new Promise<void>((resolve) => { have = resolve; });
  try {
    new PerformanceObserver((list, me) => { if (list.getEntries().some((e) => e.name.endsWith('.wasm'))) { me.disconnect(); have(); } }).observe({ type: 'resource', buffered: true });
  } catch { /* then the next one waits until this one has started */ }
  await new Promise<void>((go) => {
    const locks = (globalThis.navigator as Navigator | undefined)?.locks;
    if (!locks) { go(); return; }
    const late = setTimeout(go, most);
    locks.request('coco-python', () => { clearTimeout(late); go(); return arrived; }).catch(() => go());
  });
  try { return await load(); } finally { have(); }
}
