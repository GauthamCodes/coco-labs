// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: chapter 6, "Keeping away from walls": the same trip with and without a soft edge round everything, what one square
 * costs, the two numbers that shape the edge (the course's exercise, m2-tune-clearance), and 44 millimetres.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { css, DARK, faint, PAPER, type RGB } from '../design/brush';
import { FloorPainter, type Crop, type Floor, type Pen } from '../design/search_race';
import { useSeen } from '../home/useSeen';
import { reducedMotion } from '../prefs';
import { Band, Chapter, End, Part, Parts, Shown, Told, useChapter } from './Chapter';
import { bytes, file, useLoaded, walk } from './data';
import wallsUrl from './data/walls.json?url';
import { Dial } from './Dial';
import { Mud } from './Mud';
import { Pair, ReplayBar, useReplay } from './Replay';
import { Scene, type View } from './Scene';
import { Trouble } from './Trouble';
import { useCheck } from './useCheck';

const LESSON = 'why-paths-keep-distance';
export const EXERCISE = 'm2-tune-clearance';
/** COCO taken as a circle, and how far the soft edge reaches at most, in centimetres. */
export const EDGE = { body: 25, reach: 100 } as const;
/** The exercise's limits: how much more distance to the shelves in total, and how much longer each path may be. */
export const LIMITS = { distance: 1.1, longer: 1.25 } as const;

export interface Trip { metres: number; closest: number; mean: number; squares: number; path: [number, number][] }
export interface Edges { floor: Floor; /** how far each square is from the next shelf or wall, in centimetres */ near: Uint8Array; steep: number[]; weight: number[]; runs: Trip[][][] }
type Json = { width: number; height: number; steep: number[]; weight: number[]; near: string; runs: [number, number, number, number, number, string][][][] };

export async function readEdges(j: Json): Promise<Edges> {
  const near = await bytes(j.near, j.width * j.height), kinds = near.map((d) => (d === 0 ? 3 : d < 30 ? 2 : 0));   // the next square's middle is 10 cm on
  return { floor: { width: j.width, height: j.height, kinds }, near, steep: j.steep, weight: j.weight,
    runs: j.runs.map((row) => row.map((trips) => trips.map(([metres, closest, mean, squares, first, steps]) => ({ metres, closest, mean, squares, path: walk(first, steps, j.width) })))) };
}
const load = () => file(wallsUrl, (j) => readEdges(j as unknown as Json));

const SOFT: RGB = [104, 118, 128];
/** How much a step costs more than its length, this far from a shelf: the model's own formula (costmap.py, planner_astar.py). */
export const extra = (cm: number, steep: number, weight: number) => (cm <= EDGE.body || cm > EDGE.reach ? 0 : (weight * Math.trunc(252 * Math.exp((-steep * (cm - EDGE.body)) / 100))) / 252);

/** The Depot with this soft edge: the lighter a square, the more it costs. */
function paintEdge(p: FloorPainter, { near }: Edges, steep: number, weight: number) {
  const by = Array.from({ length: 256 }, (_, cm): RGB => { const e = extra(cm, steep, weight), a = e / (e + 1.5), f = DARK.free; return [0, 1, 2].map((i) => Math.round(f[i] + (SOFT[i] - f[i]) * a)) as unknown as RGB; });
  near.forEach((cm, i) => { if (cm >= 30 && cm <= EDGE.reach) p.paint(i, by[cm]); });
}

function EdgeMap({ edges, steep, weight, crop, columns, mark, says }: { edges: Edges | null | undefined; steep: number; weight: number; crop: Crop; columns: number; mark: (pen: Pen) => void; says: string }) {
  const canvas = useRef<HTMLCanvasElement>(null), painter = useRef<FloorPainter | null>(null), latest = useRef(mark);
  latest.current = mark;
  const draw = useCallback(() => { const pen = painter.current?.draw(crop); if (pen) latest.current(pen); }, [crop]);
  useEffect(() => {
    if (!edges) return;
    painter.current ??= new FloorPainter(canvas.current!, edges.floor);
    paintEdge(painter.current, edges, steep, weight);
    draw();
    const size = new ResizeObserver(draw);
    size.observe(canvas.current!);
    void document.fonts.load('500 14px Barlow').then(draw);
    return () => size.disconnect();
  }, [edges, steep, weight, draw]);
  useEffect(draw);
  return <div className="scene"><canvas ref={canvas} role="img" aria-label={says} style={{ aspectRatio: `${columns} / ${crop.rows}` }} /></div>;
}

/** The two edges that the band compares, on the exercise's first trip: indices into steep and weight. */
const BARE = [3, 0] as const, SOFTER = [3, 5] as const;
/** What this page says about them. */
export const TWO = { bare: { metres: 19.5, cm: 5 }, soft: { metres: 22.9, cm: 74 }, steep: 5, weight: 5 } as const;
const CROP: Crop = { top: 140, left: 246, rows: 188 }, COLUMNS = 252;

function Watch() {
  const { end } = useChapter(), [near, seen] = useSeen<HTMLDivElement>('500px 0px'), [edges, again] = useLoaded(load, seen);
  const sides = useMemo(() => edges && [BARE, SOFTER].map(([k, w]) => {
    const { path, metres } = edges.runs[k][w][0], far: number[] = [0], least: number[] = [];
    path.forEach(([r, c], i) => {
      if (i) far.push(far[i - 1] + 0.1 * Math.hypot(r - path[i - 1][0], c - path[i - 1][1]));
      least.push(Math.min(least[i - 1] ?? Infinity, edges.near[r * edges.floor.width + c] - EDGE.body));
    });
    return { path, metres, far, least, steep: edges.steep[k], weight: edges.weight[w] };
  }), [edges]);
  const play = useReplay(sides ? Math.max(...sides.map((s) => s.metres)) : 0, 9, { onEnd: end });
  const side = (n: 0 | 1) => {
    const s = sides?.[n], i = s ? Math.max(0, s.far.findLastIndex((d) => d <= play.t + 1e-6)) : 0, there = Boolean(s && i === s.path.length - 1), next = s?.path[Math.min(s.path.length - 1, i + 1)], prev = s?.path[Math.max(0, i - 1)];
    const says = n ? 'The path keeps to the middle of the open floor.' : 'The path cuts every corner close to the shelves.';
    return { name: n ? 'With a soft edge' : 'Only the walls count', number: s ? `${s.least[i]} cm` : '0 cm', unit: 'from a shelf, at the closest', more: there ? `${s!.metres.toFixed(1)} m long` : undefined,
      scene: <EdgeMap edges={edges} steep={s?.steep ?? 5} weight={s?.weight ?? 0} crop={CROP} columns={COLUMNS} says={`Part of the Depot from above. ${says}`} mark={(pen) => {
        if (!s) return;
        pen.line(s.path.slice(0, i + 1), [[3, DARK.path]]);
        pen.ring(s.path[s.path.length - 1]);
        pen.coco(s.path[i], 17, { heading: Math.atan2(prev![0] - next![0], next![1] - prev![1]) });
      }} /> };
  };
  return <Band id="watch" lead="One trip through the Depot, planned twice. On the right, squares near a shelf cost extra: the lighter, the more." foot={<>
    <Told before="Watch how close each COCO comes to the corners.">With a soft edge, the path stays well clear of the corners.</Told>
    <div>
      <p>The shortest path is {TWO.bare.metres} metres long, but at one point COCO has only {TWO.bare.cm} centimetres to spare. The other one is {(TWO.soft.metres - TWO.bare.metres).toFixed(1)} metres longer, and never comes closer than {TWO.soft.cm} centimetres.</p>
      <p className="lesson-source">COCO’s model planned both, treating the robot as a circle 50 centimetres across.</p>
    </div>
  </>}>
    <div className="race" ref={near} data-model="" data-ready={edges ? '' : undefined}><div ref={play.root}>
      {edges === null ? <Trouble says="The two paths did not load." again={again} shape="2.2" /> : <Pair sides={[side(0), side(1)]} />}
      <ReplayBar of={play} name="Metres driven" step={0.1} says={(t) => `${t.toFixed(1)} metres driven`} />
    </div></div>
  </Band>;
}

/** The floor beside a wall from above, and over it what a step costs there. */
function CostFigure() {
  const view: View = { x: -0.12, y: -0.52, w: 1.24, h: 1.42 }, top = 0.78, at = (cm: number) => top * Math.exp((-10 * (cm - 25)) / 100);
  return <figure className="lesson-side">
    <Scene page view={view} says="A wall from above with COCO beside it, and over it a curve: forbidden up to 25 centimetres from the wall, then an extra cost that falls quickly and ends at one metre." draw={(s) => {
      const band = css(s.colours.blocked), soft = css(s.colours.near);
      for (let cm = 25; cm < 100; cm++) s.box([cm / 100, -0.52, 0.011, 0.46], css([Math.round(233 - 38 * Math.exp((-10 * (cm - 25)) / 100)), Math.round(237 - 34 * Math.exp((-10 * (cm - 25)) / 100)), Math.round(239 - 31 * Math.exp((-10 * (cm - 25)) / 100))]));
      s.box([0, -0.52, 0.25, 0.46], band);
      s.box([-0.12, -0.52, 0.12, 1.42], css(s.colours.wall));
      s.robot([0.25, -0.29, Math.PI / 2]);
      s.line([[0, 0], [1.12, 0]], [[1, s.colours.ink]]);
      s.box([0, 0, 0.25, top], soft);
      s.area([[0.25, 0], ...Array.from({ length: 76 }, (_, i) => [0.25 + i / 100, at(25 + i)] as const), [1, 0]], faint(PAPER.known, 0.16));
      s.line(Array.from({ length: 76 }, (_, i) => [0.25 + i / 100, at(25 + i)] as const), [[2.5, s.colours.known]]);
      s.line([[0.25, 0], [0.25, top]], [[1.5, s.colours.ink]]);
      s.word('too close', [0.125, 0.45], 'center');
      s.word('extra cost', [0.5, 0.2], 'left', { colour: s.colours.known });
      for (const [x, t] of [[0.25, '25 cm'], [1, '1 m']] as const) s.word(t, [x, 0], x < 0.5 ? 'left' : 'right', { colour: s.colours.quiet, by: [x < 0.5 ? 6 : -4, -11] });
    }} />
    <figcaption>What a square costs, by its distance from a wall. COCO’s middle can’t come closer than 25&nbsp;cm.</figcaption>
  </figure>;
}

const DEPOT: Crop = { top: 2, left: 2, rows: 324 }, DEPOT_COLUMNS = 482;
const percent = (r: number) => `${Math.round(100 * r)}%`;
export const compare = (now: Trip[], bare: Trip[]) => ({ distance: now.reduce((n, t) => n + t.mean, 0) / bare.reduce((n, t) => n + t.mean, 0), longer: Math.max(...now.map((t, i) => t.metres / bare[i].metres)) });

function Tune() {
  const [near, seen] = useSeen<HTMLDivElement>('500px 0px'), [edges, again] = useLoaded(load, seen);
  const [k, setK] = useState(5), [w, setW] = useState(0), says = useRef<HTMLDivElement>(null);
  const check = useCheck<{ params: { cost_scaling_factor: number; cost_weight: number } }>(EXERCISE, LESSON, seen, 'Testing your edge on six trips.');
  // the first slider goes from steep to gentle: to the right the edge gets wider
  const steep = edges?.steep[edges.steep.length - 1 - k] ?? 3, weight = edges?.weight[w] ?? 0;
  const now = edges?.runs[edges.steep.length - 1 - k][w], bare = edges?.runs[0][0], c = now && bare && compare(now, bare);
  const advice = () => {
    if (!c) return '';
    if (w === 0) return 'No square costs more than another yet, so these are the shortest paths. Raise the price.';
    if (c.longer > LIMITS.longer) return 'One path is now too long. Lower the price.';
    if (c.distance < LIMITS.distance) return `Only ${percent(c.distance - 1)} more room. Make the edge wider, or raise the price.`;
    return `${percent(c.distance - 1)} more room. Does this edge also work on trips you can’t see?`;
  };
  const press = () => { says.current?.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' }); void check.test({ params: { cost_scaling_factor: steep, cost_weight: weight } }); };
  const verdict = () => {
    const g = check.found!.grade!, worst = (id: string, which?: string) => g.results.filter((r) => r.check === id && !r.passed && (!which || r.which === which)).map((r) => Number(r.measured));
    if (g.passed) return 'You kept more room on three trips that you had never seen, for paths that are not much longer.';
    if (worst('ratio_max').length) return `One path is ${percent(Math.max(...worst('ratio_max')) - 1)} longer than the shortest. The limit is 25%.`;
    if (worst('sum_ratio_min').length) return `It keeps only ${percent(Math.min(...worst('sum_ratio_min')) - 1)} more room. It should be 10%.`;
    return 'On one trip it found no path.';
  };
  return <div className="lesson-bench" ref={near} data-model="" data-ready={edges ? '' : undefined}>
    <figure>
      {edges === null ? <Trouble says="The three trips did not load." again={again} shape="1.49" /> : <EdgeMap edges={edges} steep={steep} weight={weight} crop={DEPOT} columns={DEPOT_COLUMNS} says="The Depot from above, with three trips. The more the edge counts, the farther the paths stay from the shelves." mark={(pen) => {
        now?.forEach(({ path }) => pen.line(path, [[2.5, DARK.path]]));
        now?.forEach(({ path }) => { pen.ring(path[path.length - 1]); pen.coco(path[0], 15); });
      }} />}
      <figcaption>The Depot, with COCO at the start of three trips. The lighter a square, the more it costs.</figcaption>
    </figure>
    <div className="lesson-dial">
      <Dial name="The extra cost halves every" value={k} min={0} max={(edges?.steep.length ?? 8) - 1} step={1} shown={`${Math.round((100 * Math.LN2) / steep)} cm`} ends={['a thin edge', 'a wide one']} onChange={(v) => { setK(v); check.clear(); }} testid="cost_scaling_factor" />
      <Dial name="The closest squares cost" value={w} min={0} max={(edges?.weight.length ?? 9) - 1} step={1} shown={`${1 + weight}×`} says={`${1 + weight} times as much`} ends={['no more', '21 times as much']} onChange={(v) => { setW(v); check.clear(); }} testid="cost_weight" />
      <dl className="lesson-figures lesson-tally walls">
        <dt>Room to the shelves</dt><dd>{c && (c.distance - 1 < 0.005 ? 'as before' : `+${percent(c.distance - 1)}`)}</dd>
        <dt>Longest detour</dt><dd>{c && (c.longer - 1 < 0.005 ? 'none' : `+${percent(c.longer - 1)}`)}</dd>
      </dl>
      <button type="button" className={check.passed ? 'cl-btn cl-btn--line' : 'cl-btn'} data-testid="check" aria-disabled={check.doing ? true : undefined} onClick={press}>{check.doing ? 'Testing' : 'Test it on three more trips'}</button>
      <div className="lesson-says" ref={says}><div role="status">{check.doing ? <p>{check.doing}{check.seconds > 3 && <span aria-hidden="true"> {check.seconds} seconds so far.</span>}</p> : check.found?.trouble ? <p>{check.found.trouble}</p>
        : check.found?.grade && <div data-testid="check-result"><p data-testid="verdict" data-passed={String(check.found.grade.passed)} data-digest={check.found.grade.digest}><b>{check.found.grade.passed ? 'It passes.' : 'It does not pass.'}</b> {verdict()}</p></div>}</div>
        {!check.doing && !check.found && <p>{advice()}</p>}</div>
    </div>
  </div>;
}

/** The fetch that hung (docs/agents/C2-NAV.48_RESULTS.md), in millimetres from COCO's middle, and the runs after the change (C2-NAV.49). */
export const STUCK = { planner: 206, stop: 250, was: 248.6, seconds: 595.5, runs: 12, closest: 289 } as const;

function GapFigure() {
  const view: View = { x: -30, y: 0, w: 372, h: 210 };
  return <figure className="lesson-side">
    <Scene page view={view} says={`A wall, and three distances from it: the planner stays ${STUCK.planner} millimetres away, the safety stop acts within ${STUCK.stop}, and COCO’s middle was at ${STUCK.was}.`} draw={(s) => {
      s.box([-30, 0, 30, 210], css(s.colours.wall));
      s.box([0, 130, STUCK.planner, 34], css(s.colours.blocked)); s.box([0, 70, STUCK.stop, 34], css(s.colours.blocked));
      s.box([STUCK.planner, 130, STUCK.stop - STUCK.planner, 34], faint(DARK.path, 0.3));
      s.word('the planner keeps out', [8, 147], 'left'); s.word('the safety stop acts', [8, 87], 'left');
      s.line([[STUCK.was, 30], [STUCK.was, 182]], [[2, s.colours.ink]]); s.dot([STUCK.was, 30], 4, s.colours.ink);
      s.word('COCO’s middle', [STUCK.was, 30], 'right', { by: [-9, 0] });
      s.word(`${STUCK.planner} mm`, [STUCK.stop, 147], 'left', { colour: s.colours.quiet, by: [9, 0] }); s.word(`${STUCK.stop} mm`, [STUCK.stop, 87], 'left', { colour: s.colours.quiet, by: [9, 0] });
    }} />
    <figcaption>COCO stood where its planner said go and its safety stop said no.</figcaption>
  </figure>;
}

export default function Walls({ at }: { at?: string | null }) {
  return <Chapter id={LESSON} at={at} on="Give the walls a soft edge"
    picture={{ alt: 'COCO beside a shelf in the Depot. The floor along the shelf is blue, strongest at its foot and fading out into the aisle.', caption: 'The closer to the shelf, the more a square costs. COCO pays it only when there is no better way.' }}
    ask={{ title: 'Suppose a planner avoids only the walls themselves. Where does its path run in a wide aisle?', answer: 1, order: [0, 2, 1, 3], options: [
      { says: 'Down the middle', chose: 'You said down the middle.', why: 'You would drive there. But the planner only wants the shortest path, and that one cuts every corner.' },
      { says: 'Close along the walls, round every corner', chose: 'You were right.', why: 'The shortest path is like a string pulled tight. It touches every corner that it goes round.' },
      { says: 'Somewhere, by chance', chose: 'You said by chance.', why: 'There is no chance in it: of all paths it takes the shortest. That one touches the corners.' },
      { says: 'Always half a metre from the walls', chose: 'You said half a metre away.', why: 'It would have to be told to. If only the walls themselves count, a square beside a wall is as good as any other.' },
    ] }}
    rest={<>
      <Watch />
      <Parts>
        <Part id="why">
          <p>Every step has a price. Normally that is its length. Near a wall the price goes up, and the planner, which always looks for the cheapest path, goes there only if everything else costs more.</p>
          <p>Closer than 25&nbsp;centimetres COCO could touch the wall, so those squares are forbidden. From there the extra cost <Shown by="inflation-formula">falls off quickly</Shown>, and a metre away it is gone.</p>
          <CostFigure />
          <p>A map with a price on every square is called a costmap. COCO’s computer updates it whenever its laser sees something new.</p>
          <p className="lesson-source">In our model a step costs its length times <Shown by="cost-model">one plus the extra</Shown>.</p>
        </Part>
        <Part id="tune">
          <p>Two numbers shape the edge: how quickly the extra cost falls off, and how high it starts. Too low, and nothing changes. Too high, and COCO takes long detours without gaining any room.</p>
          <p><b>Your task: find an edge that gives COCO at least 10% more room, with no path more than 25% longer.</b> Then test it on three trips you can’t see. If that was easy: 18% more room is possible for paths only 4% longer.</p>
          <Tune />
        </Part>
        <Part id="mud">
          <p>A square can cost more for any reason. Mud, a steep ramp, an aisle where people walk: give those squares a higher price, and the planner weighs them against the longer way round.</p>
          <p><b>Your task: be the planner once.</b> Take COCO to the ring as cheaply as you can.</p>
          <Mud />
        </Part>
        <Part id="ros2">
          <p>In ROS 2 the soft edge is one of the layers of Nav2’s costmap. Unless you change it, it reaches <Shown by="inflation-defaults">55&nbsp;centimetres</Shown>, and the extra cost halves every 7. Our model uses the same formula. On COCO’s real map, its paths cost <Shown by="smac-raw">exactly as much as Nav2’s</Shown> in all 36 cases that can be compared.</p>
          <p>These numbers matter more than you might think. On one fetch in Gazebo, COCO <Shown file="docs/agents/C2-NAV.48_RESULTS.md">stood still for ten minutes</Shown> beside a pillar. Its planner thought it could pass with its middle {STUCK.planner}&nbsp;millimetres away. Its safety stop, a separate program, stops the wheels as soon as anything is within {STUCK.stop}. COCO was at {STUCK.was}.</p>
          <GapFigure />
          <p>We made the forbidden part wider than the stop. In the {STUCK.runs} fetches since, <Shown file="docs/agents/C2-NAV.49_RESULTS.md">it has not happened again</Shown>. But none of them came that close to the pillar, so the change has not really been put to the test.</p>
        </Part>
        <End />
      </Parts>
    </>}>
    <p>To its planner, COCO is a point. The planner knows which squares are free, and looks for the cheapest path across them.</p>
    <p>But COCO is not a point. It is 31&nbsp;centimetres wide, it never drives exactly where it means to, and a shelf doesn’t move out of the way.</p>
  </Chapter>;
}
