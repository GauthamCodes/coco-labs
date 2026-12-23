// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: "Make the guess bolder". One slider, one button, one table. COCO's model runs in this browser, in the course's
 * sandbox worker, and the course's own grader decides (coco_lab.course.grade: the three routes here and four more).
 * The place under the button always says something and keeps its height, so nothing moves when a result arrives.
 */
import { useEffect, useRef, useState } from 'react';
import { lessonProgress, stars, updateLesson } from '../course/progress';
import { savesData, useSeen } from '../home/useSeen';
import { CALL_LIMIT_MS, Sandbox } from '../studio/sandbox';
import { longer, percent, request, total, verdict, withAnswer, type Bench, type Run } from './bench';
import { HINTS, KNOWN, LESSON, ROUTES, TARGET, WEIGHT } from './content';

const N = (n: number) => n.toLocaleString('en-US');
/** A sentence with its w in italics, as the text sets it. */
export const withW = (says: string) => says.split(/\b(w)\b/).map((part, i) => (i % 2 ? <i key={i}>{part}</i> : part));

export function Bolder() {
  const [near, seen] = useSeen<HTMLDivElement>('500px 0px');
  const before = lessonProgress(LESSON), tried = before.answer?.params?.heuristic_weight;
  const [w, setW] = useState(tried ?? WEIGHT.first);
  const [bench, setBench] = useState<Bench | null>(null);
  const [doing, setDoing] = useState<string | null>(null);   // what the model is doing, in words
  const [trouble, setTrouble] = useState<string | null>(null);
  const [hints, setHints] = useState(before.hints);
  const box = useRef<Sandbox | null>(null), lastHint = useRef<HTMLLIElement>(null);
  const model = () => (box.current ??= new Sandbox());
  /** Stop the model: the next press starts a fresh one. */
  const drop = (mine: Sandbox | null) => { mine?.terminate(); if (box.current === mine) box.current = null; };

  // the model takes a few seconds to start, so it starts when the reader comes near, unless they are saving data
  useEffect(() => { if (seen && !savesData()) { const mine = model(); mine.start().catch(() => drop(mine)); } }, [seen]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => drop(box.current), []);   // eslint-disable-line react-hooks/exhaustive-deps

  const run = async () => {
    if (doing) return;
    const mine = model();
    let now: Bench = { w, yours: [], grade: null }, wrong = 'COCO’s model did not load.';
    setTrouble(null); setBench(now);
    try {
      if (!mine.bootMemory) setDoing('COCO’s model is starting in this page. The first run takes the longest.');
      await mine.start();
      wrong = 'The run stopped early, so it does not count.';
      while (!now.grade) {
        setDoing(now.yours.length < ROUTES.length ? 'Running your w on the three routes.' : 'Now the four routes you don’t see. They take a little longer.');
        const end = await mine.run(request(now), 'planning');
        if (box.current !== mine) return;   // the reader has left the page
        if (!end.ok) {
          if (end.reason === 'time_limit') wrong = `It took longer than ${CALL_LIMIT_MS.planning / 1000} seconds, so it was stopped.`;
          throw new Error(end.message);
        }
        setBench(now = withAnswer(now, end.result));
      }
      const { passed, digest } = now.grade;
      updateLesson(LESSON, (p) => ({ ...p, attempts: p.attempts + 1,
        ...(passed && !p.passed ? { passed, digest, answer: { params: { heuristic_weight: w } }, at: new Date().toISOString() } : {}) }));
    } catch {
      drop(mine);
      setTrouble(wrong); setBench(null);
    } finally { setDoing(null); }
  };
  const hint = () => {
    const n = hints + 1;
    setHints(n);
    updateLesson(LESSON, (p) => ({ ...p, hints: Math.max(p.hints, n) }));
    if (n === HINTS.length) requestAnimationFrame(() => lastHint.current?.focus());   // its button is gone
  };

  const grade = bench?.grade, done = lessonProgress(LESSON);
  return <div className="lesson-bench" ref={near}>
    <div className="lesson-dial">
      <p className="lesson-w"><label htmlFor="lesson-w">Your <i>w</i></label><output htmlFor="lesson-w" data-testid="value-heuristic_weight">{w.toFixed(1)}</output></p>
      <input id="lesson-w" type="range" min={WEIGHT.min} max={WEIGHT.max} step={WEIGHT.step} value={w} data-testid="slider-heuristic_weight"
        style={{ '--done': `${(100 * (w - WEIGHT.min)) / (WEIGHT.max - WEIGHT.min)}%` } as React.CSSProperties} onChange={(e) => setW(Number(e.target.value))} />
      <p className="lesson-ends" aria-hidden="true"><span>1, plain A*</span><span>5</span></p>
      <button type="button" className={done.passed ? 'cl-btn cl-btn--line' : 'cl-btn'} data-testid="check" aria-disabled={doing ? true : undefined} onClick={() => void run()}>{doing ? 'Running' : 'Run it on three routes'}</button>
      <div role="status" className="lesson-told">
        {doing ? <p>{withW(doing)}</p>
          : trouble ? <p>{trouble} Press the button to try again.</p>
          : grade ? <div data-testid="check-result"><p data-testid="verdict" data-passed={String(grade.passed)} data-digest={grade.digest}><b>{grade.passed ? 'Target met.' : 'Not yet.'}</b> {withW(verdict(grade))}</p></div>
          : before.passed && tried ? <p>You met this target before, with <i>w</i>&nbsp;=&nbsp;{tried.toFixed(1)}. Run it again to see the numbers.</p>
          : <p>The table shows what Dijkstra and A* needed, and the most that yours may need.</p>}
      </div>
      <p className="lesson-hint">{done.passed ? <span>Saved in this browser, with {stars(done)} of 3 stars.</span>
        : hints === HINTS.length ? <span>Those are all the hints.</span>
        : <><button type="button" data-testid="hint" onClick={hint}>{hints === 0 ? 'Show a hint' : hints === 1 ? 'Show another hint' : 'Show the last hint'}</button>
          {hints !== 1 && <span>costs 1 of 3 stars</span>}</>}</p>
      {hints > 0 && <ol className="lesson-hints">{HINTS.slice(0, hints).map((h, i) => <li key={h} tabIndex={-1} ref={i === HINTS.length - 1 ? lastHint : undefined}>{withW(h)}</li>)}</ol>}
    </div>
    <Runs yours={bench?.yours ?? []} w={bench?.w} />
  </div>;
}

