// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { useState } from 'react';
import { clearPreferences } from '../prefs';
import { REPO_BLOB_URL } from '../../site.config';
import { ModeNav } from '../ui/ModeNav';

const BASE = import.meta.env.BASE_URL;

async function clearOfflineFiles() {
  const scope = new URL(BASE, location.href);
  const encoding = encodeURIComponent(scope.pathname);
  if ('serviceWorker' in navigator) {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.filter(registration => registration.scope === scope.href)
      .map(registration => registration.unregister()));
  }
  if ('caches' in window) {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(`coco-build-${encoding}-`) || key.startsWith(`coco-static-${encoding}-`))
      .map(key => caches.delete(key)));
  }
}

export function PrivacyPage() {
  const [result, setResult] = useState('');
  const [checking, setChecking] = useState(false);
  return <main className="about-page">
    <ModeNav current="about" />
    <h1>Privacy and data on this device</h1>
    <p>COCO Lab has no accounts, tracking cookies or visitor analytics. It saves settings, game records,
      course progress, Studio drafts and optional playground feedback in your browser.
      Use Download feedback on a playground to save a copy. The offline copy stores site files on this device.</p>
    <p>GitHub Pages serves the site. When you connect ROS 2, your browser talks directly to the bridge you select.
      If you open GitHub to report a problem, you can see and edit the diagnostic text before you choose to send it.</p>
    <p>A shared setup, experiment or completion link contains the settings or answers needed to open it.
      Anyone you send that link to can read its contents.</p>
    {checking ? <section aria-label="Confirm clearing data">
      <h2>Clear COCO Lab data?</h2>
      <p>This removes saved progress, drafts and offline files from this browser. Download anything you want to keep first.</p>
      <button type="button" onClick={() => {
        const removed = clearPreferences();
        setChecking(false);
        void clearOfflineFiles().then(() => setResult(removed
          ? 'Saved preferences and offline files cleared. Refreshing will save a fresh offline copy.'
          : 'Offline files cleared. Use your browser’s site settings to clear any saved preferences.'))
          .catch(() => setResult('Use your browser’s site settings to clear the remaining data.'));
      }}>Clear now</button>{' '}
      <button type="button" onClick={() => setChecking(false)}>Cancel</button>
    </section> : <button type="button" onClick={() => { setChecking(true); setResult(''); }}>Clear data on this device</button>}
    {result && <p role="status">{result}</p>}
  </main>;
}

export function LicencesPage() {
  return <main className="about-page">
    <ModeNav current="about" />
    <h1>Licences and credits</h1>
    <p>Gautham Anil created COCO Lab and its robot and warehouse assets. The repository includes the software and asset licences.</p>
    <ul>
      <li><a href={REPO_BLOB_URL + 'LICENSE'}>Apache-2.0 licence</a></li>
      <li><a href={REPO_BLOB_URL + 'docs/v2/ASSETS.md'}>Asset sources and notices</a></li>
      <li>Typefaces, all under the SIL Open Font License 1.1:{' '}
        <a href={BASE + 'licenses/barlow.txt'}>Barlow</a>, <a href={BASE + 'licenses/barlow-condensed.txt'}>Barlow Condensed</a>,{' '}
        <a href={BASE + 'licenses/ibm-plex-mono.txt'}>IBM Plex Mono</a>, <a href={BASE + 'licenses/outfit.txt'}>Outfit</a>,{' '}
        <a href={BASE + 'licenses/manrope.txt'}>Manrope</a>, <a href={BASE + 'licenses/chakra-petch.txt'}>Chakra Petch</a> and{' '}
        <a href={BASE + 'licenses/inter.txt'}>Inter</a></li>
      <li><a href={BASE + 'licenses/lucide.txt'}>Lucide icons and Feather notices</a></li>
      <li><a href={BASE + 'licenses/codemirror.txt'}>CodeMirror 6</a> (the code and XML editors)</li>
      <li><a href={BASE + 'licenses/urdf-loader.txt'}>urdf-loader</a> (the URDF Studio's 3D robot; Apache-2.0, © California Institute of Technology)</li>
      <li><a href={REPO_BLOB_URL + 'docs/v5/data/v53-hero/README.md'}>COCO Lab homepage video and poster</a></li>
      <li><a href={REPO_BLOB_URL + 'docs/v5/data/v54-social/README.md'}>Share card sources and checksums</a></li>
    </ul>
  </main>;
}
