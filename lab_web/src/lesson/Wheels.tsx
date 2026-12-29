// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: chapter 1, "Steering without a steering wheel": two speeds are all COCO has. The reader sets them, parks on a mark
 * with them, and sees why the count of the wheels is not a place on the map.
 */
import { useState } from 'react';
import { css } from '../design/brush';
import { useSeen } from '../home/useSeen';
import { Band, Chapter, End, finish, Part, Parts, Shown, Told, useChapter } from './Chapter';
import { Dial } from './Dial';
import { Key } from '../design/Scale';
import { heat } from '../design/turbo';
import { useModel, type Scenes } from './model';
import { between, ReplayBar, turning, useReplay } from './Replay';
import { Scene, type Pose, type Sight, type View, type XY } from './Scene';
import { Trouble } from './Trouble';
import { setupOf } from './setup';

type Drive = Scenes['wheels']['out'];
/** What the wheels do in cm/s on the floor, as the model wants it: rad/s, for wheels of 58.5 mm radius. */
export const spin = (cm: number) => cm / 5.85;
const SECONDS = 6, STEPS = 60;
/** How far each side's track is from COCO's middle, in metres: half of the model's wheel separation, so that a track is as long as its side has rolled (tools/test_lesson_model.py). */
export const SIDE = 0.137;
const VIEW: View = { x: -2.1, y: -0.75, w: 4.2, h: 3 };

const at = (line: Pose[], t: number): Pose => {
  const i = Math.min(line.length - 1, Math.floor(t)), a = line[i], b = line[Math.min(line.length - 1, i + 1)], f = t - i;
  return [between(a[0], b[0], f), between(a[1], b[1], f), turning(a[2], b[2], f)];
};
const beside = ([x, y, a]: Pose, d: number): XY => [x - d * Math.sin(a), y + d * Math.cos(a)];

/** The speed at the red end of the scale, in metres a second: as in the chapter's picture (opening.ts). */
const FAST = 0.4;
/** The floor, a line every half metre, the two tracks COCO leaves in the colour of how fast the wheels rolled, and where the wheels say it is. */
function draw(s: Sight, drive: Drive | undefined, t: number, believed: boolean, mark?: XY) {
  const grid = css(s.colours.near), { x, y, w, h } = s.view;
  for (let i = Math.ceil(2 * x); i <= 2 * (x + w); i++) s.line([[i / 2, y], [i / 2, y + h]], [[1, grid]]);
  for (let i = Math.ceil(2 * y); i <= 2 * (y + h); i++) s.line([[x, i / 2], [x + w, i / 2]], [[1, grid]]);
  if (mark) s.ring(mark);
  if (!drive) { s.robot([0, 0, Math.PI / 2]); return; }
  const now = at(drive.truth, t), past = [...drive.truth.slice(0, Math.floor(t) + 1), now];
  for (const [side, metres] of [[SIDE, drive.left], [-SIDE, drive.right]] as const) s.line(past.map((p) => beside(p, side)), [[Math.max(4, 0.05 * s.metre), heat(Math.abs(metres) / SECONDS / FAST)]]);
  if (believed) { const b = at(drive.says, t); s.line([...drive.says.slice(0, Math.floor(t) + 1), b].map(([x, y]) => [x, y]), [[2, s.colours.known]], [6, 5]); s.robot(b, { believed: true }); }
  s.robot(now);
}

/** What these two speeds do, in words. */
export function told(left: number, right: number): string {
  if (!left && !right) return 'Nothing turns, and COCO stands still.';
  if (left === right) return left > 0 ? 'Both sides run at one speed, so COCO drives straight ahead.' : 'Both sides run backwards at one speed, so COCO backs up in a straight line.';
  const way = left > right ? 'right' : 'left';
  if (left === -right) return `One side runs forwards, the other backwards, equally fast. COCO turns on the spot, to the ${way}.`;
  // one side forwards, the other backwards: COCO goes round between them
  if (left * right < 0) return `The ${left > 0 ? 'left' : 'right'} wheels run forwards and the others backwards, so COCO turns ${way}.`;
  const far = Math.abs(left) > Math.abs(right) ? 'left' : 'right';
  // backwards the front turns towards the side that goes further: the back swings away from it
  if (left + right < 0) return `COCO backs up, and its ${far} wheels go further. So its back swings to the ${far === 'left' ? 'right' : 'left'}, and its front turns ${way}.`;
  return `The ${far} wheels run faster and go further, so COCO turns ${way}.`;
}

