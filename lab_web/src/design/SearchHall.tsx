// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: A* and Dijkstra look for a way through the Depot, side by side and square by square, over the floor of the cut-open hall (search_hall.ts). Both check as many
 * squares in a second, so the one that needs fewer is ready sooner, as COCO would be. It runs for less than five seconds, when both can be seen.
 */
import { useEffect, useRef, useState } from 'react';
import { reducedMotion } from '../prefs';
import { HallPainter, loadSearch, type Method } from './search_hall';
import './search_hall.css';

/** Read from the record (public/scene/search.json); test/v10_search.test.ts holds them to it. */
export const CHECKED: Record<Method, number> = { astar: 13103, dijkstra: 69250 };
export const WAY_M = 32;
const N = (n: number) => n.toLocaleString('en-US');
const SIDES = [
  { id: 'astar', name: 'A*', says: 'which looks toward the goal first', shows: 'The Depot from above, its walls cut open. A* has checked a narrow patch of the floor between the start by the docks and the goal in an aisle.' },
  { id: 'dijkstra', name: 'Dijkstra', says: 'which looks in every direction', shows: 'The same hall. Dijkstra has checked more than half of the free floor, most of it away from the goal. It found a way of the same length.' },
] as const;
const BASE = import.meta.env.BASE_URL;
/** How long both take together, and then the way that was found (s). */
const SECONDS = 4.2, WAY = 0.5;

/**
 * Whether the two searches are in sight, from how much of each picture is ('yes': half or more, 'part', 'no') and where the two figures stand.
 * Side by side, both half in sight begin it (of one, on a screen too low for both). One above the other, as on a phone, A* half in
 * sight begins it: waiting for Dijkstra as well had A* scroll away before it played, and A* is over in less than a second
 * (QA 2026-12-29).
 */
export function beginsNow(sight: readonly (string | undefined)[], pictures: readonly { top: number; bottom: number }[], screen: number): boolean {
  const [a, b] = pictures;
  if (b.top >= a.bottom - 1) return sight[0] === 'yes' || sight[1] === 'yes';
  return b.bottom - a.top < 1.3 * screen ? sight.every((s) => s === 'yes') : sight.includes('yes');
}

export function SearchHall() {
  const root = useRef<HTMLDivElement>(null), [ready, setReady] = useState(false);
  useEffect(() => {
    const el = root.current!, sides = SIDES.map(({ id }, i) => { const box = el.children[i] as HTMLElement, [floor, way] = box.querySelectorAll('canvas'); return { id, box, floor, way, number: box.querySelector('b')!, marks: box.querySelectorAll<HTMLElement>('.hall-at') }; });
    let fitted = false, gone = false, raf = 0, turn = 0, painters: HallPainter[] | null = null, at = reducedMotion() ? Infinity : 0, inSight = false;
    /** Both searches after `s` seconds. */
    const show = (s: number) => painters?.forEach((p, i) => {
      const { way, number, box } = sides[i], n = Math.min(p.checked, Math.round((s / SECONDS) * CHECKED.dijkstra)), found = (p.checked / CHECKED.dijkstra) * SECONDS;
      p.show(n); number.textContent = N(n);
      const part = Math.min(1, Math.max(0, (s - found) / WAY));
      p.path(way, part); box.toggleAttribute('data-found', part >= 1);
    });
    const end = SECONDS + WAY;
    const run = () => {
      cancelAnimationFrame(raf);
      let last = 0;
      const step = (now: number) => {
        if (last) at = Math.min(end, at + Math.min(0.05, (now - last) / 1000));
        last = now; show(at);
        if (at < end) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    };
    const fit = () => {
      if (!painters) return;
      cancelAnimationFrame(turn);
      const work = (function* (all: HallPainter[]) {
        for (const [i, p] of all.entries()) {
          if (!(yield* p.fitting())) continue;
          const { marks } = sides[i], f = p.search.floor;
          [f.start_m, f.goal_m].forEach((m, k) => { const [x, y] = p.place(m); marks[k].style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; });
        }
      })(painters);
      // a few milliseconds of every picture: a page that is being scrolled never stands still for it
      const go = () => {
        const until = performance.now() + 6; let done = false;
        while (!done && performance.now() < until) done = !!work.next().done;
        if (!done) { turn = requestAnimationFrame(go); return; }
        const first = !fitted; fitted = true; setReady(true); show(at);
        if (first && inSight && at < end) run();
      };
      go();
    };
    const load = () => void loadSearch().then((search) => { if (gone) return; painters = sides.map(({ id, floor }) => new HallPainter(floor, search, id)); fit(); }, () => { /* the numbers and the hall stay */ });
    const near = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { near.disconnect(); load(); } }, { rootMargin: '700px 0px' });
    // half of both sides in sight begins it (of one, on a screen too low for both, or of A* above Dijkstra): nobody should come too late for it (beginsNow). When all was out of sight, it begins again
    const eye = new IntersectionObserver((es) => {
      for (const e of es) (e.target as HTMLElement).dataset.sight = e.intersectionRatio >= 0.5 ? 'yes' : e.isIntersecting ? 'part' : 'no';
      const now = sides.map(({ box }) => (box.firstElementChild as HTMLElement).dataset.sight), was = inSight;
      inSight = beginsNow(now, sides.map(({ box }) => box.getBoundingClientRect()), innerHeight);
      if (inSight && !was && fitted && at < end) run();
      if (now.every((s) => s === 'no') && !reducedMotion()) { cancelAnimationFrame(raf); at = 0; show(0); }
    }, { threshold: [0, 0.5] });
    near.observe(el); for (const { box } of sides) eye.observe(box.firstElementChild!);
    const size = new ResizeObserver(fit); size.observe(sides[0].floor);
    return () => { gone = true; cancelAnimationFrame(raf); cancelAnimationFrame(turn); near.disconnect(); eye.disconnect(); size.disconnect(); };
  }, []);
  return <div className="hall" ref={root} data-testid="search-hall" data-ready={ready || undefined}>
    {SIDES.map(({ id, name, says, shows }) => <figure key={id}>
      <div className="hall-pic" role="img" aria-label={shows}>
        <picture><source type="image/avif" srcSet={`${BASE}scene/hall.avif`} /><img src={`${BASE}scene/hall.webp`} alt="" loading="lazy" draggable={false} /></picture>
        <canvas /><canvas />
        <span className="hall-at" data-at="start">Start</span><span className="hall-at" data-at="goal">Goal</span>
      </div>
      <figcaption><b aria-hidden="true">{N(CHECKED[id])}</b><p><span className="cl-sr">{N(CHECKED[id])} </span>squares checked by {name}, {says}</p></figcaption>
    </figure>)}
  </div>;
}
