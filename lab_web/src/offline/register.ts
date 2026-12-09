// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

let registration: Promise<void> | undefined;

/** Unsupported or blocked service workers leave the online app available. */
export function startOfflineCache(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  registration ??= navigator.serviceWorker
    .register(import.meta.env.BASE_URL + 'sw.js', { scope: import.meta.env.BASE_URL, updateViaCache: 'none' })
    .then(worker => worker.update())
    .then(() => {}, () => { registration = undefined; });
}

export function registerStaticCache(canDownload: () => boolean): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  if (navigator.serviceWorker.controller) {
    startOfflineCache();
    return;
  }
  // An uncached simulation and a full offline install need the same connection.
  const whenReady = () => {
    if (registration) return;
    if (canDownload()) startOfflineCache();
    else window.setTimeout(whenReady, 15000);
  };
  window.setTimeout(whenReady, 15000);
}
