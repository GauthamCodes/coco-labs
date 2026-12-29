// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: chapter 14, "How robot programs talk": one scan of a recorded drive in Gazebo, followed from the laser to the
 * wheels through six programs of ROS 2, each with the message it really sent; and the same scan in the three frames
 * that a robot counts in. The recording is packed by tools/v9/one_scan.py.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { css, DARK, faint } from '../design/brush';
import { Key } from '../design/Scale';
import { byDistance, FAR, heatRgb, NEAR } from '../design/turbo';
import { boundedGunzip } from '../bundle/gzip';
import { useSeen } from '../home/useSeen';
import { STANDING } from './arena';
import { Band, Chapter, End, lessonHref, OneMore, Part, Parts, Shown, Told, useChapter } from './Chapter';
import { numberOf, type ChapterId } from './chapters';
import { useLoaded } from './data';
import one from './data/one_scan.json';
import { Pick } from './Dial';
import { Scene, type Pose, type Sight, type View, type XY } from './Scene';

export const ONE = one as unknown as {
  recording: string; at: number; driven: number;
  scan: { from: number; step: number; mount: XY; cm: (number | null)[] };
  amcl: { ms: number; x: number; y: number; yaw: number }; odom: Pose; trail: Record<'wheels' | 'map', XY[]>;
  costmap: { ms: number; width: number; height: number; resolution: number; origin: XY; data: string };
  ahead: { x: number; y: number }; plan: XY[]; commands: { topic: string; ms: number; v: number; w: number }[];
};
const { scan, amcl, costmap } = ONE, MAP: Pose = [amcl.x, amcl.y, amcl.yaw], LAST = ONE.commands.at(-1)!;
/** What this page says about it: the circle that has to be free (nav2_params.yaml, PolygonStop), and how far off the wheels' count and AMCL's heading were. */
export const TALK = { circle: 0.25, ms: 74, off: 2.8, driven: 38, every: 100, turned: 6 } as const;

/** A place in COCO's own numbers, seen from outside. */
export const seen = ([x, y, a]: Pose, [u, v]: XY): XY => [x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a)];
/** Where COCO is by its wheels alone: the correction of AMCL taken away again. */
export const WHEELS: Pose = (() => {
  const [ox, oy, a] = ONE.odom, dx = amcl.x - ox, dy = amcl.y - oy;
  return [Math.cos(a) * dx + Math.sin(a) * dy, -Math.sin(a) * dx + Math.cos(a) * dy, amcl.yaw - a];
})();
/** The scan as dots around COCO, in its own numbers. */
export const DOTS: readonly { at: XY; metres: number }[] = scan.cm.flatMap((cm, i) => (cm === null ? [] : [{ at: [scan.mount[0] + (cm / 100) * Math.cos(scan.from + i * scan.step), scan.mount[1] + (cm / 100) * Math.sin(scan.from + i * scan.step)] as const, metres: cm / 100 }]));

interface Station { id: string; name: string; chapter: ChapterId; topic: string; type: string; ms: number; says: ReactNode; message: string }
const q = (v: number) => v.toFixed(3), command = `twist:\n  linear: {x: ${LAST.v.toFixed(2)}}\n  angular: {z: ${LAST.w.toFixed(2)}}`, ms = (topic: string) => ONE.commands.find((c) => c.topic === topic)!.ms;
export const STATIONS: readonly Station[] = [
  { id: 'laser', name: 'Laser', chapter: 'laser', topic: '/scan', type: 'sensor_msgs/LaserScan', ms: 0,
    says: `${scan.cm.length} distances, two for each degree. Nothing else: no walls, no map, no idea where it is.`,
    message: `ranges: [${scan.cm.slice(0, 5).map((c) => ((c ?? 0) / 100).toFixed(2)).join(', ')}, …]` },
  { id: 'amcl', name: 'AMCL', chapter: 'drift-and-kidnap', topic: '/amcl_pose', type: 'geometry_msgs/PoseWithCovarianceStamped', ms: amcl.ms,
    says: `Where on the map would one see such distances? About here, says AMCL. The far dots still miss the wall a little: in this tight turn it is ${TALK.turned} degrees off.`,
    message: `position: {x: ${q(amcl.x)}, y: ${q(amcl.y)}}\norientation: {z: ${q(Math.sin(amcl.yaw / 2))}, w: ${q(Math.cos(amcl.yaw / 2))}}` },
  { id: 'costmap', name: 'Costmap', chapter: 'why-paths-keep-distance', topic: '/local_costmap/costmap', type: 'nav_msgs/OccupancyGrid', ms: costmap.ms,
    says: 'Every dot becomes a blocked square, with an edge around it that COCO’s middle must keep out of. Three by three metres of it, and COCO in the centre.',
    message: `info: {width: ${costmap.width}, height: ${costmap.height}}\ndata: [0, 0, …, 99, 100, …]` },
  { id: 'controller', name: 'Controller', chapter: 'what-controllers-optimise', topic: '/cmd_vel_nav', type: 'geometry_msgs/TwistStamped', ms: ms('/cmd_vel_nav'),
    says: `It aims at a point on the path, ${Math.round(100 * Math.hypot(ONE.ahead.x, ONE.ahead.y))} centimetres ahead. For that it wants ${LAST.v} metres a second, and a turn to the left.`, message: command },
  { id: 'monitor', name: 'Monitor', chapter: 'stop-wins', topic: '/cmd_vel', type: 'geometry_msgs/TwistStamped', ms: ms('/cmd_vel'),
    says: 'The collision monitor trusts nobody. It looks at the scan itself: is anything inside the circle? No. So the command may pass.', message: command },
  { id: 'switch', name: 'Switch', chapter: 'stop-wins', topic: LAST.topic, type: 'geometry_msgs/TwistStamped', ms: LAST.ms,
    says: 'Nobody has pressed STOP, and no hand is on the stick. So COCO’s own command goes to the wheels, and the right ones turn faster than the left ones.', message: command },
];

