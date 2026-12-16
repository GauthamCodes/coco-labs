// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * R5.2: "Connect to ROS 2" -- the sheet where a visitor points Play at THEIR OWN coco-ros2 container.
 * The bridge URL (topics, read-only) and the control code (printed in the container's log) are all it
 * asks; the control gateway is the bridge's host on the next port. Nothing is stored or sent elsewhere.
 */
import { useState } from 'react';
import type { HostedPhase } from '../../live/hosted';
import { codespaceNewUrl, parseCodespaceInput, type CodespaceLink } from '../../live/codespace';
import { SAMPLE_CART } from '../../live/sample_cart';

export const DEFAULT_BRIDGE = 'ws://localhost:8765';
import { isLocalHost } from '../../ros/foxglove';
export const DOCKER_COMMAND = 'docker run --rm -p 8765:8765 -p 8766:8766 ghcr.io/gauthamcodes/coco-ros2 --level depot';

export interface LiveConnectProps {
  on: boolean; words: string; level: string;
  onConnect(url: string, code: string): void; onDisconnect(): void; onClose(): void;
  /** V6.5: present only when HOSTED_SESSIONS is configured */
  hosted?: { phase: HostedPhase | null; left: number | null; onTry(): void; onCancel(): void };
  /** V7.2: connect to the visitor's own GitHub Codespace */
  onCodespace?(link: CodespaceLink): void;
  /** V8.3: the visitor opened GitHub's create page from here: wait for the link (the model plays meanwhile) */
  onCodespaceOpened?(): void;
  /** V7.2: while LIVE, spawn a URDF in Gazebo; words: the last result */
  spawn?: { onSpawn(urdf: string, name: string): void; words: string };
}

const BASE = import.meta.env.BASE_URL;
function CodespacePanel({ onConnect, onOpened }: { onConnect(link: CodespaceLink): void; onOpened?(): void }) {
  const [text, setText] = useState('');
  const [code, setCode] = useState('');
  const [why, setWhy] = useState('');
  return <div className="v7-codespace" data-testid="v7-codespace">
    <h4>RUN REAL ROS 2 · FREE <small>your own GitHub Codespace, nothing to install</small></h4>
    <p>COCO's full ROS 2 stack (Jazzy, Gazebo, Nav2) starts in a Codespace on your GitHub account, using its free monthly
      hours. When it is ready, its terminal prints a link that brings you back here, connected and labelled <b>LIVE</b>.</p>
    <p><a className="main" data-testid="v7-codespace-open" href={codespaceNewUrl()} target="_blank" rel="noopener noreferrer" onClick={() => onOpened?.()}>Open a Codespace</a>
      {' '}<a href={`${BASE}?view=ros2`} data-testid="v7-codespace-guide">Step-by-step guide</a></p>
    <form onSubmit={(e) => {
      e.preventDefault();
      const link = parseCodespaceInput(text);
      if (!link) { setWhy('Paste the link your Codespace printed, or its name (like fuzzy-space-train-abc123).'); return; }
      setWhy(''); onConnect({ ...link, code: link.code || code.trim().toUpperCase() });
    }}>
      <label>Codespace link or name <input data-testid="v7-codespace-input" value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} autoComplete="off" /></label>
      <label>Control code <input type="password" data-testid="v7-codespace-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="in the link, or 8 characters" spellCheck={false} autoComplete="off" /></label>
      <button type="submit" data-testid="v7-codespace-connect">Connect to my Codespace</button>
      {why && <p role="alert" className="r5-note">{why}</p>}
    </form>
  </div>;
}

function SpawnPanel({ s }: { s: NonNullable<LiveConnectProps['spawn']> }) {
  const [why, setWhy] = useState('');
  return <div className="v7-spawn" data-testid="v7-spawn">
    <h4>SPAWN A ROBOT IN GAZEBO <small>LIVE · real physics</small></h4>
    <p className="r5-note">It appears 1.5 m ahead of COCO. Boxes, cylinders and spheres only: meshes, plugins and sensors are
      refused for safety. Make one in URDF Studio, download it, then choose it here.</p>
    <button data-testid="v7-spawn-cart" onClick={() => s.onSpawn(SAMPLE_CART, 'cart')}>Spawn a sample cart</button>
    <label className="v7-file">Your URDF file <input type="file" accept=".urdf,.xml" data-testid="v7-spawn-file" onChange={(e) => {
      const f = e.target.files?.[0]; e.target.value = '';
      if (!f) return;
      if (f.size > 64 * 1024) { setWhy('That file is over 64 KB.'); return; }
      void f.text().then((t) => { setWhy(''); s.onSpawn(t, f.name.replace(/\.(urdf|xml)$/i, '').toLowerCase().replace(/[^a-z0-9_]/g, '_').slice(0, 32) || 'robot'); });
    }} /></label>
    {(why || s.words) && <p role="status" data-testid="v7-spawn-words">{why || s.words}</p>}
  </div>;
}

