// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: chapter 13, "Finding out what went wrong": a drive whose log speaks up long after the trouble began, with its
 * recording as strips to drag through (the course's m9-failure-stuck); run 15; and four recordings from Gazebo in which
 * the reader finds the moment COCO lost its place, by looking at the laser's dots.
 */
import { useEffect, useState } from 'react';
import { DARK, faint } from '../design/brush';
import { Key } from '../design/Scale';
import { byDistance, FAR, heat, NEAR as NEAREST } from '../design/turbo';
import { useSeen } from '../home/useSeen';
import { STANDING } from './arena';
import { Band, Chapter, End, Part, Parts, Shown, Told, useChapter } from './Chapter';
import { file, numbers, useLoaded, type Packed } from './data';
import casesUrl from './data/cases.json?url';
import stuckUrl from './data/stuck.json?url';
import { Dial, Pick } from './Dial';
import { Scene, type Box, type Pose, type Sight, type View, type XY } from './Scene';
import { levelAsked, Sent } from './Sent';
import { Trouble } from './Trouble';
import { useMoment } from './useMoment';

const BASE = import.meta.env.BASE_URL, LESSON = 'read-a-recording';
/** The course's exercise, and how many tenths of a second an answer may be from the moment. */
export const EXERCISE = 'm9-failure-stuck', WITHIN = 15;

/** A row for each tick: x, y, heading, speed, and the end of the piece of path in the controller's window. */
export interface Stuck { boxes: Box[]; way: XY[]; corner: number; stuck: number; tried: { all: number; free: number; nearer: number }; rows: Float32Array; n: number; gone: number[] }
export const readStuck = async (j: Omit<Stuck, 'rows' | 'n' | 'gone'> & { rows: Packed }): Promise<Stuck> => {
  const rows = await numbers(j.rows), n = j.rows.rows, gone = [0];
  for (let i = 1; i < n; i++) gone.push(gone[i - 1] + Math.hypot(rows[6 * i] - rows[6 * i - 6], rows[6 * i + 1] - rows[6 * i - 5]));
  return { ...j, rows, n, gone };
};
const loadStuck = () => file(stuckUrl, (j) => readStuck(j as unknown as Parameters<typeof readStuck>[0]));

/** In every recording here: rows of where COCO was and where it believed it was, x, y and heading each, and what its laser saw. */
export interface Lost { id: string; casefile: string; moment: number; off: number; at: Float32Array; poses: Float32Array; scans: Float32Array; n: number; beams: number }
export interface Cases { lidar: { from: number; step: number; mount: XY }; cases: Lost[] }
type CasesJson = Omit<Cases, 'cases'> & { cases: (Pick<Lost, 'id' | 'casefile' | 'moment' | 'off'> & Record<'at' | 'poses' | 'scans', Packed>)[] };
export const readCases = async (j: CasesJson): Promise<Cases> => ({ ...j, cases: await Promise.all(j.cases.map(async (c) => ({ ...c, at: await numbers(c.at), poses: await numbers(c.poses), scans: await numbers(c.scans), n: c.at.rows, beams: c.scans.columns }))) });
const loadCases = () => file(casesUrl, (j) => readCases(j as unknown as CasesJson));

/** What this page says about the drive: seconds, and what the controller tried once it stood still. */
export const DRIVE = { corner: 9.3, stuck: 11.4, message: 23.2, tried: 100, farther: 92, square: 3 } as const;
/** Run 15 (docs/RESULTS.md) and its re-enactment (cases.json, told-wrong). */
export const RUN15 = { fetched: 19, of: 20, off: 3.4, again: 9 } as const;
/** How far from the moment an answer may be, in ticks: the old puzzle's one second. */
export const NEAR = 10;

const VIEW: View = { x: 6.9, y: 10.7, w: 8.2, h: 4.05 };
/** A path as points 5 cm apart. */
export function dense(way: readonly XY[]): XY[] {
  const out: XY[] = [way[0]];
  for (let i = 1; i < way.length; i++) { const [a, b] = [way[i - 1], way[i]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.05)); for (let k = 1; k <= n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); }
  return out;
}
const nearest = (way: readonly XY[], [x, y]: XY) => way.reduce((best, p, i) => (Math.hypot(p[0] - x, p[1] - y) < Math.hypot(way[best][0] - x, way[best][1] - y) ? i : best), 0);

