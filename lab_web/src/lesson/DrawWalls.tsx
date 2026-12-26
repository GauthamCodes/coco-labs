// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: "Draw your own walls": a room of the reader's own, and five ways to find a path through it. COCO's model runs all
 * five whenever a wall or the goal changes; the rows compare them, and the one that is chosen shows on the floor what it
 * looked at. (The Concepts playground "How does a robot find a way around a wall?" had one method at a time.)
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { css, DARK, PATH_OVER } from '../design/brush';
import { Key } from '../design/Scale';
import { heat, heatRgb } from '../design/turbo';
import { FloorPainter, type Floor, type Pen } from '../design/search_race';
import { reducedMotion } from '../prefs';
import { useSeen } from '../home/useSeen';
import { GridTouch } from './GridTouch';
import { useModel, type Cell, type Method } from './model';
import { Trouble } from './Trouble';

const COLUMNS = 16, ROWS = 10, START: Cell = [1, 1];
const FIRST = { goal: [14, 8] as Cell, walls: [[6, 0], [6, 1], [6, 2], [6, 3], [6, 4], [6, 5], [6, 6], [7, 6], [8, 6], [10, 3], [11, 3]] as Cell[] };
const METHODS: { id: Method; name: string; how: string }[] = [
  { id: 'bfs', name: 'Breadth-first', how: 'the fewest steps' },
  { id: 'dijkstra', name: 'Dijkstra', how: 'the cheapest square next' },
  { id: 'astar', name: 'A*', how: 'the same, with a guess' },
  { id: 'theta', name: 'Theta*', how: 'may cut across squares' },
  { id: 'rrt', name: 'RRT', how: 'grows a random tree' },
];
const same = (a: Cell, b: Cell) => a[0] === b[0] && a[1] === b[1];
const isCell = (v: unknown): v is Cell => Array.isArray(v) && v.length === 2 && v.every(Number.isInteger) && v[0] >= 0 && v[0] < COLUMNS && v[1] >= 0 && v[1] < ROWS;

/** A room from a link that someone shared (&setup=), from here or from the old playground. */
export function roomAsked(search: string): { goal: Cell; walls: Cell[]; algorithm?: Method } {
  const setup = new URLSearchParams(search).get('setup');
  if (!setup || setup.length > 2400) return FIRST;
  try {
    const v = JSON.parse(setup) as { goal?: unknown; walls?: unknown; algorithm?: unknown };
    if (!isCell(v.goal) || !Array.isArray(v.walls) || v.walls.length > COLUMNS * ROWS || !v.walls.every(isCell)) return FIRST;
    return { goal: v.goal, walls: v.walls, ...(METHODS.some((m) => m.id === v.algorithm) ? { algorithm: v.algorithm as Method } : {}) };
  } catch { return FIRST; }
}

