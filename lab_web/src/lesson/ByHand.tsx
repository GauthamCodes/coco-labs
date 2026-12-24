// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: "Be A* yourself": the reader checks one square after another, until they stand on the goal. Every step is COCO's own
 * A* in this room, recorded (tools/v9/make_chapters.py, hand): which squares wait, and what each adds up to. The page
 * only asks for the smallest. (The old puzzle "Next node" asked for ten squares on a floor too wide for numbers on a phone.)
 */
import { useEffect, useState } from 'react';
import { css, DARK, faint } from '../design/brush';
import { BLUE } from '../design/search_race';
import { reducedMotion } from '../prefs';
import recorded from './data/hand.json';
import { GridTouch } from './GridTouch';
import type { Cell } from './model';
import { Scene } from './Scene';
import { Sent } from './Sent';

/** `order`: the squares A* checked. `waiting`: before each of them, column, row, the steps so far and the guess of those that wait. */
export const HAND = recorded as unknown as { columns: number; rows: number; start: Cell; goal: Cell; walls: Cell[]; order: Cell[]; waiting: [number, number, number, number][][]; left: Cell[]; path: Cell[]; cost: number; dijkstra: number; floor: number };
/** The square at the end of the dead end. */
export const TRAP: Cell = [3, 2];
const same = (a: readonly number[], b: readonly number[]) => a[0] === b[0] && a[1] === b[1], within = (list: readonly Cell[], c: Cell) => list.some((x) => same(x, c));
/** What a waiting square adds up to. */
export const sum = (w: readonly [number, number, number, number]) => w[2] + w[3];

export function ByHand() {
  const [n, setN] = useState(1), [said, setSaid] = useState<Cell | null>(null), [auto, setAuto] = useState(false);   // how many are checked, and what was pressed last
  const done = n === HAND.order.length, waiting = done ? [] : HAND.waiting[n], least = Math.min(...waiting.map(sum)), checked = HAND.order.slice(0, n);
  const waits = (c: Cell) => waiting.find((w) => same(w, c));
  const press = (at: Cell) => { if (done) return; setSaid(at); if (same(at, HAND.order[n])) setN(n + 1); };
  // the rest of the search, a square at a time
  useEffect(() => {
    if (!auto || done) return;
    const wait = setTimeout(() => press(HAND.order[n]), reducedMotion() ? 0 : 420);
    return () => clearTimeout(wait);
  }, [auto, n]);   // eslint-disable-line react-hooks/exhaustive-deps
  const says = () => {
    if (done) return <><b>There it is.</b>{` The cheapest path: ${HAND.cost.toFixed(1)} steps. It took ${n} squares. Dijkstra’s algorithm, which doesn’t guess, checks ${HAND.dijkstra} of the ${HAND.floor} here.`}</>;
    if (!said) return 'Which square next? Press the one with the smallest number.';
    const right = same(said, HAND.order[n - 1]), w = right ? HAND.waiting[n - 1].find((x) => same(x, said))! : waits(said);
    if (!w) return within(HAND.walls, said) ? 'That is a wall.' : within(checked, said) ? 'A* has checked that one already.' : 'A* can’t check that one yet. It only goes on from squares it has checked.';
    const parts = `${w[2].toFixed(1)} steps from the start, and at least ${w[3].toFixed(1)} more to the ring`;
    if (right) return <><b>{sum(w).toFixed(1)}</b>{same(said, TRAP) ? ' That is a dead end, but A* can’t know. It only knows that the ring looks close from here.' : ` ${parts}.`}</>;
    return sum(w) > least + 1e-3 ? <><b>Not that one.</b>{` ${parts}: that makes ${sum(w).toFixed(1)}. Another square has less.`}</> : <><b>Just as good.</b> But another has the same number, and is closer to the ring. A* takes that one first.</>;
  };
  const kind = (c: Cell) => (same(c, HAND.start) ? 'COCO' : within(HAND.walls, c) ? 'wall' : within(checked, c) ? 'checked' : waits(c) || (done && within(HAND.left, c)) ? 'waiting' : 'not reached yet');
  const number = (c: Cell) => { const w = waits(c); return w ? sum(w).toFixed(1) : null; };
  return <div className="lesson-bench">
    <figure>
      <GridTouch columns={HAND.columns} rows={HAND.rows} name="The room, square by square" still onCell={(c) => { setAuto(false); press(c); }}
        says={(c) => `Column ${c[0] + 1}, row ${c[1] + 1}, ${kind(c)}${same(c, HAND.goal) ? ', the goal' : ''}${number(c) ? `, ${number(c)}` : ''}`} inside={number}>
        <Scene view={{ x: 0, y: 0, w: HAND.columns, h: HAND.rows }} says="A small room with COCO on the left and the goal on the right. Between them stands a wall with a dead end in it." draw={(s) => {
          for (const [c, r] of done ? HAND.left : waiting) s.box([c, r, 1, 1], faint(DARK.known, 0.3));
          for (const [c, r] of checked) s.box([c, r, 1, 1], css(DARK.checked));
          for (let c = 1; c < HAND.columns; c++) s.line([[c, 0], [c, HAND.rows]], [[1, css(DARK.near)]]);
          for (let r = 1; r < HAND.rows; r++) s.line([[0, r], [HAND.columns, r]], [[1, css(DARK.near)]]);
          s.walls([[3, 1, 2, 1], [3, 3, 2, 1], [4, 1, 1, 3]]);   // the same squares, without seams
          s.ring([HAND.goal[0] + 0.5, HAND.goal[1] + 0.5]);
          if (done) s.line(HAND.path.map(([c, r]) => [c + 0.5, r + 0.5]), [[6, BLUE], [3, DARK.path]]);
          s.coco([HAND.start[0] + 0.5, HAND.start[1] + 0.5], 26);
        }} /></GridTouch>
      <figcaption>{done ? 'Blue squares have been checked, light blue ones were still waiting.' : 'Blue squares have been checked. The number in a waiting square is what it adds up to: the steps from the start, and the straight line from there to the ring.'}</figcaption>
    </figure>
    <div className="lesson-dial" data-testid="by-hand">
      <dl className="lesson-figures lesson-tally"><dt>Checked</dt><dd data-testid="hand-checked">{n}</dd><dt>Waiting</dt><dd>{done ? '–' : waiting.length}</dd></dl>
      <div className="lesson-says"><p role="status" data-testid="hand-says">{says()}</p></div>
      <div className="lesson-try"><button type="button" className="cl-btn cl-btn--line" data-testid="hand-rest" onClick={() => { if (done) { setN(1); setSaid(null); setAuto(false); } else setAuto(!auto); }}>{done ? 'Do it again' : auto ? 'Stop' : 'Let A* do the rest'}</button></div>
      <Sent puzzle="next-node" />
    </div>
  </div>;
}
