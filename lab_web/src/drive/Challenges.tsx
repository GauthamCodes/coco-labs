// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9: the challenges, inside the world: the list behind Pause, and the running one's line at the top. */
import { ACTIVITY_INFO, type ActivityId, type ActivityState } from '../game/activities';
import { challenges, whileLive, type Challenge } from '../game/challenges';
import type { WorldId } from '../game/session';
import type { PlayPlanner } from '../game/planners';
import { readActivityBest, readRoundBest } from './best';
import { bumps } from './Round';
import { driveOff } from './start';
import { Sheet } from './Sheet';

const BASE = import.meta.env.BASE_URL;

/** How far off somebody was: in centimetres below a metre. */
const off = (m: number) => (m < 1 ? `${Math.round(100 * m)} cm` : `${m.toFixed(1)} m`);
/** What a finished challenge measured, as a sentence. Every number is the activity's own result. */
export function resultWords(a: ActivityState): string {
  const n = (k: string) => String(a.result?.[k] ?? '?'), v = (k: string) => Number(a.result?.[k]);
  const touched = bumps(v('contacts') || 0);
  switch (a.id) {
    case 'park': return `Parked in ${n('time_s')} s: ${n('position_error_cm')} cm from the middle of the bay, ${n('heading_error_deg')}° off the arrow.`;
    case 'waypoints': return `All ${n('rings')} rings in ${n('time_s')} s. COCO drove ${n('driven_m')} m.`;
    case 'map': return `COCO has seen ${n('floor_seen_pct')} % of the floor, in ${n('time_s')} s and ${n('driven_m')} m of driving.`;
    case 'safety': return `COCO’s laser reached all three zones in ${n('time_s')} s. ${touched}`;
    case 'find': return `Found in ${n('time_s')} s and ${n('driven_m')} m of driving. COCO knows ${n('floor_seen_pct')} % of the floor now.`;
    case 'lost': return `You were ${off(v('off_m'))} off, after ${n('time_s')} s.`;
    case 'race': { const by = v('ghost_time_s') - v('time_s'); return `${n('time_s')} s. COCO’s planner needs ${n('ghost_time_s')}, so ${Math.abs(by) < 0.05 ? 'you were just as fast' : by > 0 ? `you won by ${by.toFixed(1)}` : `it won by ${(-by).toFixed(1)}`}. ${touched}`; }
  }
}
/** What puts a number into proportion. A small phone leaves it out, or it would reach down to COCO. */
export const resultMore = (a: ActivityState) => (a.id === 'waypoints' ? `Straight lines from the start through the middle of each ring would be ${a.result?.straight_line_m ?? '?'} m. A ring counts from 30 cm away, so COCO can drive a little less.` : '');
/** Where a chapter of Learn says more about it. */
const MORE: Partial<Record<ActivityId, [chapter: string, words: string]>> = { find: ['chicken-and-egg#explore', 'Chapter 3 of Learn does it by a rule'], lost: ['drift-and-kidnap#why', 'Chapter 4 of Learn shows how'], race: ['what-controllers-optimise#aim', 'Chapter 7 of Learn shows how it steers'] };

export function ChallengeNote({ a, live, best, onAgain, onEnd, onMore }: { a: ActivityState; live: boolean; best: number | null; onAgain(): void; onEnd(): void; onMore(): void }) {
  const info = ACTIVITY_INFO[a.id], more = MORE[a.id];
  return <section className="dr-note" data-testid="v6-activity" data-activity={a.id} data-done={a.done ? 'true' : 'false'} data-wide={a.done || undefined} aria-label={`Challenge: ${info.title}`}>
    {a.done
      ? <>
        <p role="status" data-testid="v6-activity-result"><b>{resultWords(a)}</b>{resultMore(a) && <span className="dr-extra"> {resultMore(a)}</span>}{best !== null && best === a.result?.[a.id === 'lost' ? 'off_m' : 'time_s'] && ' Your best here.'}</p>
        <p className="dr-extra" data-testid="v6-activity-why">{info.learn}{a.id === 'safety' && !live && ' In this model nothing slows COCO down; it only stops when it would touch something.'}{more && <> <a href={`${BASE}?view=learn&lesson=${more[0]}`}>{more[1]}</a>.</>}</p>
        <nav><button type="button" className="dr-extra" onClick={onMore}>Another challenge</button><button type="button" onClick={onAgain}>{a.id === 'find' || a.id === 'lost' ? 'Another place' : 'Do it again'}</button><button type="button" onClick={onEnd}>Close</button></nav>
      </>
      : <>
        <p><b className="dr-name">{info.title}</b> <span role="status" data-testid="v6-activity-status">{a.status}</span></p>
        <button type="button" aria-label="End the challenge" onClick={onEnd}>End</button>
        <i role="progressbar" aria-label={info.title} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(a.progress * 100)} style={{ transform: `scaleX(${a.progress})` }} />
      </>}
  </section>;
}

/** The best time of a round, if everything was delivered in it. */
const roundBest = (c: Challenge, planner: PlayPlanner): number | null => {
  if (!c.round) return null;
  const best = readRoundBest({ ...c.round, seed: 1, mode: 'phone', planner });
  return best && best.net >= c.round.orders ? best.time : null;
};

export function ChallengeSheet({ world, custom, live, planner, current, onStart, onBack, onClose }: { world: WorldId; custom: boolean; live: boolean; planner: PlayPlanner; /** the one that is going on */ current: ActivityId | null; onStart(id: ActivityId, level?: string): void; onBack(): void; onClose(): void }) {
  const here = custom ? 'level' : world === 'proving' ? 'proving' : 'depot';
  const row = (c: Challenge) => {
    // one that can begin where COCO stands does. Any other opens its world, or starts the model again with its own orders
    const best = c.activity ? readActivityBest(custom ? null : c.worlds.includes(here) ? world : c.worlds[0], c.activity, c.level) : roundBest(c, planner);
    const mine = best !== null && <small>Best {c.id === 'lost' ? off(best) : `${best.toFixed(c.round ? 0 : 1)} s`}</small>;
    if (!c.activity || !c.worlds.includes(here)) return <li key={c.id}><a href={c.href} data-testid={`v6-open-${c.id}`} onClick={driveOff(c.href)}><b>{c.title}</b><span>{c.text}</span>{mine}</a></li>;
    return <li key={c.id}><button type="button" data-testid={`v6-start-${c.id}`} aria-current={current === c.activity || undefined} onClick={() => onStart(c.activity!, c.level)}>
      <b>{c.title}</b><span>{c.text}</span>{mine}</button></li>;
  };
  return <Sheet title="Challenges" main testId="v6-challenges" onBack={onBack} onClose={onClose}>
    <ul className="dr-list">{(live ? [whileLive(BASE)] : challenges(BASE)).map(row)}</ul>
    {live && <p className="dr-note-live">While real ROS 2 is connected, COCO can do this one. The others need the model.</p>}
  </Sheet>;
}