const HERE: View = { x: -5.6, y: 5.95, w: 6, h: 3.4 }, FAINT = faint(DARK.path, 0.6);
/** The two sides of COCO at the Switch, in its own numbers (y > 0 is its left), and how fast their wheels turn: in a left turn the right ones are faster. */
export const SIDES = [-1, 1].map((side) => ({ y: side * 0.3, speed: LAST.v - side * LAST.w * 0.137 * 1.1 }));
/** The squares of the costmap, given in the frame that the wheels count in. */
function squares(s: Sight, grid: Uint8Array) {
  const { width, resolution: r, origin: [x0, y0] } = costmap, [ox, oy, a] = ONE.odom, at = (x: number, y: number) => seen([ox, oy, a], [x, y]);
  for (let i = 0; i < grid.length; i++) {
    const cost = grid[i];
    if (!cost || cost > 100) continue;
    const x = x0 + (i % width) * r, y = y0 + Math.floor(i / width) * r;
    s.area([at(x, y), at(x + r, y), at(x + r, y + r), at(x, y + r)], cost === 100 ? css(DARK.wall) : css(heatRgb(cost / 100), 0.25 + (0.6 * cost) / 100));
  }
  const w = width * r, edge = [at(x0, y0), at(x0 + w, y0), at(x0 + w, y0 + w), at(x0, y0 + w), at(x0, y0)];
  s.line(edge, [[1, faint(DARK.ink, 0.6)]]);
}
/** Where COCO comes with one command, going on for this long. */
const drive = (from: Pose, v: number, w: number, seconds: number): XY[] => Array.from({ length: 25 }, (_, i) => { const t = (seconds * i) / 24; return seen(from, [(v / w) * Math.sin(w * t), (v / w) * (1 - Math.cos(w * t))]); });

function draw(s: Sight, id: string, grid: Uint8Array | null | undefined) {
  const dots = () => { for (const { at, metres } of DOTS) s.dot(seen(MAP, at), Math.max(2, 0.026 * s.metre), byDistance(metres)); };
  if (id !== 'laser') s.walls(STANDING);
  if (id === 'costmap') { if (grid) squares(s, grid); } else if (id !== 'controller' && id !== 'switch') dots();
  if (id === 'controller') {
    s.line(ONE.plan, [[1.5, FAINT]]);
    s.line(drive(MAP, LAST.v, LAST.w, 2.6), [[5, s.colours.path]]);
    s.dot(seen(MAP, [ONE.ahead.x, ONE.ahead.y]), 7, s.colours.path);
  }
  if (id === 'monitor') { const n = 60, ring = Array.from({ length: n + 1 }, (_, i) => seen(MAP, [TALK.circle * Math.cos((2 * Math.PI * i) / n), TALK.circle * Math.sin((2 * Math.PI * i) / n)])); s.line(ring, [[2.5, s.colours.ink]]); }
  if (id === 'switch') for (const { y, speed } of SIDES) {   // as long as the wheels on that side turn fast
    const from: XY = [0.05, y], to: XY = [0.05 + 2.4 * speed, y], at = (p: XY) => seen(MAP, p);
    s.line([at(from), at(to)], [[4, s.colours.path]]); s.line([at([to[0] - 0.09, to[1] + 0.07]), at(to), at([to[0] - 0.09, to[1] - 0.07])], [[4, s.colours.path]]);
  }
  s.robot(MAP, { least: 24 });
}
const unpack = () => boundedGunzip(Uint8Array.from(atob(costmap.data), (c) => c.charCodeAt(0)), costmap.width * costmap.height);