/** One value of the recording against time: the whole drive thin, what has been dragged through thick, and a line where the reader is. */
function Strip({ name, shown, values, max, top, at, marks }: { name: string; shown: string; values: ArrayLike<number>; max: number; top: string; at: number; marks: readonly number[] }) {
  const last = Math.max(1, values.length - 1), line = (to: number) => Array.from({ length: to + 1 }, (_, i) => `${((100 * i) / last).toFixed(2)},${(38 - (34 * values[i]) / max).toFixed(2)}`).join(' ');
  return <div className="strip"><p>{name} <b>{shown}</b><span>The upper line is {top}</span></p>
    <svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
      <line x1="0" x2="100" y1="38" y2="38" /><line x1="0" x2="100" y1="4" y2="4" />
      {marks.map((m) => <line key={m} data-mark="" x1={(100 * m) / last} x2={(100 * m) / last} y1="0" y2="40" />)}
      {values.length > 1 && <><polyline points={line(last)} /><polyline data-done="" points={line(at)} /><line data-now="" x1={(100 * at) / last} x2={(100 * at) / last} y1="0" y2="40" /></>}
    </svg>
  </div>;
}

function Watch() {
  const { end } = useChapter(), [near, seen] = useSeen<HTMLDivElement>('500px 0px'), [data, again] = useLoaded(loadStuck, seen), [at, setAt] = useState(0);
  const { right, tell, clear, passed } = useMoment(LESSON, data?.stuck, WITHIN);
  useEffect(() => { if (passed) end(); }, [passed]);   // eslint-disable-line react-hooks/exhaustive-deps
  const row = (i: number) => data!.rows.subarray(6 * i, 6 * i + 6), now = data ? row(at) : [0, 0, 0, 0, 0, 0], way = data ? dense(data.way) : [];
  const seconds = (at + 1) / 10, to = data ? data.gone[data.n - 1] - data.gone[at] : 0, before = data ? data.gone[at] - data.gone[Math.max(0, at - 10)] : 0;
  const says = () => {
    if (right !== null) return right ? 'From here on COCO only creeps, and four seconds later it stands still.' : to > 0.25 ? `After this moment COCO still drove ${to < 1 ? `${Math.round(to * 100)} centimetres` : `${to.toFixed(1)} metres`}.` : `In the second before it, COCO moved ${Math.round(before * 100)} centimetres. It had been stuck for a while.`;
    return 'Drag the line. After which moment does COCO never get farther than 25 centimetres?';
  };
  const go = (tick: number) => () => { setAt(tick - 1); clear(); };
  return <Band id="watch" runs="MODEL" lead="COCO’s model was driving through the Depot. It gave up after 23 seconds. When did it really get stuck?" foot={<>
    <Told before="The log says how it ended. The recording shows how it got there.">The message came 12 seconds late.</Told>
    {passed ? <div>
      <p>COCO’s controller sees only a square of three by three metres, and wants to get nearer to where the path leaves it. After 9 seconds, that point jumps round the corner. The path to it first leads farther away. Of the {DRIVE.tried} moves that were free, {DRIVE.farther} would have done that too. So COCO found nothing better than to stand still.</p>
      <ol className="moments">
        <li><button type="button" onClick={go(data?.corner ?? 93)}><b>{DRIVE.corner} s</b> <span>Its path goes round the corner</span></button></li>
        <li><button type="button" onClick={go(data?.stuck ?? 114)}><b>{DRIVE.stuck} s</b> <span>It is stuck</span></button></li>
        <li><button type="button" onClick={go(data?.n ?? 232)}><b>{DRIVE.message} s</b> <span>The log says so</span></button></li>
      </ol>
    </div> : <p>A recording keeps more than where COCO was. It also keeps what its programs were looking at: here a square of three by three metres, and the piece of path inside it.</p>}
  </>}>
    <div className="recorder" ref={near} data-model="" data-ready={data ? '' : undefined}>
      <div>{data === null ? <Trouble says="The recording did not load." again={again} shape="1.7" /> : <Scene view={VIEW} says={`The fences of the Depot’s workshop from above, with COCO on its path after ${seconds.toFixed(1)} seconds.`} draw={(s) => {
        s.walls(data?.boxes ?? []);
        if (!data) return;
        const half = DRIVE.square / 2, me: XY = [now[0], now[1]];
        s.line(way, [[1.5, faint(DARK.path, 0.65)]]);
        s.line(way.slice(nearest(way, me), nearest(way, [now[4], now[5]]) + 1), [[5, s.colours.path]]);
        s.box([me[0] - half, me[1] - half, 2 * half, 2 * half], null, faint(DARK.ink, 0.55));
        s.dot([now[4], now[5]], 7, s.colours.path);
        // where COCO has been, in the colour of when, as in the chapter's picture
        for (let i = 0; i < at; i += 2) { const a = row(i), b = row(Math.min(at, i + 2)); s.line([[a[0], a[1]], [b[0], b[1]]], [[4, heat(i / data.n)]]); }
        s.robot([now[0], now[1], now[2]]);
      }} />}<Key says="When COCO was there" from="0 s" to={`${DRIVE.message} s`} /></div>
      <div className="recorder-strips">
        <Strip name="Speed" shown={`${now[3].toFixed(2)} m/s`} values={data ? Array.from({ length: data.n }, (_, i) => row(i)[3]) : []} max={0.3} top="0.30 m/s" at={at} marks={passed && data ? [data.corner - 1, data.stuck - 1] : []} />
        <Strip name="Driven so far" shown={`${(data?.gone[at] ?? 0).toFixed(2)} m`} values={data?.gone ?? []} max={data?.gone[data.n - 1] ?? 1} top={`${(data?.gone[data.n - 1] ?? 0).toFixed(2)} m`} at={at} marks={passed && data ? [data.corner - 1, data.stuck - 1] : []} />
        <div className="strip"><p>Time <b>{seconds.toFixed(1)} s</b></p></div>
        <input type="range" min={0} max={data ? data.n - 1 : 1} step={1} value={at} disabled={!data} aria-label="Time" aria-valuetext={`${seconds.toFixed(1)} seconds, COCO drives ${now[3].toFixed(2)} metres a second and has come ${(data?.gone[at] ?? 0).toFixed(2)} metres`} data-testid="tick-slider"
          style={{ '--done': `${data ? (100 * at) / (data.n - 1) : 0}%` } as React.CSSProperties} onChange={(e) => { setAt(Number(e.target.value)); clear(); }} />
      </div>
      <div className="recorder-side">
        <p>The last line of its log:</p>
        <p><code>Failed to make progress</code></p>
        <button type="button" className={passed ? 'cl-btn cl-btn--line' : 'cl-btn'} data-testid="check" aria-disabled={!data || undefined} onClick={() => tell(at + 1)}>COCO got stuck here</button>
        <div className="lesson-now"><p role="status" data-testid="verdict" data-passed={right ?? undefined}>{right !== null && <><b>{right ? 'That is the moment.' : 'Not at that moment.'}</b> </>}{says()}</p></div>
      </div>
    </div>
  </Band>;
}

