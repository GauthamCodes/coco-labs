// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: chapter 10, "Where to look first": four bays, how likely each one is, and how far apart they are. The reader puts
 * them in order (this was the puzzle "Search the bays"), and sees what it tells COCO when it looks and finds nothing.
 */
import { useState } from 'react';
import { DARK, faint } from '../design/brush';
import { Key } from '../design/Scale';
import { heat } from '../design/turbo';
import { STANDING } from './arena';
import { Band, Chapter, End, OneMore, Part, Parts, Shown, Told, useChapter } from './Chapter';
import bays from './data/bays.json';
import { Pick } from './Dial';
import { Scene, type Box, type View, type XY } from './Scene';
import { levelAsked, Sent } from './Sent';

export interface Situation { id: string; prior: number[]; sees: number; costs: Record<string, number>; nearest: string; most_likely: string; optimal: string }
export const LEVELS = bays.levels as unknown as Situation[];
const WAYS = bays.ways as unknown as Record<string, XY[]>, BELIEVES = bays.believes as unknown as Record<string, number[]>;
const NAMES: Record<string, { name: string; story: string }> = {
  'no-idea': { name: 'Nothing', story: 'Nobody has seen the rod. All four bays are equally likely.' },
  'far-end': { name: 'A hint', story: 'Someone thinks it was taken towards bay 4.' },
  ends: { name: 'It is at one of the ends', story: 'It is in bay 1 or bay 4, almost certainly.' },
  'poor-camera': { name: 'A blurred picture', story: 'The picture seems to show it in bay 3. And today the camera misses 4 rods out of 10.' },
};

/** The map a quarter turned, so that the bays stand side by side with COCO above them. */
const turn = ([x, y]: XY): XY => [y, -x];
const turned = ([x, y, w, h]: Box): Box => [y, -(x + w), h, w];
const VIEW: View = { x: -8.2, y: -6.4, w: 16.4, h: 7.5 };
/** From one place to the next: the way COCO's planner found, up the ramp to look, and down again. */
function legs(order: number[]): XY[][] {
  const at = (i: number) => (i < 0 ? 'home' : `bay_${i + 1}`);
  return order.map((bay, k) => {
    const from = k ? order[k - 1] : -1, there = WAYS[`${at(from)} ${at(bay)}`], back = WAYS[`${at(bay)} ${at(from)}`], way = there ?? [...back].reverse(), { at: foot, top } = bays.bays[bay] as unknown as { at: XY; top: XY };
    return [...way, foot, top, foot].map(turn);
  });
}
const metres = (n: number) => `${n.toFixed(1)} m`;
const spoken = (order: string) => [...order].map((c) => Number(c) + 1).join(', ');

function Watch() {
  const { end, told } = useChapter(), [id, setId] = useState(() => LEVELS.find((l) => l.id === levelAsked('search-the-bays'))?.id ?? LEVELS[0].id), [order, setOrder] = useState<number[]>([]);
  const s = LEVELS.find((l) => l.id === id)!, key = order.join(''), cost = s.costs[key] as number | undefined, best = s.costs[s.optimal];
  const press = (bay: number) => {
    const next = order.includes(bay) ? order.slice(0, order.indexOf(bay)) : [...order, bay];
    setOrder(next);
    if (next.length === 4 && !told) end();
  };
  const says = !cost ? (order.length ? 'And then?' : 'Press the bays in the order in which COCO should look.')
    : key === s.optimal || cost - best < 0.001 ? 'No order is better than this one.' : `There is a better one. Yours is ${Math.max(1, Math.round(100 * (cost / best - 1)))}% longer.`;
  const row = (name: string, o: string) => <><dt>{name}: {spoken(o)}</dt><dd>{metres(s.costs[o])}</dd></>;
  return <Band id="watch" lead="COCO starts at the top. At each bay it has to drive up the ramp to look. It stops as soon as it has found the rod." foot={<>
    <Told before="How far will it have to drive, on average?">The best order weighs how likely a bay is against how far away it is.</Told>
    <p>What counts is how far COCO drives on average, over all the places where the rod could be. A bay that is a little farther away can be worth checking first, if it is more likely, or if it is on the way to the others.</p>
  </>}>
    <div className="lesson-live bays-live">
      <div><div className="bays-map">
        <Scene view={VIEW} says={`Four bays side by side, and COCO above them. ${order.length ? `The order so far: ${spoken(key)}.` : ''}`} draw={(g) => {
          g.walls(STANDING.map(turned));
          // on each platform, how likely the rod is there
          bays.bays.forEach((b, i) => { const [x] = turn(b.top as unknown as XY); g.box([x - 1.1, VIEW.y + 0.25, 2.2, 1.1], heat(s.prior[i])); });
          legs(order).forEach((leg, k) => g.line(leg, [[k === order.length - 1 ? 3.5 : 2.5, k === order.length - 1 ? DARK.path : faint(DARK.path, 0.55)]]));
          g.robot([...turn(bays.home as unknown as XY), -Math.PI / 2], { least: 20 });
        }} />
        {s.prior.map((p, bay) => { const n = order.indexOf(bay), x = (100 * ((bays.bays[bay].at[1] - VIEW.x) / VIEW.w)); return <button key={bay} type="button" className="bays-bay" data-testid={`bay-${bay + 1}`} data-n={n < 0 ? undefined : ''} style={{ left: `${x}%` }}
          onClick={() => press(bay)}><small>Bay {bay + 1}</small>{' '}<b>{Math.round(100 * p)}%</b><span className="cl-sr"> likely{n < 0 ? '' : ', in your order number'}</span>{' '}<i>{n < 0 ? '' : n + 1}</i></button>; })}
      </div><Key says="How likely the rod is there" from="0%" to="100%" /></div>
      <div>
        <Pick name="What does COCO know beforehand?" value={id} onPick={(v) => { setId(v); setOrder([]); }} testid="level" of={LEVELS.map((l) => ({ id: l.id, name: NAMES[l.id].name }))} />
        <div className="lesson-now bays-now"><p>{NAMES[id].story}</p><p role="status" data-testid="bays-says"><b>{cost ? `${metres(cost)} on average. ` : ''}</b>{says}</p></div>
        {cost !== undefined && <><dl className="lesson-figures">{row('Nearest first', s.nearest)}{row('Likeliest first', s.most_likely)}</dl>
          <p className="bays-again"><button type="button" className="cl-btn cl-btn--line" onClick={() => setOrder([])}>Try another order</button></p></>}
        <Sent puzzle="search-the-bays" />
      </div>
    </div>
  </Band>;
}

