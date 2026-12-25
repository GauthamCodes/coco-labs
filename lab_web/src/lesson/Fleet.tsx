// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: chapter 12, "Two robots, one aisle": robots that want to change places, each with a plan of its own, and the same
 * robots planned together; and why a plan for several needs times.
 */
import { useState } from 'react';
import { FLEET } from '../design/brush';
import { useSeen } from '../home/useSeen';
import { lessonProgress } from '../course/progress';
import { Band, Chapter, End, finish, Part, Parts, Shown, Told, useChapter } from './Chapter';
import { file, numbers, useLoaded, type Packed } from './data';
import aisleUrl from './data/aisle.json?url';
import { Pick } from './Dial';
import { between, Pair, ReplayBar, turning, useReplay } from './Replay';
import { Scene, type Box, type Pose, type View, type XY } from './Scene';
import { Trouble } from './Trouble';
import { setupOf } from './setup';

const BASE = import.meta.env.BASE_URL;
export type Plan = 'independent' | 'prioritised' | 'cbs';
export interface Run { robots: 2 | 4; plan: Plan; goals: XY[]; status: string; stuck: number; rows: Float32Array; n: number }
export interface Aisle { boxes: Box[]; step: Record<'2' | '4', number>; runs: Run[] }
type Json = Omit<Aisle, 'runs'> & { runs: (Omit<Run, 'rows' | 'n'> & { rows: Packed })[] };
export const readAisle = async (j: Json): Promise<Aisle> => ({ ...j, runs: await Promise.all(j.runs.map(async (r) => ({ ...r, rows: await numbers(r.rows), n: r.rows.rows }))) });
const load = () => file(aisleUrl, (j) => readAisle(j as unknown as Json));

const VIEWS: Record<'2' | '4', View> = { 2: { x: 14.2, y: 13.2, w: 11.8, h: 8.1 }, 4: { x: 13.6, y: 20.6, w: 20.8, h: 12.4 } };
const NAMES: Record<Plan, string> = { independent: 'Each plans alone', prioritised: 'One after another', cbs: 'All together' };
/** What this page says about the runs, and about the benchmark of 30 jobs (generated/answers/fleet-deadlocks). */
export const PASSED = { two: 25, four: 66, stuck: 7, jobs: 30 } as const;

const at = (r: Run, t: number, who: number): Pose => {
  const w = 3 * r.robots, i = Math.min(r.n - 1, Math.floor(t)), m = Math.min(r.n - 1, i + 1), f = t - Math.floor(t), v = (row: number, k: number) => r.rows[row * w + 3 * who + k];
  return [between(v(i, 0), v(m, 0), f), between(v(i, 1), v(m, 1), f), turning(v(i, 2), v(m, 2), f)];
};

function Watch() {
  const { info, end } = useChapter(), [near, seen] = useSeen<HTMLDivElement>('500px 0px'), [data, again] = useLoaded(load, seen);
  const [asked] = useState(() => setupOf('multirobot')), [n, setN] = useState<'2' | '4'>(asked?.robots ?? '2'), [right, setRight] = useState<'prioritised' | 'cbs'>(asked?.right ?? 'cbs');
  const run = (plan: Plan) => data?.runs.find((r) => String(r.robots) === n && r.plan === plan), step = data?.step[n] ?? 0.2;
  const play = useReplay(data ? Math.max(run('independent')!.n, run(right)!.n) - 1 : 0, n === '2' ? 8 : 11, { what: n + right, onEnd: () => { end(); if (!lessonProgress(info.id).passed) finish(info.id); } });
  const side = (plan: Plan) => {
    const r = run(plan), t = r ? Math.min(play.t, r.n - 1) : 0, over = r && play.t >= r.n - 1, stuck = over && r.status === 'deadlock';
    return { name: NAMES[plan], number: `${Math.round(t * step)} s`, unit: stuck ? 'until they got stuck' : over ? 'until all had arrived' : 'on their way', scene: <Scene view={VIEWS[n]} says={`Aisles in the Depot from above, with ${n} robots that want to change places. ${stuck ? `${r.stuck} of them stand nose to nose.` : ''}`} draw={(s) => {
      s.walls(data?.boxes ?? []);
      if (!r) return;
      const w = 3 * r.robots;
      r.goals.forEach((g, i) => s.ring(g, FLEET[i]));
      for (let i = 0; i < r.robots; i++) s.line(Array.from({ length: Math.floor(t) + 1 }, (_, k) => [r.rows[k * w + 3 * i], r.rows[k * w + 3 * i + 1]] as const), [[2, FLEET[i]]]);
      for (let i = 0; i < r.robots; i++) { const p = at(r, t, i); s.coco([p[0], p[1]], Math.max(22, 0.35 * s.metre), { heading: p[2], colour: FLEET[i] }); }
    }} /> };
  };
  return <Band id="watch" lead="Each robot wants to get to the ring of its own colour. On the left each one has planned the shortest path for itself." foot={<>
    <Told before="The aisle is wide enough for two robots to pass.">They meet, and each waits for the other to move.</Told>
    <div>
      <p>No robot has done anything wrong: each keeps to its path, and stops because another one is standing on it. This is called a deadlock. On the right, one robot moves over in time.</p>
      <div className="lesson-try"><Pick name="How many robots?" value={n} onPick={setN} testid="robots" of={[{ id: '2', name: 'Two' }, { id: '4', name: 'Four' }]} />
        <Pick name="On the right, how are they planned?" value={right} onPick={setRight} testid="plan" of={[{ id: 'prioritised', name: 'One after another' }, { id: 'cbs', name: 'All together' }]} /></div>
    </div>
  </>}>
    <div className="race" ref={near} data-model="" data-ready={data ? '' : undefined}><div ref={play.root}>
      {data === null ? <Trouble says="The runs did not load." again={again} shape="2.6" /> : <Pair sides={[side('independent'), side(right)]} />}
      <ReplayBar of={play} name="Time" says={(t) => `${Math.round(t * step)} seconds`} />
    </div></div>
  </Band>;
}

