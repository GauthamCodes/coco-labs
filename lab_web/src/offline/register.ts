// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * The copy of the site that opens without a connection (sw.template.js; about 10 MB to fetch). It is fetched for somebody who uses the
 * site, not for everybody who reads one page of it, perhaps on mobile data: once they drive or open another page that runs Python
 * (arena/worker_pool.ts, studio/sandbox.ts), or install the app (install.ts). Until then no worker is registered at all.
 * It is an enhancement: where a browser has none, or refuses it, the site works all the same.
 */
let asked = false;
export function keepOfflineCopy(after = 15000): void {
  if (asked || !import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  asked = true;
  const base = import.meta.env.BASE_URL, copy = () => {
    void navigator.serviceWorker.register(base + 'sw.js', { scope: base, updateViaCache: 'none' }).then((r) => r.update()).catch(() => { /* the site works without it */ });
  };
  // the first scene and Python use the connection first
  if (navigator.serviceWorker.controller) copy(); else window.setTimeout(copy, after);
}
