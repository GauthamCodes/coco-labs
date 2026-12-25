// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: chapter 2, "Seeing with a laser": the reader moves COCO about a room and sees what one scan shows, what it leaves
 * dark, and the row of numbers it really is.
 */
import { useEffect, useState } from 'react';
import { css, DARK, faint } from '../design/brush';
import { useSeen } from '../home/useSeen';
import { Band, Chapter, End, finish, Part, Parts, Shown, Told, useChapter } from './Chapter';
import { Dial } from './Dial';
import { useModel, type Scenes } from './model';
import { Scene, type Box, type View, type XY } from './Scene';
import { Trouble } from './Trouble';
import { setupOf } from './setup';

type Scan = Extract<Scenes['laser']['out'], { blocked: false }>;
const ROOM: View = { x: 0, y: 0, w: 8, h: 5 };
/** What stands in the room: model.py's FURNITURE. */
export const FURNITURE: readonly Box[] = [[2.5, 0.5, 0.5, 2], [4.5, 3, 2, 0.5], [6.5, 1.5, 0.5, 1], [0.9, 4.1, 0.5, 0.5]];
/** COCO's laser (gazebo_models/worlds): how many beams, the angle between the first and the last, how far it sees, how often. */
export const LIDAR = { beams: 480, degrees: 240, metres: 12, hertz: 10 } as const;
const RADIUS = 0.22, FLOOR = ROOM.w * ROOM.h - FURNITURE.reduce((n, [, , w, h]) => n + w * h, 0), ENOUGH = 0.75;

/** COCO fits here. */
export const fits = (x: number, y: number) => Math.min(x, ROOM.w - x, y, ROOM.h - y, ...FURNITURE.map(([a, b, w, h]) => Math.hypot(Math.max(a - x, 0, x - a - w), Math.max(b - y, 0, y - b - h)))) >= RADIUS;
/** The share of the floor inside the fan of beams: the triangles between one beam and the next. */
export const share = ({ angles, true: r, range }: Pick<Scan, 'angles' | 'true' | 'range'>) =>
  angles.slice(1).reduce((n, a, i) => n + 0.5 * (r[i] ?? range) * (r[i + 1] ?? range) * Math.sin(a - angles[i]), 0) / FLOOR;

const hit = (s: Scan, i: number, r: number): XY => [s.from[0] + r * Math.cos(s.angles[i]), s.from[1] + r * Math.sin(s.angles[i])];

function useScan() {
  const [on, setOn] = useState(false);
  const [set, setSet] = useState(() => ({ x: 1.2, y: 2.5, heading: 0, range: LIDAR.metres as number, noise: 0, dropout: 0, ...setupOf('sensing') }));
  const model = useModel('laser', on ? { ...set, noise: set.noise / 100, dropout: set.dropout / 100 } : null);
  const scan = model.data && !model.data.blocked ? model.data : undefined;
  return { setOn, set, setSet, scan, ...model };
}
type Using = ReturnType<typeof useScan>;