function Watch() {
  const { end } = useChapter(), [near, seen] = useSeen<HTMLDivElement>('400px 0px');
  const [set, setSet] = useState(() => setupOf('motion') ?? { left: 30, right: 22, noise: 2 });
  const { data, fresh, trouble, again } = useModel('wheels', seen ? { left: spin(set.left), right: spin(set.right), noise: set.noise / 100 } : null);
  const play = useReplay(data ? STEPS : 0, 3, { what: data, onEnd: end, then: 'end' });
  const turned = data ? Math.round((data.turn * SECONDS * 180) / Math.PI) : 0;
  return <Band id="watch" runs="MODEL" lead="COCO drives for six seconds at the speeds you set. You see it from above." foot={<>
    <Told before="Two tracks appear while COCO drives, one for each side.">Driving forwards, COCO turns towards its slower side.</Told>
    <p>The blue outline is where COCO thinks it is, going by its wheels. They are its only clue so far, and they are never exactly right.</p>
  </>}>
    <div className="lesson-live" ref={near} data-model="" data-ready={fresh ? '' : undefined}>
      <div ref={play.root}>
        {trouble ? <Trouble says={trouble} again={again} shape="1.4" /> : <Scene view={VIEW} draw={(s) => draw(s, data, play.t, true)}
          says={`COCO from above, with the tracks of its wheels. ${told(set.left, set.right)}`} />}
        <ReplayBar of={play} name="Time" says={(t) => `${((SECONDS * t) / STEPS).toFixed(1)} seconds`} step={0.1} />
        <Key says="How fast the wheels roll" from="0" to={`${100 * FAST} cm/s`} />
      </div>
      <div>
        <Dial name="Left wheels" value={set.left} min={-10} max={35} step={1} shown={`${set.left} cm/s`} onChange={(left) => setSet({ ...set, left })} testid="left" />
        <Dial name="Right wheels" value={set.right} min={-10} max={35} step={1} shown={`${set.right} cm/s`} onChange={(right) => setSet({ ...set, right })} testid="right" />
        <Dial name="Error in its wheel count" value={set.noise} min={0} max={10} step={1} shown={`${set.noise}%`} onChange={(noise) => setSet({ ...set, noise })} testid="noise" />
        <div className="lesson-now"><p role="status">{told(set.left, set.right)}</p></div>
        <dl className="lesson-figures">
          <dt>The left wheels roll</dt><dd>{data && `${data.left.toFixed(2)} m`}</dd>
          <dt>The right wheels roll</dt><dd>{data && `${data.right.toFixed(2)} m`}</dd>
          <dt>COCO turns</dt><dd>{data && (turned ? `${Math.abs(turned)}° ${turned < 0 ? 'right' : 'left'}` : 'not at all')}</dd>
          <dt>Its wheel count is off by</dt><dd>{data && `${Math.round(100 * data.off)} cm`}</dd>
        </dl>
      </div>
    </div>
  </Band>;
}

/** Marks to park on; each can be reached with two speeds of the sliders (test/v9_chapters.test.ts). */
export const MARKS: readonly { at: XY; left: number; right: number }[] = [{ at: [1.05, 0.88], left: 30, right: 22 }, { at: [-0.92, 1.19], left: 24, right: 30 }, { at: [1.0, -0.07], left: 35, right: 20 }];
const CLOSE = 0.1;

