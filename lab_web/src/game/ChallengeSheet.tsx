// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/** V6.2: the in-world challenge sheet and the running activity's card (Free Drive). */
import { useState } from 'react';
import { ACTIVITY_INFO, type ActivityId, type ActivityState } from './activities';
import { challenges, forWorld } from './challenges';
import { readRaw, writeRaw } from '../prefs';
import { navigate } from '../ui/navigation';
import type { WorldId } from './session';

const BASE = import.meta.env.BASE_URL;

const bestKey = (world: string, id: ActivityId) => `coco.play.best.v1.v6-activity.${world}.${id}`;

/** The best time for an activity in a world (seconds, simulated), or null. */
export function readActivityBest(world: string | null, id: ActivityId): number | null {
  if (!world) return null;
  try { const raw = readRaw(bestKey(world, id)); const v = raw ? (JSON.parse(raw) as { time_s: number }).time_s : null; return typeof v === 'number' ? v : null; } catch { return null; }
}

/** Keep a finished activity's time when it beats the best (editor levels keep none). True: a new best. */
export function keepActivityBest(world: string | null, a: ActivityState): boolean {
  if (!world || !a.result || typeof a.result.time_s !== 'number') return false;
  const old = readActivityBest(world, a.id);
  if (old !== null && old <= a.result.time_s) return false;
  return writeRaw(bestKey(world, a.id), JSON.stringify(a.result));
}

const RESULT_WORDS: Record<string, string> = {
  time_s: 's (simulated)', driven_m: 'm driven', position_error_cm: 'cm off the bay centre', heading_error_deg: '° off the arrow',
  rings: 'rings', straight_line_m: 'm straight-line route (walls make it longer)', floor_seen_pct: '% of the floor seen',
  zones: 'zones seen', top_speed_mps: 'm/s top speed', contacts: 'contacts',
};

export function ActivityCard({ a, live, world, onRestart, onEnd, onNext }: { a: ActivityState; live: boolean; world: WorldId | null; onRestart: () => void; onEnd: () => void; onNext: () => void }) {
  const [why, setWhy] = useState(false);
  const info = ACTIVITY_INFO[a.id];
  const best = readActivityBest(world, a.id);
  return <section className="v6-activity g1-glass" data-testid="v6-activity" data-activity={a.id} data-done={a.done ? 'true' : 'false'} aria-label={`Challenge: ${info.title}`}>
    <header><span className="g1-eyebrow">{info.concept.toUpperCase()}</span><b className="tag">{live ? 'LIVE' : 'MODEL'}</b>
      <button className="x" aria-label="End the challenge" onClick={onEnd}>✕</button></header>
    <h3>{info.title}</h3>
    <p className="status" role="status" data-testid="v6-activity-status">{a.status}</p>
    <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(a.progress * 100)}><i style={{ width: `${Math.round(a.progress * 100)}%` }} /></div>
    {a.done && a.result && <dl className="result" data-testid="v6-activity-result">{Object.entries(a.result).map(([k, v]) => <div key={k}><dt>{String(v)}</dt><dd>{RESULT_WORDS[k] ?? k}</dd></div>)}</dl>}
    {best !== null && <p className="best">Your best here: {best.toFixed(1)} s</p>}
    {why && <p className="why" data-testid="v6-activity-why">{info.learn}{a.id === 'safety' && !live && ' In the browser model nothing slows COCO: it stops only on contact. Connect to ROS 2 for the real monitor.'}</p>}
    <nav>
      <button onClick={() => setWhy((x) => !x)} aria-expanded={why}>{why ? 'Hide why' : 'Why?'}</button>
      <button onClick={onRestart}>{a.done ? 'Again' : 'Restart'}</button>
      {a.done && <button className="main" onClick={onNext}>Next challenge</button>}
    </nav>
  </section>;
}

export function ChallengeSheet({ world, custom, current, live, onStart, onClose }: { world: WorldId; custom: boolean; current: ActivityId | null; live: boolean; onStart: (id: ActivityId) => void; onClose: () => void }) {
  const here = custom ? 'level' : world === 'proving' ? 'proving' : 'depot';
  const all = challenges(BASE);
  const inWorld = forWorld(all, here).filter((c) => c.activity);
  const games = all.filter((c) => !c.activity);
  return <section className="g1-sheet g1-glass v6-challenges" data-testid="v6-challenges" aria-label="Challenges">
    <h3>CHALLENGES <small>{custom ? 'on this level' : world === 'proving' ? 'in the Proving Ground' : 'in the Depot'}</small></h3>
    <ul className="v6-challenge-list">{inWorld.map((c) => <li key={c.id}>
      <button data-testid={`v6-start-${c.id}`} className={current === c.activity ? 'is-on' : ''} onClick={() => onStart(c.activity!)}>
        <b>{c.title}</b><span className="concept">{c.concept}</span><span className="text">{c.text}</span>
        {(() => { const best = readActivityBest(custom ? null : world, c.activity!); return best !== null ? <span className="best">best {best.toFixed(1)} s</span> : null; })()}
      </button></li>)}</ul>
    <h4>{here === 'depot' ? 'More in the Depot' : 'In the Depot'}</h4>
    <ul className="v6-challenge-list games">{games.map((c) => <li key={c.id}>
      <a data-testid={`v6-open-${c.id}`} href={c.href} onClick={(e) => { e.preventDefault(); navigate(c.href!); }}>
        <b>{c.title}</b><span className="concept">{c.concept}</span><span className="text">{c.text}</span>{c.evidence !== 'MODEL' && <span className="tag stack">STACK</span>}</a></li>)}</ul>
    <p className="g1-note">{live ? 'LIVE: challenges read the ROS 2 stack\'s own pose and scan.' : 'MODEL · kinematic: challenges are judged in your browser from the model\'s pose and scan.'} Bests stay in this browser.</p>
    <button className="x" aria-label="Close the challenges" onClick={onClose}>✕</button>
  </section>;
}
