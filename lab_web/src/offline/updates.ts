// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * G1.8, update isolation, the page's half (sw.template.js is the worker's).
 *
 * A page is the build of the index it loaded (`<meta name="coco-build">`). It tells the
 * service worker so ('hello'), and the worker answers it from that build's cache even
 * after a newer build takes over. The page's workers name the build in their URLs
 * (`pinnedBase()`: `<base>__b/<build>/`), because a worker's requests carry no page.
 * When a newer build is ready the page shows "New version ready" with Save run and
 * Reload, and never reloads by itself: a run in progress is the player's.
 *
 * V9 (2026-12-25): a page whose visitor only reads has no service worker and no copy (register.ts). It asks the server
 * which build it has (`lookForUpdate`) when somebody comes back to the tab, and when a worker's file is gone.
 */
const BASE = import.meta.env.BASE_URL;
const BUILD = /^[0-9a-f]{64}$/;

let pins = false;
let initialHello: Promise<void> | undefined;
let latest: string | null = null;
const listeners = new Set<() => void>();
type Saved = { name: string; data: unknown } | null;
let saver: (() => Saved | Promise<Saved>) | null = null;

/** This page's build, or null (the dev server has none). */
export function documentBuild(): string | null {
  if (typeof document === 'undefined') return null;
  const v = document.querySelector('meta[name="coco-build"]')?.getAttribute('content') ?? '';
  return BUILD.test(v) ? v : null;
}

/** The base a worker loads runtime and data from: pinned to this page's build once the service worker can serve it. */
export function pinnedBase(): string {
  const b = documentBuild();
  return pins && b ? `${BASE}__b/${b}/` : BASE;
}

/** The copy was cleared (Privacy), and with it the service worker that answers pinned paths: from here on files come from their ordinary addresses. */
export function forgetCopy(): void { pins = false; initialHello = undefined; }

/** Let early worker loads use pinned paths when a service worker controls this page. */
export function workerPathsReady(): Promise<void> | undefined {
  return pins ? undefined : initialHello;
}

/** A build other than this page's is installed and ready. */
export function updateReady(): boolean {
  const b = documentBuild();
  return !!(b && latest && latest !== b);
}

export function onUpdate(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

function saw(version: unknown) {
  if (typeof version !== 'string' || !BUILD.test(version) || version === latest) return;
  latest = version;
  listeners.forEach((f) => f());
}

/** A page without a service worker: is there another build on the server now? Its own files may then be gone. */
export async function lookForUpdate(): Promise<void> {
  if (!documentBuild() || (typeof navigator !== 'undefined' && navigator.serviceWorker?.controller)) return;
  const page = await fetch(BASE, { cache: 'no-store', credentials: 'omit' }).then((r) => (r.ok ? r.text() : '')).catch(() => '');
  saw(/name="coco-build" content="([^"]+)"/.exec(page)?.[1]);
}

async function hello(worker: ServiceWorker | null) {
  const build = documentBuild();
  if (!worker || !build) return;
  const ch = new MessageChannel();
  const reply = new Promise<unknown>((resolve) => { ch.port1.onmessage = (e) => resolve(e.data); window.setTimeout(() => resolve(null), 3000); });
  worker.postMessage({ type: 'hello', build }, [ch.port2]);
  const d = await reply as { version?: unknown; pins?: unknown; retained?: unknown } | string | null;
  // a worker from before G1.8 answers nothing (or a bare version) and knows no pinned paths
  if (d && typeof d === 'object') {
    if (d.pins === true) pins = true;
    // QA 2026-12-29: a worker without this page's build passed the page on from the server: the page is the newer one, and the
    // worker's own build no update. (It said "New version ready" until the new worker had fetched its copy, and for good if that failed.)
    if (!(d.retained === false && d.version !== build)) saw(d.version);
  }
}

/** Start: say which build this page is, listen for newer ones, look for one when the page comes back. */
export function initUpdates(): void {
  if (!import.meta.env.PROD) return;
  let last = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || Date.now() - last < 5 * 60_000) return;
    last = Date.now();
    if (navigator.serviceWorker?.controller) void navigator.serviceWorker.getRegistration().then((r) => r?.update()).catch(() => {});
    else void lookForUpdate();
  });
  if (!('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker;
  if (sw.controller) initialHello = hello(sw.controller).catch(() => {});
  sw.addEventListener('controllerchange', () => { void hello(sw.controller).catch(() => {}); });
  sw.addEventListener('message', (e) => { if (e.data?.type === 'coco-build') saw(e.data.version); });
}

/** The view with a run in progress says how to save it (the game: its record; the Arena: its input log). */
export function registerRunSaver(fn: () => Saved | Promise<Saved>): () => void {
  saver = fn;
  return () => { if (saver === fn) saver = null; };
}

export const hasRunSaver = (): boolean => saver !== null;

/** Download the run in progress as JSON; false if there is none. */
export async function saveRun(): Promise<boolean> {
  const r = await saver?.();
  if (!r) return false;
  const url = URL.createObjectURL(new Blob([JSON.stringify(r.data, null, 1) + '\n'], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url; a.download = r.name; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  return true;
}
