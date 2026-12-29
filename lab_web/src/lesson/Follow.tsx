// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: chapter 7, "Following a path": aim at a point ahead, or try many moves and take the best; both recorded in Gazebo
 * round one wall; and the oldest controller of all, for when a line is all you need.
 */
import { useState } from 'react';
import { css, DARK, faint, PATH_OVER } from '../design/brush';
import { Key } from '../design/Scale';
import { heat } from '../design/turbo';
import { useSeen } from '../home/useSeen';
import { STANDING } from './arena';
import { Band, Chapter, End, OneMore, Part, Parts, Shown, Told, useChapter } from './Chapter';
import { file, numbers, useLoaded, type Packed } from './data';
import followUrl from './data/follow.json?url';
import { Dial, Pick } from './Dial';
import { useModel } from './model';
import { between, Pair, ReplayBar, turning, useReplay } from './Replay';
import { experimentHref } from './research';
import { Scene, type Pose, type Sight, type View, type XY } from './Scene';
import { Trouble } from './Trouble';
import { setupOf } from './setup';

interface Track { arrived: boolean; seconds: number; rows: number; place: Float32Array; heading: Float32Array }
export interface Aim extends Track { ahead: number; closest: number; aim: Float32Array }
export interface Drive extends Track { by: 'RPP' | 'DWB' | 'MPPI' }
export interface Followed { way: XY[]; step: number; aims: Aim[]; path: XY[]; drives: Drive[] }
type PackedTrack = { place: Packed; heading: Packed };
type Json = Omit<Followed, 'aims' | 'drives'> & { aims: (Omit<Aim, 'place' | 'heading' | 'aim'> & PackedTrack & { aim: Packed })[]; drives: (Omit<Drive, 'place' | 'heading'> & PackedTrack)[] };

export async function readFollowed(j: Json): Promise<Followed> {
  const track = async (t: PackedTrack) => ({ rows: t.place.rows, place: await numbers(t.place), heading: await numbers(t.heading) });
  return { ...j, aims: await Promise.all(j.aims.map(async (a) => ({ ...a, ...await track(a), aim: await numbers(a.aim) }))), drives: await Promise.all(j.drives.map(async (d) => ({ ...d, ...await track(d) }))) };
}
const load = () => file(followUrl, (j) => readFollowed(j as unknown as Json));

const poseAt = (r: Track, t: number): Pose => {
  const i = Math.min(r.rows - 1, Math.floor(t)), n = Math.min(r.rows - 1, i + 1), f = t - Math.floor(t);
  return [between(r.place[2 * i], r.place[2 * n], f), between(r.place[2 * i + 1], r.place[2 * n + 1], f), turning(r.heading[i], r.heading[n], f)];
};
const driven = (r: Track, t: number): XY[] => Array.from({ length: Math.min(r.rows, Math.floor(t) + 1) }, (_, i) => [r.place[2 * i], r.place[2 * i + 1]] as const);

const nearest = (of: readonly number[], to: number) => of.reduce((best, v, i) => (Math.abs(v - to) < Math.abs(of[best] - to) ? i : best), 0);

const CORNERS: View = { x: -3, y: -2.6, w: 10, h: 7.4 };
/** What this page says about the ten runs: COCO arrives up to `works` metres, and stands still from `stuck` on. */
export const AHEAD = { first: 0.45, long: 2, works: 1.15, stuck: 1.3 } as const;

