// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: connecting Drive to COCO's real ROS 2 software (R5.2, V7.2, V6.5). First the way that installs nothing (the
 * visitor's own GitHub Codespace), then their own computer. Nothing typed here is stored or sent anywhere else.
 */
import { useState } from 'react';
import { codespaceNewUrl, parseCodespaceInput, type CodespaceLink } from '../live/codespace';
import { READY_IN } from '../live/codespace_times';
import { DEFAULT_BRIDGE, dockerCommand } from '../live/container';
import type { HostedPhase } from '../live/hosted';
import { SAMPLE_CART } from '../live/sample_cart';
import { SAFARI } from '../live/labels';
import { isLocalHost } from '../ros/foxglove';
import { Sheet } from './Sheet';

const BASE = import.meta.env.BASE_URL;

export interface Hosted { phase: HostedPhase | null; left: number | null; onTry(): void; onCancel(): void }
export interface ConnectProps {
  /** connected now */
  on: boolean;
  /** connected without the control code */
  watching: boolean;
  /** what is happening with the connection, or why it failed */
  words: string;
  world: 'depot' | 'proving';
  /** open the part for one's own computer straight away (an old ?live=1 link) */
  docker: boolean;
  onConnect(url: string, code: string): void; onDisconnect(): void;
  onCodespace(link: CodespaceLink): void;
  /** the visitor went to GitHub to start one: wait for its link */
  onCodespaceOpened(): void;
  /** present only when hosted sessions are configured */
  hosted?: Hosted;
  spawnWords: string; onSpawn(urdf: string, name: string): void;
  onBack(): void; onClose(): void;
}

function PasteLink({ onConnect }: { onConnect(link: CodespaceLink): void }) {
  const [text, setText] = useState(''), [code, setCode] = useState(''), [why, setWhy] = useState('');
  return <form className="dr-form" onSubmit={(e) => {
    e.preventDefault();
    const link = parseCodespaceInput(text);
    if (!link) { setWhy('That is not a codespace’s link. Paste the link its terminal printed, or its name, like fuzzy-space-train-abc123.'); return; }
    setWhy(''); onConnect({ ...link, code: link.code || code.trim().toUpperCase() });
  }}>
    <label className="cl-field">Its link or name<input data-testid="v7-codespace-input" value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} autoComplete="off" /></label>
    <label className="cl-field">Control code, if the link has none<input type="password" data-testid="v7-codespace-code" value={code} onChange={(e) => setCode(e.target.value)} spellCheck={false} autoComplete="off" /></label>
    <button type="submit" className="cl-btn cl-btn--line" data-testid="v7-codespace-connect">Connect to it</button>
    {why && <p role="alert">{why}</p>}
  </form>;
}

function OwnComputer({ world, onConnect }: Pick<ConnectProps, 'world' | 'onConnect'>) {
  const [url, setUrl] = useState(DEFAULT_BRIDGE), [code, setCode] = useState('');
  return <>
    <p>This starts COCO’s software in Docker, in the same world as this page:</p>
    <pre className="dr-code" tabIndex={0} data-testid="r5-docker-command">{dockerCommand(world === 'depot' ? 'depot' : 'arena')}</pre>
    <p>When it is ready it prints a control code. With the code you drive. Without it you only watch, and STOP will not work for you either. Ctrl+C in that terminal ends everything.</p>
    {window.location.protocol === 'https:' && !isLocalHost(window.location.hostname) && <p data-testid="r5-live-lna">Your browser may ask if this site may reach devices on your local network. Choose Allow: the device is your own computer. {SAFARI}</p>}
    <form className="dr-form" onSubmit={(e) => { e.preventDefault(); onConnect(url, code.trim()); }}>
      <label className="cl-field">Control code<input type="password" data-testid="r5-live-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="8 characters" spellCheck={false} autoComplete="off" /></label>
      <label className="cl-field">Address<input data-testid="r5-live-url" value={url} onChange={(e) => setUrl(e.target.value)} spellCheck={false} autoComplete="off" /></label>
      <button type="submit" className="cl-btn cl-btn--line" data-testid="r5-live-connect">Connect</button>
    </form>
  </>;
}