function Watch({ setOn, set, setSet, scan, fresh, trouble, again }: Using) {
  const { info, told, end } = useChapter(), [best, setBest] = useState(0), [near, seen] = useSeen<HTMLDivElement>('400px 0px');
  useEffect(() => { if (seen) setOn(true); }, [seen, setOn]);
  const now = scan && fresh ? share(scan) : 0;
  if (now > best && set.range === LIDAR.metres) setBest(now);
  const move = (x: number, y: number) => {
    if (!fits(x, y)) return;
    setSet({ ...set, x, y });
    if (!told) end();
  };
  const done = best >= ENOUGH;
  if (done && !info.lesson) finishOnce(info.id);
  return <Band id="watch" lead="Drag COCO through the room, and turn it. The lighter floor is what one scan shows." foot={<>
    <Told before="Behind everything the laser hits, the floor stays dark.">Behind a shelf, COCO sees nothing.</Told>
    <div>
      <p><b>Your task: find a place where one scan shows {100 * ENOUGH}% of the floor.</b> There are very few.</p>
      <p role="status" data-testid="laser-best">{done ? `Found: ${Math.round(100 * best)}%. No place in this room shows more than 80%, so COCO has to drive around to see it all.` : best ? `Your best so far is ${Math.round(100 * best)}%.` : ''}</p>
    </div>
  </>}>
    <div className="lesson-live" ref={near} data-model="" data-ready={fresh ? '' : undefined}>
      <div>
        {trouble ? <Trouble says={trouble} again={again} shape="1.6" /> : <Scene view={ROOM} onPoint={([x, y]) => move(x, y)} onStep={(dx, dy) => move(set.x + dx / 10, set.y + dy / 10)} hand="COCO in the room. The arrow keys move it."
          says={`A room from above, with COCO, its laser’s beams and four things that stand in their way. This scan shows ${Math.round(100 * now)}% of the floor.`} draw={(s) => {
            if (scan) {
              s.area([scan.from, ...scan.true.map((r, i) => hit(scan, i, r ?? scan.range))], css(s.colours.near));
              for (let i = 0; i < scan.got.length; i += 4) if (scan.got[i] !== null) s.line([scan.from, hit(scan, i, scan.got[i]!)], [[1, faint(DARK.known, 0.4)]]);
            }
            s.walls(FURNITURE);
            scan?.got.forEach((r, i) => { if (r !== null) s.dot(hit(scan, i, r), 2.6, s.colours.known); });
            s.robot([set.x, set.y, (set.heading * Math.PI) / 180]);
          }} />}
        <ul className="lesson-key"><li><i data-k="dot" />where a beam ends</li><li><i data-k="wall" />shelves and a pillar</li></ul>
      </div>
      <div>
        <Dial name="Turn COCO" value={set.heading} min={-180} max={180} step={5} shown={`${set.heading}°`} onChange={(heading) => setSet({ ...set, heading })} testid="heading" />
        <Dial name="How far it sees" value={set.range} min={1} max={LIDAR.metres} step={0.5} shown={`${set.range} m`} onChange={(range) => setSet({ ...set, range })} testid="range" />
        <Dial name="Error in each distance" value={set.noise} min={0} max={30} step={1} shown={`${set.noise} cm`} onChange={(noise) => setSet({ ...set, noise })} testid="noise" />
        <Dial name="Beams that get lost" value={set.dropout} min={0} max={75} step={5} shown={`${set.dropout}%`} onChange={(dropout) => setSet({ ...set, dropout })} testid="dropout" />
        <dl className="lesson-figures laser-figures">
          <dt>This scan shows</dt><dd>{scan && `${Math.round(100 * now)}% of the floor`}</dd>
          <dt>Beams that came back</dt><dd>{scan && `${scan.got.filter((r) => r !== null).length} of ${scan.got.length}`}</dd>
        </dl>
      </div>
    </div>
  </Band>;
}
const finished = new Set<string>();
const finishOnce = (id: string) => { if (!finished.has(id)) { finished.add(id); queueMicrotask(() => finish(id)); } };

/** The scan as COCO gets it: a row of distances, one for each beam, from its right to its left. */
function Numbers({ set, scan }: Using) {
  const n = scan?.got.length ?? 120, [beam, setBeam] = useState(60);
  const at = Math.min(beam, n - 1), r = scan?.got[at] ?? null, W = 560, H = 200, w = W / n, top = 8;
  const degrees = Math.round((at / (n - 1) - 0.5) * LIDAR.degrees);
  return <div className="lesson-bench">
    <figure>
      <svg className="laser-row" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`The scan as ${n} distances side by side. The longest is ${scan ? Math.max(...scan.got.map((v) => v ?? 0)).toFixed(1) : '…'} metres.`}
        onPointerMove={(e) => { const b = e.currentTarget.getBoundingClientRect(); setBeam(Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - b.left) / b.width) * n)))); }}>
        {[2, 4, 6].map((m) => <line key={m} x1={0} x2={W} y1={H - (m / top) * H} y2={H - (m / top) * H} />)}
        {scan?.got.map((v, i) => v !== null && <rect key={i} data-on={i === at ? '' : undefined} x={i * w + 0.6} width={w - 1.2} y={H - (Math.min(v, top) / top) * H} height={(Math.min(v, top) / top) * H} />)}
      </svg>
      <figcaption>The scan you just made, as COCO gets it: one distance for each beam. The longer the bar, the farther the beam went.</figcaption>
    </figure>
    <div className="lesson-dial">
      <Dial name="Beam" value={at} min={0} max={n - 1} step={1} shown={r === null ? 'lost' : `${r.toFixed(2)} m`} says={`Beam ${at + 1}, ${Math.abs(degrees)} degrees to the ${degrees < 0 ? 'right' : 'left'}: ${r === null ? 'lost' : `${r.toFixed(2)} metres`}`} ends={['far right', 'far left']} onChange={setBeam} testid="beam" />
      <Scene page view={ROOM} says={`Where this beam goes in the room: ${Math.abs(degrees)} degrees to COCO’s ${degrees < 0 ? 'right' : 'left'}.`} draw={(s) => {
        s.walls(FURNITURE);
        if (scan) { s.line([scan.from, hit(scan, at, r ?? scan.range)], [[2, s.colours.known]], r === null ? [4, 4] : []); if (r !== null) s.dot(hit(scan, at, r), 4, s.colours.known); }
        s.robot([set.x, set.y, (set.heading * Math.PI) / 180]);
      }} />
    </div>
  </div>;
}

