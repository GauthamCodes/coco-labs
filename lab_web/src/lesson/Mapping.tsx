// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: chapter 3, "Drawing a map while driving": one recorded drive drawn twice, once where the wheels put each scan and
 * once where the scans fit; how sure a map is of a wall; and a room to map by hand, against COCO's own rule.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { css, DARK, faint, PATH } from '../design/brush';
import { Key } from '../design/Scale';
import { heat, heatRgb } from '../design/turbo';
import { FloorPainter, type Floor } from '../design/search_race';
import { useSeen } from '../home/useSeen';
import { reducedMotion } from '../prefs';
import { STANDING } from './arena';
import { Band, Chapter, End, OneMore, Part, Parts, Shown, Told, useChapter } from './Chapter';
import { file, numbers, useLoaded, type Packed } from './data';
import mappingUrl from './data/mapping.json?url';
import { GridTouch } from './GridTouch';
import { useModel, type Cell, type Scenes } from './model';
import { Pair, ReplayBar, useReplay } from './Replay';
import { Scene, type Pose, type Sight, type View } from './Scene';
import { Trouble } from './Trouble';

/** One of the two ways the drive was drawn: where it says COCO was at each scan. `wrong`: the most it was off so far, in metres. */
interface Track { place: Float32Array; heading: Float32Array; wrong: Float32Array }
export interface Drive { scans: number; time: Float32Array; beams: number; ranges: Float32Array; lidar: { angle_min: number; angle_max: number; mount: number[] }; wheels: Track; matched: Track }
type Json = { lidar: Drive['lidar']; time: Packed; ranges: Packed } & Record<'truth' | 'wheels' | 'matched', { place: Packed; heading: Packed }>;

export async function readDrive(j: Json): Promise<Drive> {
  const [time, ranges, truth] = await Promise.all([numbers(j.time), numbers(j.ranges), numbers(j.truth.place)]);
  const track = async ({ place: p, heading: h }: Json['truth']): Promise<Track> => {
    const [place, heading] = await Promise.all([numbers(p), numbers(h)]), wrong = new Float32Array(p.rows);
    for (let i = 0, most = 0; i < p.rows; i++) wrong[i] = most = Math.max(most, Math.hypot(place[2 * i] - truth[2 * i], place[2 * i + 1] - truth[2 * i + 1]));
    return { place, heading, wrong };
  };
  return { scans: j.time.rows, time, beams: j.ranges.columns, ranges, lidar: j.lidar, wheels: await track(j.wheels), matched: await track(j.matched) };
}
/** What this page says about the recording. */
export const DRIVE = { metres: 120, minutes: 7, wheels: 21.6, matched: 0.8 } as const;

const VIEW: View = { x: -8, y: -11, w: 28, h: 22 };

