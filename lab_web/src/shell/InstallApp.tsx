// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { useEffect, useState } from 'react';
import { startOfflineCache } from '../offline/register';

interface InstallEvent extends Event {
  prompt(): Promise<{ outcome: string }>;
}

export function InstallApp() {
  const [prompt, setPrompt] = useState<InstallEvent | null>(null);
  const [help, setHelp] = useState(false);
  const [installed, setInstalled] = useState(() => window.matchMedia('(display-mode: standalone)').matches);
  useEffect(() => {
    const handle = (event: Event) => { event.preventDefault(); setPrompt(event as InstallEvent); };
    const done = () => { setInstalled(true); setPrompt(null); };
    window.addEventListener('beforeinstallprompt', handle);
    window.addEventListener('appinstalled', done);
    return () => { window.removeEventListener('beforeinstallprompt', handle); window.removeEventListener('appinstalled', done); };
  }, []);
  if (installed) return null;
  return <>
    <button type="button" aria-expanded={help} onClick={() => {
      startOfflineCache();
      if (prompt) {
        setPrompt(null);
        void prompt.prompt().then(({ outcome }) => { if (outcome === 'accepted') setInstalled(true); })
          .catch(() => setHelp(true));
      } else setHelp(!help);
    }}>Install app</button>
    {help && <p role="status">Open the browser menu and choose Install or Add to Home Screen. Safari on iPhone offers this in Share.</p>}
  </>;
}
