// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: the time of what is shown: play, one step, how fast, and where in it (M1.7's two tracks: the world's steps, and, for
 * a search, the squares it looked at within one of them). It reads and sets the ArenaSession; it draws nothing else.
 */
import { useEffect, useState, type CSSProperties } from 'react';
import { SPEEDS, type ArenaSession } from './session';

const done = (at: number, from: number, to: number) => ({ '--done': `${to > from ? (100 * (at - from)) / (to - from) : 0}%` }) as CSSProperties;
const N = (n: number) => n.toLocaleString('en');

export function Player({ session, live, search }: { session: ArenaSession | null; /** it is running now, and goes on */ live: boolean; /** show the search's own track */ search: boolean }) {
  const [, again] = useState(0);
  useEffect(() => { const t = setInterval(() => again((n) => n + 1), 100); return () => clearInterval(t); }, []);
  const shown = session?.shownTick ?? null, first = session?.history[0], from = first?.tick ?? 0, to = Math.max(from, session?.head ?? 0), at = shown?.tick ?? from;
  const s = session?.shownSearch ?? null, seq = s ? (session!.viewSeq ?? s.cursor) : 0, ended = !live && !!session && at >= to && (!s || seq >= s.received);
  const time = (shown?.t_world ?? 0) - (first?.t_world ?? 0), whole = (session?.history.at(-1)?.t_world ?? 0) - (first?.t_world ?? 0);
  const play = () => {
    if (!session) return;
    if (ended) { if (to > from) session.seekTick(from); else if (s) { session.viewSeq = null; s.seek(1); } session.playing = true; return; }
    session.playing = !session.playing;
  };
  return <div className="in-player" data-testid="timeline">
    {to > from && <div className="race-bar">
      <button type="button" className="cl-btn cl-btn--line" disabled={!session} data-testid="tl-play" onClick={play}>{ended ? 'Play again' : session?.playing ? 'Pause' : 'Play'}</button>
      <span className="in-steps">
        <button type="button" aria-label="One step back" disabled={!session} data-testid="tl-back" onClick={() => session?.stepTick(-1)}><svg width="10" height="14" viewBox="0 0 10 14" aria-hidden="true"><path d="M9 1 2 7l7 6" /></svg></button>
        <button type="button" aria-label="One step on" disabled={!session} data-testid="tl-fwd" onClick={() => session?.stepTick(+1)}><svg width="10" height="14" viewBox="0 0 10 14" aria-hidden="true"><path d="M1 1l7 6-7 6" /></svg></button>
      </span>
      <input type="range" min={from} max={to} step={1} value={at} style={done(at, from, to)} disabled={!session} data-testid="tl-world" aria-label="Time" aria-valuetext={`${time.toFixed(1)} seconds`}
        onChange={(e) => { if (!session) return; session.playing = false; session.seekTick(Number(e.target.value)); }} />
      <output>{time.toFixed(1)}{live ? '' : ` of ${whole.toFixed(1)}`} s</output>
      <label className="in-speed"><span className="cl-sr">Speed</span><select value={session?.speed ?? 1} data-testid="tl-speed" onChange={(e) => session?.setSpeed(Number(e.target.value))}>{SPEEDS.map((v) => <option key={v} value={v}>{v}×</option>)}</select></label>
      {live && session && !session.live && <button type="button" className="cl-btn cl-btn--line" data-testid="tl-live" onClick={() => session.goLive()}>Back to now</button>}
    </div>}
    {search && s && <div className="race-bar">
      {to > from ? <span className="in-of">The search</span> : <button type="button" className="cl-btn cl-btn--line" data-testid="tl-play" onClick={play}>{ended ? 'Play again' : session?.playing ? 'Pause' : 'Play'}</button>}
      <span className="in-steps">
        <button type="button" aria-label="One square back" data-testid="tl-seq-back" onClick={() => session?.stepSeq(-1)}><svg width="10" height="14" viewBox="0 0 10 14" aria-hidden="true"><path d="M9 1 2 7l7 6" /></svg></button>
        <button type="button" aria-label="One square on" data-testid="tl-seq-fwd" onClick={() => session?.stepSeq(+1)}><svg width="10" height="14" viewBox="0 0 10 14" aria-hidden="true"><path d="M1 1l7 6-7 6" /></svg></button>
      </span>
      <input type="range" min={0} max={s.received} step={1} value={seq} style={done(seq, 0, s.received)} data-testid="tl-seq" aria-label="Steps of the search"
        onChange={(e) => { session!.playing = false; session!.seekSeq(Number(e.target.value)); }} />
      <output>{N(seq)} of {N(s.received)} steps</output>
    </div>}
  </div>;
}