function Park() {
  const { info } = useChapter();
  const [set, setSet] = useState({ left: 25, right: 25 }), [sent, setSent] = useState<{ left: number; right: number } | null>(null);
  const [n, setN] = useState(0), [tries, setTries] = useState(0), [arrived, setArrived] = useState<string | null>(null);
  const { data, fresh, trouble, again } = useModel('wheels', sent && { left: spin(sent.left), right: spin(sent.right), noise: 0 });
  const mark = MARKS[n % MARKS.length].at, drive = sent && fresh ? data : undefined;
  const missed = drive && Math.hypot(drive.truth[STEPS][0] - mark[0], drive.truth[STEPS][1] - mark[1]);
  const key = JSON.stringify([sent, tries]);
  const play = useReplay(drive ? STEPS : 0, 2, { what: key });
  const over = Boolean(drive) && play.ended, parked = over && missed! <= CLOSE;
  if (parked && arrived !== key) { setArrived(key); finish(info.id); }
  const says = () => {
    if (!over) return sent ? 'COCO is driving.' : 'Set both speeds, then send COCO off.';
    const cm = Math.round(100 * missed!);
    if (parked) return `${cm} cm from the mark, after ${tries} ${tries === 1 ? 'try' : 'tries'}.`;
    // the mark as COCO's own start sees it: ahead, and to the left or the right
    const [dx, dy] = [mark[0] - drive!.truth[STEPS][0], mark[1] - drive!.truth[STEPS][1]];
    const parts = [Math.abs(dy) > 0.05 && `${Math.round(100 * Math.abs(dy))} cm ${dy > 0 ? 'below' : 'above'} the mark`, Math.abs(dx) > 0.05 && `${Math.round(100 * Math.abs(dx))} cm to the ${dx > 0 ? 'left' : 'right'} of it`].filter(Boolean);
    return `COCO stopped ${parts.join(' and ')}.`;
  };
  return <div className="lesson-bench" data-model={sent ? '' : undefined} data-ready={fresh ? '' : undefined}>
    <figure ref={play.root as React.RefObject<HTMLElement>}>
      {trouble ? <Trouble says={trouble} again={again} shape="1.4" /> : <Scene view={VIEW} draw={(s) => draw(s, drive, play.t, false, mark)} says={`COCO at the start, and a mark ${mark[1].toFixed(1)} m ahead and ${Math.abs(mark[0]).toFixed(1)} m to the ${mark[0] > 0 ? 'right' : 'left'}.`} />}
      <figcaption>The ring is the mark. The lines on the floor are half a metre apart.</figcaption>
    </figure>
    <div className="lesson-dial">
      <Dial name="Left wheels" value={set.left} min={-10} max={35} step={1} shown={`${set.left} cm/s`} onChange={(left) => setSet({ ...set, left })} testid="park-left" />
      <Dial name="Right wheels" value={set.right} min={-10} max={35} step={1} shown={`${set.right} cm/s`} onChange={(right) => setSet({ ...set, right })} testid="park-right" />
      <button type="button" className={parked ? 'cl-btn cl-btn--line' : 'cl-btn'} data-testid="park-go" onClick={() => { if (parked) { setN(n + 1); setTries(0); setSent(null); } else { setTries(tries + 1); setSent({ ...set }); if (key === JSON.stringify([set, tries])) play.restart(); } }}>{parked ? 'Another mark' : 'Drive for six seconds'}</button>
      <div className="lesson-says"><p role="status" data-testid="park-says">{parked && <b>Parked.</b>}{says()}</p></div>
    </div>
  </div>;
}

/** What 40 recorded drives in Gazebo showed: how much more COCO's wheels counted than it had turned, before their setting was corrected and after. */
export const TURNS = { before: 1.2029, after: 0.9986, runs: 40 } as const;
export const TURN_FILES = ['docs/v2/g2/data/g29/odom/turn_scale_d4_gate.json', 'docs/v2/g2/data/g29/odom/turn_scale_d5_gate.json'] as const;
/** The same 120 m drive, twice: how far off the wheels' count was at the end, in metres. */
export const TOUR = [17.2, 2.6] as const;

