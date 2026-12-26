// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: A* and Dijkstra on the same map, replayed side by side, one square per turn each. Home plays it once when it
 * comes into view; the lesson lets you drag through it and says what each path costs. If the recording does not load,
 * two stills show how it ends.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { reducedMotion } from '../prefs';
import { Scale } from './Scale';
import { COSTS, END, loadRace, SearchPainter, type Race } from './search_race';
import './replay.css';
import './search_race.css';

const N = (n: number) => n.toLocaleString('en-US');
const SIDES = [
  { id: 'astar', name: 'A*', says: 'Map of the floor. A* checks a narrow patch of squares between the start and the goal.' },
  { id: 'dijkstra', name: 'Dijkstra', says: 'The same map. Dijkstra checks squares in every direction, most of them away from the goal.' },
] as const;

const STILL = `${import.meta.env.BASE_URL}learn/race_`;
/** where search_race.css shows the west side of the floor only: its stills are drawn at that size, so their words can be read */
const PHONE = '(max-width: 760px), (min-width: 640px) and (max-height: 480px)';
const TENTHS = Array.from({ length: 11 }, (_, i) => i / 10);
/** Half of it can be seen, or it takes up half of the screen: on a small phone held sideways it is taller than the screen. */
const onScreen = (e: IntersectionObserverEntry) => e.intersectionRatio >= 0.5 || e.intersectionRect.height >= window.innerHeight / 2;

interface Props {
  seconds?: number; autoplay?: boolean; start?: number;
  /** say what each path costs, when it is found */
  costs?: boolean;
  /** both have arrived, or the stills show it, and it is on the screen */
  onEnd?: () => void;
}

export function SearchRace({ seconds = 7, autoplay = true, start = 0, costs, onEnd }: Props) {
  const [race, setRace] = useState<Race | null>(null);
  const [failed, setFailed] = useState<false | 'yes' | 'trying again'>(false);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const root = useRef<HTMLDivElement>(null), slider = useRef<HTMLInputElement>(null);
  const sides = useRef<(HTMLDivElement | null)[]>([]);
  const painters = useRef<SearchPainter[]>([]);
  const turn = useRef(0);
  const end = useRef({ tell: onEnd, over: false, seen: false });
  end.current.tell = onEnd;
  /** Without movement the race is over before it is on the screen: its end counts when it is seen. */
  const is = useCallback((now: { over?: boolean; seen?: boolean }) => { const e = Object.assign(end.current, now); if (e.over && e.seen) e.tell?.(); }, []);

  const show = useCallback((t: number) => {
    if (!race) return;
    const last = race.dijkstra.checked;
    turn.current = Math.min(last, Math.max(0, t));
    const k = Math.round(turn.current);
    painters.current.forEach((p, i) => {
      const side = sides.current[i]!, { checked } = p.search;
      p.show(k);
      side.querySelector('b')!.textContent = N(Math.min(k, checked));
      side.toggleAttribute('data-found', k >= checked);
    });
    const s = slider.current;
    if (s) { s.value = String(k); s.style.setProperty('--done', `${(100 * k) / last}%`); s.setAttribute('aria-valuetext', `A* has checked ${N(Math.min(k, race.astar.checked))} squares, Dijkstra ${N(k)}`); }
    setEnded(k >= last);
    is({ over: k >= last });
  }, [race, is]);

  const load = useCallback(() => {
    setFailed((before) => before && 'trying again');
    loadRace().then((r) => { setRace(r); setFailed(false); }, () => { setFailed('yes'); is({ over: true }); });
  }, [is]);
  // the recording loads when it is nearly in view, and plays once when it is
  useEffect(() => {
    const el = root.current!;
    let asked = false, played = false;
    const near = new IntersectionObserver((es) => {
      if (asked || !es.some((e) => e.isIntersecting)) return;
      asked = true; near.disconnect();
      load();
    }, { rootMargin: '600px 0px' });
    const seen = new IntersectionObserver((es) => {
      if (played || !es.some(onScreen)) return;
      played = true; seen.disconnect(); is({ seen: true });
      if (autoplay && !reducedMotion()) setPlaying(true);
    }, { threshold: TENTHS });
    near.observe(el); seen.observe(el);
    return () => { near.disconnect(); seen.disconnect(); };
  }, [autoplay, load, is]);

  useEffect(() => {
    if (!race) return;
    const canvases = sides.current.map((side) => side!.querySelector('canvas')!);
    painters.current = SIDES.map(({ id }, i) => new SearchPainter(canvases[i], race, race[id]));
    const redraw = () => show(turn.current);
    show(autoplay && reducedMotion() ? race.dijkstra.checked : start);
    void document.fonts.load('500 14px Barlow').then(redraw);
    const size = new ResizeObserver(redraw);
    size.observe(canvases[0]);
    return () => size.disconnect();
  }, [race, show, autoplay, start]);

  useEffect(() => {
    if (!playing || !race) return;
    const last = race.dijkstra.checked;
    if (turn.current >= last) turn.current = 0;
    let raf = 0, before = 0;
    const step = (now: number) => {
      if (before) show(turn.current + (Math.min(50, now - before) / 1000) * (last / seconds));
      before = now;
      if (turn.current >= last) { setPlaying(false); return; }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, race, seconds, show]);

  return <div className="race" ref={root} data-testid="search-race" data-ready={race ? 'true' : undefined}>
    <div className="race-pair">{SIDES.map(({ id, name, says }, i) =>
      <div key={id} ref={(el) => { sides.current[i] = el; }} data-found={failed ? '' : undefined}>
        <h3>{name}</h3>
        <p><b>{failed ? N(END[id]) : 0}</b> squares checked{costs && <small>path cost {END.cost}</small>}</p>
        {failed ? <picture><source media={PHONE} srcSet={`${STILL}${id}_phone.webp`} /><img src={`${STILL}${id}.webp`} alt={says} /></picture> : <canvas role="img" aria-label={says} />}
      </div>)}
    </div>
    {failed ? <div className="race-bar" role="alert">
      <p>The recording did not load. This is how it ends.</p>
      <button type="button" className="cl-btn cl-btn--line" aria-disabled={failed === 'trying again' || undefined} onClick={load}>{failed === 'yes' ? 'Load it again' : 'Loading'}</button>
    </div> : <div className="race-bar">
      <button type="button" className="cl-btn cl-btn--line" disabled={!race} onClick={() => setPlaying(!playing)}>{playing ? 'Pause' : ended ? 'Play again' : 'Play'}</button>
      <input ref={slider} type="range" min={0} max={END.dijkstra} step={1} defaultValue={0} disabled={!race} aria-label="Squares checked so far"
        onChange={(e) => { setPlaying(false); show(Number(e.target.value)); }} />
    </div>}
    <Scale title="What it cost to get to a square, in steps" says={`The colours of the squares: blue cost little to get to, green about ${COSTS[2]} steps, red ${COSTS[4]}.`} ticks={COSTS.map((c) => ({ name: String(c), at: c / COSTS[4] }))} />
    <ul className="race-key">
      <li><i data-k="now" />checking now</li><li><i data-k="path" />path found</li>
      <li><i data-k="near" />costs extra</li><li><i data-k="blocked" />too tight for COCO</li><li><i data-k="wall" />wall</li>
    </ul>
  </div>;
}
