// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: chapter 8, "When the way is blocked": a person stops on COCO's path, recorded in Gazebo, and two searches look for
 * a new one: A* from the beginning, and D* Lite by repairing the old search. Then the reader blocks a path.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { DARK, faint, PATH, PATH_OVER } from '../design/brush';
import { Key, Scale } from '../design/Scale';
import { heatRgb } from '../design/turbo';
import { FloorPainter, FRESH, type Crop, type Floor, type Pen } from '../design/search_race';
import { useSeen } from '../home/useSeen';
import { Band, Chapter, End, OneMore, Part, Parts, Shown, Told, useChapter } from './Chapter';
import { bytes, file, numbers, useLoaded, type Packed } from './data';
import blockedUrl from './data/blocked.json?url';
import { Pick } from './Dial';
import { GridTouch } from './GridTouch';
import { useModel, type Cell } from './model';
import { Pair, ReplayBar, useReplay } from './Replay';
import { Trouble } from './Trouble';

type Square = readonly [number, number];
interface Search { seen: Uint32Array; path: Square[] }
export interface Block { before: Floor; after: Floor; start: Square; goal: Square; plan: Square[]; first: number; cost: number; known: number; again: Search; repair: Search; worlds: number[]; replans: [number, number] }
type Json = Omit<Block, 'before' | 'after' | 'start' | 'goal' | 'plan' | 'again' | 'repair'> & { width: number; height: number; before: string; after: string; start: number; goal: number; plan: number[] } & Record<'again' | 'repair', { seen: Packed; path: number[] }>;

export async function readBlock(j: Json): Promise<Block> {
  const { width, height } = j, n = width * height, at = (i: number): Square => [Math.floor(i / width), i % width];
  const floor = async (text: string): Promise<Floor> => ({ width, height, kinds: await bytes(text, n) }), search = async ({ seen, path }: Json['again']): Promise<Search> => ({ seen: Uint32Array.from(await numbers(seen)), path: path.map(at) });
  return { ...j, before: await floor(j.before), after: await floor(j.after), start: at(j.start), goal: at(j.goal), plan: j.plan.map(at), again: await search(j.again), repair: await search(j.repair) };
}
/** What this page says about the recording. */
export const BLOCK = { again: 1114, repair: 3209, cost: 160.6, first: 151, known: 72, less: 191, worlds: 200, half: 0.59 } as const;

const N = (n: number) => n.toLocaleString('en-US');
/** The squares looked at a moment ago are nearly white. */
const NOW = 40;

/** A floor, the squares a search has looked at so far, in the colour of when it did (`of`: the last turn on the scale), and the path when it has found one. */
function Looked({ floor, seen, t, of, crop, columns, mark, says }: { floor: Floor | undefined; seen: ArrayLike<number> | undefined; t: number; of: number; crop: Crop; columns: number; mark: (pen: Pen, done: boolean) => void; says: string }) {
  const canvas = useRef<HTMLCanvasElement>(null), latest = useRef(mark);
  latest.current = mark;
  useEffect(() => {
    if (!floor) return;
    const painter = new FloorPainter(canvas.current!, floor), n = seen ? Math.min(seen.length, Math.floor(t)) : 0, done = Boolean(seen && n >= seen.length);
    for (let i = 0; i < n; i++) { if (!done && i >= n - NOW) painter.paint(seen![i], FRESH, 1); else painter.paint(seen![i], heatRgb(i / Math.max(1, of - 1))); }
    const draw = () => { const pen = painter.draw(crop); if (pen) latest.current(pen, done); };
    draw();
    const size = new ResizeObserver(draw);
    size.observe(canvas.current!);
    return () => size.disconnect();
  }, [floor, seen, t, of, crop]);
  return <div className="scene"><canvas ref={canvas} role="img" aria-label={says} style={{ aspectRatio: `${columns} / ${crop.rows}` }} /></div>;
}

