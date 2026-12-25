// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { lazy, Suspense, useEffect, useState } from 'react';
import { SETTINGS_OPEN } from './settings_events';

const Settings = lazy(() => import('./Settings'));
/** Waits for somebody to ask for the settings, and loads them then. */
export function GlobalSettings() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = () => setOpen(true), close = () => setOpen(false);
    window.addEventListener(SETTINGS_OPEN, show);
    window.addEventListener('popstate', close);
    return () => { window.removeEventListener(SETTINGS_OPEN, show); window.removeEventListener('popstate', close); };
  }, []);
  return open ? <Suspense fallback={null}><Settings onClose={() => setOpen(false)} /></Suspense> : null;
}
