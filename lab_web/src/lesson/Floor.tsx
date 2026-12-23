// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: the lesson's floor plans: two squares of the recorded trip with their numbers, the squares a better guess saves,
 * and the exercise's three trips across the Depot. All of them are drawn the way the race is (search_race.ts).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BLUE, FloorPainter, loadRace, PAPER, RACE_COLOURS, type Crop, type Floor, type Pen, type Race } from '../design/search_race';
import { loadRuns, type Runs } from './bench';
import { BETTER, RACE, SQUARES } from './content';

/** A floor plan that is drawn again when its size or its contents change. `paint` colours squares, `mark` draws over them. */
function Plan({ floor, crop, columns, page, paint, mark, says }: { floor: Floor | undefined; crop: Crop; columns: number; page?: boolean; paint?: (p: FloorPainter) => void; mark: (pen: Pen) => void; says: string }) {
  const canvas = useRef<HTMLCanvasElement>(null), painter = useRef<FloorPainter | null>(null);
  useEffect(() => {
    const c = canvas.current;
    if (!floor || !c) return;
    if (painter.current?.floor !== floor) painter.current = new FloorPainter(c, floor, page ? PAPER : RACE_COLOURS);
    const p = painter.current;
    paint?.(p);
    const draw = () => { const pen = p.draw(crop); if (pen) mark(pen); };
    draw();
    void document.fonts.load('500 14px Barlow').then(draw);
    const size = new ResizeObserver(draw);
    size.observe(c);
    return () => size.disconnect();
  }, [floor, crop, page, paint, mark]);
  return <canvas ref={canvas} role="img" aria-label={says} style={{ aspectRatio: `${columns} / ${crop.rows}` }} />;
}

/** Something the page loads: undefined while it is on its way, null when it did not come. The second value asks for it again. */
function useLoaded<T>(load: () => Promise<T>): [T | null | undefined, () => void] {
  const [got, setGot] = useState<T | null>();
  const here = useRef(true);
  const ask = useCallback(() => { load().then((v) => { if (here.current) setGot(v); }, () => { if (here.current) setGot(null); }); }, [load]);
  useEffect(() => { here.current = true; ask(); return () => { here.current = false; }; }, [ask]);
  return [got, ask];
}

const { start: START, goal: GOAL } = RACE, [ON, OFF] = SQUARES;
const ends = (pen: Pen) => { pen.coco(START); pen.ring(GOAL); pen.word('goal', GOAL, 'left', { by: [11, 0] }); pen.word('start', START, 'right', { by: [-15, 0] }); };

const WHY: Crop = { top: 48, left: 92, rows: 196 }, WHY_COLUMNS = 112;
/** Why A* leaves a square alone: what two squares have cost so far, plus the straight line from each to the goal. */
export function WhyFigure() {
  const [race, again] = useLoaded(loadRace);
  const draw = useMemo(() => race && {
    paint: (p: FloorPainter) => { race.astar.order.forEach((turn, i) => { if (turn) p.paint(i, RACE_COLOURS.checked); }); },
    mark: (pen: Pen) => {
      pen.line(race.astar.path, [[3, RACE_COLOURS.path]]);
      for (const { at } of SQUARES) {
        pen.line([at, GOAL], [[2, PAPER.ink]], [6, 5]);
        pen.line([[at[0], WHY.left - 1], at], [[1, PAPER.ink]]);   // from its numbers in the margin
        pen.square(at);
      }
      ends(pen);
    } }, [race]);
  // the text goes through this drawing, so where it is missing the page says so
  if (race === null) return <div className="lesson-side" role="alert"><p>The drawing that belongs here did not load.</p><button type="button" className="cl-btn cl-btn--line" onClick={again}>Load it again</button></div>;
  const y = (row: number) => `${(100 * (row + 0.5 - WHY.top)) / WHY.rows}%`;
  return <figure className="lesson-side lesson-why" data-testid="diagram-search">
    <div>
      {SQUARES.map(({ at, g, h }, i) => <dl key={g} data-under={i ? undefined : ''} style={{ '--y': y(at[0]) } as React.CSSProperties}>
        <dt><i>g</i></dt><dd>{g}</dd><dt><i>h</i></dt><dd>{h}</dd><dt><i>g + h</i></dt><dd>{(g + h).toFixed(1)}</dd></dl>)}
      <Plan page floor={race} crop={WHY} columns={WHY_COLUMNS} paint={draw?.paint} mark={draw?.mark ?? (() => {})}
        says={`Part of the same map. One square is on the path, with ${ON.g} behind it and a straight line of ${ON.h} to the goal. The other is on the far side of the start: ${OFF.g} to get there, and a straight line of ${OFF.h} to the goal. A* checked the first and never came near the second.`} />
    </div>
    <figcaption>The recorded A* run again, with the squares it checked in blue. <i>g</i> is what it cost to get to a square, <i>h</i> is the dashed line from there to the goal.</figcaption>
  </figure>;
}

