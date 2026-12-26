// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * The copy of the site that opens without a connection (sw.template.js; about 14 MB to fetch). It is fetched for somebody who uses the
 * site, not for everybody who reads one page of it, perhaps on mobile data: once they drive (game/PlayGame.tsx) or open another page that runs Python
 * (arena/worker_pool.ts, studio/sandbox.ts), or install the app (install.ts). Until then no worker is registered at all. V10: Home gets a drive ready while
 * somebody reads; that alone is not using it. And where data is to be saved, or the line is slow, only the installed app gets a copy.
 * It is an enhancement: where a browser has none, or refuses it, the site works all the same.
 */
import { waits } from '../shell/quiet';

let asked = false;
export function keepOfflineCopy(after = 15000, wanted = false): void {
  if (asked || !import.meta.env.PROD || !('serviceWorker' in navigator) || (waits() && !wanted)) return;
  asked = true;
  const base = import.meta.env.BASE_URL, copy = () => {
    void navigator.serviceWorker.register(base + 'sw.js', { scope: base, updateViaCache: 'none' }).then((r) => r.update()).catch(() => { /* the site works without it */ });
  };
  // the first scene and Python use the connection first
  if (navigator.serviceWorker.controller) copy(); else window.setTimeout(copy, after);
}