function Watch() {
  const { end, told } = useChapter(), [near, seen] = useSeen<HTMLDivElement>('500px 0px'), [data, again] = useLoaded(load, seen);
  const [ahead] = useState(() => { const s = setupOf('control'); return s?.mode === 'rpp' ? s.lookahead : null; }), [picked, setK] = useState<number | null>(null);
  const k = picked ?? (data && ahead !== null ? nearest(data.aims.map((a) => a.ahead), ahead) : 2), run = data?.aims[k];
  const play = useReplay(run ? run.rows - 1 : 0, 10, { what: k, onEnd: () => undefined }), i = Math.floor(play.t);
  if (run && run.ahead >= AHEAD.stuck && play.ended && !told) queueMicrotask(end);
  const says = !run ? '' : run.ahead < AHEAD.first ? 'COCO follows every bend of the path, and turns late.' : run.ahead <= AHEAD.works ? 'It begins to turn before the corner, and comes closer to the wall.'
    : 'It aims so far round the corner that it heads for the edge of the ramp. It stops in front of it, and stays there.';
  return <Band id="aim" runs="MODEL" lead="The orange line is the path. COCO always steers at the point on it that is this far ahead." foot={<>
    <Told before={`Now let it aim ${AHEAD.long} metres ahead.`}>It turns too early, and cuts the corner.</Told>
    <div>
      <p>This is pure pursuit. It asks one question, ten times a second: which curve takes me from here to that point? Then it drives that curve, until it asks again.</p>
      <p className="lesson-source">These are ten drives of COCO’s model, with this course’s own version of <Shown by="lookahead-measured">pure pursuit</Shown>.</p>
    </div>
  </>}>
    <div className="lesson-live" ref={near} data-model="" data-ready={data ? '' : undefined}>
      <div ref={play.root}>
        {data === null ? <Trouble says="The drives did not load." again={again} shape="1.35" /> : <Scene view={CORNERS} says={`Part of the Proving Ground from above, with a path round two corners. ${says}`} draw={(s) => {
          s.walls(STANDING);
          if (!data || !run) return;
          s.line(data.way, [[3, DARK.path]]); s.ring(data.way[data.way.length - 1]);
          s.line(driven(run, play.t), [[2, faint(DARK.ink, 0.7)]]);
          const at = poseAt(run, play.t), aim: XY = [run.aim[2 * i], run.aim[2 * i + 1]];
          if (!play.ended || !run.arrived) { s.line([[at[0], at[1]], aim], [[1.5, s.colours.ink]], [5, 4]); s.dot(aim, 5, s.colours.ink); }
          s.robot(at);
        }} />}
        <ReplayBar of={play} name="Time" says={(t) => `${(t * (data?.step ?? 0.2)).toFixed(0)} seconds`} />
      </div>
      <div>
        <Dial name="How far ahead COCO aims" value={k} min={0} max={(data?.aims.length ?? 10) - 1} step={1} shown={run ? `${run.ahead} m` : ''} onChange={setK} testid="ahead" />
        <div className="lesson-now"><p role="status">{says}</p></div>
        <dl className="lesson-figures">
          <dt>Reaches the goal</dt><dd>{run && (run.arrived ? `after ${Math.round(run.seconds)} s` : 'never')}</dd>
          <dt>Room to the walls, at least</dt><dd>{run && `${Math.round(100 * run.closest)} cm`}</dd>
        </dl>
      </div>
    </div>
  </Band>;
}

const NEAR: View = { x: 1.18, y: 2.72, w: 1.62, h: 1.11 };
function Moves() {
  const [near, seen] = useSeen<HTMLDivElement>('300px 0px'), [crate, setCrate] = useState<'free' | 'crate'>(() => (setupOf('control')?.crate ? 'crate' : 'free'));
  const { data, fresh, trouble, again } = useModel('moves', seen ? { crate: crate === 'crate' } : null);
  const all = data ? data.free.length + data.touching.length : 0, most = Math.max(...data?.costs ?? [1]), least = Math.min(...data?.costs ?? [0]);
  const byPrice = data ? data.free.map((_, i) => i).sort((a, b) => data.costs[b] - data.costs[a]) : [];
  return <div className="lesson-bench" ref={near} data-model="" data-ready={fresh ? '' : undefined}>
    <figure>
      {trouble ? <Trouble says={trouble} again={again} shape="1.46" /> : <Scene view={NEAR} says={`COCO from above, and ${all} short curves that it could drive next. ${data?.touching.length ?? 0} of them come too close to something.`} draw={(s: Sight) => {
        s.walls([[2.5, 0.5, 0.5, 2], ...(crate === 'crate' ? [[2, 3, 0.5, 0.5] as const] : [])]);
        if (!data) return;
        s.line(data.path, [[3, DARK.path]]);
        s.robot(data.pose);
        for (const m of data.touching) s.line(m, [[1, faint(DARK.quiet, 0.22)]]);
        // the cheapest are drawn last, and are red, as in the chapter's picture
        for (const i of byPrice) s.line(data.free[i], [[1.4, heat((most - data.costs[i]) / Math.max(1e-9, most - least))]]);
        s.line(data.chosen, PATH_OVER);
      }} />}
      <figcaption>One decision of COCO’s model. Grey moves come too close to something: less than about 25&nbsp;cm from COCO’s middle. The white one is the one COCO takes, and orange is its path.</figcaption>
      <Key says="What a free move costs, in points" from={Math.round(most).toLocaleString('en-US')} to={Math.round(least).toLocaleString('en-US')} />
    </figure>
    <div className="lesson-dial">
      <Pick name="What stands on the path?" value={crate} onPick={setCrate} testid="crate" of={[{ id: 'free', name: 'Nothing' }, { id: 'crate', name: 'A crate' }]} />
      <dl className="lesson-figures lesson-tally fit">
        <dt>Moves tried</dt><dd>{data && all}</dd><dt>Too close to something</dt><dd>{data?.touching.length}</dd><dt>Still possible</dt><dd>{data?.free.length}</dd>
      </dl>
      <div className="lesson-says"><p role="status">{!data ? '' : crate === 'crate' ? 'The best of what is left goes past the crate, although the path goes through it.' : 'The best one stays close to the path and gets on with it.'}</p></div>
    </div>
  </div>;
}

