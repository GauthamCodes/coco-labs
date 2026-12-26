// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * Installing the site as an app. The browser offers it once, soon after the first page has loaded, so this listens from the start,
 * and Help shows the offer when somebody gets there. Whoever installs it wants it without a connection: then the copy is fetched.
 */
import { useEffect, useState } from 'react';
import { keepOfflineCopy } from './register';

interface InstallEvent extends Event { prompt(): Promise<{ outcome: string }> }
let offer: InstallEvent | null = null, done = false;
const listeners = new Set<() => void>(), tell = () => listeners.forEach((f) => f());

export const installOffer = () => offer;
/** This page is the installed app, or it has just been installed. */
export const installed = () => done || (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches);

export function watchInstall(): void {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e as InstallEvent; tell(); });
  window.addEventListener('appinstalled', () => { offer = null; done = true; tell(); keepOfflineCopy(0, true); });
  if (installed()) keepOfflineCopy(undefined, true);
}
export function useInstall(): void {
  const [, again] = useState(0);
  useEffect(() => { const f = () => again((n) => n + 1); listeners.add(f); return () => { listeners.delete(f); }; }, []);
}
