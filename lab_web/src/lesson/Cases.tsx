// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: what a function the reader wrote answers, drawn next to what the right one answers: the cost of a square by its
 * distance to the wall, COCOs that have arrived or not, how sure a square is after each beam, and copies of guesses.
 * Both sets of answers come from the sandbox (sandbox_glue.py, `cases`); this only draws them.
 */
import { useState } from 'react';
import { ALARM, DARK, faint } from '../design/brush';
import { Dial } from './Dial';
import { Scene, type Sight, type XY } from './Scene';

export interface Answers { right: unknown[]; yours?: unknown[]; problems?: { line: number; message: string }[]; error?: { type: string; message: string; line: number | null } }

/** The arguments each drawing asks for. */
const EDGE = { radius: 0.22, reach: 0.55, steep: 10 }, COSTS = Array.from({ length: 71 }, (_, i) => i / 100);
/** COCOs about a goal at 0, 0 that faces to the right: 24 in two rings and a few on the edge itself. */
const STAND: [number, number, number][] = [
  ...Array.from({ length: 10 }, (_, i): [number, number, number] => { const a = (2 * Math.PI * i) / 10 + 0.2; return [0.55 * Math.cos(a), 0.55 * Math.sin(a), [0, 0.2, -0.2, 1.2, 0.1, 3.1, -0.1, 0.22, -2, 0][i]]; }),
  ...Array.from({ length: 5 }, (_, i): [number, number, number] => { const a = (2 * Math.PI * i) / 5 + 0.5; return [0.17 * Math.cos(a) , 0.17 * Math.sin(a), [0.1, 0.9, -0.2, -1.4, 0][i]]; }),
].map(([x, y, a]) => [Number(x.toFixed(3)), Number(y.toFixed(3)), a]);
/** A wall that is seen eleven times, then taken away. */
const BEAMS = [...Array<boolean>(7).fill(true), ...Array<boolean>(15).fill(false), true, true, false];
/** Sixty guesses in a row; a few fit the scan well, most hardly at all. */
const WEIGHTS = (() => { const raw = Array.from({ length: 60 }, (_, i) => { const w = Math.exp(-(((i - 17) / 5) ** 2)) + 0.45 * Math.exp(-(((i - 43) / 3) ** 2)); return i % 7 === 3 || w < 0.01 ? 0 : w; }), sum = raw.reduce((a, b) => a + b, 0); return raw.map((w) => w / sum); })();

export const CASES = {
  costs: COSTS.map((d) => [d, EDGE.radius, EDGE.reach, EDGE.steep]),
  arrived: STAND.map((p) => [p, [0, 0, 0], 0.25, 0.25]),
  sure: BEAMS.map((_, i) => [0, BEAMS.slice(0, i + 1)]),
  copies: [[WEIGHTS.map((_, i) => [i, 0, 0]), WEIGHTS, 20261224]],
} as const;

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
/** How often each guess was copied: null when what came back is not a list of the guesses that went in. */
export function counted(out: unknown): number[] | null {
  if (!Array.isArray(out)) return null;
  const n = Array<number>(WEIGHTS.length).fill(0);
  for (const g of out) { const i = Array.isArray(g) ? num(g[0]) : null; if (i === null || !(i in n)) return null; n[i]++; }
  return n;
}

/** A chart in a Scene: `x` and `y` put its own numbers on a field 10 wide and 6 high. */
const FIELD = { x: -1, y: -1.35, w: 11.4, h: 7.75 };
function axes(s: Sight, across: string, ups: readonly [number, string][], floor = 0) {
  s.line([[0, 0], [0, 6]], [[1, s.colours.quiet]]); s.line([[0, floor], [10, floor]], [[1, s.colours.quiet]]);
  for (const [y, word] of ups) s.word(word, [-0.15, y], 'right', { colour: s.colours.quiet });
  s.word(across, [10, floor], 'right', { colour: s.colours.quiet, by: [0, 34] });
}