/** Every beam's end so far, drawn where this track says COCO was, in the colour of its moment: a wall that was drawn twice has two colours. A layer keeps what is there already, so a step costs one scan. */
function Drawn({ drive, by, t, name }: { drive: Drive | null | undefined; by: 'wheels' | 'matched'; t: number; name: string }) {
  const layer = useRef<{ canvas: HTMLCanvasElement; upto: number; k: number } | null>(null);
  const draw = (s: Sight) => {
    for (const b of STANDING) s.box(b, css(DARK.blocked, 0.45));
    if (!drive) return;
    const { width, height } = s.g.canvas, { place, heading } = drive[by], { angle_min: from, angle_max: to, mount: [mx, my] } = drive.lidar, last = Math.min(drive.scans - 1, Math.floor(t));
    let l = layer.current;
    if (!l || l.canvas.width !== width || l.canvas.height !== height || l.upto > last) l = layer.current = { canvas: Object.assign(document.createElement('canvas'), { width, height }), upto: -1, k: s.k };
    const g = l.canvas.getContext('2d', { willReadFrequently: true })!, dot = Math.max(1, 1.1 * s.px);
    for (let i = l.upto + 1; i <= last; i++) {
      g.fillStyle = heat(drive.time[i] / drive.time[drive.scans - 1]);
      const x = place[2 * i], y = place[2 * i + 1], a = heading[i], c = Math.cos(a), n = Math.sin(a), ox = x + c * mx - n * my, oy = y + n * mx + c * my;
      for (let b = 0; b < drive.beams; b++) {
        const r = drive.ranges[i * drive.beams + b];
        if (Number.isNaN(r)) continue;
        const w = a + from + (b / (drive.beams - 1)) * (to - from), [u, v] = s.xy([ox + r * Math.cos(w), oy + r * Math.sin(w)]);
        g.fillRect(u - dot / 2, v - dot / 2, dot, dot);
      }
    }
    l.upto = last;
    s.g.drawImage(l.canvas, 0, 0);
    s.line(Array.from({ length: last + 1 }, (_, i) => [place[2 * i], place[2 * i + 1]] as const), [[1.5, faint(DARK.ink, 0.55)]]);
    s.robot([place[2 * last], place[2 * last + 1], heading[last]] as Pose, { least: 15 });
  };
  return <Scene view={VIEW} draw={draw} says={`The Proving Ground from above in grey, and the map that comes out: ${name}.`} />;
}

const SECONDS = 14;
function Watch() {
  const { end } = useChapter(), [near, seen] = useSeen<HTMLDivElement>('500px 0px');
  const [drive, again] = useLoaded(() => file(mappingUrl, (j) => readDrive(j as unknown as Json)), seen);
  const last = drive ? drive.scans - 1 : 0, play = useReplay(last, SECONDS, { onEnd: end }), i = Math.floor(play.t);
  const wrong = (t: Track | undefined) => `${(t ? t.wrong[i] : 0).toFixed(1)} m`;
  return <Band id="watch" runs="STACK" lead="One drive on the Proving Ground, COCO’s test floor. Every dot is where a laser beam ended, and the grey shapes are what really stands there." foot={<>
    <Told before="Look at the grey shapes: do the dots lie on their edges?">The same scans, in two different places.</Told>
    <div>
      <p>On the left each scan is drawn where the wheels said COCO was. On the right COCO first turns and slides each new scan until it fits the earlier ones, and only then draws it. The better it knows its place, the better the map, and the other way round.</p>
      <p className="lesson-source">We <Shown by="s1-tour">recorded this drive</Shown> in the Gazebo simulator, {DRIVE.metres} metres in {DRIVE.minutes} minutes, and our own program drew both maps from it afterwards.</p>
    </div>
  </>}>
    <div className="race" ref={near} data-model="" data-ready={drive ? '' : undefined}>
      <div ref={play.root}>
        {drive === null ? <Trouble says="The recording did not load." again={again} shape="2.6" /> : <Pair sides={[
          { name: 'Trusting the wheels', number: wrong(drive?.wheels), unit: 'off at worst', scene: <Drawn drive={drive} by="wheels" t={i} name="most walls are drawn several times, turned and far from where they are" /> },
          { name: 'Fitting each scan to the last', number: wrong(drive?.matched), unit: 'off at worst', scene: <Drawn drive={drive} by="matched" t={i} name="the walls lie on the real ones, or close to them" /> },
        ]} />}
        <ReplayBar of={play} name="Time" says={(t) => { const s = Math.round(drive?.time[Math.floor(t)] ?? 0); return `${Math.floor(s / 60)} minutes ${s % 60} seconds`; }} />
        <Key says="When a dot was measured" from="at the start" to={`after ${DRIVE.minutes} minutes`} />
      </div>
    </div>
  </Band>;
}

/** What one beam says about a square, and how sure the map may ever be: coco_lab/occgrid.py. */
export const SURE = { ends: 0.85, passes: -0.4, most: 4 } as const;
const add = (n: number, by: number) => Math.max(-SURE.most, Math.min(SURE.most, n + by));
const chance = (n: number) => 100 / (1 + Math.exp(-n));

