// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: "Be A* yourself": the reader checks one square after another, until they stand on the goal. COCO's model says which
 * squares wait and what each adds up to (model.py, hand); the page only asks for the smallest. (The old puzzle "Next
 * node" asked for the next ten squares of a search on a floor too wide for numbers on a phone.)
 */
import { useEffect, useState } from 'react';
import { css, DARK, faint } from '../design/brush';
import { BLUE } from '../design/search_race';
import { useSeen } from '../home/useSeen';
import { reducedMotion } from '../prefs';
import { GridTouch } from './GridTouch';
import { useModel, type Cell } from './model';
import { Scene } from './Scene';
import { Sent } from './Sent';
import { Trouble } from './Trouble';

/** The room of model.py, where a test holds the two together. */
export const ROOM = { columns: 9, rows: 6, start: [1, 2], goal: [7, 3], walls: [[3, 1], [3, 3], [4, 1], [4, 2], [4, 3]] } as { columns: number; rows: number; start: Cell; goal: Cell; walls: Cell[] };
/** The square at the end of the dead end. */
const TRAP: Cell = [3, 2];
const same = (a: Cell, b: Cell) => a[0] === b[0] && a[1] === b[1], within = (list: readonly Cell[], c: Cell) => list.some((x) => same(x, c));

export function ByHand() {
  const [near, seen] = useSeen<HTMLDivElement>('300px 0px');
  const [picks, setPicks] = useState<Cell[]>([ROOM.start]), [said, setSaid] = useState<{ at: Cell; sum?: readonly [number, number]; right: boolean } | null>(null), [auto, setAuto] = useState(false);
  const { data, fresh, trouble, again } = useModel('hand', seen ? { picks } : null);
  const done = Boolean(data?.path.length), waits = (c: Cell) => data?.waiting.find((w) => w[0] === c[0] && w[1] === c[1]), least = data?.waiting[0] ? data.waiting[0][2] + data.waiting[0][3] : 0;
  const press = (at: Cell) => {
    if (!fresh || done) return;
    const w = waits(at), right = w !== undefined && w[2] + w[3] <= least + 1e-6;
    setSaid({ at, sum: w && [w[2], w[3]], right });
    if (right) setPicks([...picks, at]);
  };
  const start = () => { setPicks([ROOM.start]); setSaid(null); setAuto(false); };
  // the rest of the search, a square at a time
  useEffect(() => {
    if (!auto || !fresh || done || !data?.waiting[0]) return;
    const [c, r] = data.waiting[0], wait = setTimeout(() => press([c, r]), reducedMotion() ? 0 : 420);
    return () => clearTimeout(wait);
  });   // eslint-disable-line react-hooks/exhaustive-deps
  const says = () => {
    if (done && data) return <><b>There it is.</b>{` The cheapest path: ${data.cost!.toFixed(1)} steps. It took ${picks.length} squares. Dijkstra’s algorithm, which doesn’t guess, checks ${data.dijkstra} of the ${data.floor} here.`}</>;
    if (!said) return 'Which square next? Press the one with the smallest number.';
    const { at, sum, right } = said;
    if (!sum) return within(ROOM.walls, at) ? 'That is a wall.' : within(picks, at) ? 'A* has checked that one already.' : 'A* can’t check that one yet. It only goes on from squares it has checked.';
    const parts = `${sum[0].toFixed(1)} steps from the start, and at least ${sum[1].toFixed(1)} more to the ring`;
    if (!right) return <><b>Not that one.</b>{` ${parts}: that makes ${(sum[0] + sum[1]).toFixed(1)}. Another square has less.`}</>;
    return <><b>{(sum[0] + sum[1]).toFixed(1)}</b>{same(at, TRAP) ? ' That is a dead end, but A* can’t know. It only knows that the ring looks close from here.' : ` ${parts}.`}</>;
  };
  const kind = (c: Cell) => (same(c, ROOM.start) ? 'COCO' : within(ROOM.walls, c) ? 'wall' : within(picks, c) ? 'checked' : waits(c) ? 'waiting' : 'not reached yet');
  const number = (c: Cell) => { const w = waits(c); return w && !done ? (w[2] + w[3]).toFixed(1) : null; };
  return <div className="lesson-bench" ref={near} data-model="" data-ready={fresh ? '' : undefined}>
    <figure>
      {trouble ? <Trouble says={trouble} again={again} shape="1.5" /> : <GridTouch columns={ROOM.columns} rows={ROOM.rows} name="The room, square by square" still onCell={(c) => { setAuto(false); press(c); }}
        says={(c) => `Column ${c[0] + 1}, row ${c[1] + 1}, ${kind(c)}${same(c, ROOM.goal) ? ', the goal' : ''}${number(c) ? `, ${number(c)}` : ''}`} inside={number}>
        <Scene view={{ x: 0, y: 0, w: ROOM.columns, h: ROOM.rows }} says="A small room with COCO on the left and the goal on the right. Between them stands a wall with a dead end in it." draw={(s) => {
          for (const [c, r] of data?.waiting ?? []) s.box([c, r, 1, 1], faint(DARK.known, 0.3));
          for (const [c, r] of picks) s.box([c, r, 1, 1], css(DARK.checked));
          for (let c = 1; c < ROOM.columns; c++) s.line([[c, 0], [c, ROOM.rows]], [[1, css(DARK.near)]]);
          for (let r = 1; r < ROOM.rows; r++) s.line([[0, r], [ROOM.columns, r]], [[1, css(DARK.near)]]);
          s.walls([[3, 1, 2, 1], [3, 3, 2, 1], [4, 1, 1, 3]]);   // the same squares, without seams
          s.ring([ROOM.goal[0] + 0.5, ROOM.goal[1] + 0.5]);
          if (data?.path.length) s.line(data.path.map(([c, r]) => [c + 0.5, r + 0.5]), [[6, BLUE], [3, DARK.path]]);
          s.coco([ROOM.start[0] + 0.5, ROOM.start[1] + 0.5], 26);
        }} /></GridTouch>}
      <figcaption>{done ? 'Blue squares have been checked, light blue ones were still waiting.' : 'Blue squares have been checked. The number in a waiting square is what it adds up to: the steps from the start, and the straight line from there to the ring.'}</figcaption>
    </figure>
    <div className="lesson-dial" data-testid="by-hand">
      <dl className="lesson-figures lesson-tally"><dt>Checked</dt><dd data-testid="hand-checked">{picks.length}</dd><dt>Waiting</dt><dd>{done ? '–' : data?.waiting.length}</dd></dl>
      <div className="lesson-says"><p role="status" data-testid="hand-says">{says()}</p></div>
      <div className="lesson-try"><button type="button" className="cl-btn cl-btn--line" data-testid="hand-rest" onClick={() => { if (done) start(); else { setSaid(null); setAuto(!auto); } }}>{done ? 'Do it again' : auto ? 'Stop' : 'Let A* do the rest'}</button></div>
      <Sent puzzle="next-node" />
    </div>
  </div>;
}
