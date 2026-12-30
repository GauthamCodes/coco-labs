// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** Pause: the six things that are not needed every second (V10), and under them two that are needed once. */
import { useState, type ButtonHTMLAttributes } from 'react';
import type { CamMode } from '../game/render/camera';
import { PLANNER_LABEL, PLANNER_WHAT, PLAY_PLANNERS, type PlayPlanner } from '../game/planners';
import type { Tier } from '../game/world/build3d';
import { isPhone } from '../play/phone';
import { isBool, readPref, writePref } from '../prefs';
import { Sheet } from './Sheet';

const BASE = import.meta.env.BASE_URL;
export type Page = 'pause' | 'challenges' | 'connect' | 'waiting' | 'settings' | 'help';

function Row({ name, says, k, ...b }: { name: string; says?: string; k?: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <li><button type="button" {...b}><b>{name}</b>{says && <span>{says}</span>}{k && <kbd>{k}</kbd>}</button></li>;
}

const CAMERAS: [CamMode, string][] = [['chase', 'Behind'], ['tactical', 'Above'], ['orbit', 'Free']];

export interface PauseProps {
  live: boolean;
  /** LIVE without the control code: someone else, or nobody, drives */
  watching: boolean; keys: boolean; cam: CamMode; senses: boolean; waiting: boolean;
  /** a round with things to carry */
  round: boolean;
  onPage(p: Page): void; onClose(): void; onAgain(): void; onCamera(m: CamMode): void; onSenses(): void;
  /** whether what the laser measures is drawn */
  sensors: boolean; onSensors(on: boolean): void;
}

export function PauseSheet(p: PauseProps) {
  const k = (key: string) => (p.keys ? key : undefined);
  return <Sheet title="Paused" main testId="g1-pause-menu" onClose={p.onClose}>
    {p.live && <p className="dr-state" role="note">COCO keeps going in Gazebo while this page is open. {p.watching ? 'You are watching, so STOP does not work for you.' : 'Press STOP to stop it.'}</p>}
    <ul className="dr-list" data-pause="">
      {(p.live || p.waiting) && <Row name={p.live ? 'The connection to ROS 2' : 'Real ROS 2 is starting'} says={p.live ? 'Disconnect, or add a robot' : 'See how far it is'} data-testid="r5-menu-live" onClick={() => p.onPage(p.waiting ? 'waiting' : 'connect')} />}
      <Row name="Challenges" says="Fetch a rod, dodge the forklifts, race COCO" data-testid="v6-challenges-button" onClick={() => p.onPage('challenges')} />
      {!p.live && <Row name="Start again" says={p.round ? 'This round, from its beginning' : 'Back to where COCO started'} k={k('N')} data-testid="dr-again" onClick={p.onAgain} />}
      <li data-wide=""><div className="dr-camera" role="group" aria-label="Camera"><b>Camera</b>{CAMERAS.map(([id, name]) => <button key={id} type="button" aria-pressed={!p.senses && p.cam === id} data-testid={`dr-cam-${id}`} onClick={() => p.onCamera(id)}>{name}</button>)}
        <button type="button" aria-pressed={p.senses} data-testid="g2-view-sim" title="As in RViz, the viewer made for ROS 2" onClick={() => { if (!p.senses) p.onSenses(); }}>Engineer</button></div></li>
      <li><div className="dr-camera" role="group" aria-label="Sensors"><b>Sensors</b>{([[true, 'Shown'], [false, 'Hidden']] as const).map(([on, name]) => <button key={name} type="button" aria-pressed={p.sensors === on} data-testid={`dr-sensors-${on ? 'on' : 'off'}`} onClick={() => p.onSensors(on)}>{name}</button>)}</div></li>
      <li><a href={BASE} data-testid="dr-home"><b>Home</b></a></li>
    </ul>
    <p className="dr-foot">
      <button type="button" data-testid="dr-settings" onClick={() => p.onPage('settings')}>Settings</button>
      <button type="button" data-testid="dr-help" onClick={() => p.onPage('help')}>How to drive</button>
    </p>
  </Sheet>;
}

function Check({ name, pref, on, onChange }: { name: string; pref: Parameters<typeof writePref>[0]; on: boolean; onChange?(v: boolean): void }) {
  const [v, set] = useState(() => readPref(pref, on, isBool));
  return <label className="dr-check"><input type="checkbox" checked={v} onChange={(e) => { set(e.target.checked); writePref(pref, e.target.checked); onChange?.(e.target.checked); }} />{name}</label>;
}

export function SettingsSheet({ tier, onTier, planner, onPlanner, onSound, onBack, onClose }: { tier: Tier; onTier(t: Tier): void; /** how COCO looks for its way; null in a race, whose recording used A* */ planner: PlayPlanner | null; onPlanner(p: PlayPlanner): void; onSound(on: boolean): void; onBack(): void; onClose(): void }) {
  const phone = isPhone();
  return <Sheet title="Settings" main testId="g1-settings" onBack={onBack} onClose={onClose}>
    <label className="cl-field">Picture quality<select value={tier} data-testid="dr-quality" onChange={(e) => onTier(e.target.value as Tier)}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label>
    {planner && <><label className="cl-field">How COCO looks for a path<select value={planner} data-testid="dr-planner" onChange={(e) => onPlanner(e.target.value as PlayPlanner)}>{PLAY_PLANNERS.map((id) => <option key={id} value={id}>{PLANNER_LABEL[id]}</option>)}</select></label>
      <p>{PLANNER_WHAT[planner]}</p></>}
    <p>Changing one of these starts the drive again.</p>
    <Check name="Sound" pref="sound" on={false} onChange={onSound} />
    {phone && <Check name="Vibration" pref="haptics" on />}
    {phone && <Check name="Draw up to 120 pictures a second (uses more battery)" pref="phone120" on={false} />}
    <p>These are kept in this browser only.</p>
  </Sheet>;
}

/** `objects`: the world has things COCO can pick up (the Proving Ground has none) */
export function HelpSheet({ keys, objects = true, onBack, onClose }: { keys: boolean; objects?: boolean; onBack(): void; onClose(): void }) {
  const line = 'The path COCO has found. It plans on a grid of squares, so the line has corners even where the floor is empty.';
  const senses = 'The coloured lines are its laser, the dots what it hits: red is a metre away or less, blue five metres or more. Pause has a switch for it.';
  const rows: [string, string][] = keys ? [
    ['Drive', 'W, A, S and D, or the arrow keys.'],
    ['Stop', 'Space. Press R, or hold the same button for a moment, to drive again.'],
    ['Go somewhere', 'Click the floor, or press M for the map. Then press G, and COCO plans a path and drives there.'],
    ['The orange line', line],
    ['What COCO sees', `${senses} V turns it on and off, too.`],
    ['Pick something up', 'Drive up to a coloured rod. When COCO can reach it, G grabs it.'],
    ['Look around', 'Drag to turn the camera, scroll to come closer. View, or C, looks from behind COCO, from above, or freely.'],
    ['The numbers', 'Beside the map is COCO’s speed, on a dial that is full at its top speed, and under it who drives. Yaw is which way COCO faces: 0° is along the map, to the right, and it grows as COCO turns left. The arrow shows where the goal is, seen from COCO: up is straight ahead.'],
    ['ROS 2', 'What COCO’s programs send each other while it drives, in the format of ROS 2. P opens it, too.'],
    ['With a gamepad', 'The left stick drives, or the right trigger forward and the left one back. A presses the button, B is STOP (hold it to drive again), X lets COCO drive itself, Y changes the camera, Start pauses, and closes the map.'],
  ] : [
    ['Drive', 'Put your left thumb down anywhere on the left half and drag.'],
    ['Stop', 'Press STOP. Hold it for a moment to drive again.'],
    ['Go somewhere', 'Press Set goal, tap a place on the map, then press Go. COCO plans a path and drives there.'],
    ['The orange line', line],
    ['What COCO sees', senses],
    ['Pick something up', 'Drive up to a coloured rod. When COCO can reach it, the button says Grab.'],
    ['Look around', 'Drag on the right half to turn the camera. Pinch to come closer. View looks from behind COCO, from above, or freely.'],
    ['ROS 2', 'What COCO’s programs send each other while it drives, in the format of ROS 2.'],
  ];
  return <Sheet title="How to drive" main testId="dr-help-sheet" onBack={onBack} onClose={onClose}>
    <dl className="dr-help">{rows.filter(([what]) => objects || what !== 'Pick something up').map(([what, how]) => <div key={what}><dt>{what}</dt><dd>{how}</dd></div>)}</dl>
    <p><a href={`${BASE}?view=help`}>More questions and answers</a></p>
  </Sheet>;
}