export function Cases({ kind, answers }: { kind: keyof typeof CASES; answers: Answers | null }) {
  const [at, setAt] = useState(30), right = answers?.right, yours = answers?.yours;
  if (kind === 'costs') {
    const X = (d: number) => (10 * d) / 0.7, Y = (c: number) => (6 * Math.min(254, c)) / 254, mine = num(yours?.[at]), nav2 = num(right?.[at]);
    return <figure className="write-cases-view cl-live">
      <Scene view={FIELD} says="The cost of a square by how far it is from the wall. The steps are Nav2’s, the dots are yours." draw={(s) => {
        axes(s, 'metres from the wall', [[Y(254), '254'], [Y(127), '127'], [0, '0']]);
        for (const d of [0.22, 0.55]) s.word(String(d), [X(d), 0], 'center', { colour: s.colours.quiet, by: [0, 16] });
        if (right) s.line(right.map((c, i) => [X(COSTS[i]), Y(Number(c))] as const), [[2, s.colours.ink]]);
        yours?.forEach((c, i) => { const v = num(c); if (v !== null && v >= 0) s.dot([X(COSTS[i]), Y(v)], 3.5, s.colours.known); });
        if (right) s.line([[X(COSTS[at]), 0], [X(COSTS[at]), 6]], [[1, s.colours.quiet]]);
      }} />
      <Dial name="Distance" value={at} min={0} max={70} step={1} shown={`${at} cm`} onChange={setAt} testid="case" />
      <p role="status">{!answers ? 'Run it, and your costs appear here, next to Nav2’s.' : `Nav2 says ${nav2}. ${yours ? `Your function says ${mine ?? 'nothing that is a number'}.` : 'Your function gave no answer.'}`}</p>
    </figure>;
  }
  if (kind === 'arrived') {
    const off = right?.filter((r, i) => yours && yours[i] !== r).length ?? 0;
    return <figure className="write-cases-view cl-live">
      <Scene view={{ x: -1.05, y: -0.72, w: 2.1, h: 1.44 }} says="COCOs around a goal, each facing its own way. Those that have arrived are filled." draw={(s) => {
        const n = 72, ring: XY[] = Array.from({ length: n + 1 }, (_, i) => [0.25 * Math.cos((2 * Math.PI * i) / n), 0.25 * Math.sin((2 * Math.PI * i) / n)]);
        s.line(ring, [[1.5, s.colours.quiet]]);
        s.line([[-0.02, 0], [0.12, 0]], [[4, s.colours.path]]); s.line([[0.08, 0.035], [0.12, 0], [0.08, -0.035]], [[4, s.colours.path]]);
        STAND.forEach(([x, y, a], i) => {
          const says = yours ? yours[i] === true : false, wrong = yours !== undefined && yours[i] !== right?.[i];
          if (wrong) s.dot([x, y], 23, faint(ALARM, 0.6));
          s.coco([x, y], 26, { heading: a, ...(says ? {} : { outline: true, colour: s.colours.ink }) });
        });
      }} />
      <p role="status">{!answers ? 'The orange arrow is the goal, and which way COCO should face there. The circle is 25 centimetres around it.' : !yours ? 'Your function gave no answer.' : off ? `Filled: your function says “arrived”. For the red ones, ${off} of ${STAND.length}, Nav2 says something else.` : 'Filled: arrived. Nav2 says the same about every one of them.'}</p>
    </figure>;
  }
  if (kind === 'sure') {
    const X = (i: number) => (10 * i) / BEAMS.length, Y = (l: number) => 3 + (3 * Math.max(-6, Math.min(6, l))) / 6, steps = (vs: readonly unknown[]): XY[] => [[0, Y(0)], ...vs.flatMap((v, i): XY[] => { const y = Y(num(v) ?? 0); return [[X(i), y], [X(i + 1), y]]; })], last = num(yours?.at(-1)), truth = num(right?.at(-1));
    return <figure className="write-cases-view cl-live">
      <Scene view={FIELD} says="How sure the square is after each beam. The white line is right, the blue one is yours." draw={(s) => {
        axes(s, 'beam after beam', [[Y(4), '4'], [Y(0), '0'], [Y(-4), '−4']], 0);
        for (const l of [-4, 0, 4]) s.line([[0, Y(l)], [10, Y(l)]], [[1, faint(DARK.quiet, 0.35)]]);
        BEAMS.forEach((hit, i) => { const x = X(i + 0.5); if (hit) s.dot([x, 0.3], 4, s.colours.ink); else s.line([[x, 0.12], [x, 0.48]], [[1.5, s.colours.quiet]]); });
        if (yours) s.line(steps(yours), [[5, s.colours.known]]);
        if (right) s.line(steps(right), [[1.5, s.colours.ink]]);
      }} />
      <p role="status">{!answers ? 'At the bottom are 25 beams, one after another. A dot: the beam ended in this square. A line: it went through.' : !yours ? 'Your function gave no answer.' : `White is right, blue is yours. At the end the right number is ${truth?.toFixed(2)}, and yours is ${last?.toFixed(2) ?? 'not a number'}.`}</p>
    </figure>;
  }
  const mine = counted(yours?.[0]), n = WEIGHTS.length, X = (i: number) => (10 * i) / n, most = 8, Y = (c: number) => (6 * Math.min(most, c)) / most, kept = mine?.reduce((a, b) => a + b, 0) ?? 0;
  return <figure className="write-cases-view cl-live">
    <Scene view={FIELD} says="Sixty guesses in a row. The bars say how often each should be copied, the dots how often it was." draw={(s) => {
      axes(s, 'the 60 guesses, side by side', [[Y(most), String(most)], [Y(most / 2), String(most / 2)], [0, '0']]);
      WEIGHTS.forEach((w, i) => s.box([X(i) + 0.02, 0, 10 / n - 0.04, Y(n * w)], faint(DARK.quiet, 0.55)));
      mine?.forEach((c, i) => s.dot([X(i + 0.5), Y(c)], 3.5, s.colours.known));
    }} />
    <p role="status">{!answers ? 'The higher the bar, the more copies that guess should get.' : !yours ? 'Your function gave no answer.' : !mine ? 'What came back is not a list of the guesses that went in.' : `Blue: how often your function copied each one. That makes ${kept} guesses${kept === n ? ', as many as before' : `, but there were ${n} before`}.`}</p>
  </figure>;
}