export function DrawWalls() {
  const asked = useMemo(() => roomAsked(window.location.search), []);
  const [room, setRoom] = useState({ goal: asked.goal, walls: asked.walls }), [method, setMethod] = useState<Method>(asked.algorithm ?? 'astar');
  const [near, seen] = useSeen<HTMLDivElement>('300px 0px');
  const { data, fresh, trouble, again } = useModel('paths', seen ? room : null);
  const found = data?.[method], total = found?.seen.length ?? 0;
  const canvas = useRef<HTMLCanvasElement>(null), [shown, setShown] = useState(0);
  // the squares appear in the order they were looked at
  useEffect(() => {
    if (!total) return;
    if (reducedMotion()) { setShown(total); return; }
    let raf = 0; const from = performance.now(), run = (now: number) => { const n = Math.min(total, Math.round(((now - from) / 900) * total)); setShown(n); if (n < total) raf = requestAnimationFrame(run); };
    raf = requestAnimationFrame(run);
    return () => cancelAnimationFrame(raf);
  }, [found, total]);
  const floor = useMemo<Floor>(() => {
    const kinds = new Uint8Array(COLUMNS * ROWS);
    for (const [c, r] of room.walls) kinds[(ROWS - 1 - r) * COLUMNS + c] = 3;
    return { width: COLUMNS, height: ROWS, kinds };
  }, [room.walls]);
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;   // the words about a model that did not load stand in its place
    const painter = new FloorPainter(c, floor), on = ([x, y]: readonly [number, number]) => [ROWS - y - 0.5, x - 0.5] as const;
    const draw = () => {
      if (method !== 'rrt') found?.seen.slice(0, shown).forEach(([x, y], i) => painter.paint((ROWS - 1 - Math.floor(y)) * COLUMNS + Math.floor(x), heatRgb(i / total)));
      const pen: Pen | null = painter.draw({ top: 0, left: 0, rows: ROWS });
      if (!pen) return;
      const grid = css(DARK.near);
      for (let i = 1; i < COLUMNS; i++) pen.line([[-0.5, i - 0.5], [ROWS - 0.5, i - 0.5]], [[1, grid]]);
      for (let i = 1; i < ROWS; i++) pen.line([[i - 0.5, -0.5], [i - 0.5, COLUMNS - 0.5]], [[1, grid]]);
      if (method === 'rrt') found?.seen.slice(0, shown).forEach((p, i) => pen.dot(on(p), 3.4, heat(i / total)));
      if (found && shown >= total) pen.line(found.path.map(on), PATH_OVER);
      pen.coco([ROWS - 1 - START[1], START[0]], 24);
      pen.ring([ROWS - 1 - room.goal[1], room.goal[0]]);
    };
    draw();
    const size = new ResizeObserver(draw);
    size.observe(c);
    return () => size.disconnect();
  }, [floor, found, method, shown, total, room.goal, trouble]);
  // the first square decides whether this stroke builds or takes away; one that starts on the goal moves it
  const stroke = useRef<'build' | 'clear' | 'goal'>('build');
  const onCell = (at: Cell, first: boolean) => setRoom((now) => {
    const wall = now.walls.some((w) => same(w, at));
    if (first) stroke.current = same(at, now.goal) ? 'goal' : wall ? 'clear' : 'build';
    if (same(at, START)) return now;
    if (stroke.current === 'goal') return wall ? now : { ...now, goal: at };
    if (same(at, now.goal) || wall === (stroke.current === 'build')) return now;
    return { ...now, walls: wall ? now.walls.filter((w) => !same(w, at)) : [...now.walls, at] };
  });
  const says = (at: Cell) => `Column ${at[0] + 1}, row ${at[1] + 1}, ${same(at, START) ? 'COCO' : same(at, room.goal) ? 'the goal' : room.walls.some((w) => same(w, at)) ? 'wall' : 'open'}`;
  return <div className="lesson-bench" ref={near} data-model="" data-ready={fresh ? '' : undefined}>
    <figure>
      {trouble ? <Trouble says={trouble} again={again} shape="1.6" /> : <GridTouch columns={COLUMNS} rows={ROWS} name="The room, square by square" says={says} onCell={onCell}><canvas ref={canvas} style={{ aspectRatio: `${COLUMNS} / ${ROWS}` }} role="img" aria-label="The room from above, with the walls, the squares that were looked at and the path" /></GridTouch>}
      <figcaption>Press a square to build a wall or take it away, and drag to draw. Drag the ring to move the goal. COCO’s model then searches again. Each square is half a metre.</figcaption>
      <Key says={method === 'rrt' ? 'When a place was tried' : 'When a square was checked'} from="first" to="last" />
    </figure>
    <div className="lesson-dial" data-testid="own-walls">
      <table className="lesson-methods">
        <caption className="cl-sr">What five methods need in this room</caption>
        <thead><tr><th scope="col">Method</th><th scope="col">Looked at</th><th scope="col">Path</th></tr></thead>
        <tbody>{METHODS.map(({ id, name, how }) => <tr key={id} data-on={id === method ? '' : undefined}>
          <th scope="row"><button type="button" aria-pressed={id === method} data-testid={`method-${id}`} onClick={() => setMethod(id)}><b>{name}</b><small>{how}</small></button></th>
          <td>{data && data[id].seen.length}</td><td>{data && (data[id].metres === null ? 'none' : `${data[id].metres!.toFixed(1)} m`)}</td></tr>)}</tbody>
      </table>
      <p className="lesson-room-foot"><button type="button" className="cl-btn cl-btn--line" onClick={() => setRoom(FIRST)}>Start with the first room again</button></p>
    </div>
  </div>;
}