/** Four bars that change when COCO has looked and found nothing. */
function Miss() {
  const [looks, setLooks] = useState([0, 0, 0, 0]), now = BELIEVES[looks.join('')], n = looks.reduce((a, b) => a + b, 0);
  return <figure className="lesson-side miss">
    <ul>{now.map((p, i) => <li key={i}>
      <div><b>{Math.round(100 * p)}%</b><i style={{ height: `${86 * p}%`, background: heat(p) }} /></div>
      <button type="button" className="cl-btn cl-btn--line" disabled={looks[i] >= 2} aria-label={`Look in bay ${i + 1} and find nothing. Now ${Math.round(100 * p)}% likely.`} onClick={() => setLooks(looks.map((v, k) => (k === i ? v + 1 : v)))}>Bay {i + 1}</button>
    </li>)}</ul>
    <figcaption><span role="status">{n === 0 ? 'How likely each bay is. Press one: COCO looks there and finds nothing.' : <>After {n} {n === 1 ? 'look' : 'looks'} in vain. <button type="button" className="miss-again" onClick={() => setLooks([0, 0, 0, 0])}>Start again</button></>}</span></figcaption>
  </figure>;
}

/** What this page says about the runs in Gazebo (docs/data/lab4/results.json). */
export const RUNS = { all: 16, complete: 14 } as const;

export default function Bays({ at }: { at?: string | null }) {
  return <Chapter id="which-bay-first" at={at} on="Choose the order"
    ask={{ title: 'COCO is told to fetch the red one, but not where it is. It could be in any of four bays. Which one should it try first?', answer: 2, order: [0, 2, 1, 3], options: [
      { says: 'Always the nearest', chose: 'You said the nearest.', why: 'That is cheap, but it forgets how likely each bay is. If the far one is almost certain, the near one is a waste.' },
      { says: 'Always bay 1', chose: 'You said bay 1.', why: 'A fixed order is easy to program. But it ignores both what COCO knows and where it stands.' },
      { says: 'It depends on how likely each is, and how far', chose: 'You were right.', why: 'Both count at once: how likely a bay is, and what it costs to get there and on to the others.' },
      { says: 'Any one, by chance', chose: 'You said by chance.', why: 'On average it costs as much as a typical order. A good order is cheaper, but some orders are worse.' },
    ] }}
    rest={<>
      <Watch />
      <Parts>
        <Part id="why">
          <p>COCO looks into a bay and sees nothing red. Does that mean the rod is not there? Not necessarily: it may stand in the shade, or half behind an edge. We <Shown by="told-only-colour">assume</Shown> that COCO’s camera misses one rod in ten.</p>
          <p>So a miss is a hint, not proof. The bay becomes much less likely, but not impossible, and all the others become a little more likely, because the rod has to be somewhere.</p>
          <Miss />
          <p>How much is given by a rule that is more than 260 years old: <Shown by="bayes">Bayes’ rule</Shown>. If COCO has looked everywhere once and found nothing, it knows no more than before, and starts again.</p>
          <OneMore ask={{ title: 'COCO looks into a bay and does not see the red one. What does that tell it?', answer: 1, counts: true, order: [3, 0, 2, 1], options: [
            { says: 'Nothing', chose: 'No, it does tell it something.', why: 'If the rod were there, COCO would have seen it nine times out of ten.' },
            { says: 'This bay is less likely now, and the others more', chose: 'Right.', why: 'It has to be somewhere. What this bay loses, the others gain.' },
            { says: 'That there is no red one', chose: 'No.', why: 'There are still three bays it has not looked into, and the camera may have missed it in this one.' },
            { says: 'That it should look again in the same bay', chose: 'No.', why: 'It might, one day. But right now the other bays are far more likely, and a second look is not free either.' },
          ] }} />
        </Part>
        <Part id="ros2">
          <p>COCO’s real software does this in Gazebo: it chooses a bay, drives up, looks, thinks again, and when it has found the rod, it picks it up and brings it home. We let it run {RUNS.all} times, with the rod in different bays. <Shown by="p05-matrix">{RUNS.complete} times</Shown> it did all of it.</p>
          <p>Once it found the rod and then could not get home. And once we had told it to stop after bay 3, where the rod wasn’t. {RUNS.all} runs are too few to say how often it works.</p>
          <p className="lesson-source">Without the misses, the nearest bay first would be <Shown by="counterexample">the best order</Shown> here. It is because the camera can miss that it isn’t.</p>
        </Part>
        <End />
      </Parts>
    </>}>
    <p>“Fetch the red one.” COCO knows what red looks like. It knows the map, and that things are kept in four bays, each on top of a ramp. It doesn’t know which bay.</p>
    <p>It can’t look into all of them from where it stands. So it has to start somewhere, and every wrong bay costs it a drive up a ramp and down again.</p>
  </Chapter>;
}