/** The place where the re-enactment gave up: the path starts at COCO, but its controller looks three metres farther up. */
function Again() {
  const [near, seen] = useSeen<HTMLElement>('400px 0px'), [data] = useLoaded(loadCases, seen), half = DRIVE.square / 2, told = data?.cases.find((c) => c.id === 'told-wrong');
  const p = told?.poses.subarray(6 * (told.n - 1));
  return <figure className="lesson-side" ref={near}>
    <Scene view={{ x: -4.6, y: -7.2, w: 9.2, h: 12.6 }} says="COCO at the start of a path that leads straight down. 3.4 metres above it an outline of COCO, in a square that holds no path." draw={(s) => {
      s.walls(STANDING);
      if (!p) return;
      s.line([[0, 0], [0, -7.5]], [[4, s.colours.path]]);
      s.box([p[3] - half, p[4] - half, 2 * half, 2 * half], null, s.colours.ink);
      s.robot([p[0], p[1], p[2]], { least: 30 }); s.robot([p[3], p[4], p[5]], { least: 30, believed: true });
      s.word('what its controller sees', [0.85, p[4] - half], 'right', { by: [0, 14] }); s.word('here COCO was', [p[0] + 0.7, p[1]], 'left');
    }} />
    <figcaption>Our re-enactment in Gazebo. COCO stands at the start of its path, but thinks it is where the outline is. In the square around that there is no path to follow.</figcaption>
  </figure>;
}

