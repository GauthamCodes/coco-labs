// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: chapter 4, "Where am I?": hundreds of guesses, and a laser that decides between them. COCO is carried away in the
 * middle of a drive, with and without random guesses; the reader sees how one guess is judged, and then does the judging.
 */
import { useState } from 'react';
import { css } from '../design/brush';
import { Key } from '../design/Scale';
import { heat } from '../design/turbo';
import { useSeen } from '../home/useSeen';
import { Band, Chapter, End, OneMore, Part, Parts, Shown, Told, useChapter } from './Chapter';
import { file, numbers, useLoaded, type Packed } from './data';
import whereUrl from './data/where.json?url';
import { Dial } from './Dial';
import { Pair, ReplayBar, useReplay } from './Replay';
import { Scene, type Box, type Pose, type Sight, type View, type XY } from './Scene';
import { Trouble } from './Trouble';

interface Line { place: Float32Array; heading: Float32Array }
export interface Filter extends Line { off: Float32Array; /** x and y of every guess, and how well it fits, the best being 1: a row for each guess, a column for each scan */ guesses?: { x: Float32Array; y: Float32Array; fits: Float32Array; n: number }; spread?: Float32Array }
export interface Away { scans: number; boxes: Box[]; time: Float32Array; carried: number; truth: Line; runs: Record<'own' | 'random' | 'kalman', Filter>; twins: { boxes: Box[]; dots: XY[]; pose: Pose; ended: number; seconds: number } }
type PackedLine = { place: Packed; heading: Packed };
type Json = Pick<Away, 'boxes' | 'carried' | 'twins'> & { time: Packed; truth: PackedLine; runs: Record<string, PackedLine & { off: Packed; guesses?: { x: Packed; y: Packed; fits: Packed }; spread?: Packed }> };

export async function readAway(j: Json): Promise<Away> {
  const line = async (l: PackedLine): Promise<Line> => ({ place: await numbers(l.place), heading: await numbers(l.heading) });
  const run = async (r: Json['runs'][string]): Promise<Filter> => ({ ...await line(r), off: await numbers(r.off),
    ...(r.guesses ? { guesses: { x: await numbers(r.guesses.x), y: await numbers(r.guesses.y), fits: await numbers(r.guesses.fits), n: r.guesses.x.rows } } : {}), ...(r.spread ? { spread: await numbers(r.spread) } : {}) });
  const [own, random, kalman] = await Promise.all([run(j.runs.own), run(j.runs.random), run(j.runs.kalman)]);
  return { scans: j.time.rows, boxes: j.boxes, time: await numbers(j.time), carried: j.carried, truth: await line(j.truth), runs: { own, random, kalman }, twins: j.twins };
}
/** What this page says about the recording. */
/** How well the worst guess fits, the best being 1 (test/v9_mapped.test.ts): where the scale of colours begins. */
export const FITS = 0.2;
export const AWAY = { at: 40, metres: 9.2, again: 27, own: 9.1, random: 0.1, guesses: 300 } as const;

const ROOM: View = { x: 0, y: 0, w: 12, h: 8 };
const pose = (l: Line, i: number): Pose => [l.place[2 * i], l.place[2 * i + 1], l.heading[i]];
const load = () => file(whereUrl, (j) => readAway(j as unknown as Json));

function filter(s: Sight, away: Away | null | undefined, by: Filter | undefined, i: number) {
  if (!away || !by) return;
  s.walls(away.boxes);
  if (by.guesses) {   // the better one fits the later it is drawn, so that the best are never hidden
    const { x, y, fits, n } = by.guesses, r = Math.max(1.9, 0.04 * s.metre), at = (g: number) => g * away.scans + i;
    for (const g of Array.from({ length: n }, (_, k) => k).sort((a, b) => fits[at(a)] - fits[at(b)])) s.dot([x[at(g)], y[at(g)]], r, heat((fits[at(g)] - FITS) / (1 - FITS)));
  }
  if (by.spread) {   // where the one guess could be: two standard deviations
    const [xx, xy, yy] = by.spread.subarray(3 * i), t = 0.5 * Math.atan2(2 * xy, xx - yy), m = (xx + yy) / 2, d = Math.hypot((xx - yy) / 2, xy), a = 2 * Math.sqrt(m + d), b = 2 * Math.sqrt(Math.max(0, m - d)), [cx, cy] = pose(by, i);
    s.line(Array.from({ length: 49 }, (_, k) => { const w = (k / 48) * 2 * Math.PI, u = a * Math.cos(w), v = b * Math.sin(w); return [cx + u * Math.cos(t) - v * Math.sin(t), cy + u * Math.sin(t) + v * Math.cos(t)] as const; }), [[2, s.colours.known]]);
  }
  s.robot(pose(away.truth, i), { least: 17 });
  s.robot(pose(by, i), { least: 17, believed: true });
}

