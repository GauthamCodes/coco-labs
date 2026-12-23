// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: the recorded map as a drawing on the page. The floor is the paper, dark is a wall, grey is where COCO does not
 * fit. Two drawings use it: where the question's start and goal are, and one square of A*'s path with its two numbers.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { loadRace, type Race } from '../design/search_race';
import { RACE, SQUARE } from './content';

/** The part of the map a drawing shows, in squares; row 0 is the north edge. */
interface Crop { top: number; left: number; rows: number; cols: number }
const WALL = 254;   // Nav2's cost for an obstacle, and 255 for a square it has not seen

function Floor({ race, crop, children, labels = [] }: { race: Race | undefined; crop: Crop; children: ReactNode; labels?: { at: readonly [number, number]; side: string; text: ReactNode }[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { top, left, rows, cols } = crop;
  useEffect(() => {
    const c = canvas.current;
    if (!race || !c) return;
    c.width = cols; c.height = rows;
    const g = c.getContext('2d')!, ink = getComputedStyle(c);
    for (const [kind, colour] of [['grey', '--rule'], ['wall', '--quiet']] as const) {
      g.fillStyle = ink.getPropertyValue(colour);
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const cell = (top + y) * race.width + left + x;
        if (kind === 'wall' ? race.cost[cell] >= WALL : race.occupancy[cell]) g.fillRect(x, y, 1, 1);
      }
    }
  }, [race, top, left, rows, cols]);
  return <div className="floor" style={{ aspectRatio: `${cols} / ${rows}` }}>
    <canvas ref={canvas} />
    <svg viewBox={`${left} ${top} ${cols} ${rows}`} aria-hidden="true">{children}</svg>
    {labels.map(({ at: [r, c], side, text }) => <span key={side + r + c} data-side={side} style={{ left: `${(100 * (c + 0.5 - left)) / cols}%`, top: `${(100 * (r + 0.5 - top)) / rows}%` }}>{text}</span>)}
  </div>;
}

/** A line through the middles of squares, as an SVG path. */
const line = (squares: readonly (readonly [number, number])[]) => 'M' + squares.map(([r, c]) => `${c + 0.5} ${r + 0.5}`).join('L');
const Dot = ({ at, kind }: { at: readonly [number, number]; kind: string }) => <path className={kind} d={`${line([at])}h0`} />;

/** The recording: undefined while it loads, null when it did not (the race says so, and a drawing without its map is left out). */
function useRace(): Race | null | undefined {
  const [race, setRace] = useState<Race | null>();
  useEffect(() => { loadRace().then(setRace, () => setRace(null)); }, []);
  return race;
}

const { start: START, goal: GOAL } = RACE;

/** Where the question is asked: the whole map, the start and the goal. */
export function QuestionMap() {
  const race = useRace();
  return race !== null && <figure className="lesson-side lesson-map">
    <Floor race={race} crop={{ top: 7, left: 8, rows: 365, cols: 485 }}>
      <Dot at={START} kind="dot" /><Dot at={GOAL} kind="ring" /><Dot at={GOAL} kind="hole" />
    </Floor>
    <figcaption>The floor from above. COCO goes from the dot to the ring. Dark is a wall, and the grey around it is where COCO does not fit.</figcaption>
  </figure>;
}

/** Cost so far and guess, for one square on A*'s path in the recording. */
export function GuessFigure() {
  const race = useRace();
  if (race === null) return null;
  const { at, g, h, rest } = SQUARE, path = race?.astar.path ?? [], k = path.findIndex(([r, c]) => r === at[0] && c === at[1]);
  return <figure className="lesson-side lesson-guess" data-testid="diagram-search">
    <div role="img" aria-label={`Part of the map. A* has come from the start to one square on its path, at a cost of ${g}. A straight dashed line from there to the goal, the guess, is ${h} long and cuts through a wall. The way round the wall costs ${rest}.`}>
      <Floor race={race} crop={{ top: 53, left: 90, rows: 144, cols: 123 }} labels={[
        { at: START, side: 'right', text: 'start' }, { at: GOAL, side: 'right', text: 'goal' },
        { at: [166, 131], side: 'left', text: <>cost so far<b>g = {g}</b></> },
        { at: [104, 155], side: 'right', text: <>guess<b>h = {h}</b></> },
        { at: [104, 138], side: 'left', text: <>real way<b>{rest}</b></> },
      ]}>
        {k > 0 && <><path className="rest" d={line(path.slice(k))} /><path className="far" d={line(path.slice(0, k + 1))} /></>}
        <path className="guess" d={line([at, GOAL])} />
        <Dot at={START} kind="dot" /><Dot at={GOAL} kind="ring" /><Dot at={GOAL} kind="hole" /><Dot at={at} kind="square" />
      </Floor>
    </div>
    <figcaption>One square on the path A* found, in the same recording. A* gives it <span className="sum">{g} + {h} = {(g + h).toFixed(1)}</span>. The straight line cuts through a wall, so the real way costs more than the guess.</figcaption>
  </figure>;
}
