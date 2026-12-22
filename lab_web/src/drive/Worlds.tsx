// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: choosing a world (?view=play). Two real pictures; tapping one drives there. Challenges are inside the world,
 * behind Pause. The older games keep their own page (?view=play&menu=all).
 */
import { useEffect, type MouseEvent } from 'react';
import { warmModel } from '../arena/worker_pool';
import { enterPhonePlay } from '../play/phone';
import { navigate } from '../ui/navigation';
import { askToStart, clearStart } from './start';
import './drive.css';

const BASE = import.meta.env.BASE_URL;
const WORLDS = [
  { id: 'depot', name: 'Depot', says: 'A warehouse, 48 by 32 metres. Racks, forklifts at work, cans to fetch.',
    alt: 'COCO in the Depot, with racks of cartons and a forklift behind it' },
  { id: 'proving', name: 'Proving Ground', says: 'A test floor, 24 by 18 metres. Ramps and obstacles.',
    alt: 'COCO on the Proving Ground, with a ramp and obstacles behind it' },
] as const;

export function Worlds() {
  useEffect(() => { document.title = 'Drive · COCO Lab'; clearStart(); }, []);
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
      {WORLDS.map((w) => { const href = `${BASE}?view=play&game=free&world=${w.id}`; return <a key={w.id} href={href} data-testid={`v6-world-${w.id}`} onClick={go(href)} onPointerEnter={warm} onFocus={warm}>
        <img src={`${BASE}drive/${w.id}.webp`} width="1600" height="1000" alt={w.alt} />
        <b>{w.name}</b><span>{w.says}</span>
      </a>; })}
    </div>
    <p className="dw-more">
      <a href={`${BASE}?view=workbench&tab=editor`} data-testid="v6-world-levels">Build your own world</a>
      <a href={`${BASE}?view=play&menu=all`} data-testid="v6-more">Other games</a>
    </p>
    <p className="dw-real">Both worlds run here as a model of COCO. They also run in the Gazebo simulator with COCO’s own ROS 2 software: <a href={`${BASE}?view=ros2`} data-testid="v6-play-live">run real ROS 2</a>.</p>
  </main>;
}
