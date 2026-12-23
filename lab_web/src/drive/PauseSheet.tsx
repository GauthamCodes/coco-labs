// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9: Pause. Everything that is not needed every second lives here, as plain text you can read down. */
import { useState, type ButtonHTMLAttributes } from 'react';
import type { CamMode } from '../game/render/camera';
import type { Tier } from '../game/world/build3d';
import { isPhone } from '../play/phone';
import { isBool, readPref, writePref } from '../prefs';
import { saveBag } from '../ros/bag_saver';
import { Sheet } from './Sheet';

const BASE = import.meta.env.BASE_URL;
export type Page = 'pause' | 'challenges' | 'connect' | 'waiting' | 'settings' | 'help';

function Row({ name, says, k, ...b }: { name: string; says?: string; k?: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <li><button type="button" {...b}><b>{name}</b>{says && <span>{says}</span>}{k && <kbd>{k}</kbd>}</button></li>;
}

function SaveRun() {
  const [says, setSays] = useState('A recording that ROS 2 tools can open');
  return <Row name="Save this run" says={says} data-testid="g2-save-bag" onClick={async () => {
    setSays('Saving');
    const r = await saveBag();
    setSays(r.ok ? `Saved as ${r.name}, ${(r.bytes / 1e6).toFixed(1)} MB` : `Not saved: ${r.why}`);
  }} />;
}

const CAMERAS: [CamMode, string][] = [['chase', 'Behind'], ['tactical', 'Above'], ['orbit', 'Free']];

export interface PauseProps {
  live: boolean;
  /** LIVE without the control code: someone else, or nobody, drives */
  watching: boolean; keys: boolean; auto: boolean; hasGoal: boolean; cam: CamMode; senses: boolean; waiting: boolean;
  onPage(p: Page): void; onClose(): void; onAuto(): void; onAgain(): void; onCamera(m: CamMode): void; onSenses(): void; onData(): void; onPackage(): void;
}

export function PauseSheet(p: PauseProps) {
  const k = (key: string) => (p.keys ? key : undefined);
  return <Sheet title="Paused" main testId="g1-pause-menu" onClose={p.onClose}>
    {p.live && <p className="dr-state" role="note">COCO keeps going in Gazebo while this page is open. {p.watching ? 'You are watching, so STOP does not work for you.' : 'Press STOP to stop it.'}</p>}
    <div className="dr-menu"><ul className="dr-list">
      <Row name="Challenges" says="Park, follow a route, map the floor" data-testid="v6-challenges-button" onClick={() => p.onPage('challenges')} />
      <Row name={p.auto ? 'Drive it myself again' : p.hasGoal ? 'Let COCO drive to the goal' : 'Let COCO drive itself'} says={p.auto ? undefined : p.hasGoal ? 'It plans the way there' : 'You choose a place, it finds the way'} k={k('F')} data-testid="hud-autonomy" onClick={p.onAuto} />
      {!p.live && <Row name="Start again" says="Back to where COCO started" k={k('N')} data-testid="dr-again" onClick={p.onAgain} />}
      <li><div className="dr-camera" role="group" aria-label="Camera"><b>Camera</b>{CAMERAS.map(([id, name]) => <button key={id} type="button" aria-pressed={!p.senses && p.cam === id} data-testid={`dr-cam-${id}`} onClick={() => p.onCamera(id)}>{name}</button>)}</div></li>
      <Row name={p.senses ? 'Back to the normal view' : 'The view of a robot engineer'} says={p.senses ? undefined : 'As in RViz, the viewer made for ROS 2'} k={k('X')} data-testid={p.senses ? 'g2-view-game' : 'g2-view-sim'} onClick={p.onSenses} />
    </ul><h3>ROS 2</h3><ul className="dr-list">
      <Row name={p.live ? 'The connection to ROS 2' : p.waiting ? 'Your Codespace is starting' : 'Drive real ROS 2'} says={p.live ? 'Disconnect, or add a robot' : p.waiting ? 'See how far it is' : 'COCO’s real software, in the Gazebo simulator'} data-testid="r5-menu-live" onClick={() => p.onPage(p.waiting && !p.live ? 'waiting' : 'connect')} />
      <Row name="ROS 2 data" says="What COCO’s programs tell each other" k={k('P')} data-testid="g2-panels-button" onClick={p.onData} />
      {!p.live && <SaveRun />}
      <Row name="Download this world" says="With your goal, for a computer that has ROS 2" data-testid="r5-menu-package" onClick={p.onPackage} />
    </ul></div>
    <p className="dr-foot">
      <button type="button" data-testid="dr-settings" onClick={() => p.onPage('settings')}>Settings</button>
      <button type="button" data-testid="dr-help" onClick={() => p.onPage('help')}>How to drive</button>
      <a href={`${BASE}?view=play`} data-testid="dr-leave">Other worlds</a>
      <a href={BASE}>Home</a>
    </p>
  </Sheet>;
}

function Check({ name, pref, on, onChange }: { name: string; pref: Parameters<typeof writePref>[0]; on: boolean; onChange?(v: boolean): void }) {
  const [v, set] = useState(() => readPref(pref, on, isBool));
  return <label className="dr-check"><input type="checkbox" checked={v} onChange={(e) => { set(e.target.checked); writePref(pref, e.target.checked); onChange?.(e.target.checked); }} />{name}</label>;
}

export function SettingsSheet({ tier, onTier, onSound, onBack, onClose }: { tier: Tier; onTier(t: Tier): void; onSound(on: boolean): void; onBack(): void; onClose(): void }) {
  const phone = isPhone();
  return <Sheet title="Settings" testId="g1-settings" onBack={onBack} onClose={onClose}>
    <label className="cl-field">Picture quality<select value={tier} data-testid="dr-quality" onChange={(e) => onTier(e.target.value as Tier)}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label>
    <p>Changing the quality starts the drive again.</p>
    <Check name="Sound" pref="sound" on={false} onChange={onSound} />
    {phone && <Check name="Vibration" pref="haptics" on />}
    {phone && <Check name="Draw up to 120 pictures a second (uses more battery)" pref="phone120" on={false} />}
    <p>These are kept in this browser only.</p>
  </Sheet>;
}

export function HelpSheet({ keys, onBack, onClose }: { keys: boolean; onBack(): void; onClose(): void }) {
  const line = 'The way COCO has found. It looks for it square by square, so the line has corners even where the floor is empty.';
  const senses = 'Dots are what COCO’s laser hits, the outlines on the floor are its map. A forklift has dots but no outline: it is not on the map.';
  const rows: [string, string][] = keys ? [
    ['Drive', 'W, A, S and D, or the arrow keys.'],
    ['Stop', 'Space. Press R, or hold the red button, to drive again.'],
    ['Go somewhere', 'Click the floor, or press M for the map. Then press G and COCO finds the way.'],
    ['The orange line', line],
    ['Sensors', `${senses} V turns it on and off.`],
    ['Pick something up', 'Drive up to a can. When COCO can reach it, G grabs it.'],
    ['Look around', 'Drag to turn the camera, scroll to come closer.'],
  ] : [
    ['Drive', 'Put your left thumb down anywhere on the left half and drag.'],
    ['Stop', 'Press STOP. Hold it for a moment to drive again.'],
    ['Go somewhere', 'Press Set goal, tap a place on the map, then press Go. COCO finds the way.'],
    ['The orange line', line],
    ['Sensors', senses],
    ['Pick something up', 'Drive up to a can. When COCO can reach it, the button says Grab.'],
    ['Look around', 'Drag on the right half to turn the camera. Pinch to come closer.'],
  ];
  return <Sheet title="How to drive" testId="dr-help-sheet" onBack={onBack} onClose={onClose}>
    <dl className="dr-help">{rows.map(([what, how]) => <div key={what}><dt>{what}</dt><dd>{how}</dd></div>)}</dl>
    <p><a href={`${BASE}?view=help`}>Every word we use, explained</a></p>
  </Sheet>;
}