type Reason = 'carried' | 'told';
const ORDER = ['kidnapped', 'told-wrong', 'kidnapped-far', 'kidnapped-again'] as const;
export const reasonOf = (id: string): Reason => (id === 'told-wrong' ? 'told' : 'carried');
/** How far off a wrong mark is, in words. The frames lie about a second apart, so under 2 seconds is the frame next to the moment. */
export const missed = (off: number): string => {
  const n = Math.round(Math.abs(off));
  return Math.abs(off) < 2 ? 'Nearly.' : `${n} ${n === 1 ? 'second' : 'seconds'} too ${off < 0 ? 'early' : 'late'}.`;
};
/** The laser's dots, drawn from where COCO believes it is: from its own place they would lie on the walls. */
export function dotsOf(c: Lost, k: number, { from, step, mount }: Cases['lidar']): (readonly [x: number, y: number, metres: number])[] {
  const [x, y, a] = c.poses.subarray(6 * k + 3, 6 * k + 6), cos = Math.cos(a), sin = Math.sin(a), out: (readonly [number, number, number])[] = [];
  for (let i = 0; i < c.beams; i++) {
    const r = c.scans[k * c.beams + i];
    if (Number.isNaN(r)) continue;
    const u = mount[0] + r * Math.cos(from + i * step), v = mount[1] + r * Math.sin(from + i * step);
    out.push([x + u * cos - v * sin, y + u * sin + v * cos, r]);
  }
  return out;
}
const FLOOR: View = { x: -6.4, y: -9.4, w: 24.8, h: 18.8 };

function drawCase(s: Sight, data: Cases, c: Lost, k: number, solved: boolean) {
  const p = c.poses.subarray(6 * k, 6 * k + 6), pose = (i: number): Pose => [p[i], p[i + 1], p[i + 2]];
  s.walls(STANDING);
  for (const [x, y, r] of dotsOf(c, k, data.lidar)) s.dot([x, y], 2.8, byDistance(r));
  if (solved) s.robot(pose(0), { least: 24 });
  s.robot(pose(3), { least: 24, believed: true });
}

function Detective() {
  const [near, seen] = useSeen<HTMLDivElement>('400px 0px'), [data, again] = useLoaded(loadCases, seen);
  const [id, setId] = useState<string>(() => { const q = new URLSearchParams(window.location.search).get('recording') ?? levelAsked('case-file-detective'); return ORDER.find((o) => o === q) ?? ORDER[0]; });
  const [k, setK] = useState(0), [marked, setMarked] = useState<number | null>(null), [said, setSaid] = useState<Reason | null>(null);
  const c = data?.cases.find((x) => x.id === id), right = marked !== null && c !== undefined && Math.abs(marked - c.moment) <= NEAR, solved = right && said === reasonOf(id), seconds = c ? (c.at[k] - c.at[0]) / 10 : 0;
  const choose = (next: string) => { setId(next); setK(0); setMarked(null); setSaid(null); };
  const off = c && marked !== null ? (marked - c.moment) / 10 : 0;
  const verdict = !c || marked === null ? <p>The dots are what the laser sees, drawn from where COCO believes it is. As long as COCO is right, they lie on the walls.</p>
    : !right ? <p><b>{missed(off)}</b> Look for the moment when the dots leave the walls.</p>
    : solved ? (said === 'told' ? <p><b>Right.</b> The blue COCO jumped, and COCO itself stood still. Somebody had told it a wrong place, {c.off} metres away. In RViz, one careless click does that.</p>
      : <p><b>Right.</b> The blue COCO stayed, but the laser suddenly saw other walls. COCO, now in white, had been put down {c.off} metres away.</p>)
    : <p><b>{said ? 'Look again.' : 'That is the moment.'}</b> {said ? 'Does the blue COCO jump, or do only the dots change?' : 'And what happened to COCO?'}</p>;
  return <div className="lesson-bench" ref={near} data-model="" data-ready={c ? '' : undefined}>
    <figure>
      {data === null ? <Trouble says="The recordings did not load." again={again} shape="1.32" /> : <Scene view={FLOOR} says={`The map of a hall with four walled ramps, and the laser’s dots around COCO after ${seconds.toFixed(0)} seconds.`} draw={(s) => { if (data && c) drawCase(s, data, c, k, solved); }} />}
      <figcaption>Recorded in Gazebo, with COCO’s real software. The four large blocks are ramps.</figcaption>
      <Key says="What the laser measured" from={`${FAR} m and more`} to={`${NEAREST} m`} />
    </figure>
    <div className="lesson-dial">
      <Pick name="Recording" value={id} onPick={choose} testid="recording" of={ORDER.map((o, i) => ({ id: o as string, name: `${i + 1}` }))} />
      <div className="recording-time"><Dial name="Time" value={k} min={0} max={c ? c.n - 1 : 1} step={1} shown={`${seconds.toFixed(0)} s`} onChange={(v) => { setK(v); if (!right) setMarked(null); }} testid="recording-time" /></div>
      <div className="lesson-says" role="status" data-testid="recording-says" data-solved={solved || undefined}>{verdict}</div>
      {right && !solved ? <div className="lesson-try"><button type="button" className="cl-btn cl-btn--line" data-testid="reason-carried" onClick={() => setSaid('carried')}>Someone carried it away</button><button type="button" className="cl-btn cl-btn--line" data-testid="reason-told" onClick={() => setSaid('told')}>Someone told it a wrong place</button></div>
        : <button type="button" className="cl-btn cl-btn--line" data-testid="mark" aria-disabled={!c ? true : undefined} onClick={() => { if (!c) return; if (solved) choose(ORDER[(ORDER.indexOf(id as typeof ORDER[number]) + 1) % ORDER.length]); else setMarked(c.at[k]); }}>{solved ? 'Next recording' : 'It went wrong here'}</button>}
      <Sent puzzle="case-file-detective" />
    </div>
  </div>;
}