const ALL: Crop = { top: 0, left: 0, rows: 67 };
function Watch() {
  const { end } = useChapter(), [near, seen] = useSeen<HTMLDivElement>('500px 0px');
  const [data, again] = useLoaded(() => file(blockedUrl, (j) => readBlock(j as unknown as Json)), seen);
  const play = useReplay(data?.repair.seen.length ?? 0, 9, { onEnd: end });
  const side = (id: 'again' | 'repair', name: string) => {
    const s = data?.[id], n = Math.min(s?.seen.length ?? 0, Math.floor(play.t));
    return { name, number: N(n), unit: 'squares checked', more: s && play.t >= s.seen.length ? `path cost ${data.cost}` : undefined, scene: <Looked floor={data?.after} seen={s?.seen} t={play.t} of={BLOCK.repair} crop={ALL} columns={177}
      says={`A strip of floor from above. A person stands on the straight path from COCO to its goal. ${id === 'again' ? 'A* looks at a patch around the person.' : 'D* Lite looks at a much larger patch, from the goal back to COCO.'}`} mark={(pen, done) => {
        pen.line(data!.plan, [[2, faint(DARK.path, 0.5)]], [5, 5]);
        if (done) pen.line(s!.path, PATH_OVER);
        pen.ring(data!.goal); pen.coco(data!.start, 17);
      }} /> };
  };
  return <Band id="watch" lead="COCO is on its way along the dashed line when a person walks onto it and stops. The grey shape is how COCO’s laser saw them. Both searches start now." foot={<>
    <Told before="A new path appears when a search has found it.">Here, searching again was less work.</Told>
    <div>
      <p>Both new paths cost the same, {BLOCK.cost}. But the repair checked nearly three times as many squares. Only {BLOCK.known} of its {N(BLOCK.repair)} squares had been checked before: the first plan was a straight line, so there was next to nothing to reuse.</p>
      <p className="lesson-source">We <Shown by="experiment-c">saved COCO’s own two maps</Shown> in the Gazebo simulator, just before the person stopped and just after, and ran our two searches on them.</p>
    </div>
  </>}>
    <div className="race" ref={near} data-model="" data-ready={data ? '' : undefined}><div ref={play.root}>
      {data === null ? <Trouble says="The two maps did not load." again={again} shape="5" /> : <Pair sides={[side('again', 'Search again (A*)'), side('repair', 'Repair the old search (D* Lite)')]} />}
      <ReplayBar of={play} name="Squares checked" says={(t) => `A* has checked ${N(Math.min(Math.floor(t), data?.again.seen.length ?? 0))} squares, D* Lite ${N(Math.floor(t))}`} />
      <Scale title="When a square was checked" says={`The colours of the squares: blue was checked first, red last. The longer search checks ${N(BLOCK.repair)}.`} ticks={[{ name: 'first', at: 0 }, { name: N(BLOCK.again), at: BLOCK.again / BLOCK.repair }, { name: N(BLOCK.repair), at: 1 }]} />
      <ul className="race-key"><li><i data-k="now" />checking now</li><li><i data-k="path" />path</li><li><i data-k="near" />costs extra</li><li><i data-k="blocked" />too tight for COCO</li></ul>
    </div></div>
  </Band>;
}

/** 200 worlds as dots, each where its repair stands: left of the line it was less work than starting again. */
function Worlds() {
  const [near, seen] = useSeen<HTMLElement>('500px 0px'), [data] = useLoaded(() => file(blockedUrl, (j) => readBlock(j as unknown as Json)), seen);
  const from = 0.2, step = 0.05, w = 8.6, x = (v: number) => ((v - from) / step) * w, bins = new Map<number, number>();
  const dots = (data?.worlds ?? []).map((v) => { const b = Math.floor((v - from) / step + 1e-9), k = bins.get(b) ?? 0; bins.set(b, k + 1); return { cx: (b + 0.5) * w, cy: 214 - 8.4 * k, dear: v >= 1 }; });
  return <figure className="lesson-side worlds" ref={near}>
    <svg viewBox="-6 -44 372 306" role="img" aria-label={`200 dots, one for each world, by how much work the repair was compared with searching again. ${BLOCK.less} of them are left of the line: less work.`}>
      <line x1={0} x2={360} y1={220} y2={220} /><line x1={x(1)} x2={x(1)} y1={-20} y2={228} />
      {dots.map((d, i) => <circle key={i} cx={d.cx} cy={d.cy} r={3.5} data-dear={d.dear ? '' : undefined} />)}
      <text x={x(1) - 8} y={-26} textAnchor="end">less work</text><text x={x(1) + 8} y={-26}>more work</text>
      {[0.5, 1, 1.5, 2].map((v) => <text key={v} x={x(v)} y={244} textAnchor="middle" data-quiet="">{v === 1 ? 'the same' : v === 0.5 ? 'half' : v === 2 ? 'twice' : '1½ times'}</text>)}
    </svg>
    <figcaption>{BLOCK.worlds} random worlds, one dot each: all the work of repairing, compared with searching again every time.</figcaption>
  </figure>;
}

