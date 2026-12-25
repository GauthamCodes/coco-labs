// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: choosing a world (/drive/). Two real pictures; tapping one, or its button, drives there. Below them the six challenges, each
 * of which starts at once. While somebody drives, they are behind Pause.
 */
import { useEffect, type PointerEvent } from 'react';
import { warmModel } from '../arena/worker_pool';
import { challenges } from '../game/challenges';
import { clearStart, driveOff } from './start';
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
  const warm = (e: PointerEvent) => { if (typeof Worker !== 'undefined' && e.pointerType === 'mouse') void warmModel(); };   // not for a thumb that scrolls past
  return <main className="dw" data-testid="play" data-ready="true">
    <h1>Choose a world</h1>
    <div className="dw-worlds">
      {WORLDS.map((w, i) => { const href = `${BASE}?view=play&game=free&world=${w.id}`; return <a key={w.id} href={href} data-testid={`v6-world-${w.id}`} onClick={driveOff(href)} onPointerEnter={warm}>
        <img src={`${BASE}drive/${w.id}.webp`} width="1600" height="1000" alt={w.alt} />
        <h2>{w.name}</h2><p>{w.says}</p>
        <span className={i ? 'cl-btn cl-btn--line' : 'cl-btn'}>{w.go}</span>
      </a>; })}
    </div>
    <section className="dw-more" aria-labelledby="dw-challenges">
      <h2 id="dw-challenges">Or start with a challenge</h2>
      <ul>{challenges(BASE).map((c) => <li key={c.id}><a href={c.href} data-testid={`dw-${c.id}`} onClick={driveOff(c.href)}>{c.title}</a><span>{c.text}</span></li>)}</ul>
      <p><a className="cl-link" href={`${BASE}?view=workbench&tab=editor`} data-testid="v6-world-levels">Draw a world of your own</a></p>
    </section>
  </main>;
}