function Square() {
  const [list, setList] = useState<number[]>([]);
  const n = list.reduce(add, 0), p = Math.round(chance(n)), tone = p / 100, full = Math.abs(n) === SURE.most, x = (v: number) => 20 + ((v + SURE.most) / (2 * SURE.most)) * 332;
  return <figure className="lesson-side sure">
    <div className="sure-square" data-dark={tone < 0.12 || undefined} style={{ background: heat(tone) }}><b>{p}%</b><span>a wall</span></div>
    <svg viewBox="0 0 372 56" role="img" aria-label={`The number is ${n.toFixed(2)}, on a line from minus 4 to plus 4.`}>
      <line x1={x(-4)} x2={x(4)} y1={22} y2={22} /><line x1={x(0)} x2={x(0)} y1={14} y2={30} />
      <path d={`M${x(n)} 22 l-7 -13 h14 z`} />
      {[-4, 0, 4].map((v) => <text key={v} x={x(v)} y={50} textAnchor={v < 0 ? 'start' : v > 0 ? 'end' : 'middle'} dx={v < 0 ? -8 : v > 0 ? 8 : 0}>{v < 0 ? '−4, free' : v > 0 ? '4, a wall' : '0, no idea'}</text>)}
    </svg>
    <div className="sure-keys">
      <button type="button" className="cl-btn cl-btn--line" onClick={() => setList([...list, SURE.ends])}>A beam ends here</button>
      <button type="button" className="cl-btn cl-btn--line" onClick={() => setList([...list, SURE.passes])}>A beam goes through</button>
    </div>
    <figcaption><span role="status">{!list.length ? 'One square of the map. Send some beams at it.' : full ? 'That is as sure as COCO will ever be. More of the same changes nothing.' : `After ${list.length} ${list.length === 1 ? 'beam' : 'beams'}, its number is ${n < 0 ? '−' : ''}${Math.abs(n).toFixed(2)}.`}</span></figcaption>
  </figure>;
}

const COLUMNS = 16, ROWS = 10, FINE = 5;
type Frame = Scenes['scans']['out']['frames'][number];
const FIRST: Cell = [2, 6];
/** COCO's own rule on this room, from the same model (test/v9_chapters.test.ts): how many stops after the first, and how far it drives. */
export const RULE = { stops: 10, metres: 15 } as const;
const driven = (frames: Frame[]) => 0.5 * frames.reduce((n, f) => n + Math.max(0, f.way.length - 1), 0);

