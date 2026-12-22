// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9: the challenges, inside the world: the list behind Pause, and the running one's line at the top. */
import { ACTIVITY_INFO, type ActivityId, type ActivityState } from '../game/activities';
import { challenges, forWorld } from '../game/challenges';
import type { WorldId } from '../game/session';
import { navigate } from '../ui/navigation';
import { readActivityBest } from './best';

import { Sheet } from './Sheet';

const BASE = import.meta.env.BASE_URL;

/** What a finished challenge measured, as a sentence. Every number is the activity's own result. */
export function resultWords(a: ActivityState): string {
  const n = (k: string) => String(a.result?.[k] ?? '?');
  switch (a.id) {
    case 'park': return `Parked in ${n('time_s')} s: ${n('position_error_cm')} cm from the middle of the bay, ${n('heading_error_deg')}° off the arrow.`;
    case 'waypoints': return `All ${n('rings')} rings in ${n('time_s')} s. COCO drove ${n('driven_m')} m. Straight lines through the rings would be ${n('straight_line_m')} m.`;
    case 'map': return `COCO has seen ${n('floor_seen_pct')} % of the floor, in ${n('time_s')} s and ${n('driven_m')} m of driving.`;
    case 'safety': return `COCO’s laser reached all three zones in ${n('time_s')} s. ${n('contacts') === '0' ? 'Nothing was touched.' : `COCO touched something ${n('contacts')} time${n('contacts') === '1' ? '' : 's'}.`}`;
  }
}

export function ChallengeNote({ a, live, best, onAgain, onEnd, onMore }: { a: ActivityState; live: boolean; best: number | null; onAgain(): void; onEnd(): void; onMore(): void }) {
  const info = ACTIVITY_INFO[a.id];
  return <section className="dr-note" data-testid="v6-activity" data-activity={a.id} data-done={a.done ? 'true' : 'false'} data-wide={a.done || undefined} aria-label={`Challenge: ${info.title}`}>
    {a.done
      ? <>
        <p role="status" data-testid="v6-activity-result"><b>{resultWords(a)}</b>{best !== null && a.result?.time_s === best && ' Your best time here.'}</p>
        <p data-testid="v6-activity-why">{info.learn}{a.id === 'safety' && !live && ' In this model nothing slows COCO down; it only stops when it would touch something.'}</p>
        <nav><button type="button" onClick={onMore}>Another challenge</button><button type="button" onClick={onAgain}>Do it again</button><button type="button" aria-label="End the challenge" onClick={onEnd}>Close</button></nav>
      </>
      : <>
        <p><b>{info.title}</b> <span role="status" data-testid="v6-activity-status">{a.status}</span></p>
        <button type="button" aria-label="End the challenge" onClick={onEnd}>End</button>
        <i role="progressbar" aria-label={info.title} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(a.progress * 100)} style={{ transform: `scaleX(${a.progress})` }} />
      </>}
  </section>;
}

export function ChallengeSheet({ world, custom, current, onStart, onBack, onClose }: { world: WorldId; custom: boolean; current: ActivityId | null; onStart(id: ActivityId): void; onBack(): void; onClose(): void }) {
  const here = custom ? 'level' : world === 'proving' ? 'proving' : 'depot';
  const all = challenges(BASE);
  return <Sheet title="Challenges" testId="v6-challenges" onBack={onBack} onClose={onClose}>
    <ul className="dr-list">{forWorld(all, here).filter((c) => c.activity).map((c) => {
      const best = readActivityBest(custom ? null : world, c.activity!);
      return <li key={c.id}><button type="button" data-testid={`v6-start-${c.id}`} aria-current={current === c.activity || undefined} onClick={() => onStart(c.activity!)}>
        <b>{c.title}</b><span>{c.text}</span>{best !== null && <small>Best {best.toFixed(1)} s</small>}</button></li>;
    })}</ul>
    <h3>Other games in the Depot</h3>
    <ul className="dr-list">{all.filter((c) => !c.activity).map((c) => <li key={c.id}>
      <a href={c.href} data-testid={`v6-open-${c.id}`} onClick={(e) => { e.preventDefault(); navigate(c.href!); }}><b>{c.title}</b><span>{c.text}</span></a></li>)}</ul>
  </Sheet>;
}