const COLUMNS = 32, ROWS = 20, FROM: Cell = [1, 4], TO: Cell = [30, 16];
/** Shelves on the reader's floor: model.py's SHELVES, [first column, first row from the bottom, columns, rows]. */
export const SHELVES = [5, 11, 17, 23].flatMap((c) => [2, 12].map((r) => [c, r, 2, 7] as const));
const onShelf = ([c, r]: Cell) => SHELVES.some(([a, b, w, h]) => c >= a && c < a + w && r >= b && r < b + h);
const FLOOR: Crop = { top: 0, left: 0, rows: ROWS };

function Block() {
  const [near, seen] = useSeen<HTMLDivElement>('300px 0px'), [crate, setCrate] = useState<Cell[]>([]), [view, setView] = useState<'again' | 'repair'>('repair');
  const { data, fresh, trouble, again } = useModel('repair', seen ? { crate } : null);
  const a = data?.again, r = data?.repair, [most, setMost] = useState(0), ratio = a && r && fresh ? r.seen.length / Math.max(1, a.seen.length) : 0;
  if (ratio > most) setMost(ratio);
  const floor = useMemo<Floor>(() => {
    const kinds = new Uint8Array(COLUMNS * ROWS);
    for (let row = 0; row < ROWS; row++) for (let c = 0; c < COLUMNS; c++) if (onShelf([c, row])) kinds[(ROWS - 1 - row) * COLUMNS + c] = 2;
    for (const [c, row] of crate) kinds[(ROWS - 1 - row) * COLUMNS + c] = 3;
    return { width: COLUMNS, height: ROWS, kinds };
  }, [crate]);
  const square = ([c, row]: Cell): Square => [ROWS - 1 - row, c], list = data?.[view]?.seen, looked = useMemo(() => list?.map(([c, row]) => (ROWS - 1 - row) * COLUMNS + c), [list]);
  const put = ([c, row]: Cell) => {
    const left = Math.min(c, COLUMNS - 2), low = Math.min(row, ROWS - 2), cells: Cell[] = [[left, low], [left + 1, low], [left, low + 1], [left + 1, low + 1]];
    if (cells.some((x) => onShelf(x) || x.join() === FROM.join() || x.join() === TO.join())) return;
    setCrate(cells);
  };
  const says = () => {
    if (!data) return 'COCO is planning its path.';
    if (!crate.length) return 'The orange line is COCO’s path. Press the floor to drop a crate on it.';
    if (!a || !r) return '';
    if (r.seen.length === 0) return 'The crate is not in the way of anything the old search counted on. There is nothing to repair.';
    if (ratio > 1) return 'Here the repair is more work. The old search had worked its way back from the goal, and a crate close to the goal spoils nearly all of it.';
    return ratio < 0.35 ? 'Only a little has to be repaired. Now try it closer to the goal.' : 'More to repair, but still less than searching again. Go closer to the goal.';
  };
  return <div className="lesson-bench" ref={near} data-model="" data-ready={fresh ? '' : undefined}>
    <figure>
      {trouble ? <Trouble says={trouble} again={again} shape="1.6" /> : <GridTouch columns={COLUMNS} rows={ROWS} name="The floor, square by square" onCell={put} says={(c) => `Column ${c[0] + 1}, row ${c[1] + 1}, ${c.join() === FROM.join() ? 'COCO' : c.join() === TO.join() ? 'the goal' : onShelf(c) ? 'a shelf' : crate.some((x) => x.join() === c.join()) ? 'the crate' : 'free'}`}>
        <Looked floor={floor} seen={looked} t={1e6} of={Math.max(a?.seen.length ?? 1, r?.seen.length ?? 1)} crop={FLOOR} columns={COLUMNS} says="A floor with four rows of shelves, COCO at the lower left and its goal at the upper right" mark={(pen) => {
          if (data) pen.line((crate.length && data[view] ? data[view]!.path : data.plan).map(square), crate.length ? PATH_OVER : PATH);
          pen.ring(square(TO)); pen.coco(square(FROM), 18);
        }} /></GridTouch>}
      <figcaption>COCO’s model with its path, and the squares that {view === 'again' ? 'A*' : 'D* Lite'} checks when the crate lands. Each square is one step.</figcaption>
      <Key says="When a square was checked" from="first" to="last" />
    </figure>
    <div className="lesson-dial">
      <Pick name="Which search do you want to see?" value={view} onPick={setView} testid="search" of={[{ id: 'again', name: 'Search again' }, { id: 'repair', name: 'Repair' }]} />
      <dl className="lesson-figures lesson-tally fit">
        <dt>Searching again checks</dt><dd>{a ? a.seen.length : '–'}</dd><dt>The repair checks</dt><dd>{r ? r.seen.length : '–'}</dd>
      </dl>
      <div className="lesson-says"><p role="status" data-testid="block-says">{ratio > 1 && <b>{ratio.toFixed(1)} times the work.</b>}{says()}</p></div>
    </div>
  </div>;
}