function Watch() {
  const { end } = useChapter(), [near, seen] = useSeen<HTMLDivElement>('500px 0px'), [kalman, setKalman] = useState(false);
  const [away, again] = useLoaded(load, seen);
  const play = useReplay(away ? away.scans - 1 : 0, 16, { onEnd: end }), i = Math.floor(play.t), left = away?.runs[kalman ? 'kalman' : 'own'];
  const off = (f: Filter | undefined) => `${(f ? f.off[i] : 0).toFixed(1)} m`, carried = away && i >= away.carried;
  return <Band id="watch" runs="MODEL" lead={`The white COCO is where it is, the blue outline where it thinks it is. After ${AWAY.at} seconds we pick it up and put it down somewhere else.`} foot={<>
    <Told before={carried ? 'Now it is somewhere else, and its wheels have not noticed anything.' : 'Each dot is a guess: COCO could be there.'}>A guess that nobody makes can’t win.</Told>
    <div>
      <p>On the right there are {AWAY.guesses} guesses too. But when the scans stop fitting, a few of them are thrown away and new ones scattered over the whole room. One of those landed close enough, and after {AWAY.again} seconds COCO knew where it was again.</p>
      <p>Another way to keep track is a single guess, together with how far off it may be: a Kalman filter. It is quick, and gets just as lost.</p>
      <p><button type="button" className="cl-btn cl-btn--line" aria-pressed={kalman} onClick={() => setKalman(!kalman)}>{kalman ? 'Show the guesses on the left again' : 'Show it on the left'}</button></p>
    </div>
  </>}>
    <div className="race" ref={near} data-model="" data-ready={away ? '' : undefined}>
      <div ref={play.root}>
        {away === null ? <Trouble says="The recording did not load." again={again} shape="2.6" /> : <Pair sides={[
          { name: kalman ? 'One guess' : 'Its own guesses', number: off(left), unit: 'off', scene: <Scene view={ROOM} draw={(s) => filter(s, away, left, i)} says={`A room from above. ${carried ? 'COCO has been carried away, and all guesses are still where it was.' : 'The guesses are close around COCO.'}`} /> },
          { name: 'And a few random ones', number: off(away?.runs.random), unit: 'off', scene: <Scene view={ROOM} draw={(s) => filter(s, away, away?.runs.random, i)} says={`The same room. ${carried ? 'Random guesses are spread over the whole room.' : 'The guesses are close around COCO.'}`} /> },
        ]} />}
        <ReplayBar of={play} name="Time" says={(t) => `${Math.round(away?.time[Math.floor(t)] ?? 0)} seconds`} />
        <ul className="lesson-key"><li><i data-k="true" />COCO</li><li><i data-k="believed" />where it thinks it is</li></ul>
        <Key says="A guess, and how well it fits what the laser sees, the best being 1" from={String(FITS)} to="1" />
      </div>
    </div>
  </Band>;
}

/** How far a point is from the nearest wall's face, in metres. */
export function toWall([x, y]: XY, boxes: readonly Box[]): number {
  let least = Infinity;
  for (const [a, b, w, h] of boxes) {
    const dx = Math.max(a - x, 0, x - a - w), dy = Math.max(b - y, 0, y - b - h);
    least = Math.min(least, dx || dy ? Math.hypot(dx, dy) : Math.min(x - a, a + w - x, y - b, b + h - y));
  }
  return least;
}
/** The scan as it would lie on the map, seen from this place. */
export const laid = (dots: readonly XY[], [x, y, a]: Pose): XY[] => dots.map(([u, v]) => [x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a)]);
const CLOSE = 0.12;
export const fitting = (dots: readonly XY[], at: Pose, boxes: readonly Box[]) => laid(dots, at).filter((p) => toWall(p, boxes) <= CLOSE).length;