/** The last column: what the reader's w needed, or, until it has run, the most it may need. */
const Yours = ({ got, beside, most }: { got: string | undefined; beside?: string; most?: string }) => <td>{got ? <div><b>{got}</b> {beside && <small>{beside}</small>}</div> : most && <div className="quiet">{most} <small>at most</small></div>}</td>;

function Runs({ yours, w }: { yours: Run[]; w: number | undefined }) {
  const { dijkstra, astar } = KNOWN, metres = (n: number) => `${n.toFixed(1)} m`, all = yours.length === ROUTES.length;
  return <div className="lesson-runs">
    <table data-testid="runs">
      <caption className="cl-sr">Path length and squares checked on three routes across the Depot, for Dijkstra, A* and your w</caption>
      <thead><tr><td /><th scope="col">Dijkstra</th><th scope="col">A*</th><th scope="col">Yours<small>{yours.length ? <><i>w</i> = {w!.toFixed(1)}</> : 'target'}</small></th></tr></thead>
      <tbody>
        <tr><th scope="rowgroup" colSpan={4}>Path length</th></tr>
        {ROUTES.map((r, i) => <tr key={r.id}><th scope="row">{r.name}</th><td>{metres(dijkstra[i].metres)}</td><td>{metres(astar[i].metres)}</td>
          <Yours got={yours[i] && metres(yours[i].metres)} beside={yours[i] && longer(yours[i].metres, astar[i].metres)} most={metres(Math.floor(10 * TARGET.longer * astar[i].metres) / 10)} /></tr>)}
      </tbody>
      <tbody>
        <tr><th scope="rowgroup" colSpan={4}>Squares checked</th></tr>
        {ROUTES.map((r, i) => <tr key={r.id}><th scope="row">{r.name}</th><td>{N(dijkstra[i].squares)}</td><td>{N(astar[i].squares)}</td><Yours got={yours[i] && N(yours[i].squares)} /></tr>)}
        <tr><th scope="row">All three</th><td>{N(total(dijkstra))}</td><td>{N(total(astar))}</td>
          <Yours got={all ? N(total(yours)) : undefined} beside={`${percent(total(yours) / total(astar))} of A*`} most={N(TARGET.squares * total(astar))} /></tr>
      </tbody>
    </table>
    <p className="quiet">A* finds the cheapest path, not the shortest. A shorter one can run closer to the walls, which costs more.</p>
  </div>;
}