/** COCO has turned until its wheels say "all the way round"; it has not. */
function TurnFigure() {
  const view: View = { x: -0.62, y: -0.62, w: 1.24, h: 1.24 }, real = 360 / TURNS.before, short = 360 - real, up = Math.PI / 2;
  const arc = (r: number, to: number): XY[] => Array.from({ length: 91 }, (_, i) => { const a = up + (i / 90) * to * (Math.PI / 180); return [r * Math.cos(a), r * Math.sin(a)]; });
  return <figure className="lesson-side">
    <Scene view={view} says={`COCO from above. Its wheels have counted one full turn, 360 degrees, but it has turned only ${Math.round(real)}.`} draw={(s) => {
      s.line(arc(0.5, 360), [[2, s.colours.known]], [6, 5]);
      s.line(arc(0.4, real), [[3, s.colours.ink]]);
      s.robot([0, 0, up], { believed: true });
      s.robot([0, 0, up + (real * Math.PI) / 180]);
      s.word('360°', [0, 0.5], 'left', { colour: s.colours.known, by: [10, 26] });
      const end = up + ((real - 6) * Math.PI) / 180;
      s.word(`${Math.round(real)}°`, [0.4 * Math.cos(end), 0.4 * Math.sin(end)], 'right', { by: [-10, 0] });
    }} />
    <figcaption>One full turn by the wheels’ count, before we corrected it. COCO really stood {Math.round(short)}° short of it.</figcaption>
  </figure>;
}

export default function Wheels({ at: part }: { at?: string | null }) {
  const more = Math.round(100 * (TURNS.before - 1));
  return <Chapter id="two-wheels" at={part} on="Drive it yourself"
    ask={{ title: 'The left wheels run faster than the right ones. Which way does COCO go?', answer: 1, options: [
      { says: 'To the left', chose: 'You said to the left.', why: 'The faster side does not pull COCO round to itself. It goes further in the same time, so it swings around the slower side.' },
      { says: 'To the right', chose: 'You were right.', why: 'The faster side goes further in the same time, so it swings around the slower side, like the outside of a marching column in a bend.' },
      { says: 'Straight on, at the speed in between', chose: 'You said straight on.', why: 'Its middle does move at the speed in between. But one side goes further than the other, and a stiff body can only follow that by turning.' },
      { says: 'Sideways', chose: 'You said sideways.', why: 'COCO’s wheels only roll forwards and backwards. To get to something beside it, it has to turn first.' },
    ] }}
    rest={<>
      <Watch />
      <Parts>
        <Part id="park" runs="MODEL">
          <p>Now the other way round: you know where COCO should end up, and have to find the two speeds.</p>
          <p><b>Your task: park COCO within 10&nbsp;cm of the mark.</b> It drives for six seconds and then stops. The speed of both sides decides how far it gets. The difference between them decides how much it turns.</p>
          <Park />
        </Part>
        <Part id="why">
          <p>COCO’s computer counts how far each side has rolled and adds it up: this far forward, this much of a turn. This is called odometry. It never jumps and never pauses, and it tells COCO where it is from one moment to the next.</p>
          <p>But the wheels only know how far they rolled, not whether they slipped. When COCO turns, all four are dragged a little sideways. In the Gazebo simulator its wheels counted <Shown file={TURN_FILES[0]}>{more}% more turning</Shown> than there was, over {TURNS.runs} drives. We corrected the setting, and the count of the next {TURNS.runs} was <Shown file={TURN_FILES[1]}>right to a fifth of a percent</Shown>.</p>
          <TurnFigure />
          <p>Even a good count only gets worse with time. Every small error stays in the sum, and a small error in direction grows into a large one in position. On one drive of 120 metres the wheels were <Shown file="docs/v2/FIDELITY_v1.md">{TOUR[0]} metres off</Shown> at the end. On the same drive again it was {TOUR[1]}. That was luck.</p>
          <p>So COCO needs something that looks at the world. That is the next chapter.</p>
        </Part>
        <Part id="ros2">
          <p>ROS 2 is the software that many real robots are built with. In it, a program called <code>diff_drive_controller</code> does this sum. It is given two numbers, how fast to drive and how fast to turn, and works out a speed for each side. It also counts how far the wheels turn, and reports many times a second where that puts COCO.</p>
          <p>Our browser model is simpler than that. Its wheels don’t slip, and the error in their count is random. On a straight line that makes it worse than Gazebo, where the count was <Shown file="docs/v2/FIDELITY_v1.md">exact over 6.4 metres</Shown>. In turns it makes it better.</p>
        </Part>
        <End />
      </Parts>
    </>}>
    <p>COCO has four wheels, and none of them can swivel. The two on the left always turn together, and so do the two on the right.</p>
    <p>That is all it has to steer with. Tanks, diggers and most robot vacuum cleaners steer the same way.</p>
  </Chapter>;
}