function overlay(s: Sight, boxes: readonly Box[], dots: readonly XY[], at: Pose) {
  s.walls(boxes);
  for (const p of laid(dots, at)) { const ok = toWall(p, boxes) <= CLOSE; if (ok) s.dot(p, 3.4, s.colours.known); else { s.dot(p, 3.4, s.colours.ink); s.dot(p, 2, css(s.colours.free)); } }
  s.robot(at, { least: 20, believed: true });
}

/** A guess that is nearly right, and the right one. */
function Judged() {
  const [near, seen] = useSeen<HTMLElement>('500px 0px'), [away, again] = useLoaded(load, seen), t = away?.twins;
  if (away === null) return <div className="lesson-side"><Trouble says="The drawing did not load." again={again} shape="1.5" /></div>;
  const guesses: { at: Pose; says: string }[] = t ? [{ at: [t.pose[0] + 0.75, t.pose[1] + 0.35, t.pose[2] - 0.3], says: '' }, { at: t.pose, says: '' }] : [];
  return <figure className="lesson-side judged" ref={near}>
    {[0, 1].map((k) => { const n = t ? fitting(t.dots, guesses[k].at, t.boxes) : 0; return <div key={k}>
      <Scene view={ROOM} draw={(s) => { if (t) overlay(s, t.boxes, t.dots, guesses[k].at); }} says={`The scan drawn on the map from a guess. ${n} of its ${t?.dots.length} dots lie on a wall.`} />
      <p>{t && `${n} of ${t.dots.length} dots lie on a wall`}</p></div>; })}
    <figcaption>The same scan from two guesses. The one below counts for much more.</figcaption>
  </figure>;
}

function Find() {
  const [near, seen] = useSeen<HTMLDivElement>('300px 0px'), [away, again] = useLoaded(load, seen), t = away?.twins;
  const [at, setAt] = useState<Pose>([6, 4, 0]), [found, setFound] = useState<('true' | 'twin')[]>([]);
  const n = t ? fitting(t.dots, at, t.boxes) : 0, all = t?.dots.length ?? 60, fits = n >= 0.93 * all;
  const which = t && (Math.hypot(at[0] - t.pose[0], at[1] - t.pose[1]) < 0.5 ? 'true' : Math.hypot(ROOM.w - at[0] - t.pose[0], ROOM.h - at[1] - t.pose[1]) < 0.5 ? 'twin' : null);
  if (fits && which && !found.includes(which)) setFound([...found, which]);
  const put = (x: number, y: number) => setAt([Math.max(0.3, Math.min(ROOM.w - 0.3, x)), Math.max(0.3, Math.min(ROOM.h - 0.3, y)), at[2]]);
  const says = () => {
    if (!t) return '';
    if (found.length === 2) return `It fits in two places, and this scan can’t tell COCO which is right. It has to drive on until the two look different. When its own filter did that for ${Math.round(t.seconds)} seconds, it chose the wrong one, ${Math.round(t.ended)} metres from where it was.`;
    if (found.length === 1) return fits ? 'It fits. But is this the only place? Look at the other end of the room.' : 'You found one place. There is another.';
    return n > 0.6 * all ? 'Close. Move and turn it a little more.' : 'Drag the scan until its dots lie on the walls. Turn it with the slider.';
  };
  const degrees = Math.round((at[2] * 180) / Math.PI);
  return <div className="lesson-bench" ref={near} data-model="" data-ready={t ? '' : undefined}>
    <figure>
      {away === null ? <Trouble says="The room did not load." again={again} shape="1.5" /> : <Scene view={ROOM} draw={(s) => { if (t) overlay(s, t.boxes, t.dots, at); }} onPoint={([x, y]) => put(x, y)} onStep={(dx, dy) => put(at[0] + dx / 10, at[1] + dy / 10)} hand="The scan on the map. The arrow keys move it."
        says={`A room from above, and one scan laid over it. ${n} of ${all} dots lie on a wall.`} />}
      <figcaption>A blue dot lies on a wall, a hollow one does not. The outline is COCO, if this guess is right.</figcaption>
    </figure>
    <div className="lesson-dial">
      <Dial name="Turn it" value={degrees} min={-180} max={180} step={2} shown={`${degrees}°`} onChange={(d) => setAt([at[0], at[1], (d * Math.PI) / 180])} testid="turn" />
      <dl className="lesson-figures lesson-tally fit"><dt>Dots on a wall</dt><dd data-testid="fits">{t && `${n} of ${all}`}</dd></dl>
      <div className="lesson-says"><p role="status" data-testid="find-says">{fits && <b>It fits.</b>}{says()}</p></div>
    </div>
  </div>;
}

