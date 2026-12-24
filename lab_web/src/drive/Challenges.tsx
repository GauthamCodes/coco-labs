// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9: the challenges, inside the world: the list behind Pause, and the running one's line at the top. */
import { ACTIVITY_INFO, type ActivityId, type ActivityState } from '../game/activities';
import { challenges, roundOf, type Challenge, type Choice } from '../game/challenges';
import type { WorldId } from '../game/session';
import { navigate } from '../ui/navigation';
import { readActivityBest } from './best';
import { askToStart } from './start';

import { Sheet } from './Sheet';

const BASE = import.meta.env.BASE_URL;

/** What a finished challenge measured, as a sentence. Every number is the activity's own result. */
export function resultWords(a: ActivityState): string {
  const n = (k: string) => String(a.result?.[k] ?? '?'), v = (k: string) => Number(a.result?.[k]);
  const touched = n('contacts') === '0' ? 'Nothing was touched.' : `COCO touched something ${n('contacts')} time${n('contacts') === '1' ? '' : 's'}.`;
  switch (a.id) {
    case 'park': return `Parked in ${n('time_s')} s: ${n('position_error_cm')} cm from the middle of the bay, ${n('heading_error_deg')}° off the arrow.`;
    case 'waypoints': return `All ${n('rings')} rings in ${n('time_s')} s. COCO drove ${n('driven_m')} m. Straight lines through the rings would be ${n('straight_line_m')} m.`;
    case 'map': return `COCO has seen ${n('floor_seen_pct')} % of the floor, in ${n('time_s')} s and ${n('driven_m')} m of driving.`;
    case 'safety': return `COCO’s laser reached all three zones in ${n('time_s')} s. ${touched}`;
    case 'find': return `Found in ${n('time_s')} s and ${n('driven_m')} m of driving. COCO knows ${n('floor_seen_pct')} % of the floor now.`;
    case 'lost': return `You were ${v('off_m') < 1 ? `${Math.round(100 * v('off_m'))} cm` : `${n('off_m')} m`} off, after ${n('time_s')} s.`;
    case 'race': { const by = v('ghost_time_s') - v('time_s'); return `${n('time_s')} s. COCO’s planner needs ${n('ghost_time_s')}, so ${Math.abs(by) < 0.05 ? 'you were just as fast' : by > 0 ? `you won by ${by.toFixed(1)}` : `it won by ${(-by).toFixed(1)}`}. ${touched}`; }
  }
}
/** Where a chapter of Learn says more about it. */
const MORE: Partial<Record<ActivityId, [chapter: string, words: string]>> = { find: ['chicken-and-egg#explore', 'Chapter 3 does it by a rule'], lost: ['drift-and-kidnap#why', 'Chapter 4 shows how'], race: ['what-controllers-optimise#aim', 'Chapter 7 shows how it steers'] };

export function ChallengeNote({ a, live, best, onAgain, onEnd, onMore }: { a: ActivityState; live: boolean; best: number | null; onAgain(): void; onEnd(): void; onMore(): void }) {
  const info = ACTIVITY_INFO[a.id], more = MORE[a.id];
  return <section className="dr-note" data-testid="v6-activity" data-activity={a.id} data-done={a.done ? 'true' : 'false'} data-wide={a.done || undefined} aria-label={`Challenge: ${info.title}`}>
    {a.done
      ? <>
        <p role="status" data-testid="v6-activity-result"><b>{resultWords(a)}</b>{best !== null && best === a.result?.[a.id === 'lost' ? 'off_m' : 'time_s'] && ' Your best here.'}</p>
        <p data-testid="v6-activity-why">{info.learn}{a.id === 'safety' && !live && ' In this model nothing slows COCO down; it only stops when it would touch something.'}{more && <> <a href={`${BASE}?view=learn&lesson=${more[0]}`}>{more[1]}</a>.</>}</p>
        <nav><button type="button" onClick={onMore}>Another challenge</button><button type="button" onClick={onAgain}>{a.id === 'find' || a.id === 'lost' ? 'Another place' : 'Do it again'}</button><button type="button" aria-label="End the challenge" onClick={onEnd}>Close</button></nav>
      </>
      : <>
        <p><b>{info.title}</b> <span role="status" data-testid="v6-activity-status">{a.status}</span></p>
        <button type="button" aria-label="End the challenge" onClick={onEnd}>End</button>
        <i role="progressbar" aria-label={info.title} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(a.progress * 100)} style={{ transform: `scaleX(${a.progress})` }} />
      </>}
  </section>;
}

export function ChallengeSheet({ world, custom, live, current, onStart, onBack, onClose }: { world: WorldId; custom: boolean; live: boolean; current: ActivityId | null; onStart(id: ActivityId, level?: string): void; onBack(): void; onClose(): void }) {
  const here = custom ? 'level' : world === 'proving' ? 'proving' : 'depot', all = challenges(BASE).filter((c) => !live || c.live);
  const inPlace = all.filter((c) => c.activity && c.worlds.includes(here)), rounds = all.filter((c) => !c.activity), elsewhere = all.filter((c) => c.activity && !c.worlds.includes(here));
  // a round starts the model again, and asking for it was the tap
  const go = (href: string) => (e: React.MouseEvent) => { e.preventDefault(); askToStart(); navigate(href); };
  const choice = (c: Challenge, x: Choice) => x.href ? <a key={x.id} href={x.href} data-testid={`v6-open-${c.id}-${x.id}`} onClick={go(x.href)}>{x.name}</a>
    : <button key={x.id} type="button" data-testid={`v6-start-${c.id}-${x.id}`} onClick={() => onStart(c.activity!, x.level)}>{x.name}</button>;
  const row = (c: Challenge) => {
    const best = c.activity && !c.choices ? readActivityBest(custom ? null : world, c.activity) : null;
    if (c.choices) return <li key={c.id}><div className="dr-choice"><b>{c.title}</b><span>{c.text}</span><p>{c.choices.map((x) => choice(c, x))}</p></div></li>;
    if (c.href) return <li key={c.id}><a href={c.href} data-testid={`v6-open-${c.id}`} onClick={go(c.href)}><b>{c.title}</b><span>{c.text}</span></a></li>;
    return <li key={c.id}><button type="button" data-testid={`v6-start-${c.id}`} aria-current={current === c.activity || undefined} onClick={() => onStart(c.activity!)}>
      <b>{c.title}</b><span>{c.text}</span>{best !== null && <small>{c.id === 'lost' ? `Best ${best.toFixed(1)} m` : `Best ${best.toFixed(1)} s`}</small>}</button></li>;
  };
  return <Sheet title="Challenges" testId="v6-challenges" onBack={onBack} onClose={onClose}>
    <ul className="dr-list">{inPlace.map(row)}</ul>
    {rounds.length > 0 && <><h3>{here === 'depot' ? 'With things to carry' : 'In the Depot, with things to carry'}</h3><ul className="dr-list">{rounds.map(row)}</ul></>}
    {elsewhere.length > 0 && <><h3>On the Proving Ground</h3><ul className="dr-list">{elsewhere.map((c) => { const href = roundOf(c) ?? `${BASE}?view=play&game=free&world=proving&activity=${c.activity}`; return <li key={c.id}><a href={href} data-testid={`v6-open-${c.id}`} onClick={go(href)}><b>{c.title}</b><span>{c.text}</span></a></li>; })}</ul></>}
    {live && <p className="dr-note-live">While real ROS 2 is connected, these are the ones it can do. The others need the model.</p>}
  </Sheet>;
}