const ROOM: View = { x: -8, y: -0.8, w: 13.2, h: 10 };
const NAMES = { RPP: 'Aiming ahead (pure pursuit)', MPPI: 'Averaging many moves (MPPI)', DWB: 'Trying many moves (DWB)' } as const;
/** What the recording shows (docs/data/lab5/results.json): how many of five drives arrived. */
export const ROUND = { RPP: 5, MPPI: 5, DWB: 0, of: 5 } as const;

function Round() {
  const [near, seen] = useSeen<HTMLDivElement>('500px 0px'), [data, again] = useLoaded(load, seen), [left, setLeft] = useState<'RPP' | 'MPPI'>('RPP');
  const play = useReplay(data ? Math.max(...data.drives.map((d) => d.rows)) - 1 : 0, 11);
  const side = (by: keyof typeof NAMES) => {
    const runs = data?.drives.filter((d) => d.by === by) ?? [], won = runs.filter((d) => d.arrived).length;
    return { name: NAMES[by], number: data ? `${won} of ${runs.length}` : '', unit: 'drives arrived', scene: <Scene view={ROOM} says={`The end of a wall on the Proving Ground, from above, and five drives round it. ${won} of them reach the goal behind the wall.`} draw={(s) => {
      s.walls(STANDING);
      if (!data) return;
      s.line(data.path, [[3, faint(DARK.path, 0.55)]]); s.ring(data.path[data.path.length - 1]);
      for (const d of runs) s.line(driven(d, play.t), [[1.5, faint(DARK.ink, 0.5)]]);
      if (runs[0]) s.robot(poseAt(runs[0], Math.min(play.t, runs[0].rows - 1)), { least: 18 });
    }} /> };
  };
  return <Band id="watch" runs="STACK" lead="Out of a corridor, round the end of a wall, and back into the room behind it. Five drives each, one after another." foot={<>
    <div className="lesson-told"><p className="lesson-same">DWB got stuck at the end of the wall, every time.</p><p>DWB is Nav2’s version of trying many moves. In all five drives it got as far as the end of the wall, stood still, and gave up. <b>We don’t know why.</b></p></div>
    <div>
      <p>A third method, MPPI, makes up 2,000 random moves and drives their average, in which the good ones count for more. It, too, arrived five times out of five.</p>
      <p><button type="button" className="cl-btn cl-btn--line" onClick={() => setLeft(left === 'RPP' ? 'MPPI' : 'RPP')}>{left === 'RPP' ? 'Show MPPI on the left' : 'Show aiming ahead again'}</button></p>
      <p className="lesson-source"><Shown by="hairpin">Recorded</Shown> in the Gazebo simulator with COCO’s real software, a fresh simulator for each drive.</p>
    </div>
  </>}>
    <div className="race" ref={near} data-model="" data-ready={data ? '' : undefined}><div ref={play.root}>
      {data === null ? <Trouble says="The recording did not load." again={again} shape="2.6" /> : <Pair sides={[side(left), side('DWB')]} />}
      <ReplayBar of={play} name="Time" says={(t) => `${(t * 0.2).toFixed(0)} seconds`} />
    </div></div>
  </Band>;
}