function Watch() {
  const { end, told } = useChapter(), [near, close] = useSeen<HTMLDivElement>('500px 0px'), [grid] = useLoaded(unpack, close), [i, setI] = useState(0);
  const now = STATIONS[i], next = STATIONS[i + 1];
  const go = (n: number) => { setI(n); if (n === STATIONS.length - 1 && !told) end(); };
  return <Band id="watch" runs="STACK" lead="COCO is driving round a tight corner in Gazebo, and its laser has a new scan. Follow it to the wheels." foot={<>
    <Told before="Press the stations one after another.">{TALK.ms} milliseconds, from the laser to the wheels.</Told>
    <div>
      <p>None of these programs knows about the others. Each one says what it wants to listen to, and publishes its own messages under a name, called a topic. So you can listen in on any of them, or take one program out and put your own in its place.</p>
      <p className="lesson-source">These are the real messages of <Shown file="docs/data/lab5/README.md">one recorded drive</Shown>, on the simulation’s clock. The next scan came {TALK.every} milliseconds after this one.</p>
    </div>
  </>}>
    <div className="talk" ref={near} data-model="" data-ready={grid ? '' : undefined}>
      <ol className="talk-line">{STATIONS.map((s, n) => <li key={s.id} data-past={n < i ? '' : undefined}><button type="button" aria-current={n === i ? 'step' : undefined} data-testid={`station-${s.id}`} onClick={() => go(n)}><small>{s.ms} ms</small><i /><b>{s.name}</b></button></li>)}</ol>
      <Scene view={HERE} says={`COCO between walls, seen from above. ${now.name}: ${typeof now.says === 'string' ? now.says : ''}`} draw={(s) => draw(s, now.id, grid)} />
      <div className="talk-side">
        <div role="status">
          <h3>{now.name}</h3>
          <p>{now.says} <a href={lessonHref(now.chapter)}>Chapter&nbsp;{numberOf(now.chapter)}</a></p>
          <pre className="talk-message" tabIndex={0} role="region" aria-label="The message"><b>{now.topic}</b>{'\n'}<span>{now.type}</span>{'\n'}{now.message}</pre>
        </div>
        <button type="button" className={next ? 'cl-btn' : 'cl-btn cl-btn--line'} data-testid="station-next" onClick={() => go(next ? i + 1 : 0)}>{next ? `Next: ${next.name}` : 'Start again'}</button>
      </div>
    </div>
  </Band>;
}

type Frame = 'base_link' | 'odom' | 'map';
const POSES: Record<Frame, Pose> = { base_link: [0, 0, 0], odom: WHEELS, map: MAP };
const FRAMES: Record<Frame, { name: string; says: string }> = {
  base_link: { name: 'COCO', says: 'This is how COCO counts: from its own middle, forwards and to the left. One metre ahead is always 1, 0. But that is a different place every moment. (The laser sits 13 centimetres from there. That is already taken into account.)' },
  odom: { name: 'Where it was switched on', says: `This is how the wheels count. That goes smoothly, but it drifts: after ${TALK.driven} seconds they were ${TALK.off} metres off, and COCO seemed to have driven through a wall.` },
  map: { name: 'The map', says: 'Here the path is drawn. AMCL shifts and turns the whole count of the wheels, until the dots fit the walls again, or very nearly.' },
};
const HALL: View = { x: -6.7, y: -1, w: 12, h: 10.4 }, AROUND: View = { x: -6, y: -5.2, w: 12, h: 10.4 };
function Frames() {
  const [frame, setFrame] = useState<Frame>('base_link'), at = POSES[frame], ahead = seen(at, [1, 0]), own = frame === 'base_link', trail = useMemo(() => (own ? [] : ONE.trail[frame === 'odom' ? 'wheels' : 'map']), [frame, own]);
  const say = (v: number) => `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(2)}`;
  return <div className="lesson-bench">
    <figure>
      <Scene view={own ? AROUND : HALL} says={own ? 'COCO in the middle, and the laser’s dots around it.' : `The hall from above, and COCO where ${frame === 'odom' ? 'its wheels put it: inside a wall, and the dots lie nowhere near the walls' : 'AMCL puts it: the dots fit the walls, or nearly'}.`} draw={(s) => {
        if (!own) s.walls(STANDING);
        s.line([...trail, [at[0], at[1]]], [[2, faint(DARK.ink, 0.7)]]);
        for (const d of DOTS) s.dot(seen(at, d.at), 2.2, byDistance(d.metres));
        s.line([[at[0], at[1]], ahead], [[2, s.colours.path]]);
        s.dot(ahead, 6, s.colours.path);
        s.robot(at, { least: 26 });
      }} />
      <figcaption>The same recorded scan. The orange dot is one metre ahead of COCO.</figcaption>
      <Key says="What the laser measured" from={`${FAR} m and more`} to={`${NEAR} m`} />
    </figure>
    <div className="lesson-dial">
      <Pick name="Measured from" value={frame} onPick={setFrame} testid="frame" of={(Object.keys(FRAMES) as Frame[]).map((id) => ({ id, name: FRAMES[id].name }))} />
      <dl className="lesson-figures lesson-tally talk-frame"><dt>In ROS 2 it is called</dt><dd><code>{frame}</code></dd><dt>One metre ahead</dt><dd data-testid="ahead">{say(ahead[0])}, {say(ahead[1])}</dd></dl>
      <div className="lesson-says"><p role="status">{FRAMES[frame].says}</p></div>
    </div>
  </div>;
}

