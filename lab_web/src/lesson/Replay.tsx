// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: playing something that was recorded or worked out: it plays once when it comes into view, and a line under it
 * lets the reader drag through it. Without movement (prefers-reduced-motion) it shows its end at once.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { reducedMotion } from '../prefs';
import '../design/replay.css';

const TENTHS = Array.from({ length: 11 }, (_, i) => i / 10);
/** Half of it can be seen, or it takes up half of the screen: on a small phone held sideways it is taller than the screen. */
const onScreen = (e: IntersectionObserverEntry) => e.intersectionRatio >= 0.5 || e.intersectionRect.height >= window.innerHeight / 2;

export interface Playing { t: number; last: number; playing: boolean; ended: boolean; root: React.RefObject<HTMLDivElement | null>; seek: (t: number) => void; toggle: () => void; restart: () => void }

/**
 * `last`: where it ends (0 while there is nothing yet), `seconds`: how long it plays. When there is something else to
 * play, `what` changes: then it plays that from its beginning, or, with `then: 'end'`, shows how it ends.
 */
export function useReplay(last: number, seconds: number, { what, onEnd, then = 'play' }: { what?: unknown; onEnd?: () => void; then?: 'play' | 'end' } = {}): Playing {
  const root = useRef<HTMLDivElement>(null), at = useRef(0), tell = useRef(onEnd), told = useRef(false), first = useRef(true);
  const [t, setT] = useState(0), [playing, setPlaying] = useState(false), [seen, setSeen] = useState(false);
  tell.current = onEnd;
  const show = useCallback((v: number) => { at.current = v; setT(v); }, []);
  useEffect(() => {
    if (!root.current) return;
    const io = new IntersectionObserver((es) => { if (es.some(onScreen)) { io.disconnect(); setSeen(true); } }, { threshold: TENTHS });
    io.observe(root.current);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!last) return;
    if (reducedMotion() || (then === 'end' && !first.current)) { setPlaying(false); show(last); return; }
    show(0);
    if (seen) { first.current = false; setPlaying(true); }
  }, [last, what, seen, then, show]);
  useEffect(() => { if (last && seen && t >= last && !told.current) { told.current = true; tell.current?.(); } }, [t, last, seen]);
  useEffect(() => {
    if (!playing || !last) return;
    if (at.current >= last) at.current = 0;
    let raf = 0, before = 0;
    const step = (now: number) => {
      if (before) show(Math.min(last, at.current + (Math.min(50, now - before) / 1000) * (last / seconds)));
      before = now;
      if (at.current >= last) { setPlaying(false); return; }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, last, seconds, show]);
  return { t, last, playing, ended: last > 0 && t >= last, root, seek: (v) => { setPlaying(false); show(v); }, toggle: () => setPlaying(!playing), restart: () => { show(0); setPlaying(!reducedMotion()); if (reducedMotion()) show(last); } };
}

/** The button and the line. `says` puts a place on the line in words. */
export function ReplayBar({ of: { t, last, playing, ended, seek, toggle }, name, says, step = 1 }: { of: Playing; name: string; says: (t: number) => string; step?: number }) {
  return <div className="race-bar">
    <button type="button" className="cl-btn cl-btn--line" disabled={!last} onClick={toggle}>{playing ? 'Pause' : ended ? 'Play again' : 'Play'}</button>
    <input type="range" min={0} max={last || 1} step={step} value={t} disabled={!last} aria-label={name} aria-valuetext={says(t)} data-testid="replay-line"
      style={{ '--done': `${last ? (100 * t) / last : 0}%` } as React.CSSProperties} onChange={(e) => seek(Number(e.target.value))} />
  </div>;
}

/** The value at `t` between two recorded ones. */
export const between = (a: number, b: number, f: number) => a + (b - a) * f;
/** An angle at `t` between two recorded ones, the short way round. */
export const turning = (a: number, b: number, f: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * f;

/** Two of a kind side by side, each with its name and the one number that tells them apart. */
export function Pair({ sides }: { sides: readonly { name: string; number: string; unit: string; more?: string; scene: React.ReactNode }[] }) {
  return <div className="race-pair">{sides.map(({ name, number, unit, more, scene }) => <div key={name} data-found={more ? '' : undefined}>
    <h3>{name}</h3><p><b>{number}</b> {unit}{more && <small>{more}</small>}</p>{scene}
  </div>)}</div>;
}