export default function ReadARecording({ at }: { at?: string | null }) {
  return <Chapter id={LESSON} at={at} on="Look into a recording"
    ask={{ title: 'A drive ends with “Failed to make progress”. Where in its recording do you look first?', answer: 1, order: [3, 0, 1, 2], options: [
      { says: 'At the very end, where the error is', chose: 'You said at the very end.', why: 'By then COCO had been waiting for a long time. The end is when it gave up, not when it got into trouble.' },
      { says: 'Where it stopped getting anywhere, some time before the end', chose: 'You were right.', why: 'The message only comes when COCO has waited long enough. What caused it is earlier.' },
      { says: 'At the very beginning', chose: 'You said at the very beginning.', why: 'At the start everything is still fine. It only shows where COCO set off.' },
      { says: 'Anywhere, it all looks the same', chose: 'You said that it all looks the same.', why: 'It doesn’t. The speed and the distance change exactly where the trouble begins.' },
    ] }}
    rest={<>
      <Watch />
      <Parts>
        <Part id="why">
          <p>We once let COCO fetch something {RUN15.of} times in Gazebo. <Shown by="run15-original">It worked {RUN15.fetched} times.</Shown> In run 15 it found its rod, picked it up, and then couldn’t find its way home.</p>
          <Again />
          <p>The log blamed the controller: <code>No valid trajectories out of 819!</code> But the controller was fine. COCO was {RUN15.off} metres away from where it believed it was. It had come through a corridor that we had left out of its map, with nothing to go by but its wheels.</p>
          <p>Nobody had recorded run 15. So we told COCO the same wrong place on purpose and recorded that. <Shown by="reproduction">{RUN15.again} times out of {RUN15.again}</Shown> it gave up at once, whichever of the three controllers it had.</p>
          <p>So that is one way it can happen. Whether run 15 went exactly like that, <Shown by="unresolved-exact">we don’t know</Shown>, and we never will. There is no better reason to record every drive.</p>
        </Part>
        <Part id="cases" runs="STACK">
          <p>On a real robot nobody tells you where it truly is. But there is a trick: take what the laser sees, and draw it on the map from the place where the robot believes it is.</p>
          <p><b>In each of these four recordings COCO loses its place. Find the moment, and say what happened.</b></p>
          <Detective />
        </Part>
        <Part id="ros2">
          <p>In ROS 2 a recording is called a bag. <code>ros2 bag record</code> writes down what the programs say to each other, and <code>ros2 bag play</code> says it all again, as if the robot were there. The files are <Shown by="rosbag2-mcap">MCAP files</Shown>, like ours.</p>
          <p>You look at them with RViz: the map, the laser’s dots, and the place where the robot thinks it is. Just like above. If something is odd, look at the dots first.</p>
          <p><a href={`${BASE}?view=research`}>Our recordings from Gazebo</a> are on this site, the failed ones too.</p>
        </Part>
        <End />
      </Parts>
    </>}>
    <p>Robots fail. That is normal, and nothing to be ashamed of. What counts is that you find out why, and for that you need a recording.</p>
    <p>The trouble is that an error message only tells you when the robot gave up.</p>
  </Chapter>;
}