function Spawn({ words, onSpawn }: { words: string; onSpawn(urdf: string, name: string): void }) {
  const [why, setWhy] = useState('');
  return <div data-testid="v7-spawn">
    <h3>Put a robot into Gazebo</h3>
    <p>Gazebo puts it 1.5 m in front of COCO, waits 3 seconds and says here how it stands. This page does not draw it. It may only be made of boxes, cylinders and spheres.</p>
    <div className="dr-form">
      <button type="button" className="cl-btn cl-btn--line" data-testid="v7-spawn-cart" onClick={() => onSpawn(SAMPLE_CART, 'cart')}>Add a small cart</button>
      <label className="cl-field">Or your own URDF file<input type="file" accept=".urdf,.xml" data-testid="v7-spawn-file" onChange={(e) => {
        const f = e.target.files?.[0]; e.target.value = '';
        if (!f) return;
        if (f.size > 64 * 1024) { setWhy('That file is over 64 KB.'); return; }
        void f.text().then((t) => { setWhy(''); onSpawn(t, f.name.replace(/\.(urdf|xml)$/i, '').toLowerCase().replace(/[^a-z0-9_]/g, '_').slice(0, 32) || 'robot'); });
      }} /></label>
    </div>
    {(why || words) && <p role="status" data-testid="v7-spawn-words">{why || words}</p>}
  </div>;
}

const mins = (s: number | null) => (s === null ? '' : s < 90 ? `about ${Math.max(1, Math.round(s))} seconds` : `about ${Math.round(s / 60)} minutes`);
function HostedPart({ h, on }: { h: Hosted; on: boolean }) {
  const ph = h.phase;
  const busy = ph !== null && (ph.kind === 'checking' || ph.kind === 'queued' || ph.kind === 'starting');
  return <div data-testid="v6-hosted">
    <h3>On our server, for 10 minutes</h3>
    {!on && !busy && <><p>COCO’s software runs for you alone. Nothing to install and no account.</p><button type="button" className="cl-btn cl-btn--line" data-testid="v6-hosted-try" onClick={h.onTry}>Try real ROS 2</button></>}
    {busy && <p role="status" data-testid="v6-hosted-phase">{ph.kind === 'checking' ? 'Checking that you are a person. This takes a few seconds.'
      : ph.kind === 'queued' ? `You are number ${ph.position} in the queue${ph.eta_s !== null ? `, ${mins(ph.eta_s)}` : ''}. Keep this page open.`
        : `Starting Gazebo and Nav2 for you${ph.eta_s !== null ? `, ${mins(ph.eta_s)}` : ''}.`}</p>}
    {busy && <button type="button" className="cl-btn cl-btn--line" data-testid="v6-hosted-cancel" onClick={h.onCancel}>Cancel</button>}
    {on && h.left !== null && <p role="status" data-testid="v6-hosted-left">Time left: {mins(h.left)}.</p>}
  </div>;
}

export function ConnectSheet(p: ConnectProps) {
  return <Sheet title={p.on ? 'Connected' : 'Real ROS 2'} testId="r5-live-sheet" onBack={p.onBack} onClose={p.onClose}>
    {p.words && <p role="status" className="dr-state" data-testid="r5-live-status">{p.words}</p>}
    {p.on ? <>
      <p>COCO’s own ROS 2 software is running in the Gazebo simulator. {p.watching ? 'You are watching. To drive or to use STOP, connect again with the control code.' : 'Your stick, your goals and STOP go to it.'}</p>
      <button type="button" className="cl-btn cl-btn--line" data-testid="r5-live-disconnect" onClick={p.onDisconnect}>Disconnect and go back to the model</button>
      {p.hosted && <HostedPart h={p.hosted} on />}
      <Spawn words={p.spawnWords} onSpawn={p.onSpawn} />
    </> : <>
      <p>COCO’s own ROS 2 software can drive here instead of the model. It runs in the Gazebo simulator on a computer that GitHub lends you, on your account’s free hours. Nothing to install.</p>
      <p className="dr-touch">Start it from a computer: we have not tried it from a phone yet.</p>
      <p className="dr-start">
        <a className="cl-btn" data-testid="v7-codespace-open" href={codespaceNewUrl()} target="_blank" rel="noopener noreferrer" onClick={p.onCodespaceOpened}>Start it on GitHub</a>
        <a className="cl-link" href={`${BASE}?view=ros2`} data-testid="v7-codespace-guide">How it works, step by step</a>
      </p>
      <p>It opens in a new tab and is ready in {READY_IN}. You can drive the model here until then. This page changes over by itself.</p>
      <details data-testid="v7-codespace"><summary data-testid="v7-codespace-paste">Mine is already running</summary><PasteLink onConnect={p.onCodespace} /></details>
      {p.hosted && <HostedPart h={p.hosted} on={false} />}
      <details open={p.docker}><summary data-testid="r5-live-docker">Run it on my own computer</summary><OwnComputer world={p.world} onConnect={p.onConnect} /></details>
    </>}
  </Sheet>;
}
