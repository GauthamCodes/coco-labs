// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: choosing a world (?view=play). Two real pictures; tapping one, or its button, drives there. Challenges are inside the world,
 * behind Pause.
 */
import { useEffect, type MouseEvent } from 'react';
import { warmModel } from '../arena/worker_pool';
import { enterPhonePlay } from '../play/phone';
import { navigate } from '../ui/navigation';
import { askToStart, clearStart } from './start';
import './drive.css';

const BASE = import.meta.env.BASE_URL;
const WORLDS = [
  { id: 'depot', name: 'Depot', says: 'A 48 by 32 metre warehouse with racks and forklifts.', go: 'Drive in the Depot',
    alt: 'COCO in the Depot, with racks of cartons and a forklift behind it' },
  { id: 'proving', name: 'Proving Ground', says: 'A 24 by 18 metre test floor with ramps.', go: 'Drive on the Proving Ground',
    alt: 'COCO on the Proving Ground, with a ramp and obstacles behind it' },
] as const;

export function Worlds() {
  useEffect(() => { clearStart(); }, []);
  const warm = () => { if (typeof Worker !== 'undefined') void warmModel(); };
  const go = (href: string) => (e: MouseEvent) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    e.preventDefault();
    askToStart();
    void enterPhonePlay({ landscape: false });   // this tap is the gesture a phone needs for full screen
    navigate(href);
  };
  return <main className="dw" data-testid="play" data-ready="true">
    <h1>Choose a world</h1>
    <div className="dw-worlds">
      {WORLDS.map((w, i) => { const href = `${BASE}?view=play&game=free&world=${w.id}`; return <a key={w.id} href={href} data-testid={`v6-world-${w.id}`} onClick={go(href)} onPointerEnter={warm} onFocus={warm}>
        <img src={`${BASE}drive/${w.id}.webp`} width="1600" height="1000" alt={w.alt} />
        <h2>{w.name}</h2><p>{w.says}</p>
        <span className={i ? 'cl-btn cl-btn--line' : 'cl-btn'}>{w.go}</span>
      </a>; })}
    </div>
    <div className="dw-more">
      <p><a className="cl-link" href={`${BASE}?view=workbench&tab=editor`} data-testid="v6-world-levels">Build your own world</a></p>
      <p>Both have <a href={`${BASE}?view=play&game=free&world=depot&challenges=1`} data-testid="dr-challenges-link">challenges</a>: parking, races, things to find and to fetch. While you drive, they are behind Pause.</p>
      <p>Here you drive a model of COCO. The same two worlds also run in the Gazebo simulator with COCO’s own software: <a href={`${BASE}?view=ros2`} data-testid="v6-play-live">run real ROS 2</a>.</p>
    </div>
  </main>;
}
