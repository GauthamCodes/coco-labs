// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: A* and Dijkstra on the same map, replayed side by side, one square per turn each. Home plays it once when it
 * comes into view; the lesson lets you drag through it.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { reducedMotion } from '../prefs';
import { loadRace, SearchPainter, type Race } from './search_race';
import './search_race.css';

const N = (n: number) => n.toLocaleString('en-US');

export function SearchRace({ seconds = 7, autoplay = true, start = 0 }: { seconds?: number; autoplay?: boolean; start?: number }) {
  const [race, setRace] = useState<Race | null>(null);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const root = useRef<HTMLDivElement>(null), slider = useRef<HTMLInputElement>(null);
  const left = useRef<HTMLCanvasElement>(null), right = useRef<HTMLCanvasElement>(null);
  const nLeft = useRef<HTMLElement>(null), nRight = useRef<HTMLElement>(null);
  const painters = useRef<SearchPainter[]>([]);
  const turn = useRef(0);

  const show = useCallback((t: number) => {
    if (!race) return;
    const last = race.dijkstra.checked;
    turn.current = Math.min(last, Math.max(0, t));
    const k = Math.round(turn.current);
    painters.current.forEach((p) => p.show(k));
    if (nLeft.current) nLeft.current.textContent = N(Math.min(k, race.astar.checked));
    if (nRight.current) nRight.current.textContent = N(k);
    const s = slider.current;
    if (s) { s.value = String(k); s.style.setProperty('--done', `${(100 * k) / last}%`); s.setAttribute('aria-valuetext', `A* has checked ${N(Math.min(k, race.astar.checked))} squares, Dijkstra ${N(k)}`); }
    setEnded(k >= last);
  }, [race]);

  // the recording loads when it is nearly in view, and plays once when it is
  useEffect(() => {
    const el = root.current!;
    let asked = false, played = false;
    const near = new IntersectionObserver((es) => {
      if (asked || !es.some((e) => e.isIntersecting)) return;
      asked = true; near.disconnect();
      loadRace().then(setRace, () => setFailed(true));
    }, { rootMargin: '600px 0px' });
    const seen = new IntersectionObserver((es) => {
      if (played || !es.some((e) => e.intersectionRatio > 0.5)) return;
      played = true; seen.disconnect();
      if (autoplay && !reducedMotion()) setPlaying(true);
    }, { threshold: [0.51] });
    near.observe(el); seen.observe(el);
    return () => { near.disconnect(); seen.disconnect(); };
  }, [autoplay]);

  useEffect(() => {
    if (!race) return;
    painters.current = [new SearchPainter(left.current!, race, race.astar), new SearchPainter(right.current!, race, race.dijkstra)];
    const redraw = () => show(turn.current);
    show(autoplay && reducedMotion() ? race.dijkstra.checked : start);
    void document.fonts.load('500 14px Barlow').then(redraw);
    const size = new ResizeObserver(redraw);
    size.observe(left.current!);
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

  if (failed) return <p role="alert">The recording did not load. Reload the page to try again.</p>;
  const total = race?.dijkstra.checked ?? 33374;
  return <div className="race" ref={root} data-testid="search-race" data-ready={race ? 'true' : undefined}>
    <div className="race-pair">
      <div>
        <h3>A*</h3>
        <p><b ref={nLeft}>0</b> squares checked</p>
        <canvas ref={left} role="img" aria-label="Map of the warehouse floor. A* checks a narrow patch of squares between the start and the goal." />
      </div>
      <div>
        <h3>Dijkstra</h3>
        <p><b ref={nRight}>0</b> squares checked</p>
        <canvas ref={right} role="img" aria-label="The same map. Dijkstra checks squares in every direction, most of them away from the goal." />
      </div>
    </div>
    <div className="race-bar">
      <button type="button" className="cl-btn cl-btn--line" disabled={!race} onClick={() => setPlaying(!playing)}>{playing ? 'Pause' : ended ? 'Play again' : 'Play'}</button>
      <input ref={slider} type="range" min={0} max={total} step={1} defaultValue={0} disabled={!race} aria-label="Squares checked so far"
        onChange={(e) => { setPlaying(false); show(Number(e.target.value)); }} />
    </div>
    <ul className="race-key">
      <li><i data-k="checked" />checked</li><li><i data-k="now" />checking now</li><li><i data-k="path" />path found</li><li><i data-k="blocked" />COCO doesn’t fit</li>
    </ul>
  </div>;
}
