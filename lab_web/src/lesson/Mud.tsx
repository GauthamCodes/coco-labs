// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: "Not only walls": the reader draws a way through or round the mud, and COCO's model adds up what it costs and
 * compares it with the cheapest there is (model.py, mud). (The old puzzle "Beat the planner", on the same three floors.)
 */
import { useState } from 'react';
import { css, DARK, faint, PATH, type RGB } from '../design/brush';
import { useSeen } from '../home/useSeen';
import { GridTouch } from './GridTouch';
import { Pick } from './Dial';
import { useModel, type Cell, type Field } from './model';
import { Scene } from './Scene';
import { levelAsked, Sent } from './Sent';
import { Trouble } from './Trouble';

const COLUMNS = 16, ROWS = 10;
/** The floors of model.py, as boxes of mud: [first column, first row, columns, rows], rows from the bottom, and how dark it is. A test holds the two together. */
export const FLOORS: Record<Field, { name: string; start: Cell; goal: Cell; mud: { at: [number, number, number, number]; deep: '4' | '7' | '9' }[] }> = {
  'two-fields': { name: 'Two puddles', start: [2, 8], goal: [12, 1], mud: [{ at: [3, 5, 4, 3], deep: '9' }, { at: [10, 3, 4, 4], deep: '4' }] },
  bog: { name: 'A bog', start: [2, 8], goal: [11, 1], mud: [{ at: [3, 3, 9, 5], deep: '7' }] },
  'mud-field': { name: 'Deep mud', start: [2, 8], goal: [12, 1], mud: [{ at: [4, 2, 8, 6], deep: '9' }] },
};
const SHADE: Record<'4' | '7' | '9', RGB> = { 4: [64, 55, 42], 7: [84, 68, 46], 9: [108, 85, 54] };
const same = (a: Cell, b: Cell) => a[0] === b[0] && a[1] === b[1], isField = (v: string | null): v is Field => v !== null && Object.hasOwn(FLOORS, v);
/** From the end of the way to a square, one step after another. */
function towards([c, r]: Cell, to: Cell): Cell[] {
  const out: Cell[] = [];
  while (c !== to[0] || r !== to[1]) { c += Math.sign(to[0] - c); r += Math.sign(to[1] - r); out.push([c, r]); }
  return out;
}
const times = (n: number) => (Math.abs(n - Math.round(n)) < 0.05 ? `${Math.round(n)}` : n.toFixed(1));

export function Mud() {
  const [near, seen] = useSeen<HTMLDivElement>('300px 0px');
  const [field, setField] = useState<Field>(() => { const asked = levelAsked('beat-the-planner'); return isField(asked) ? asked : 'two-fields'; });
  const floor = FLOORS[field], [way, setWay] = useState<Cell[]>([floor.start]), [show, setShow] = useState(false), at = way[way.length - 1], there = same(at, floor.goal);
  const { data, fresh, trouble, again } = useModel('mud', seen ? { field, path: way } : null);
  const begin = (f: Field = field) => { setField(f); setWay([FLOORS[f].start]); setShow(false); };
  const onCell = (to: Cell, first: boolean) => setWay((now) => {
    const back = now.findIndex((c) => same(c, to));
    if (back >= 0) return first || back >= now.length - 3 ? now.slice(0, back + 1) : now;   // back to a square the way has been through
    if (same(now[now.length - 1], floor.goal)) return now;
    const more = towards(now[now.length - 1], to), stop = more.findIndex((c) => same(c, floor.goal));
    return [...now, ...(stop < 0 ? more : more.slice(0, stop + 1))];
  });
  const over = data ? (100 * (data.cost - data.cheapest)) / data.cheapest : 0, deep = floor.mud.map((m) => m.deep);
  const says = () => {
    if (!data || deep.some((d) => data.step[d] === undefined)) return '';   // the model's last answer is still about the floor before
    if (there && fresh) return over < 0.05 ? <><b>As cheap as it gets.</b> A* finds nothing better.</> : <><b>{over < 1 ? 'Nearly.' : `${Math.round(over)}% more than needed.`}</b>{` The cheapest way costs ${data.cheapest.toFixed(1)}.`}</>;
    const cost = deep.map((d) => `${times(data.step[d])} times`);
    return way.length > 1 ? 'Go on to the ring. To take something back, press a square you have been through.' : `Drag from COCO to the ring. A step into ${deep.length > 1 ? `deep mud costs ${cost[0]} as much as one on dry floor, into shallow mud ${cost[1]}` : `the mud costs ${cost[0]} as much as one on dry floor`}.`;
  };
  const where = (c: Cell) => { const m = floor.mud.find(({ at: [x, y, w, h] }) => c[0] >= x && c[0] < x + w && c[1] >= y && c[1] < y + h); return same(c, floor.start) ? 'COCO' : same(c, floor.goal) ? 'the goal' : m ? 'mud' : 'dry floor'; };
  const middle = (cells: readonly Cell[]) => cells.map(([c, r]) => [c + 0.5, r + 0.5] as const);
  return <div className="lesson-bench" ref={near} data-model="" data-ready={fresh ? '' : undefined}>
    <figure>
      {trouble ? <Trouble says={trouble} again={again} shape="1.6" /> : <GridTouch columns={COLUMNS} rows={ROWS} name="The floor, square by square" onCell={onCell} says={(c) => `Column ${c[0] + 1}, row ${c[1] + 1}, ${where(c)}${way.some((w) => same(w, c)) ? ', on your way' : ''}`}>
        <Scene view={{ x: 0, y: 0, w: COLUMNS, h: ROWS }} says="A floor with mud on it, COCO at the upper left and the goal at the lower right" draw={(s) => {
          for (const m of floor.mud) s.box(m.at, css(SHADE[m.deep]));
          for (let c = 1; c < COLUMNS; c++) s.line([[c, 0], [c, ROWS]], [[1, css(DARK.near)]]);
          for (let r = 1; r < ROWS; r++) s.line([[0, r], [COLUMNS, r]], [[1, css(DARK.near)]]);
          if (show && data) s.line(middle(data.best), [[2.5, faint(DARK.ink, 0.75)]], [6, 5]);
          s.ring([floor.goal[0] + 0.5, floor.goal[1] + 0.5]);
          s.line(middle(way), PATH);
          s.coco([floor.start[0] + 0.5, floor.start[1] + 0.5], 22);
        }} /></GridTouch>}
      <figcaption>{show ? 'Your way, and the cheapest one in dashes.' : 'Dry floor, and mud. The browner it is, the harder it is to get through.'}</figcaption>
    </figure>
    <div className="lesson-dial" data-testid="mud">
      <Pick name="Which floor" value={field} onPick={begin} testid="field" of={(Object.keys(FLOORS) as Field[]).map((id) => ({ id, name: FLOORS[id].name }))} />
      <dl className="lesson-figures lesson-tally fit"><dt>Your way costs</dt><dd data-testid="mud-cost">{(data?.cost ?? 0).toFixed(1)}</dd></dl>
      <div className="lesson-says"><p role="status" data-testid="mud-says">{says()}</p></div>
      <div className="lesson-try">{there && over >= 0.05 && <button type="button" className="cl-btn cl-btn--line" aria-pressed={show} data-testid="mud-best" onClick={() => setShow(!show)}>{show ? 'Hide the cheapest' : 'Show the cheapest'}</button>}
        {way.length > 1 && <button type="button" className="cl-btn cl-btn--line" onClick={() => begin()}>Start again</button>}</div>
      <Sent puzzle="beat-the-planner" />
    </div>
  </div>;
}
