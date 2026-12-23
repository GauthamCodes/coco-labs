// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: "Make the guess bolder". One slider, one button, one table. COCO's model runs in this browser, in the course's
 * sandbox worker, and the course's own grader decides (coco_lab.course.grade: the three routes here and four more).
 */
import { useEffect, useRef, useState } from 'react';
import { lessonProgress, stars, updateLesson } from '../course/progress';
import { savesData, useSeen } from '../home/useSeen';
import { CALL_LIMIT_MS, Sandbox } from '../studio/sandbox';
import { EMPTY, longer, nextJob, percent, request, total, verdict, withAnswer, type Bench, type Run } from './bench';
import { HINTS, LESSON, ROUTES, WEIGHT } from './content';

const N = (n: number) => n.toLocaleString('en-US');

export function Bolder() {
  const [near, seen] = useSeen<HTMLDivElement>('500px 0px');
  const before = lessonProgress(LESSON), tried = before.answer?.params?.heuristic_weight;
  const [w, setW] = useState(tried ?? WEIGHT.first);
  const [bench, setBench] = useState<Bench>(EMPTY);
  const [doing, setDoing] = useState<string | null>(null);   // what the model is doing, in words
  const [trouble, setTrouble] = useState<string | null>(null);
  const [hints, setHints] = useState(before.hints);
  const now = useRef(EMPTY), box = useRef<Sandbox | null>(null), working = useRef(false), lastHint = useRef<HTMLLIElement>(null);
  const put = (b: Bench) => { now.current = b; setBench(b); };

  /** Run what is still needed, one thing at a time. A press while A* and Dijkstra are running goes in front of them. */
  const work = async () => {
    if (working.current) return;
    working.current = true;
    const mine = (box.current ??= new Sandbox());
    let trouble = 'COCO’s model did not load.';
    try {
      setDoing('COCO’s model is starting in this page.');
      await mine.start();
      trouble = 'The run stopped before it finished, so it does not count.';
      for (let job = nextJob(now.current); job; job = nextJob(now.current)) {
        setDoing(job === 'yours' ? 'Running your w on the three routes.' : job === 'grade' ? 'Now the four routes you don’t see.' : `Running ${job === 'astar' ? 'A*' : 'Dijkstra'} on the same routes.`);
        const end = await mine.run(request(job, now.current), 'planning');
        if (box.current !== mine) return;   // the reader has left the page
        if (!end.ok) {
          if (end.reason === 'time_limit') trouble = `The run took longer than ${CALL_LIMIT_MS.planning / 1000} seconds, so it was stopped and does not count.`;
          throw new Error(end.message);
        }
        const next = withAnswer(now.current, job, end.result);
        if (next.grade && next.grade !== now.current.grade) {
          const { passed, digest } = next.grade;
          updateLesson(LESSON, (p) => ({ ...p, attempts: p.attempts + 1,
            ...(passed && !p.passed ? { passed, digest, answer: { params: { heuristic_weight: next.w! } }, at: new Date().toISOString() } : {}) }));
        }
        put(next);
      }
    } catch {
      mine.terminate();
      if (box.current !== mine) return;
      box.current = null;   // the next press starts a fresh one
      if (now.current.w !== null) setTrouble(trouble);
      put({ ...now.current, w: null, yours: [], grade: null });
    } finally { working.current = false; setDoing(null); }
  };
  useEffect(() => { if (seen && !savesData()) void work(); }, [seen]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { const b = box.current; box.current = null; b?.terminate(); }, []);

  const busy = bench.w !== null && !bench.grade;
  const run = () => {
    if (busy) return;
    setTrouble(null);
    put({ ...now.current, w, yours: [], grade: null });
    void work();
  };
  const hint = () => {
    const n = hints + 1;
    setHints(n);
    updateLesson(LESSON, (p) => ({ ...p, hints: Math.max(p.hints, n) }));
    if (n === HINTS.length) requestAnimationFrame(() => lastHint.current?.focus());   // its button is gone
  };
  const { grade } = bench, done = lessonProgress(LESSON);
  return <div className="lesson-bench" ref={near}>
    <div className="lesson-dial">
      <p className="lesson-w"><label htmlFor="lesson-w">Your w</label><output htmlFor="lesson-w" data-testid="value-heuristic_weight">{w.toFixed(1)}</output></p>
      <input id="lesson-w" type="range" min={WEIGHT.min} max={WEIGHT.max} step={WEIGHT.step} value={w} data-testid="slider-heuristic_weight"
        style={{ '--done': `${(100 * (w - WEIGHT.min)) / (WEIGHT.max - WEIGHT.min)}%` } as React.CSSProperties} onChange={(e) => setW(Number(e.target.value))} />
      <p className="lesson-ends" aria-hidden="true"><span>1, plain A*</span><span>5</span></p>
      <button type="button" className={grade?.passed ? 'cl-btn cl-btn--line' : 'cl-btn'} data-testid="check" aria-disabled={busy || undefined} onClick={run}>{busy ? 'Running' : 'Run it on three routes'}</button>
      <div role="status" className="lesson-told">
        {trouble ? <p>{trouble} Press the button to try again.</p>
          : grade ? <div data-testid="check-result">
            <p data-testid="verdict" data-passed={String(grade.passed)} data-digest={grade.digest}><b>{grade.passed ? 'Target met.' : 'Not yet.'}</b> {verdict(grade).join(' ')}</p>
            {grade.passed && <p className="quiet">Saved in this browser, with {stars(done)} of 3 stars.</p>}
          </div>
          : busy ? <p>{doing}{doing?.startsWith('COCO') && ' The first run takes the longest.'}</p>
          : before.passed && tried ? <p className="quiet">You met this target before, with w = {tried.toFixed(1)}.</p> : null}
      </div>
      <div className="lesson-hints">
        {hints > 0 && <ol>{HINTS.slice(0, hints).map((h, i) => <li key={h} tabIndex={-1} ref={i === HINTS.length - 1 ? lastHint : undefined}>{h}</li>)}</ol>}
        {hints < HINTS.length && !done.passed && <p><button type="button" data-testid="hint" onClick={hint}>{hints === 0 ? 'Show a hint' : hints === 1 ? 'Show another hint' : 'Show the last hint'}</button>
          {hints !== 1 && <span>costs one of this lesson’s three stars</span>}</p>}
      </div>
    </div>
    <Runs bench={bench} w={bench.w ?? w} waiting={doing && !busy ? doing : null} />
  </div>;
}