/** The exercise's limits, in seconds and centimetres, which some settings of the sliders meet (test/v9_chapters.test.ts). */
export const LINE = { seconds: 2, over: 2 } as const;
/** What to change next: one thing, and one that can still be changed. Whoever does as it says gets to the line, from every setting (test/v9_chapters.test.ts). `end`: where the weight is after six seconds, in metres; the line is at 1. */
export function advice({ kp, ki, kd }: { kp: number; ki: number; kd: number }, { over, settled, end }: { over: number; settled: number | null; end: number }): string {
  if (settled !== null && settled <= LINE.seconds && over <= LINE.over) return 'It stops on the line, and quickly.';
  if (over > LINE.over) return ki > 0 ? 'It shoots past the line: what it has added up is still pushing. Add up less.' : kd < 5 ? 'It shoots past the line and swings back. Brake more.' : 'It still shoots past the line. Push less.';
  if (settled === null && end > 1 && ki > 0) return 'After six seconds it is past the line: what it has added up is still pushing. Add up less.';
  const slow = settled === null ? 'It never quite gets there in six seconds.' : 'It is still too slow.';
  return kp < 8 ? `${slow} Push harder.` : `${slow} Brake less.`;
}
function Line() {
  const [near, seen] = useSeen<HTMLDivElement>('300px 0px'), [set, setSet] = useState(() => { const s = setupOf('control'); return s?.mode === 'pid' ? { kp: s.kp, ki: s.ki, kd: s.kd } : { kp: 3, ki: 0, kd: 0 }; });
  const { data, fresh, trouble, again } = useModel('push', seen ? set : null);
  const over = data ? Math.round(100 * data.over) : 0, done = data && data.settled !== null && data.settled <= LINE.seconds && over <= LINE.over;
  const X = 0.42;   // the picture's width for a second
  return <div className="lesson-bench" ref={near} data-model="" data-ready={fresh ? '' : undefined}>
    <figure>
      {trouble ? <Trouble says={trouble} again={again} shape="1.55" /> : <Scene view={{ x: -0.12, y: -0.14, w: 2.72, h: 1.86 }} says={`Where the weight is over six seconds, and the line it should stop on. It goes ${over} centimetres too far.`} draw={(s) => {
        for (let t = 1; t <= 6; t++) { s.line([[t * X, 0], [t * X, 1.62]], [[1, css(DARK.near)]]); s.word(t === 6 ? '6 s' : String(t), [t * X, 0], 'center', { colour: s.colours.quiet, by: [0, 13] }); }
        s.line([[0, 0], [6 * X, 0]], [[1, s.colours.quiet]]);
        s.line([[0, 1], [6 * X, 1]], [[2, DARK.path]]); s.word('the line', [6 * X, 1], 'right', { colour: DARK.ink, by: [0, 14] });
        if (data) s.line(data.line.map(([t, x]) => [t * X, x] as const), [[3, s.colours.ink]]);
      }} />}
      <figcaption>The weight, second by second, in a small model of its own. It slides, with a little drag, and starts one metre from the line.</figcaption>
    </figure>
    <div className="lesson-dial">
      <Dial name="Push towards the line (P)" value={set.kp} min={0.2} max={8} step={0.1} shown={set.kp.toFixed(1)} onChange={(kp) => setSet({ ...set, kp })} testid="kp" />
      <Dial name="Brake (D)" value={set.kd} min={0} max={5} step={0.1} shown={set.kd.toFixed(1)} onChange={(kd) => setSet({ ...set, kd })} testid="kd" />
      <Dial name="Add up what is missing (I)" value={set.ki} min={0} max={2} step={0.1} shown={set.ki.toFixed(1)} onChange={(ki) => setSet({ ...set, ki })} testid="ki" />
      <dl className="lesson-figures lesson-tally fit">
        <dt>Too far</dt><dd>{data && `${over} cm`}</dd><dt>Comes to rest</dt><dd>{data && (data.settled === null ? 'not in 6 s' : `after ${data.settled.toFixed(1)} s`)}</dd>
      </dl>
      <div className="lesson-says"><p role="status" data-testid="line-says">{done && <b>Done.</b>}{data ? advice(set, { over, settled: data.settled, end: data.line[data.line.length - 1][1] }) : ''}</p></div>
    </div>
  </div>;
}

