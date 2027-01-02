// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: a round in the Depot: deliver what is asked for, fetch a coloured rod, cross the forklifts' lanes, race the
 * recorded ROS 2 run. (They were games with screens of their own.) One line at the top says what to do now and how it
 * stands; when it is over, the same place says how it went. Every number is the model's own (coco_lab.games).
 */
import { Picture } from './Picture';
import { cargoOrder, FETCH_COLOURS } from '../game/rules_view';
import type { FetchColourId, GameInfo, GameKind, GameObject, GameTick, GameZone } from '../game/session';

/** A finished round, from the model's own card (coco_lab.games), the reference bot's, and, in a race, the recording. */
export interface RoundEnd {
  card: Record<string, unknown> | null; reference: Record<string, unknown> | null; stars: number | null;
  /** metres COCO drove, and the length of the way its planner found for the round */
  driven_m: number; route_m: number | null; reference_s: number | null;
  /** the recorded run of COCO's ROS 2 software: it only drives, it picks nothing up */
  stack: { driving_s: number; driven_m: number } | null;
  /** better than every time before in this browser */
  best: boolean;
}

const COUNT = ['none', 'one', 'two', 'three', 'four'];
const low = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
export const clock = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
/** (what it fetches it does touch, so: bumped into) */
export const bumps = (n: number) => (n ? `COCO bumped into something ${n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`}.` : 'COCO did not bump into anything.');
/** What it looks like: the four things COCO's arm can take are rods, 2 to 3 cm thick. (The world's file calls them a can, a bottle and a canister.) */
const nameOf = (o: GameObject | undefined) => (!o ? 'thing' : o.shape === 'cylinder' && o.height > 4 * (o.diameter ?? 1) ? `${o.colour} rod` : low(o.label));

export interface Now { what: string; /** where the thing has to go */ where: string; status: string; done: number }

/** What to do now, and how the round stands. */
export function roundNow(o: { game: GameKind; tick: GameTick | null; objects: GameInfo['objects']; zones: GameZone[]; colour?: FetchColourId; /** nothing goes on before the driver does something */ waits?: boolean }): Now {
  const g = o.tick?.game, order = cargoOrder(o.tick), carried = !!g?.assist?.carried, zone = o.zones.find((z) => z.id === order?.[1]);
  const to = !zone?.label ? 'its place' : zone.label.startsWith('Dock') ? zone.label : `the ${zone.label} dock`;
  const thing = o.game === 'fetch_colour' ? `the ${o.colour ?? 'red'} rod` : `the ${nameOf(o.objects?.find((x) => x.id === order?.[0]))}`;
  const what = carried ? `Take it to ${to}` : `Fetch ${thing}`, where = carried ? '' : `for ${to}.`;
  const f = g?.fetch, touched = (n: number) => (n ? `, bumped into something ${n === 1 ? 'once' : `${n} times`}` : '');
  if (o.waits) return { what, where, done: 0, status: 'Starts when you move.' };
  if (f) return { what, where, done: (f.deliveries + (carried ? 0.5 : 0)) / Math.max(1, f.orders), status: `${f.orders > 1 ? `${f.deliveries}\u00a0of\u00a0${f.orders} delivered, ` : ''}${clock(f.seconds - f.t)} left${touched(f.contacts)}` };
  const r = g?.rush;
  return { what, where, done: carried ? 0.5 : 0, status: r ? `${clock(r.elapsed_s)}${touched(r.contacts)}` : '' };
}

/** How many orders the round had: the reference bot's deliveries (the card lists only those begun). */
const ordersOf = (c: Record<string, unknown>, reference: Record<string, unknown> | null) => Number(reference?.deliveries ?? (Array.isArray(c.orders) ? c.orders.length : 1));
/** Every order delivered and none of them taken away by a bump (net_deliveries, coco_lab.games): only such a round can be a best (v8.0.1 C3). */
export const fullRound = (card: Record<string, unknown>, reference: Record<string, unknown> | null) => Number(card.net_deliveries ?? card.deliveries ?? 0) >= ordersOf(card, reference);

/** How a finished round went: what a person would say first, then the numbers beside it. */
export function roundWords(game: GameKind, e: RoundEnd): { first: string; rest: string[] } {
  const c = e.card ?? {}, n = (k: string) => Number(c[k] ?? 0), rest: string[] = [];
  if (game === 'rush_hour') {
    rest.push(bumps(n('contacts')));
    const own = e.reference?.time;
    if (typeof own === 'number') rest.push(`Without a pause COCO alone needs ${own.toFixed(0)}${c.delivered ? '' : ' seconds'}.`);
    return { first: c.delivered ? `Delivered in ${n('time').toFixed(0)} seconds.` : 'Not delivered.', rest };
  }
  const orders = ordersOf(c, e.reference), got = n('deliveries'), all = got >= orders;
  // a bump takes a delivery away (net_deliveries = deliveries - contacts): the first line says so (v8.0.1 C3)
  const lost = Math.min(got, got - Number(c.net_deliveries ?? got)), the = n('contacts') > 1 ? 'the bumps' : 'the bump';
  const but = lost <= 0 ? '' : lost < got ? `, but ${lost === 1 ? 'a bump' : 'bumps'} took ${COUNT[lost] ?? lost} away` : `, but ${the} took ${got === 1 ? 'it' : 'them all'} away`;
  const first = all ? `${orders > 1 ? `All ${COUNT[orders] ?? orders} delivered` : 'Delivered'} in ${n('time_used').toFixed(0)} seconds${but}.` : `The time is up. ${got ? `${COUNT[got]!.charAt(0).toUpperCase()}${COUNT[got]!.slice(1)} of ${COUNT[orders] ?? orders} delivered${but}.` : 'Nothing was delivered.'}`;
  rest.push(bumps(n('contacts')));
  // how far, where it says something: a good way round is a tenth longer than the planner's, not a half
  if (all && e.route_m && e.driven_m > 1.2 * e.route_m) rest.push(`COCO drove ${e.driven_m.toFixed(0)} metres. Its planner’s route is ${e.route_m.toFixed(0)}.`);
  if (e.reference_s) rest.push(`Without a pause COCO alone needs ${e.reference_s.toFixed(0)}${all ? '' : ` seconds${orders > 1 ? ' for all of it' : ''}`}.`);
  if (e.stack) rest.push(`The recording from Gazebo drove the same route in ${e.stack.driving_s.toFixed(0)} seconds. It picked nothing up.`);
  return { first, rest };
}

/** What there was to see in it, and the chapter of Learn that says more. */
const MORE: Record<Exclude<GameKind, 'free'>, [says: string, chapter: string, words: string]> = {
  fetch_rush: ['The orange line is the path COCO’s planner found.', 'astar-vs-dijkstra', 'Chapter 5 of Learn shows how it looks for one'],
  fetch_colour: ['COCO has to stand in just the right place before its arm can take a rod.', 'grasping', 'Chapter 11 of Learn shows how exact that is'],
  rush_hour: ['The path can be clear when COCO plans it, and blocked when it gets there.', 'replan-or-repair', 'Chapter 8 of Learn shows what it does then'],
};

export function RoundNote({ now, race, onEnd }: { now: Now; race: boolean; onEnd(): void }) {
  return <section className="dr-note" data-testid="round" aria-label="This round" data-wide={race || undefined}>
    <p><b data-testid="round-what">{now.what}</b> <span className="dr-where">{now.where}</span> <span data-testid="round-status">{now.status}</span></p>
    {race && <p data-testid="g2-race-chip">The see-through COCO is recorded: its real software, ROS 2 and Nav2, driving in Gazebo.</p>}
    <button type="button" aria-label="End the round" onClick={onEnd}>End</button>
    <i role="progressbar" aria-label="How much is done" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(now.done * 100)} style={{ transform: `scaleX(${now.done})` }} />
  </section>;
}

export function RoundOver({ game, end, next, onAgain, onNext, onMore, onEnd }: { game: GameKind; end: RoundEnd; /** what comes after it, on its button */ next: string | null; onAgain(): void; onNext(): void; onMore(): void; onEnd(): void }) {
  const { first, rest } = roundWords(game, end), BASE = import.meta.env.BASE_URL, more = game === 'free' ? null : MORE[game];
  return <section className="dr-note" data-testid="round-over" data-stars={end.stars ?? undefined} data-wide aria-label="How it went">
    <p role="status"><b>{first}</b>{end.best && ' Your best here.'} {rest.join(' ')}</p>
    {end.stack ? <p className="dr-extra">What you raced is COCO’s real software. <a href={`${BASE}?view=ros2`}>You can run it yourself</a>.</p> : more && <p className="dr-extra">{more[0]} <a href={`${BASE}?view=learn&lesson=${more[1]}`}>{more[2]}</a>.</p>}
    <nav>{next && <button type="button" data-testid="round-next" onClick={onNext}>{next}</button>}<button type="button" data-testid="round-again" onClick={onAgain}>Do it again</button>
      <button type="button" className="dr-extra" onClick={onMore}>Another challenge</button><button type="button" onClick={onEnd}>Close</button></nav>
  </section>;
}

/** Before the round can begin: which rod COCO is to fetch. */
export function RodChoice({ of, race, onPick }: { of: readonly FetchColourId[]; race: boolean; onPick(c: FetchColourId): void }) {
  const BASE = import.meta.env.BASE_URL;
  return <main className="dr"><section className="dr-choose" data-testid="colour-choice" aria-labelledby="dr-choose-name">
    <Picture of="rods" alt="COCO in the warehouse, in front of a red, a green, a blue and a yellow rod." />
    <div><h1 id="dr-choose-name">Which rod?</h1>
      <p>Four steel rods stand in the Depot. COCO brings you the one you choose{race ? ', and you race the recording of its real software' : ''}.</p>
      <ul className="dr-rods">{FETCH_COLOURS.filter((c) => of.includes(c.id)).map((c) => <li key={c.id}><button type="button" className="cl-go" data-line="" data-testid={`choose-colour-${c.id}`} onClick={() => onPick(c.id)}><i data-rod={c.id} aria-hidden="true" />{c.label.charAt(0)}{c.label.slice(1).toLowerCase()}</button></li>)}</ul>
      <a className="cl-more" href={`${BASE}?view=play`}>Choose another world</a></div>
  </section></main>;
}
