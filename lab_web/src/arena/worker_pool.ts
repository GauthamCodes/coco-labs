// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** One warm interpreter, no running model or personal data. Claimed once. */
import { perf } from './perf';
import { keepOfflineCopy } from '../offline/register';
import { lookForUpdate, pinnedBase, workerPathsReady } from '../offline/updates';
let warm: Worker | null = null;
export function createArenaWorker(): Worker {
  const worker = new Worker(new URL('./arena.worker.ts', import.meta.url), { type: 'module' });
  worker.addEventListener('error', () => void lookForUpdate());   // its file is gone when a new version was published since
  return worker;
}
export async function warmModel(): Promise<void> {
  const ready = workerPathsReady();
  if (ready) await ready;
  if (warm) return;
  warm = createArenaWorker();
  warm.addEventListener('message', event => { if (event.data.type === 'mark') perf.mark(event.data.name, event.data.at); });
  const base = pinnedBase();  // G1.8: pinned to this page's build
  warm.postMessage({ type: 'warm', pyodideBase: `${base}generated/pyodide/`, assetsBase: `${base}generated/`, seed: 1, planner: 'astar', batchSize: 2048, hashVersion: 3 });
  warm.onerror = () => { warm?.terminate(); warm = null; };
}
/** A worker that is about to run something: from here on somebody uses the site, so their browser keeps a copy of it. (`ahead`: only Home getting a drive ready.) */
export function claimWarmWorker(eligible: boolean, ahead = false): Worker {
  if (!ahead) keepOfflineCopy();
  if (!eligible || !warm) return createArenaWorker();
  const worker = warm; warm = null; worker.onerror = null;
  return worker;
}