function MapIt() {
  const [near, seen] = useSeen<HTMLDivElement>('300px 0px'), [stops, setStops] = useState<Cell[]>([]), [auto, setAuto] = useState(false), [step, setStep] = useState(0);
  const mine = useModel('scans', seen ? { stops } : null), rule = useModel('scans', auto ? { stops: null } : null);
  const frames = (auto ? rule.data : mine.data)?.frames, at = frames && (auto ? Math.min(step, frames.length - 1) : frames.length - 1), frame = frames?.[at!];
  const canvas = useRef<HTMLCanvasElement>(null), done = frame?.done ?? false, trouble = mine.trouble || rule.trouble;
  // COCO's rule goes by itself, a stop at a time
  useEffect(() => {
    if (!auto || !rule.data) return;
    if (reducedMotion()) { setStep(rule.data.frames.length - 1); return; }
    const next = setInterval(() => setStep((n) => n + 1), 700);
    return () => clearInterval(next);
  }, [auto, rule.data]);
  const floor = useMemo<Floor | null>(() => frame ? { width: COLUMNS * FINE, height: ROWS * FINE, kinds: new Uint8Array(frame.map.length) } : null, [frame]);
  useEffect(() => {
    const c = canvas.current;
    if (!c || !floor || !frame) return;
    const painter = new FloorPainter(c, floor), on = ([col, row]: Cell) => [(ROWS - 1 - row) * FINE + 2, col * FINE + 2] as const;
    // what COCO knows, in the colours of the chapter's picture: surely free is blue, surely a wall red
    [...frame.map].forEach((k, i) => { if (k === '0') painter.paint(i, heatRgb(0), 0.5); else if (k === '1') painter.paint(i, heatRgb(1), 1); });
    const draw = () => {
      const pen = painter.draw({ top: 0, left: 0, rows: ROWS * FINE });
      if (!pen) return;
      if (!frame.done) for (const e of frame.edges) pen.dot(on(e), 4, DARK.ink);
      if (frame.way.length > 1) pen.line(frame.way.map(on), PATH);
      pen.coco(on(frame.stop), 24);
    };
    draw();
    const size = new ResizeObserver(draw);
    size.observe(c);
    return () => size.disconnect();
  }, [floor, frame]);
  const open = useMemo(() => new Set(frame?.open.map((c) => c.join())), [frame]);
  const go = (cell: Cell, first: boolean) => { if (first && !auto && mine.fresh && !done && open.has(cell.join()) && cell.join() !== frame!.stop.join()) setStops([...stops, cell]); };
  const again = () => { setAuto(false); setStep(0); setStops([]); };
  const n = at ?? 0, metres = frames ? driven(frames.slice(0, n + 1)) : 0;
  const says = () => {
    if (!frame) return '';
    if (auto) return done ? `Always to the nearest dot: ${n} stops and ${metres} metres. It is a simple rule, and not the best one.` : 'COCO always drives to the nearest dot.';
    if (!done) return n ? 'Dark is what COCO has not seen. Send it on.' : 'Press a blue square, and COCO drives there and looks around.';
    return n < RULE.stops ? `The room is mapped. You needed ${n} stops, and COCO’s own rule needs ${RULE.stops}.` : `The room is mapped, in ${n} stops. COCO’s own rule needs ${RULE.stops}. Can you do better?`;
  };
  return <div className="lesson-bench" ref={near} data-model="" data-ready={frame ? '' : undefined}>
    <figure>
      {trouble ? <Trouble says={trouble} again={mine.trouble ? mine.again : rule.again} shape="1.6" /> : <GridTouch columns={COLUMNS} rows={ROWS} name="The room, square by square" onCell={go}
        says={(c) => `Column ${c[0] + 1}, row ${c[1] + 1}, ${c.join() === (frame?.stop ?? FIRST).join() ? 'COCO' : open.has(c.join()) ? (frame!.edges.some((e) => e.join() === c.join()) ? 'free, at the edge of the map' : 'free') : 'not known to be free'}`}>
        <canvas ref={canvas} style={{ aspectRatio: `${COLUMNS} / ${ROWS}` }} role="img" aria-label="The map so far, with COCO on it" /></GridTouch>}
      <figcaption>The map that COCO’s model draws here. Blue is free, red is a wall, and a dot is free floor next to something it has not seen. This laser reaches only 2.5 metres, to make it harder.</figcaption>
    </figure>
    <div className="lesson-dial">
      <dl className="lesson-figures lesson-tally">
        <dt>Stops</dt><dd data-testid="map-stops">{n}</dd><dt>Driven</dt><dd>{metres.toFixed(1)} m</dd><dt>Floor on the map</dt><dd>{frame && `${Math.round(100 * frame.floor)}%`}</dd>
      </dl>
      <button type="button" className="cl-btn cl-btn--line" onClick={() => { if (auto || done) again(); else { setAuto(true); setStep(0); } }}>{auto || done ? 'Map it yourself' : 'Let COCO do it'}</button>
      <div className="lesson-says"><p role="status" data-testid="map-says">{says()}</p></div>
    </div>
  </div>;
}

