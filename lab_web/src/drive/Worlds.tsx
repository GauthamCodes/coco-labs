// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * Choosing a world (/drive/; V10): two pictures to the edges of the screen, each a link into its world, and three challenges, each of which starts at once.
 * While somebody drives, those are behind Pause.
 */
import { useEffect } from 'react';
import { warmModel } from '../arena/worker_pool';
import { challenges } from '../game/challenges';
import { askFor } from '../game/files';
import { waits, whenQuiet } from '../shell/quiet';
import { driveOff } from './start';
import './worlds.css';

const BASE = import.meta.env.BASE_URL;
const WORLDS = [
  { id: 'depot', name: 'Depot', says: 'A warehouse with racks, people and forklifts', size: [1800, 1240],
    alt: 'COCO in the warehouse. A forklift crosses in front of it, and its laser measures the forklift. An orange path leads round it into the racks.' },
  { id: 'proving', name: 'Proving Ground', says: 'Tight corners, and ramps that stop COCO like walls', size: [1300, 1240],
    alt: 'COCO between two walls at the foot of a ramp. Its laser draws both walls and the ramp.' },
] as const;

export function Worlds() {
  // Python and the Depot's files, while somebody chooses
  useEffect(() => { if (waits() || typeof Worker === 'undefined' || typeof WebAssembly === 'undefined') return; return whenQuiet(() => { void askFor('depot', 'aisle').then(warmModel); }); }, []);
  return <main className="dw" data-testid="play" data-ready="true">
    <h1 className="cl-sr">Choose a world</h1>
    <div className="dw-worlds">
      {WORLDS.map((w, i) => { const href = `${BASE}?view=play&game=free&world=${w.id}`, at = (type: string) => `${BASE}scene/${w.id}.${type}`; return <a key={w.id} href={href} data-testid={`v6-world-${w.id}`} onClick={driveOff(href)}>
        <picture><source type="image/avif" srcSet={at('avif')} /><img src={at('webp')} width={w.size[0]} height={w.size[1]} alt={w.alt} draggable={false} fetchPriority={i ? 'auto' : 'high'} /></picture>
        <div><h2>{w.name}</h2><p>{w.says}</p></div>
        <span className="cl-go" data-line={!!i || undefined}>Drive</span>
      </a>; })}
    </div>
    <section aria-labelledby="dw-challenges">
      <h2 id="dw-challenges" className="cl-sr">Challenges</h2>
      <ul className="dw-challenges">{challenges(BASE).map((c) => <li key={c.id}><a href={c.href} data-testid={`dw-${c.id}`} onClick={driveOff(c.href)}><h3>{c.title}</h3><p>{c.text}</p></a></li>)}</ul>
    </section>
  </main>;
}