export default function Talk({ at }: { at?: string | null }) {
  return <Chapter id="topics-and-frames" at={at} on="Follow one scan"
    ask={{ title: 'COCO’s laser has a new scan. Several programs need it. How do they get it?', answer: 1, order: [2, 3, 0, 1], options: [
      { says: 'The laser sends it to each of them', chose: 'You said that the laser sends it to each of them.', why: 'It doesn’t even know them. It puts the scan out under a name, and its work is done.' },
      { says: 'It is published under a name, and whoever wants it listens', chose: 'You were right.', why: 'The name is /scan. AMCL, the costmap and the collision monitor all listen to it, and none of them had to ask.' },
      { says: 'One main program collects everything and hands it out', chose: 'You said that one main program hands it out.', why: 'There is none. If there were, the whole robot would stop when it stops.' },
      { says: 'They keep asking the laser for it', chose: 'You said that they keep asking.', why: 'Then the laser would spend its time answering. It speaks ten times a second, and whoever wants to listens.' },
    ] }}
    rest={<>
      <Watch />
      <Parts>
        <Part id="why">
          <p>The laser says: there is something, 40 centimetres away. But from where? From COCO. The path, on the other hand, is drawn on the map. Before a program can use both, someone has to translate.</p>
          <p>Each way of counting has a name in ROS 2: a frame. Every part of a robot has one, and <Shown by="rep105">three of them</Shown> say where the robot is.</p>
          <Frames />
          <p>Why not only the map? Because AMCL’s corrections jump, and a controller that jumps is no good. So the wheels say how to get <Shown file="gazebo_models/urdf/coco_controllers.yaml">from <code>odom</code> to <code>base_link</code></Shown>, many times a second and without a jump (COCO’s own file calls it <code>base_footprint</code>, the point on the floor under it), and AMCL says <Shown by="amcl-defaults">how to get from <code>map</code> to <code>odom</code></Shown>. A library called TF puts the two together.</p>
        </Part>
        <Part id="again">
          <OneMore ask={{ counts: true, title: 'Someone writes a new planner. It has to know what each square of the floor costs. Which message does it listen to?', answer: 1, order: [0, 3, 1, 2], options: [
            { says: '/scan, the laser’s distances', chose: 'Not that one.', why: 'The costmap is made from it, and from the map. The planner needs what comes out of that.' },
            { says: '/global_costmap/\u200Bcostmap_raw, the costs of all squares', chose: 'That’s the one.', why: 'It holds a number from 0 to 255 for every square. Your own planner gets exactly this message.' },
            { says: '/plan, the path', chose: 'Not that one.', why: 'That is what a planner puts out, not what it needs.' },
            { says: '/cmd_vel, the command for the wheels', chose: 'Not that one.', why: 'That comes at the very end, long after the planner.' },
          ] }} />
        </Part>
        <Part id="ros2">
          <p>All of this runs in a GitHub Codespace, in your browser, with nothing to install. When COCO is ready there, open the terminal and listen in yourself. Type this once:</p>
          <pre className="talk-type">source /opt/coco_ws/install/setup.bash</pre>
          <p>And then, for example:</p>
          <dl className="talk-try"><dt>ros2 topic list</dt><dd>all the names there are</dd><dt>ros2 topic hz /scan</dt><dd>how often the laser speaks</dd><dt>ros2 topic echo /amcl_pose</dt><dd>where COCO believes it is, whenever it has moved a little</dd></dl>
        </Part>
        <End />
      </Parts>
    </>}>
    <p>A robot isn’t one big program. COCO runs many small ones, and each does one thing: one reads the laser, one draws the map, one turns the wheels.</p>
    <p>What holds them together is ROS 2. Many robots are built with it, and COCO is one of them.</p>
  </Chapter>;
}