export default function Laser({ at }: { at?: string | null }) {
  const scan = useScan();
  return <Chapter id="laser" at={at} on="Look around the room"
    picture={{ alt: 'COCO between shelves. A fan of thin blue beams spreads from the black cylinder on its mast, and there is a blue dot where each one ends.', caption: 'The black cylinder on COCO’s mast is its laser scanner. Every beam ends at the first thing it meets.' }}
    ask={{ title: 'COCO stands in front of a shelf. What does its laser say about the floor behind it?', answer: 0, options: [
      { says: 'Nothing at all', chose: 'You were right: nothing.', why: 'A beam ends at the first thing it meets. What is behind it could be anything, and COCO must not take it for free floor.' },
      { says: 'That the floor there is free', chose: 'You said that it is free.', why: 'That would be a dangerous guess. A beam ends at the first thing it meets, so nothing has looked behind the shelf.' },
      { says: 'That something stands there', chose: 'You said that something stands there.', why: 'COCO knows that something is in front, because beams ended there. How deep it is, and what comes after it, no beam has seen.' },
      { says: 'How far it is to the wall behind it', chose: 'You said how far the wall is.', why: 'The beam that would tell has already ended at the shelf. COCO only learns of the wall when it has driven around.' },
    ] }}
    rest={<>
      <Watch {...scan} />
      <Parts>
        <Part id="why">
          <p>Nobody tells COCO that this is a shelf, or that it is in a room. What it gets is a row of numbers, {LIDAR.beams} of them: how far each beam went, from its right side to its left. It gets a new row ten times a second.</p>
          <p>Here is every fourth one. A flat wall makes a shallow curve, because the beam that hits it straight on is the shortest. A sudden step is the edge of something.</p>
          <Numbers {...scan} />
          <p>The fan covers {LIDAR.degrees} degrees, two thirds of a full circle. COCO sees nothing behind it unless it turns round.</p>
        </Part>
        <Part id="ros2">
          <p>In ROS 2 one such row is a message called a <code>LaserScan</code>, and COCO’s scanner sends it out under the name <code>/scan</code>. The program that finds COCO on the map reads it. So do the one that looks for obstacles and the one that stops COCO just before it touches something.</p>
          <p>We put COCO in 237 places in Gazebo and in our browser model, and compared 111,804 beams one by one. <Shown file="docs/v2/FIDELITY_v1.md">Half of them</Shown> agreed to 2.2&nbsp;millimetres, and 87 of 100 to within 5&nbsp;centimetres. Most of the others passed close to an edge, or hit the ramps, which our model treats as flat boxes.</p>
        </Part>
        <End />
      </Parts>
    </>}>
    <p>COCO can’t see the way you do. It has a laser that spins, sends out a fan of beams at the height of a shoebox, and measures how far each one gets before it hits something.</p>
    <p>With that it finds walls, shelves, people and its own place on the map.</p>
  </Chapter>;
}
