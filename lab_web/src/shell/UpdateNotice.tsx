// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** G1.8: "New version ready" -- Save run and Reload, both the player's choice; never an automatic reload. V9: Drive shows it among its own notes. */
import { Fragment, useEffect, useState } from 'react';
import { hasRunSaver, onUpdate, saveRun, updateReady } from '../offline/updates';

export function UpdateNotice({ drive = false }: { drive?: boolean }) {
  const [ready, setReady] = useState(updateReady());
  const [saved, setSaved] = useState<'idle' | 'saved' | 'none'>('idle');
  useEffect(() => onUpdate(() => setReady(updateReady())), []);
  if (!ready) return null;
  const Buttons = drive ? 'nav' : Fragment;
  return <div className={drive ? 'dr-note' : 'update-notice'} data-wide={drive || undefined} role="status" data-testid="update-notice">
    {drive ? <p>A new version of this site is ready. Loading it ends this drive.</p> : <span>New version ready</span>}
    <Buttons><button type="button" data-testid="update-save" onClick={() => { void saveRun().then((ok) => setSaved(ok ? 'saved' : 'none')); }}
      disabled={!hasRunSaver()} title={hasRunSaver() ? 'Download this run (its input log) before reloading' : 'No run in progress'}>
      {saved === 'saved' ? 'Saved' : 'Save run'}</button>
    <button type="button" data-testid="update-reload" onClick={() => window.location.reload()}>Reload</button></Buttons>
  </div>;
}
