// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: the 15 fixed sets of routes (COCO-Bench v1) as a reader meets them: a plain name, one line on what is special about
 * it, and its real routes on its real floor (generated/r1/sets.json, from docs/v9/data/sets/routes.json). Benchmarks,
 * Leaderboard and Model vs ROS 2 all use this one list: in the margin of a wide screen, in one field on a small one.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { META, type Family } from './spec';

const GEN = `${import.meta.env.BASE_URL}generated/`;

export interface SetWords { name: string; says: string }
export const SETS: Record<string, SetWords> = {
  'depot-nav-100': { name: 'All over the Depot', says: '100 routes, shared out between the six zones they start in.' },
  'depot-long-50': { name: 'Long routes', says: '50 routes of 35 m or more, through at least three zones.' },
  'depot-narrow-30': { name: 'Tight places', says: '30 routes through the workshop’s maze and between the racks.' },
  'depot-clutter-50': { name: 'A cluttered Depot', says: '50 routes past 24 pallets that somebody left on the floor.' },
  'arena-nav-50': { name: 'The Proving Ground', says: '50 routes on COCO’s first and smallest floor.' },
  'ctrl-corners-30': { name: 'Many corners', says: '30 routes with at least five turns each.' },
  'ctrl-corridor-30': { name: 'Long narrow passages', says: '30 routes with at least 4 m where there is little room on either side.' },
  'ctrl-dynamic-30': { name: 'Forklifts and walkers', says: '15 routes, each driven twice: once the others make way for COCO, once they do not.' },
  'loc-track-30': { name: 'From a known start', says: '30 drives. COCO is told where it starts and has to keep track from there.' },
  'loc-global-20': { name: 'From an unknown start', says: '20 drives. COCO has to work out where it is from what its laser sees.' },
  'loc-global-active-20': { name: 'Unknown start, looking round first', says: 'The same 20 drives, but COCO turns on the spot until it knows where it is.' },
  'loc-kidnap-20': { name: 'Picked up and moved', says: '20 drives. After 12 seconds COCO is put down somewhere else, and nobody tells it.' },
  'loc-kidnap-active-20': { name: 'Picked up, then looking round', says: 'The same 20 drives, but COCO stops and turns when it notices that it is lost.' },
  'multi-depot-30': { name: 'Two to four COCOs', says: '30 times through the hall and the aisles together, often against each other.' },
  'task-fetch-10': { name: 'The whole job', says: 'Ten rounds of finding something and delivering it: six of Fetch Rush, and the four coloured rods.' },
};
export const setName = (id: string) => SETS[id]?.name ?? id;
/** What a kind of test is called where the sets are listed. */
export const KIND: Record<Family, string> = { planning: 'Finding a way', control: 'Driving', localisation: 'Knowing where it is', multirobot: 'Several robots', fulltask: 'The whole job' };
export const setInfo = (id: string) => META.suitesV1.find((s) => s.id === id);

export interface Choice { id: string; label: string }
export interface Choices { title: string; items: Choice[] }

/** Which one the address asks for (`#<id>`), or the first. Links with a hash move between them, so Back works. */
export function useChoice(groups: Choices[], alias: (hash: string) => string = (h) => h): string {
  const read = () => { const h = window.location.hash.slice(1); try { return decodeURIComponent(h); } catch { return h; } };
  const [hash, setHash] = useState(read);
  useEffect(() => { const on = () => setHash(read()); window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on); }, []);
  const ids = groups.flatMap((g) => g.items.map((i) => i.id)), asked = alias(hash);
  return ids.includes(asked) ? asked : ids[0];
}

/** The list in the margin, the same list as a field on a small screen, and the chosen set beside it. */
export function SetPages({ groups, at, what, children }: { groups: Choices[]; at: string; what: string; children: ReactNode }) {
  return <div className="rs-spread tl-sets">
    <div className="rs-margin"><nav aria-label={what}>{groups.map((g) => <div key={g.title}><b>{g.title}</b><ul>{g.items.map((i) => <li key={i.id}>
      <a href={`#${encodeURIComponent(i.id)}`} aria-current={i.id === at ? 'true' : undefined}>{i.label}</a></li>)}</ul></div>)}</nav></div>
    <div className="tl-set">
      <label className="cl-field tl-pick">{what}<select value={at} onChange={(e) => { window.location.hash = encodeURIComponent(e.target.value); }}>
        {groups.map((g) => <optgroup key={g.title} label={g.title}>{g.items.map((i) => <option key={i.id} value={i.id}>{i.label}</option>)}</optgroup>)}</select></label>
      {children}
    </div>
  </div>;
}