export default function Where({ at }: { at?: string | null }) {
  return <Chapter id="drift-and-kidnap" at={at} on="Carry COCO away"
    ask={{ title: 'COCO knows where it is. Then someone picks it up and carries it to another corner. What happens?', answer: 1, order: [0, 1, 3, 2], options: [
      { says: 'It notices at once and jumps to the new place', chose: 'You said that it notices at once.', why: 'The scans do stop fitting. But every guess is where COCO used to be, so there is none that fits better.' },
      { says: 'It still believes it is where it was', chose: 'You were right.', why: 'Every guess is where COCO used to be. A filter can only choose between the guesses it has.' },
      { says: 'It loses all its guesses and stops', chose: 'You said that it stops.', why: 'The number of guesses stays the same. They all fit badly, but the least bad ones are kept, and COCO drives on.' },
      { says: 'It settles for a point halfway between', chose: 'You said the middle.', why: 'There is no guess at the new place that could pull it there. All of them are still where COCO used to be.' },
    ] }}
    rest={<>
      <Watch />
      <Parts>
        <Part id="why">
          <p>When the wheels turn, every guess moves along with them, plus a small random error. That keeps them a cloud instead of a single point.</p>
          <p>Then a new scan arrives. COCO lays it over its map as it would look from each guess, and checks how well its dots lie on the walls. A guess that fits well gets a high weight, one that doesn’t gets a low one.</p>
          <Judged />
          <p>The last step is copying. The guesses with a high weight are copied many times, and those with a low one disappear. After a few scans the cloud sits tightly around COCO.</p>
          <OneMore ask={{ title: 'One guess out of 100 weighs as much as all the others together. How many of the next 100 are copies of it?', answer: 1, counts: true, order: [0, 2, 1, 3], options: [
            { says: 'One', chose: 'Not one.', why: 'Then copying would change nothing. The better a guess fits, the more copies it gets.' },
            { says: 'About 50', chose: 'Right.', why: 'It carries half of the total, so it gets about half of the places. If that happens often, the cloud soon consists of copies of very few guesses.' },
            { says: 'None', chose: 'Not none.', why: 'None is what the guesses get that don’t fit at all. This one fits better than any other.' },
            { says: 'All 100', chose: 'Not all.', why: 'The other half still belongs to the rest. They keep about 50 places between them, in case this one is wrong.' },
          ] }} />
        </Part>
        <Part id="find">
          <p>Now you are the filter. Here is one scan, and a map. You don’t know where the scan was taken.</p>
          <p><b>Your task: find the place where the scan fits.</b></p>
          <Find />
        </Part>
        <Part id="ros2">
          <p>In ROS 2 this program is called AMCL, and COCO runs it with 500 to 2,000 guesses. It can add random ones too, but that is <Shown by="amcl-defaults">switched off</Shown> unless you ask for it.</p>
          <p>In our browser model, random guesses brought COCO back <Shown by="kidnap">18 times out of 20</Shown>, and without them it never found itself. In Gazebo we carried it away 10 times with them, and it <Shown by="kidnap-ab">found itself twice</Shown>. Without them, 10 more times, it never did. Two out of ten is too few to say that they help.</p>
          <p>There is a reason it is so much harder there. Above, COCO kept to its route although it was lost, because we steered it by where it really was. A robot that steers by what it believes soon drives into a wall, and then every scan looks the same. In our model, a COCO that steered by its belief <Shown by="arena-kidnap-closed-loop">never found itself again</Shown>, in 20 tries with random guesses and 20 without.</p>
        </Part>
        <End />
      </Parts>
    </>}>
    <p>COCO has a map now, and a laser. But many places look alike to a laser: one aisle between shelves is much like the next.</p>
    <p>So COCO doesn’t settle on one answer. It keeps hundreds of guesses, moves them along as it drives, and lets every scan decide which of them are still worth keeping.</p>
  </Chapter>;
}