export default function Mapping({ at }: { at?: string | null }) {
  return <Chapter id="chicken-and-egg" at={at} on="Watch one drive, drawn twice"
    ask={{ title: 'To draw a map, COCO must know where it is. To know where it is, it needs a map. How does it solve this?', answer: 1, order: [2, 0, 3, 1], options: [
      { says: 'It can’t. It needs satellites, like a phone', chose: 'You said that it needs a satellite.', why: 'Satellites don’t reach well into a building, and they are metres off. COCO’s own laser does better.' },
      { says: 'It works out both at the same time', chose: 'You were right: both at the same time.', why: 'Every scan is first fitted to the map so far, which tells COCO where it is. Then it is added to the map.' },
      { says: 'It draws the whole map first, standing still', chose: 'You said that it draws the map first.', why: 'From one place it sees only what is not hidden behind something else, as in the last chapter. It has to move.' },
      { says: 'It guesses the map, and never corrects it', chose: 'You said that it guesses.', why: 'It does start with a rough guess, from its wheels. But then it corrects it with every scan.' },
    ] }}
    rest={<>
      <Watch />
      <Parts>
        <Part id="why">
          <p>A single beam can be wrong: someone walked by, or it just brushed an edge. So COCO never says “this is a wall”. It keeps a number for every square of the map. If a beam ends in the square, the number goes up by <Shown by="occgrid-params">{SURE.ends}</Shown>. If a beam goes through it, it goes down by {Math.abs(SURE.passes)}. At 0, COCO has no idea.</p>
          <p>This number is called the log-odds. Its great advantage: to take in another beam, COCO only has to add.</p>
          <Square />
          <OneMore ask={{ title: `Why does COCO stop counting at ${SURE.most}?`, answer: 1, counts: true, order: [0, 2, 1, 3], options: [
            { says: 'To save memory', chose: 'That is not the reason.', why: 'A larger number takes no more room in the computer. Think of what happens when the world changes.' },
            { says: 'So that it can change its mind when something is moved', chose: 'Right.', why: 'A wall seen a thousand times would otherwise need more than two thousand beams through it before COCO stops believing in it. Like this, ten are enough.' },
            { says: 'Because nothing can be more than 100% sure', chose: 'That is not the reason.', why: 'It is true, but the number can grow for ever without the chance ever reaching 100%. Try it above: at 4 it is 98%.' },
            { says: 'To make the map look nicer', chose: 'That is not the reason.', why: 'The map would look the same. Think of what happens when something is moved.' },
          ] }} />
        </Part>
        <Part id="explore" runs="MODEL">
          <p>On the drive above, somebody had chosen the route. If nobody does, COCO has to decide for itself where to look next. The best places are at the edge of what it knows: free floor with something unseen right next to it.</p>
          <p><b>Your task: map the whole room with fewer stops than COCO’s own rule.</b> It always drives to the nearest edge, and it needs {RULE.stops} stops.</p>
          <MapIt />
        </Part>
        <Part id="ros2">
          <p>Doing both at once has a name: SLAM, for simultaneous localisation and mapping. ROS 2 has ready-made programs for it. We gave two of them, <Shown by="slam-toolbox">slam_toolbox</Shown> and Cartographer, the drive that you just saw. slam_toolbox drew a map that scores <Shown by="s1-tour">93 out of 100</Shown>, and ours above scores 66. (100 means that every wall is within 10&nbsp;cm of the real one, and none is made up.)</p>
          <p>One result surprised us. When COCO comes back to a place it knows, such a program can notice and bend the whole map straight. That should help. On a second drive it <Shown by="loop-backends">made slam_toolbox’s map much worse</Shown>, 40 instead of 90, three times out of three. We don’t know why.</p>
          <p>Cartographer’s maps were worse with it on both drives, every time: <Shown by="loop-backends">17 to 19 with it, 88 to 91 without</Shown>.</p>
        </Part>
        <End />
      </Parts>
    </>}>
    <p>One scan only shows what COCO sees from where it stands. To get a map of a whole building, it drives around and puts the scans together like the pieces of a panorama.</p>
    <p>But every scan has to go in the right place, and as you saw in chapter&nbsp;1, COCO only roughly knows where it is.</p>
  </Chapter>;
}