function Runs({ bench: b, w, waiting }: { bench: Bench; w: number; waiting: string | null }) {
  const cell = (runs: Run[], i: number, of: (r: Run) => string) => <td>{runs[i] && of(runs[i])}</td>;
  const metres = (r: Run) => `${r.metres.toFixed(1)} m`, squares = (r: Run) => N(r.squares);
  const sum = (runs: Run[]) => (runs.length === ROUTES.length ? N(total(runs)) : '');
  const all = b.yours.length === ROUTES.length && b.astar.length === ROUTES.length;
  return <div className="lesson-runs">
    <table data-testid="runs">
      <caption className="cl-sr">Path length and squares checked on three routes across the Depot, for Dijkstra, A* and your w</caption>
      <thead><tr><td /><th scope="col">Dijkstra</th><th scope="col">A*</th><th scope="col">Yours<small>w = {w.toFixed(1)}</small></th></tr></thead>
      <tbody>
        <tr><th scope="rowgroup" colSpan={4}>Path length</th></tr>
        {ROUTES.map((r, i) => <tr key={r.id}><th scope="row">{r.name}</th>{cell(b.dijkstra, i, metres)}{cell(b.astar, i, metres)}
          <td>{b.yours[i] && <>{metres(b.yours[i])}{b.astar[i] && <small>{longer(b.yours[i].metres, b.astar[i].metres)}</small>}</>}</td></tr>)}
      </tbody>
      <tbody>
        <tr><th scope="rowgroup" colSpan={4}>Squares checked</th></tr>
        {ROUTES.map((r, i) => <tr key={r.id}><th scope="row">{r.name}</th>{cell(b.dijkstra, i, squares)}{cell(b.astar, i, squares)}{cell(b.yours, i, squares)}</tr>)}
        <tr className="sum"><th scope="row">All three</th><td>{sum(b.dijkstra)}</td><td>{sum(b.astar)}</td><td>{sum(b.yours)}{all && <small>{percent(total(b.yours) / total(b.astar))} of A*</small>}</td></tr>
      </tbody>
    </table>
    <div className="lesson-note">{waiting && <p className="quiet">{waiting}</p>}
    {b.yours.some((r, i) => b.astar[i] && r.metres < 0.995 * b.astar[i].metres) && <p className="quiet" data-testid="length-note">Shorter is not cheaper: that path runs closer to the walls, which costs more. A* finds the cheapest path, not the shortest.</p>}</div>
  </div>;
}
