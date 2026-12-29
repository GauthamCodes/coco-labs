// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: chapter 9, "Things that move": COCO meets a forklift under three rules; who may turn the wheels, as a switch the
 * reader can work; and a recorded drive in which the reader looks for the first touch (the course's m7-failure-contact).
 */
import { useState } from 'react';
import { ALARM, css, DARK, faint, OTHER, WAITS } from '../design/brush';
import { useSeen } from '../home/useSeen';
import { Band, Chapter, End, Part, Parts, Shown, Told, useChapter } from './Chapter';
import { file, numbers, useLoaded, type Packed } from './data';
import meetUrl from './data/meet.json?url';
import { Dial, Pick } from './Dial';
import { between, Pair, ReplayBar, turning, useReplay } from './Replay';
import { Scene, type Box, type Pose, type Sight, type View, type XY } from './Scene';
import { Trouble } from './Trouble';
import { useMoment } from './useMoment';
import { setupOf } from './setup';

const LESSON = 'stop-wins';
/** The course's exercise, and how many tenths of a second an answer may be from the moment. */
export const EXERCISE = 'm7-failure-contact', WITHIN = 10;
export type Rule = 'nobody' | 'forklift' | 'both';
export type Place = 'head on' | 'crossing';
/** Rows of poses: COCO's first, then those of whoever else moves. A state is 1 touching + 2 the forklift waits + 4 COCO waits. */
export interface Meeting { scene: Place; rule: Rule; goal: XY; size: XY; forklifts: number; arrived: boolean; plans: number; rows: Float32Array; n: number; state: number[]; touched: number[] }
/** `first`: the tick of the first touch. A row is a tick, and they count from 1. */
export interface Touch { first: number; who: { is: 'forklift' | 'walker'; size: XY }[]; rows: Float32Array; n: number; speed: Float32Array; goal: XY }
export interface Meetings { boxes: Box[]; runs: Meeting[]; touch: Touch }
type Json = { boxes: Box[]; runs: (Omit<Meeting, 'rows' | 'n' | 'state' | 'touched'> & { rows: Packed; state: string })[]; touch: Omit<Touch, 'rows' | 'n' | 'speed'> & { rows: Packed; speed: Packed } };

export async function readMeetings(j: Json): Promise<Meetings> {
  const run = async (r: Json['runs'][number]): Promise<Meeting> => {
    const state = [...r.state].map(Number), touched: number[] = [];
    state.forEach((s, i) => touched.push((touched[i - 1] ?? 0) + (s & 1)));
    return { ...r, rows: await numbers(r.rows), n: r.rows.rows, state, touched };
  };
  return { boxes: j.boxes, runs: await Promise.all(j.runs.map(run)), touch: { ...j.touch, rows: await numbers(j.touch.rows), n: j.touch.rows.rows, speed: await numbers(j.touch.speed) } };
}
const load = () => file(meetUrl, (j) => readMeetings(j as unknown as Json));
/** What this page says about the meetings head on: seconds of touching. */
export const MET = { nobody: 2.2, forklift: 36.4, both: 0 } as const;

const pose = (rows: Float32Array, columns: number, t: number, who: number): Pose => {
  const n = rows.length / columns, i = Math.min(n - 1, Math.floor(t)), m = Math.min(n - 1, i + 1), f = t - Math.floor(t), at = (r: number, k: number) => rows[r * columns + 3 * who + k];
  return [between(at(i, 0), at(m, 0), f), between(at(i, 1), at(m, 1), f), turning(at(i, 2), at(m, 2), f)];
};
/** A forklift from above, yellow as they are, its forks ahead of it. One that waits is paler. */
function forklift(s: Sight, [x, y, a]: Pose, [l, w]: XY, waits: boolean) {
  const c = Math.cos(a), n = Math.sin(a), at = (u: number, v: number): XY => [x + u * c - v * n, y + u * n + v * c], ink = waits ? WAITS : css(s.colours.now);
  s.area([at(-l / 2, -w / 2), at(l * 0.1, -w / 2), at(l * 0.1, w / 2), at(-l / 2, w / 2)], ink);
  for (const v of [-w / 4, w / 4]) s.line([at(l * 0.1, v), at(l / 2, v)], [[Math.max(2, 0.1 * s.metre), ink]]);
}

const HEAD_ON: View = { x: 14.6, y: 7.3, w: 13, h: 9 }, CROSSING: View = { x: 19.6, y: 7.3, w: 13, h: 9 };
/** What comes of it when COCO does not give way (held to the recorded drives by test/v9_chapters.test.ts). */
export const verdict = (rule: 'nobody' | 'forklift', place: Place): string => rule === 'nobody' ? 'Nobody gives way, so they touch.' : place === 'head on' ? 'If only one of them gives way, neither gets through.' : 'The forklift looks only ahead, and COCO comes from the side. So it does not stop, and they touch.';
/** What happens on the right, where both may give way (held to the same drives). */
export const together = (place: Place): string => place === 'head on' ? 'On the right the forklift stops when COCO is in front of it. COCO stops too, looks for a way round the forklift, and takes it.' : 'On the right COCO stops, lets the forklift pass, and drives on.';
const RULES: Record<Rule, string> = { nobody: 'Nobody gives way', forklift: 'Only the forklift stops', both: 'Both give way' };

function Watch() {
  const { end } = useChapter(), [near, seen] = useSeen<HTMLDivElement>('500px 0px'), [data, again] = useLoaded(load, seen);
  const [asked] = useState(() => setupOf('dynamic')), [left, setLeft] = useState<'nobody' | 'forklift'>(asked?.left ?? 'nobody'), [place, setPlace] = useState<Place>(asked?.place ?? 'head on');
  const run = (rule: Rule) => data?.runs.find((r) => r.scene === place && r.rule === rule), pair = [run(left), run('both')];
  const play = useReplay(data ? Math.max(...pair.map((r) => r!.n)) - 1 : 0, place === 'head on' ? 13 : 8, { what: left + place, onEnd: end });
  const side = (rule: Rule) => {
    const r = run(rule), i = r ? Math.min(r.n - 1, Math.floor(play.t)) : 0, there = r && play.t >= r.n - 1 && r.arrived;
    return { name: RULES[rule], number: r ? `${(r.touched[i] / 10).toFixed(1)} s` : '0.0 s', unit: 'touching', more: there ? `there after ${Math.round(r.n / 10)} s` : r && play.t >= r.n - 1 ? 'never gets there' : undefined,
      scene: <Scene view={place === 'head on' ? HEAD_ON : CROSSING} says={`An aisle in the Depot from above. COCO and a forklift ${place === 'head on' ? 'drive towards each other' : 'cross'}. ${RULES[rule]}.`} draw={(s) => {
        s.walls(data?.boxes ?? []);
        if (!r) return;
        const columns = 3 * (1 + r.forklifts), t = Math.min(play.t, r.n - 1);
        s.line(Array.from({ length: i + 1 }, (_, k) => [r.rows[k * columns], r.rows[k * columns + 1]] as const), [[2, faint(DARK.ink, 0.6)]]);
        s.ring(r.goal);
        for (let f = 0; f < r.forklifts; f++) forklift(s, pose(r.rows, columns, t, 1 + f), r.size, Boolean(r.state[i] & 2));
        const me = pose(r.rows, columns, t, 0);
        if (r.state[i] & 1) s.dot([me[0], me[1]], Math.max(17, 0.4 * s.metre), faint(ALARM, 0.75));
        s.robot(me);
      }} /> };
  };
  return <Band id="watch" runs="MODEL" lead="The same forklift, the same aisle, and COCO on its way to the ring. A red spot means that they touch." foot={<>
    <Told before={left === 'forklift' ? 'The forklift stops as soon as COCO is in front of it.' : 'Forklifts keep to their lane, whatever is in it.'}>{verdict(left, place)}</Told>
    <div>
      <p>{together(place)}</p>
      <div className="lesson-try"><Pick name="On the left, who gives way?" value={left} onPick={setLeft} testid="rule" of={[{ id: 'nobody', name: 'Nobody' }, { id: 'forklift', name: 'Only the forklift' }]} />
        <Pick name="How do they meet?" value={place} onPick={setPlace} testid="place" of={[{ id: 'head on', name: 'Head on' }, { id: 'crossing', name: 'At a crossing' }]} /></div>
      <p className="lesson-source">Drives of COCO’s model. That a forklift stops for COCO is a rule we made, as a careful driver would. It is not something COCO can count on. The model draws circles round a forklift, so it can count as touching when COCO is still up to about 25&nbsp;centimetres away.</p>
    </div>
  </>}>
    <div className="race" ref={near} data-model="" data-ready={data ? '' : undefined}><div ref={play.root}>
      {data === null ? <Trouble says="The drives did not load." again={again} shape="2.6" /> : <Pair sides={[side(left), side('both')]} />}
      <ReplayBar of={play} name="Time" says={(t) => `${(t / 10).toFixed(0)} seconds`} />
    </div></div>
  </Band>;
}

/** Who the wheels listen to: custom_teleop/cmd_vel_arbiter.py and coco_web/stop_latch.py, in three switches. */
export function listens({ stop, hand, self }: { stop: boolean; hand: boolean; self: boolean }): 'stop' | 'hand' | 'self' | null { return stop ? 'stop' : hand ? 'hand' : self ? 'self' : null; }
function Switch() {
  const [now, setNow] = useState({ stop: false, hand: false, self: true }), to = listens(now);
  const rows = [{ id: 'stop', name: 'STOP', on: 'pressed', off: 'not pressed' }, { id: 'hand', name: 'Your hand on the stick', on: 'steering', off: 'let go' }, { id: 'self', name: 'COCO’s own plan', on: 'driving', off: 'switched off' }] as const;
  const says = to === 'stop' ? 'The wheels stand still. Whatever else is on, nothing gets through until someone lets COCO go again.' : to === 'hand' ? `You steer.${now.self ? ' COCO’s own plan has to wait until you let go.' : ''}` : to === 'self' ? 'COCO drives by itself.' : 'Nobody wants anything, so the wheels stand still.';
  return <div className="switch" data-testid="switch">
    <ul>{rows.map((r) => <li key={r.id} data-to={to === r.id ? '' : undefined} data-stop={r.id === 'stop' ? '' : undefined}>
      <button type="button" role="switch" aria-checked={now[r.id]} onClick={() => setNow({ ...now, [r.id]: !now[r.id] })}><i /><span><b>{r.name}</b><small>{now[r.id] ? r.on : r.off}</small></span></button><hr /></li>)}</ul>
    <div className="switch-wheels" data-moves={to === 'hand' || to === 'self' ? '' : undefined}><b>The wheels</b></div>
    <p role="status">{says}</p>
  </div>;
}

const WINDOW = { w: 9, h: 6 };
function Find() {
  const [near, seen] = useSeen<HTMLDivElement>('300px 0px'), [data, again] = useLoaded(load, seen), t = data?.touch, [at, setAt] = useState(0);
  const { right, tell, clear, passed } = useMoment(LESSON, t?.first, WITHIN), seconds = ((at + 1) / 10).toFixed(1);
  const columns = t ? 3 * (1 + t.who.length) : 3, me = t ? pose(t.rows, columns, at, 0) : ([0, 0, 0] as const), view: View = { x: me[0] - WINDOW.w / 2, y: me[1] - WINDOW.h / 2, ...WINDOW };
  const speed = t ? t.speed[2 * at] : 0;
  const says = right === null ? 'Drag the line, and watch who comes close.' : right ? 'COCO kept to its path, and a person’s way crossed it. Neither of them looked out.' : 'Something else is going on then. Look at who is close to COCO, before and after.';
  return <div className="lesson-bench" ref={near} data-model="" data-ready={t ? '' : undefined}>
    <figure>
      {data === null ? <Trouble says="The drive did not load." again={again} shape="1.5" /> : <Scene view={view} says={`COCO in the middle, after ${seconds} seconds, with the shelves, forklifts and people around it.`} draw={(s) => {
        s.walls(data?.boxes ?? []);
        if (!t) return;
        s.line(Array.from({ length: at + 1 }, (_, k) => [t.rows[k * columns], t.rows[k * columns + 1]] as const), [[2, faint(DARK.ink, 0.6)]]);
        t.who.forEach((w, i) => { const p = pose(t.rows, columns, at, 1 + i); if (w.is === 'forklift') forklift(s, p, w.size, false); else { s.dot([p[0], p[1]], (w.size[0] / 2) * s.metre, OTHER); s.dot([p[0], p[1]], 0.11 * s.metre, css(DARK.free)); } });
        s.robot([me[0], me[1], me[2]]);
      }} />}
      <figcaption>COCO stays in the middle of this picture. A circle is a person from above, and the large shapes with two forks are forklifts.</figcaption>
    </figure>
    <div className="lesson-dial">
      <Dial name="Time" value={at} min={0} max={t ? t.n - 1 : 1} step={1} shown={`${seconds} s`} says={`${seconds} seconds, COCO drives ${speed.toFixed(2)} metres a second`} onChange={(v) => { setAt(v); clear(); }} testid="tick" />
      <dl className="lesson-figures lesson-tally fit"><dt>COCO drives</dt><dd>{`${speed.toFixed(2)} m/s`}</dd></dl>
      <button type="button" className={passed ? 'cl-btn cl-btn--line' : 'cl-btn'} data-testid="check" aria-disabled={!t || undefined} onClick={() => tell(at + 1)}>This is the first contact</button>
      <div className="lesson-says"><p role="status" data-testid="verdict" data-passed={right ?? undefined}>{right !== null && <b>{right ? 'That is the moment.' : 'Not at that moment.'}</b>}{says}</p></div>
    </div>
  </div>;
}

/** COCO’s real software in Gazebo on 24 December (docs/v9/data/live): how soon STOP was on, in milliseconds, and how far COCO still rolled, in centimetres. */
export const STOPS = { ms: [105, 208], cm: [5, 9] } as const;

export default function Moving({ at }: { at?: string | null }) {
  return <Chapter id={LESSON} at={at} on="Meet a forklift"
    ask={{ title: 'COCO is driving itself. You push the stick the other way. Someone presses STOP. Who gets the wheels?', answer: 2, order: [0, 1, 3, 2], options: [
      { says: 'COCO’s own plan: it was there first', chose: 'You said COCO’s own plan.', why: 'It has the wheels only as long as nobody else wants them. A hand on the stick takes them away from it.' },
      { says: 'Your hand: people come first', chose: 'You said your hand.', why: 'You do come before COCO’s own plan. But STOP comes before everyone, you included.' },
      { says: 'Nobody: STOP beats them all', chose: 'You were right.', why: 'After STOP nothing gets through to the wheels, until someone lets COCO go again on purpose.' },
      { says: 'Whoever spoke last', chose: 'You said whoever spoke last.', why: 'Then COCO’s plan, which speaks many times a second, would take the wheels back at once, even after a STOP.' },
    ] }}
    rest={<>
      <Watch />
      <Parts>
        <Part id="why">
          <p>Several programs would like to turn COCO’s wheels: the one that follows the path, the one that grasps, and you, with the stick. If all of them could, they would fight.</p>
          <p>So only one program is <Shown by="sole-publisher">connected to the wheels</Shown>. It listens to all the others and lets one of them through. Your hand comes <Shown by="teleop-preempts">before COCO’s own plans</Shown>, and STOP comes before everything. Try it:</p>
          <Switch />
          <p>STOP did not always work like that. At first it sent a single “stand still”. The wheels stopped, and less than a second later the next command from COCO’s plan <Shown by="stop-latch">started them again</Shown>. Now STOP stays on until someone lets COCO go.</p>
        </Part>
        <Part id="touch" runs="MODEL">
          <p>Here COCO crosses the Depot while forklifts and people move along their lanes, and nobody looks out for anybody.</p>
          <p><b>Your task: find the moment when COCO is first touched.</b> A second too early or too late is close enough.</p>
          <Find />
        </Part>
        <Part id="ros2">
          <p>In ROS 2, any program can send a command to the wheels. That is handy for trying things out and bad for safety. So COCO has one separate program as a switch, and none of COCO’s other programs sends anything to the wheels. ROS 2 itself does not enforce that.</p>
          <p>We tried its STOP in Gazebo, while COCO was driving. It was on after <Shown file="docs/v9/data/live/live_drive.json">0.1 to 0.2 seconds</Shown>, and COCO rolled another {STOPS.cm[0]} to {STOPS.cm[1]}&nbsp;centimetres.</p>
          <p>We also let a person walk straight at COCO, with each of the three controllers from chapter&nbsp;7. <Shown by="head-on">Nobody swerved.</Shown> Pure pursuit stopped and gave up. The other two “arrived” ten times out of ten, but only because a person in our Gazebo world is <Shown by="actor">like a ghost</Shown>: the laser sees them, and then they walk right through COCO.</p>
        </Part>
        <End />
      </Parts>
    </>}>
    <p>A path is planned for a floor on which nothing moves. But the Depot has forklifts and people, and none of them has read COCO’s plan.</p>
    <p>So while COCO drives, it has to keep watch, slow down, wait or go round. And when that is not enough, there has to be one button that always works.</p>
  </Chapter>;
}