export default function Blocked({ at }: { at?: string | null }) {
  return <Chapter id="replan-or-repair" at={at} on="Watch both search"
    ask={{ title: 'Something lands on COCO’s path. One method starts its search again, another repairs the old one. Which checks fewer squares?', answer: 2, order: [0, 2, 1, 3], options: [
      { says: 'Always the repair', chose: 'You said always the repair.', why: 'That is what it was invented for, and most of the time it is right. But not always, and here it was three times the work.' },
      { says: 'Always searching again', chose: 'You said always searching again.', why: 'Here it was. But on random maps the repair was less work far more often than not.' },
      { says: 'It depends on what has changed, and where', chose: 'You were right: it depends.', why: 'A repair is only as good as what is left to reuse. Here that was almost nothing.' },
      { says: 'Neither can deal with a change', chose: 'You said neither can.', why: 'Both can. They find new paths that cost exactly the same, and differ only in how much of the floor they look at.' },
    ] }}
    rest={<>
      <Watch />
      <Parts>
        <Part id="why">
          <p>A* forgets everything as soon as it has found a path. D* Lite keeps its notes: for each square it has checked, how much it costs to get from there to the goal. It searches backwards, from the goal to COCO, because the goal stays where it is while COCO moves.</p>
          <p>When something changes, it corrects only the notes that are no longer true. If that is a small patch right in front of COCO, it is quick. If the notes were few, or the change makes most of them worthless, there is little to save.</p>
          <Worlds />
          <p>We drove COCO’s model through {BLOCK.worlds} random worlds that it only discovered as it drove. In {BLOCK.less} of them repairing was <Shown by="dstar-work">less work in total</Shown>, usually a little more than half as much. The new path always costs <Shown by="dstar-optimal">exactly as much</Shown> as one found from scratch.</p>
          <p className="lesson-source">On the recorded floor above, the repair was more work than the lack of old notes alone explains. We have not worked out why.</p>
        </Part>
        <Part id="block">
          <p><b>Your task: find a place for the crate where the repair is more work than searching again.</b></p>
          <Block />
          <OneMore ask={{ title: 'COCO is on its way, and a forklift parks across its path. What has to happen before it can go on?', answer: 1, counts: true, order: [2, 1, 3, 0], options: [
            { says: 'Nothing. It drives through', chose: 'No.', why: 'Its safety stop would hold it, if nothing else did. The path it has is of no use any more.' },
            { says: 'The laser puts the forklift on the costmap, and COCO plans again or waits', chose: 'Right.', why: 'The planner only knows the map. So the forklift has to get onto it first, and then a new path goes round it, if there is one.' },
            { says: 'It goes back to the start', chose: 'No.', why: 'A path from where it is now is all it needs. Going back would only make it longer.' },
            { says: 'Someone has to draw a new map', chose: 'No.', why: 'The map of the building stays as it is. What moves around in it goes onto a second layer, which the laser keeps up to date.' },
          ] }} />
        </Part>
        <Part id="ros2">
          <p>Nav2 does the simple thing: it runs its planner again, from the beginning, once a second. With a quick planner that is good enough, and there are no old notes that could be wrong.</p>
          <p>Some obstacles no laser can see, such as an aisle that is closed for the day. For those, Nav2 takes a <Shown by="keepout-source">second map with forbidden zones</Shown> and writes them into the costs. The planner needs no change at all: to it, a zone is just very expensive floor.</p>
        </Part>
        <End />
      </Parts>
    </>}>
    <p>COCO plans on the floor as it was a moment ago. Then someone puts down a pallet, a door closes, or a person stops to look at their phone.</p>
    <p>The path is no good any more, and COCO needs a new one, quickly. It can forget everything and search again. Or it can keep what it knows and mend the part that has changed.</p>
  </Chapter>;
}