const mins = (s: number | null) => s === null ? '' : s < 90 ? `about ${Math.max(1, Math.round(s))} s` : `about ${Math.round(s / 60)} min`;
function HostedPanel({ h, on }: { h: NonNullable<LiveConnectProps['hosted']>; on: boolean }) {
  const ph = h.phase;
  const busy = ph && (ph.kind === 'checking' || ph.kind === 'queued' || ph.kind === 'starting');
  return <div className="v6-hosted" data-testid="v6-hosted">
    <h4>TRY REAL ROS 2 <small>nothing to install</small></h4>
    <p>COCO's ROS 2 stack (Jazzy, Nav2, Gazebo) runs for you on a server, alone, for 10 minutes. It is a simulation,
      labelled <b>LIVE</b>; STOP always wins and starts latched.</p>
    {!on && !busy && <button className="main" data-testid="v6-hosted-try" onClick={h.onTry}>Try real ROS 2</button>}
    {busy && <p role="status" data-testid="v6-hosted-phase">{ph.kind === 'checking' ? 'Checking that you are a person (a few seconds of work in this browser)…'
      : ph.kind === 'queued' ? `In the queue: number ${ph.position}${ph.eta_s !== null ? `, ${mins(ph.eta_s)}` : ''}. Keep this page open; you drive the browser model meanwhile.`
      : `Starting Gazebo and Nav2 for you${ph.eta_s !== null ? ` (${mins(ph.eta_s)})` : ''}…`}</p>}
    {busy && <button data-testid="v6-hosted-cancel" onClick={h.onCancel}>Cancel</button>}
    {on && h.left !== null && <p role="status" data-testid="v6-hosted-left">Hosted session: {mins(h.left)} left.</p>}
  </div>;
}

export function LiveConnect(p: LiveConnectProps) {
  const [url, setUrl] = useState(DEFAULT_BRIDGE);
  const [code, setCode] = useState('');
  return <section className="g1-sheet g1-glass r5-live" role="dialog" aria-label="Connect to ROS 2" data-testid="r5-live-sheet">
    <h3>CONNECT TO ROS 2 <small>{p.on ? 'LIVE' : 'MODEL'}</small></h3>
    {p.on && p.spawn && <SpawnPanel s={p.spawn} />}
    {!p.on && p.onCodespace && <CodespacePanel onConnect={p.onCodespace} onOpened={p.onCodespaceOpened} />}
    {p.hosted && <HostedPanel h={p.hosted} on={p.on} />}
    {(p.hosted || p.onCodespace) && <h4>OR RUN IT ON YOUR COMPUTER (DOCKER)</h4>}
    <p>Run COCO's full ROS 2 stack (Jazzy, Nav2, Gazebo, headless) on your computer, then connect. It is a simulation in
      Gazebo, labelled <b>LIVE</b> while it runs; no physical robot exists.</p>
    <pre className="r5-cmd" data-testid="r5-docker-command">{DOCKER_COMMAND}</pre>
    <p className="r5-note">This page is the {p.level}: start the container with the same level. When it is ready its log
      prints <code>CONTROL CODE: …</code>; enter it to drive. With the code you are the driver and your STOP always
      works; without it you only watch (a watcher's STOP is refused). <kbd>Ctrl+C</kbd> in the container's terminal stops everything.</p>
    {window.location.protocol === 'https:' && !isLocalHost(window.location.hostname) && <p className="r5-note" data-testid="r5-live-lna">Your browser may ask whether
      this site may connect to devices on your local network: choose <b>Allow</b>. Chrome and Firefox ask before a website can reach
      localhost, where the container runs.</p>}
    {!p.on && <form onSubmit={(e) => { e.preventDefault(); p.onConnect(url, code.trim()); }}>
      <label>Bridge URL <input data-testid="r5-live-url" value={url} onChange={(e) => setUrl(e.target.value)} spellCheck={false} autoComplete="off" /></label>
      <label>Control code <input type="password" data-testid="r5-live-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="8 characters" spellCheck={false} autoComplete="off" /></label>
      <button type="submit" className="main" data-testid="r5-live-connect">Connect</button>
    </form>}
    {p.on && <button className="main" data-testid="r5-live-disconnect" onClick={p.onDisconnect}>Disconnect (back to MODEL)</button>}
    {p.words && <p role="status" data-testid="r5-live-status">{p.words}</p>}
    <button className="x" aria-label="Close" onClick={p.onClose}>✕</button>
  </section>;
}