/** Where both robots are along the aisle, second by second: alone the lines meet and go flat, together they cross. */
function Times() {
  const [near, seen] = useSeen<HTMLElement>('500px 0px'), [data] = useLoaded(load, seen), X = 0.17, from = 16.6, to = 23.6, Y = (v: number) => 0.5 * (v - from);
  const chart = (plan: Plan, says: string) => { const r = data?.runs.find((x) => x.robots === 2 && x.plan === plan); return <div key={plan}>
    <Scene page view={{ x: -0.35, y: -0.45, w: 5.1, h: 4.1 }} says={says} draw={(s) => {
      s.line([[0, 0], [0, Y(to)]], [[1, s.colours.ink]]); s.line([[0, 0], [4.65, 0]], [[1, s.colours.ink]]);
      s.word('time', [4.65, 0], 'right', { colour: s.colours.quiet, by: [0, 13] }); s.word('along the aisle', [0, Y(to)], 'left', { colour: s.colours.quiet, by: [8, 4] });
      if (!r) return;
      const w = 6, last = 124;
      for (const who of [0, 1]) {
        const path = Array.from({ length: last }, (_, k) => { const i = Math.min(r.n - 1, k); return [k * 0.2 * X, Y(r.rows[i * w + 3 * who])] as const; });
        s.line(path, [[6, s.colours.ink], [3, FLEET[who]]]);   // the colour it has above, with an edge, because yellow alone is faint on a pale page
      }
    }} /><p>{NAMES[plan]}</p></div>; };
  return <figure className="lesson-side judged" ref={near}>
    {chart('independent', 'Two lines start at the two ends of the aisle, come towards each other, and go flat just before they meet.')}
    {chart('cbs', 'Two lines start at the two ends of the aisle and cross.')}
    <figcaption>How far along the aisle each robot is. Where a line is flat, that robot stands still.</figcaption>
  </figure>;
}

export default function Fleet({ at: part }: { at?: string | null }) {
  return <Chapter id="fleet" at={part} on="Watch them meet"
    picture={{ alt: 'Two COCOs nose to nose in an aisle between tall shelves.', caption: 'Each of them has a perfect plan. Neither plan has the other robot in it.' }}
    ask={{ title: 'Two COCOs want to change places. Each has planned its shortest path, along the same aisle. What happens?', answer: 1, order: [2, 0, 3, 1], options: [
      { says: 'They slip past each other', chose: 'You said that they slip past each other.', why: 'There is room for that. But each keeps to its path, and both paths run down the middle.' },
      { says: 'They meet and stand there for ever', chose: 'You were right.', why: 'Each stops because something is on its path, and waits for it to go away. The other one does exactly the same.' },
      { says: 'The faster one gets through', chose: 'You said that the faster one gets through.', why: 'Both are the same robot with the same rules. And neither may push.' },
      { says: 'One of them backs up', chose: 'You said that one backs up.', why: 'A person would. But neither has been told to, and there is nothing in its plan that says who should.' },
    ] }}
    rest={<>
      <Watch />
      <Parts>
        <Part id="why">
          <p>For one robot, a path is a line on the floor. For two, that isn’t enough: two lines may well cross, as long as the robots don’t get there at the same moment. So a plan for several robots says where each one is at every step.</p>
          <Times />
          <p>The simple way is to plan one after another. The first robot gets its shortest path. The second plans around the first, the third around both. That is quick, but whoever comes last may find no path at all.</p>
          <p>The careful way is to let everyone plan alone, find the first place where two would collide, and forbid it, first to the one and then to the other. The cheaper result is kept, and the search for the next collision goes on. This is conflict-based search, CBS, and it finds the plan with the least driving for all of them together, if it has the time to finish.</p>
        </Part>
        <Part id="ros2">
          <p>We gave both ways {PASSED.jobs} jobs in the Depot, with two to four robots each. Planned alone, the robots <a href={`${BASE}?view=workbench&question=fleet-deadlocks`}>got stuck in {PASSED.stuck} of {PASSED.jobs}</a>. Planned together, never.</p>
          <p>So far this runs only in our browser model. In ROS 2 every robot would get a name of its own, so that the scans of one are not taken for those of the other: <code>robot_1/scan</code>, <code>robot_2/scan</code>. We have not run several COCOs in Gazebo yet.</p>
          <p className="lesson-source">A robot may run late. So the others don’t go by the clock: they keep to <Shown file="coco_lab/coco_lab/fleet.py">the order</Shown> in which the plan lets everyone pass a place.</p>
        </Part>
        <End>
          <h2 id="lesson-next">Drive one of them yourself</h2>
          <p>In Research you can put up to four robots into the Depot, choose how they plan, and steer one of them by hand while the others work around you.</p>
          <p><a className="cl-btn cl-btn--line" href={`${BASE}?view=workbench&tab=fleet`}>Open the fleet</a></p>
        </End>
      </Parts>
    </>}>
    <p>A warehouse rarely has just one robot. But a robot that plans only for itself assumes that everything else stands still, other robots included.</p>
  </Chapter>;
}
