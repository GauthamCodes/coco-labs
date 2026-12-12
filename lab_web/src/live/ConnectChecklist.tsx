// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { useEffect, useState } from 'react';
import { DOCKER_COMMAND } from '../game/hud/LiveConnect';
import type { ProbeReport } from './gate';
import type { ConnState } from './client';
const BASE = import.meta.env.BASE_URL;

const dockerCheck = "docker info --format '{{.ServerVersion}}'";

// The loopback permission is separate from access to other private addresses.
function useLoopbackPermission() {
  const [permission, setPermission] = useState<PermissionState | null>(null);
  useEffect(() => {
    let mounted = true;
    let status: PermissionStatus | undefined;
    const update = () => { if (mounted && status) setPermission(status.state); };
    void navigator.permissions?.query({ name: 'loopback-network' as PermissionName }).then(result => {
      if (!mounted) return;
      status = result;
      status.addEventListener('change', update);
      update();
    }).catch(() => {});
    return () => { mounted = false; status?.removeEventListener('change', update); };
  }, []);
  return permission;
}

export function ConnectChecklist({ reach, conn, welcomed, attempted }: {
  reach: ProbeReport | null; conn: ConnState; welcomed: boolean; attempted: boolean;
}) {
  const permission = useLoopbackPermission();
  const [version, setVersion] = useState('');
  const dockerReady = /^\d+\.\d+(?:\.[\w.+-]+)?$/.test(version.trim());
  const healthy = reach?.reachable === true;
  return <section className="live-checklist" aria-label="Connect COCO's simulation" data-testid="live-checklist">
    <h2>Connect COCO’s simulation</h2>
    <ol>
      <li>
        <strong>Docker running</strong>
        <p>Run <code>{dockerCheck}</code> in a terminal. If it fails, start Docker and try the command again.</p>
        <label>Docker version from your terminal <input value={version} onChange={e => setVersion(e.target.value)} placeholder="Paste the version" autoComplete="off" /></label>
        <p role="status">{dockerReady ? 'Version entered.' : version.trim() ? 'Enter the version number printed by Docker.' : 'Check in your terminal.'}</p>
      </li>
      <li>
        <strong>Container healthy</strong>
        {healthy ? <p>The COCO health check passed.</p> : <>
          <p>Start COCO with this command and wait for READY. Press Connect below to check it.</p>
          <pre>{DOCKER_COMMAND}</pre>
          <CopyCommand />
          {attempted && reach && permission !== 'denied' && <p role="status">The health check was unsuccessful. Check the container log and the published port, then retry.</p>}
        </>}
      </li>
      <li>
        <strong>Browser permission</strong>
        <p role="status">{permission === 'denied' ? 'Allow local network access in this site’s browser settings, then press Connect again.'
          : permission === 'granted' || healthy ? 'Local access is available.'
          : 'If your browser asks for local network access when you connect, choose Allow.'}</p>
      </li>
      <li>
        <strong>Connected</strong>
        <p role="status">{conn === 'open' && welcomed ? 'The browser received the COCO gateway’s welcome message.'
          : healthy && (conn === 'closed' || conn === 'silent') ? 'The health check passed but the connection is closed. Confirm the gateway address and press Connect again.'
          : attempted ? 'Checking the connection.' : 'Press Connect to open the link.'}</p>
        {/* QA 2026-12-12: the same container drives Play's 3D robot (LIVE); this page is the researcher's view of it */}
        <p><a className="live-play-link" data-testid="live-open-play" href={`${BASE}?view=play&game=free&world=depot&live=1`}>Drive it in 3D in Play →</a></p>
      </li>
    </ol>
  </section>;
}

/** QA 2026-12-12: one tap copies the docker command (no typing it on a phone or retyping it from a screenshot). */
function CopyCommand() {
  const [done, setDone] = useState<'' | 'copied' | 'failed'>('');
  return <p><button type="button" className="live-copy" data-testid="live-copy-command" onClick={() => {
    void navigator.clipboard?.writeText(DOCKER_COMMAND).then(() => setDone('copied'), () => setDone('failed'));
  }}>Copy the command</button> <span role="status">{done === 'copied' ? 'Copied.' : done === 'failed' ? 'Copy was blocked: select the command and copy it.' : ''}</span></p>;
}