export default function Follow({ at }: { at?: string | null }) {
  return <Chapter id="what-controllers-optimise" at={at} on="Set how far ahead it aims"
    ask={{ title: `COCO steers for a point on its path, 45\u00a0cm ahead. You change that to ${AHEAD.long} metres. What happens at a sharp corner?`, answer: 1, counts: true, order: [1, 0, 2, 3], options: [
      { says: 'It takes the corner more precisely', chose: 'You said that it takes the corner more exactly.', why: 'It looks further, but it sees less of the corner: the point is already behind it. So COCO heads across the inside.' },
      { says: 'It turns early and cuts the corner', chose: 'You were right.', why: 'The point is already round the corner when COCO is not, and the straight way to it leads across the inside of the bend.' },
      { says: 'Nothing changes', chose: 'You said that nothing changes.', why: 'On a straight line that is true. At a corner the point is already round it, and COCO heads straight for it.' },
      { says: 'It stops before the corner', chose: 'You said that it stops.', why: 'In the end it does. But only because it has first cut the corner, and then has a wall in front of it.' },
    ] }}
    rest={<>
      <Watch />
      <Parts>
        <Part id="dwa">
          <p>Another way is not to aim at all. Many times a second, COCO tries hundreds of moves in its head: a little faster, a little slower, more to the left, more to the right. It discards those that would touch something, or nearly. The others get points for staying near the path, for keeping clear of obstacles and for making progress, and COCO drives the best one.</p>
          <p>This is called the dynamic window approach, DWA. Unlike pure pursuit, it can leave the path to go round something that wasn’t there before.</p>
          <Moves />
          <OneMore ask={{ title: 'Which methods compare many moves before they choose one?', answer: 1, order: [2, 0, 3, 1], options: [
            { says: 'Only pure pursuit', chose: 'No, not that one.', why: 'Pure pursuit knows only one move: the curve to its point. There is nothing to compare.' },
            { says: 'DWA and MPPI', chose: 'Right.', why: 'DWA tries a tidy fan of moves and takes the best. MPPI, which comes next, makes up thousands at random and averages them.' },
            { says: 'Only MPPI', chose: 'Not only MPPI.', why: 'It does. But so does DWA, with the fan of moves above.' },
            { says: 'All three', chose: 'Not all three.', why: 'Pure pursuit knows only one move: the curve to its point.' },
          ] }} />
        </Part>
      </Parts>
      <Round />
      <Parts>
        <Part id="pid">
          <p>Not everything a robot does is a path. An arm has to stop at an angle, and a wheel has to hold a speed. For that there is a controller that is about a hundred years old and still very common: PID.</p>
          <p>It adds up three forces. P, for proportional, pushes harder the farther there is to go. D, for derivative, brakes harder the faster it moves. I, for integral, slowly adds force for as long as something is still missing.</p>
          <p><b>Your task: bring a weight of one kilogram to rest on the line within {LINE.seconds} seconds, without going more than {LINE.over}&nbsp;centimetres too far.</b></p>
          <Line />
        </Part>
        <Part id="ros2">
          <p>In ROS 2, Nav2 has all three as plug-ins: Regulated Pure Pursuit, DWB and MPPI. Its pure pursuit aims <Shown by="rpp-lookahead">60&nbsp;centimetres</Shown> ahead unless you change it, and slows down in tight bends and near obstacles.</p>
          <p>Ours in the browser are <Shown by="controllers">smaller copies</Shown>: fewer moves, a shorter look into the future. We gave both the same 54 drives, in the browser and in Gazebo. With pure pursuit COCO <Shown by="r3-control-gap">arrived</Shown> 21 times in the browser and 54 times in Gazebo. With DWA it arrived 33 times in the browser, and with Nav2’s DWB 52 times in Gazebo. With MPPI it was 38 and 50. In Gazebo each was driven three times, and it counts when COCO arrived at least twice. For planning a path, our model is a good stand-in. For steering, trust Gazebo.</p>
          <p>One difference you can switch on yourself: on a real robot no command arrives instantly. <a href={experimentHref('late')} data-testid="in-research">Let two controllers drive with every command half a second late</a>, in Research.</p>
        </Part>
        <End />
      </Parts>
    </>}>
    <p>The planner draws a line on the map. It says nothing about how fast to go, when to turn, or what to do when COCO is ten centimetres off the line.</p>
    <p>That is the job of the controller. It looks at the line, at the latest scan and at where COCO is, and gives the wheels two new speeds, many times a second.</p>
  </Chapter>;
}
