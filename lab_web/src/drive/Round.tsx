// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: a round in the Depot: deliver what is asked for, fetch a coloured rod, cross the forklifts' lanes, race the
 * recorded ROS 2 run. (They were games with screens of their own.) One line at the top says what to do now and how it
 * stands; when it is over, the same place says how it went. Every number is the model's own (coco_lab.games).
 */
import { cargoOrder, FETCH_COLOURS } from '../game/rules_view';
import type { FetchColourId, GameInfo, GameKind, GameTick, GameZone } from '../game/session';

/** A finished round, from the model's own card (coco_lab.games), the reference bot's, and, in a race, the recording. */
export interface RoundEnd {
  card: Record<string, unknown> | null; reference: Record<string, unknown> | null; stars: number | null;
  /** metres COCO was driven, and the planner's own route for the round */
  driven_m: number; route_m: number | null; reference_s: number | null;
  /** the recorded run of COCO's ROS 2 software: it only drives, it picks nothing up */
  stack: { driving_s: number; driven_m: number } | null;
}

const COUNT = ['none', 'one', 'two', 'three', 'four'];
const low = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
export const clock = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
const touches = (n: number) => (n ? `COCO touched something ${n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`}.` : 'Nothing was touched.');

export interface Now { what: string; status: string; done: number }

/** What to do now, and how the round stands. */
export function roundNow(o: { game: GameKind; tick: GameTick | null; objects: GameInfo['objects']; zones: GameZone[]; colour?: FetchColourId }): Now {
  const g = o.tick?.game, order = cargoOrder(o.tick), carried = !!g?.assist?.carried, zone = o.zones.find((z) => z.id === order?.[1]), to = zone?.label ?? 'its place';
  const thing = o.game === 'fetch_colour' ? `the ${o.colour ?? 'red'} rod` : `the ${low(o.objects?.find((x) => x.id === order?.[0])?.label ?? 'thing')}`;
  const what = carried ? `Take it to ${to}` : `Fetch ${thing} and bring it to ${to}`;
  const f = g?.fetch, touched = (n: number) => (n ? `, touched something ${n === 1 ? 'once' : `${n} times`}` : '');
  if (f) return { what, done: (f.deliveries + (carried ? 0.5 : 0)) / Math.max(1, f.orders), status: `${f.orders > 1 ? `${f.deliveries} of ${f.orders} delivered, ` : ''}${clock(f.seconds - f.t)} left${touched(f.contacts)}` };
  const r = g?.rush;
  return { what, done: carried ? 0.5 : 0, status: r ? `${clock(r.elapsed_s)}${touched(r.contacts)}` : 'Nobody stops for COCO here' };
}

/** How a finished round went: what a person would say first, then the numbers beside it. */
export function roundWords(game: GameKind, e: RoundEnd): { first: string; rest: string[] } {
  const c = e.card ?? {}, n = (k: string) => Number(c[k] ?? 0), rest: string[] = [];
  if (game === 'rush_hour') {
    rest.push(touches(n('contacts')));
    const own = e.reference?.time;
    if (typeof own === 'number') rest.push(`COCO’s own planner needs ${own.toFixed(0)} seconds.`);
    return { first: c.delivered ? `Delivered in ${n('time').toFixed(0)} seconds.` : 'Not delivered.', rest };
  }
  const orders = Number(e.reference?.deliveries ?? (Array.isArray(c.orders) ? c.orders.length : 1)), got = n('deliveries'), all = got >= orders;
  const first = all ? `${orders > 1 ? `All ${COUNT[orders] ?? orders} delivered` : 'Delivered'} in ${n('time_used').toFixed(0)} seconds.` : `The time is up. ${got ? `${COUNT[got]!.charAt(0).toUpperCase()}${COUNT[got]!.slice(1)} of ${COUNT[orders] ?? orders} delivered.` : 'Nothing was delivered.'}`;
  rest.push(touches(n('contacts')));
  if (all) rest.push(`You drove ${e.driven_m.toFixed(0)} metres${e.route_m ? `, and the shortest way is ${e.route_m.toFixed(0)}` : ''}.`);
  if (e.reference_s) rest.push(`COCO’s own planner needs ${e.reference_s.toFixed(0)} seconds for all of it.`);
  if (e.stack) rest.push(`The recording from Gazebo drove the same way in ${e.stack.driving_s.toFixed(0)} seconds. It picked nothing up.`);
  return { first, rest };
}

export function RoundNote({ now, race, onEnd }: { now: Now; race: boolean; onEnd(): void }) {
  return <section className="dr-note" data-testid="round" aria-label="This round" data-wide={race || undefined}>
    <p><b data-testid="round-what">{now.what}.</b> <span data-testid="round-status">{now.status}</span></p>
    {race && <p data-testid="g2-race-chip">The see-through COCO is recorded: its real software, ROS 2 and Nav2, driving in Gazebo.</p>}
    <button type="button" aria-label="End the round" onClick={onEnd}>End</button>
    <i role="progressbar" aria-label="How much is done" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(now.done * 100)} style={{ transform: `scaleX(${now.done})` }} />
  </section>;
}

export function RoundOver({ game, end, next, onAgain, onNext, onMore, onEnd }: { game: GameKind; end: RoundEnd; /** what comes after it, on its button */ next: string | null; onAgain(): void; onNext(): void; onMore(): void; onEnd(): void }) {
  const { first, rest } = roundWords(game, end);
  return <section className="dr-note" data-testid="round-over" data-stars={end.stars ?? undefined} data-wide aria-label="How it went">
    <p role="status"><b>{first}</b> {rest.join(' ')}</p>
    <nav>{next && <button type="button" data-testid="round-next" onClick={onNext}>{next}</button>}<button type="button" data-testid="round-again" onClick={onAgain}>Do it again</button>
      <button type="button" onClick={onMore}>Another challenge</button><button type="button" aria-label="End the round" onClick={onEnd}>Close</button></nav>
  </section>;
}

/** Before the round can begin: which rod COCO is to fetch. */
export function RodChoice({ of, race, onPick }: { of: readonly FetchColourId[]; race: boolean; onPick(c: FetchColourId): void }) {
  const BASE = import.meta.env.BASE_URL;
  return <main className="dr"><section className="dr-load" data-testid="colour-choice" aria-labelledby="dr-load-name">
    <img src={`${BASE}home/coco.webp`} width="1500" height="1000" alt="" draggable={false} />
    <div><h1 id="dr-load-name">Which rod?</h1>
      <p>Four steel rods stand in the Depot, one of each colour. COCO brings you the one you choose{race ? ', and you race the recording of its real software' : ''}.</p>
      <ul className="dr-rods">{FETCH_COLOURS.filter((c) => of.includes(c.id)).map((c) => <li key={c.id}><button type="button" className="cl-btn cl-btn--line" data-testid={`choose-colour-${c.id}`} onClick={() => onPick(c.id)}><i data-rod={c.id} aria-hidden="true" />{c.label.charAt(0)}{c.label.slice(1).toLowerCase()} <small>{c.mm} mm</small></button></li>)}</ul>
      <nav><a className="cl-link" href={`${BASE}?view=play`}>Choose another world</a></nav></div>
  </section></main>;
}