const NEXT: Crop = { top: 48, left: 66, rows: 152 }, NEXT_COLUMNS = 186;
/** Blue, half gone: checked with the straight line only. */
const PALE = [168, 187, 226] as const;
/** What the next lesson's guess saves, on the race's trip. */
export function NextFigure() {
  const [race] = useLoaded(loadRace), [runs] = useLoaded(loadRuns);
  const draw = useMemo(() => race && runs && {
    paint: (p: FloorPainter) => { race.astar.order.forEach((turn, i) => { const still = runs.better.checked[i >> 3] & (128 >> (i & 7)); if (turn || still) p.paint(i, still ? RACE_COLOURS.checked : PALE); }); },
    mark: ends,
  }, [race, runs]);
  if (race === null || runs === null) return null;   // the text says it all without it
  return <figure className="lesson-side">
    <Plan page floor={draw ? (race as Race) : undefined} crop={NEXT} columns={NEXT_COLUMNS} paint={draw?.paint} mark={draw?.mark ?? (() => {})}
      says={`The same trip. With a better guess A* checks ${BETTER.toLocaleString('en-US')} squares; the squares it no longer needs lie along the edge of the blue area.`} />
    <figcaption>With a better guess, COCO’s model leaves out the pale squares.</figcaption>
  </figure>;
}

/** The Depot inside its outer walls. */
const DEPOT: Crop = { top: 2, left: 2, rows: 324 }, DEPOT_COLUMNS = 482;
/** Where each trip's number stands beside its start, and beside its goal, in pixels to the right and down. */
const NUMBER: [number, number][] = [[17, 0], [17, 0], [6, -17]], AT_GOAL: [number, number][] = [[15, 0], [15, 4], [-3, -17]];
/** The exercise's three trips at one w: every square that was checked, and the paths. */
export function DepotMap({ runs, step }: { runs: Runs | undefined; step: number }) {
  const shown = useRef<Uint8Array | null>(null), at = runs?.steps[step];
  const draw = useMemo(() => at && {
    paint: (p: FloorPainter) => {   // only what changed since the last w
      const before = shown.current;
      at.checked.forEach((now, i) => {
        const was = before?.[i] ?? 0;
        if (now !== was) for (let k = 0; k < 8; k++) if ((now ^ was) & (128 >> k)) p.paint(8 * i + k, now & (128 >> k) ? RACE_COLOURS.checked : null);
      });
      shown.current = at.checked;
    },
    mark: (pen: Pen) => {
      for (const { path } of at.trips) pen.line(path, [[5, BLUE], [2.5, RACE_COLOURS.path]]);
      at.trips.forEach(({ path }, i) => { const s = path[0]; pen.ring(path[path.length - 1]); pen.coco(s, 15); pen.word(String(i + 1), s, 'center', { by: NUMBER[i] }); pen.word(String(i + 1), path[path.length - 1], 'center', { by: AT_GOAL[i] }); });
    } }, [at]);
  return <Plan floor={runs?.floor} crop={DEPOT} columns={DEPOT_COLUMNS} paint={draw?.paint} mark={draw?.mark ?? (() => {})}
    says="The Depot from above, with three trips. The larger w is, the fewer squares are checked, and the paths begin to go a longer way round." />;
}