/** Whether the screen is as narrow as the stylesheets' phone layout (699 px): for a table that shows fewer columns there. */
export function useNarrow(): boolean {
  const [query] = useState(() => (typeof matchMedia === 'undefined' ? null : matchMedia('(max-width: 699px)'))), [narrow, setNarrow] = useState(!!query?.matches);
  useEffect(() => { const on = () => setNarrow(!!query?.matches); query?.addEventListener('change', on); return () => query?.removeEventListener('change', on); }, [query]);
  return narrow;
}

/** A file this page needs, once: null while it loads, 'lost' when it did not arrive. */
export function useJson<T>(path: string): T | null | 'lost' {
  const [data, setData] = useState<T | null | 'lost'>(null);
  useEffect(() => {
    let on = true;
    fetch(GEN + path, { credentials: 'omit' }).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then((d: T) => { if (on) setData(d); }).catch(() => { if (on) setData('lost'); });
    return () => { on = false; };
  }, [path]);
  return data;
}

interface Floor { size: [number, number]; origin: [number, number]; boxes: [number, number, number, number][] }
export interface SetRoutes { world: string; routes: number[][][]; put_down?: number[][] }
interface Maps { floors: Record<string, Floor>; sets: Record<string, SetRoutes> }

/** Every route of a set, on its floor. Where routes lie on top of each other the line gets darker. */
export function SetMap({ id }: { id: string }) {
  const maps = useJson<Maps>('r1/sets.json');
  const set = maps && maps !== 'lost' ? maps.sets[id] : undefined, floor = maps && maps !== 'lost' && set ? maps.floors[set.world] : undefined;
  const lines = useMemo(() => (set?.routes ?? []).flat().map((r) => { let d = `M${r[0]} ${r[1]}`; for (let i = 2; i < r.length; i += 2) d += `L${r[i]} ${r[i + 1]}`; return d; }), [set]);
  if (maps === 'lost') return <p className="rs-note" role="alert">The map did not load. Reload the page to try again.</p>;
  if (!set || !floor) return <div className="tl-map tl-map-wait" aria-hidden="true" />;
  const [w, h] = floor.size, [ox, oy] = floor.origin, ends = set.routes.flat();
  const line = lines.length > 40 ? .3 : .42;
  return <figure className="tl-map">
    <svg viewBox={`${ox} ${-oy - h} ${w} ${h}`} role="img" aria-label={`The ${lines.length} routes of “${setName(id)}” on the floor`}>
      <g transform="scale(1 -1)">
        <rect className="tl-floor" x={ox} y={oy} width={w} height={h} />
        {lines.map((d, i) => <path key={i} className="tl-route" d={d} style={{ strokeOpacity: line }} />)}
        {floor.boxes.map(([x, y, bw, bh], i) => <rect key={i} className="tl-wall" x={x} y={y} width={bw} height={bh} />)}
        {ends.map((r, i) => <g key={i}><circle className="tl-from" cx={r[0]} cy={r[1]} r={24} /><circle className="tl-to" cx={r[r.length - 2]} cy={r[r.length - 1]} r={24} /></g>)}
        {set.put_down?.map(([x, y], i) => <path key={i} className="tl-put" d={`M${x - 26} ${y - 26}l52 52m0 -52l-52 52`} />)}
      </g>
    </svg>
    <figcaption>
      <span><svg width="14" height="14" viewBox="-7 -7 14 14" aria-hidden="true"><circle className="tl-from" r="4.5" /></svg>start</span>
      <span><svg width="14" height="14" viewBox="-7 -7 14 14" aria-hidden="true"><circle className="tl-to" r="5" /></svg>goal</span>
      {set.put_down && <span><svg width="14" height="14" viewBox="-7 -7 14 14" aria-hidden="true"><path className="tl-put" d="M-4.500-4.500l9 9m0-9l-9 9" /></svg>put down here</span>}
      {id === 'task-fetch-10' ? 'The routes the rounds were measured with, from the start to each thing and on to where it goes.' : 'Each line is the route A* finds. The darker the line, the more routes use it.'}
    </figcaption>
  </figure>;
}
