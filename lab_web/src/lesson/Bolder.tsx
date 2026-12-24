// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: "Make the guess bolder". Drag w: the picture and the table follow at once (bench.ts). Then test it: COCO's model
 * runs in this browser, in the course's sandbox worker, and the course's own grader decides on seven trips.
 * The place under the button always says something and keeps its height, so nothing moves when a result arrives.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { lessonProgress, updateLesson } from '../course/progress';
import type { Grade } from '../course/types';
import { savesData, useSeen } from '../home/useSeen';
import { reducedMotion } from '../prefs';
import { CALL_LIMIT_MS, Sandbox } from '../studio/sandbox';
import { advice, graded, limits, loadRuns, request, stepOf, total, verdict, type Runs, type Trip } from './bench';
import { LESSON, TRIPS, WEIGHT } from './content';
import { DepotMap } from './Floor';

const N = (n: number) => n.toLocaleString('en-US');
/** A sentence with its w in italics, as the text sets it. */
const withW = (says: string) => says.split(/\b(w)\b/).map((part, i) => (i % 2 ? <i key={i}>{part}</i> : part));

export function Bolder() {
  const [near, seen] = useSeen<HTMLDivElement>('600px 0px');
  const before = lessonProgress(LESSON).answer?.params?.heuristic_weight;
  const [w, setW] = useState(before ?? WEIGHT.first);
  const [runs, setRuns] = useState<Runs | null>(null);
  const [lost, setLost] = useState(false);   // the three trips did not load
  const [doing, setDoing] = useState<string | null>(null);   // what the model is doing, in words
  const [found, setFound] = useState<{ w: number; grade?: Grade; trouble?: string } | null>(null);
  const box = useRef<Sandbox | null>(null), says = useRef<HTMLDivElement>(null);
  const model = () => (box.current ??= new Sandbox());
  /** Stop the model: the next press starts a fresh one. */
  const drop = (mine: Sandbox | null) => { mine?.terminate(); if (box.current === mine) box.current = null; };
  const load = useCallback(() => { setLost(false); loadRuns().then(setRuns, () => setLost(true)); }, []);

  // the three trips load when the reader comes near; the model takes a few seconds to start, so it starts then too, unless they are saving data
  useEffect(() => { if (seen) load(); }, [seen, load]);
  useEffect(() => { if (seen && !savesData()) { const mine = model(); mine.start().catch(() => drop(mine)); } }, [seen]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => drop(box.current), []);   // eslint-disable-line react-hooks/exhaustive-deps

  const test = async () => {
    if (doing) return;
    const mine = model();
    let trouble = 'The test could not start. Check your connection and press the button again.';
    setFound(null);
    says.current?.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });   // the answer comes here
    try {
      setDoing(mine.bootMemory ? 'Testing w on seven trips.' : 'Starting COCO’s model in this page. This takes longest the first time.');
      await mine.start();
      setDoing('Testing w on seven trips.');
      trouble = 'The test stopped early, so it does not count. Press the button again.';
      const end = await mine.run(request(w), 'planning');
      if (box.current !== mine) return;   // the reader has left the page
      if (!end.ok) {
        if (end.reason === 'time_limit') trouble = `The test took longer than ${CALL_LIMIT_MS.planning / 1000} seconds, so it was stopped. Press the button to try again.`;
        throw new Error(end.message);
      }
      const grade = graded(end.result), { passed, digest } = grade;
      setFound({ w, grade });
      updateLesson(LESSON, (p) => ({ ...p, attempts: p.attempts + 1,
        ...(passed && !p.passed ? { passed, digest, answer: { params: { heuristic_weight: w } }, at: new Date().toISOString() } : {}) }));
    } catch {
      drop(mine);
      setFound({ w, trouble });
    } finally { setDoing(null); }
  };

  const step = stepOf(w), now = runs?.steps[step].trips, plain = runs?.steps[0].trips, passed = lessonProgress(LESSON).passed;
  const drag = (e: React.ChangeEvent<HTMLInputElement>) => { setW(Number(e.target.value)); if (!doing) setFound(null); };
  return <div className="lesson-bench" ref={near}>
    <figure className="lesson-depot">
      {lost ? <div className="lesson-lost cl-live" role="alert"><p>The three trips did not load.</p><button type="button" className="cl-btn cl-btn--line" onClick={load}>Load them again</button></div>
        : <DepotMap runs={runs ?? undefined} step={step} />}
      <figcaption>The Depot from above, with COCO at the start of each trip. Its model checked the blue squares and found the orange paths.</figcaption>
    </figure>
    <div className="lesson-dial">
      <p className="lesson-w"><label htmlFor="lesson-w">Your <i>w</i></label><output htmlFor="lesson-w" data-testid="value-heuristic_weight">{w.toFixed(1)}</output></p>
      <input id="lesson-w" type="range" min={WEIGHT.min} max={WEIGHT.max} step={WEIGHT.step} value={w} data-testid="slider-heuristic_weight" aria-valuetext={now ? `${w.toFixed(1)}: ${N(total(now))} squares checked` : undefined}
        style={{ '--done': `${(100 * (w - WEIGHT.min)) / (WEIGHT.max - WEIGHT.min)}%` } as React.CSSProperties} onChange={drag} />
      <p className="lesson-ends" aria-hidden="true"><span>1, plain A*</span><span>5</span></p>
      <Table now={now} plain={plain} />
      <button type="button" className={passed ? 'cl-btn cl-btn--line' : 'cl-btn'} data-testid="check" aria-disabled={doing ? true : undefined} onClick={() => void test()}>{doing ? 'Testing' : 'Test it on four more trips'}</button>
      <div className="lesson-says" ref={says}>
        <div role="status">{doing ? <p>{withW(doing)}</p>
          : found?.trouble ? <p>{found.trouble}</p>
          : found?.grade && <div data-testid="check-result"><p data-testid="verdict" data-passed={String(found.grade.passed)} data-digest={found.grade.digest}><b><i>w</i> = {found.w.toFixed(1)} {found.grade.passed ? 'passes.' : 'does not pass.'}</b> <span>{withW(verdict(found.grade))}</span></p></div>}</div>
        {!doing && !found && now && plain && <p>{withW(advice(w, now, plain))}</p>}
      </div>
    </div>
  </div>;
}

/** Within the limit, or not (then there is nothing to see: the number has to go down). */
const Tick = ({ ok }: { ok: boolean }) => (ok ? <><i className="lesson-tick" /><span className="cl-sr"> kept</span></> : <span className="cl-sr"> not kept</span>);

/** What this w needs on each trip, and the most it may need. The places are there before the numbers. */
function Table({ now, plain }: { now: Trip[] | undefined; plain: Trip[] | undefined }) {
  const most = plain && limits(plain), metres = (n: number) => `${n.toFixed(1)} m`;
  return <table data-testid="runs">
    <caption className="cl-sr">How long each path is and how many squares were checked with this w, and the limits</caption>
    <colgroup><col /><col /><col /><col /><col /></colgroup>
    <thead><tr><td /><th scope="col" colSpan={2}>Path and limit</th><th scope="col" colSpan={2}>Squares and limit</th></tr></thead>
    <tbody>
      {TRIPS.map(({ id }, i) => <tr key={id}><th scope="row">Trip {i + 1}</th><td>{now && metres(now[i].metres)}</td><td>{now && most && <>of {metres(most.metres[i])}<Tick ok={now[i].metres <= most.metres[i]} /></>}</td><td>{now && N(now[i].squares)}</td><td /></tr>)}
      <tr><th scope="row">All three</th><td /><td /><td>{now && N(total(now))}</td><td>{now && most && <>of {N(most.squares)}<Tick ok={total(now) <= most.squares} /></>}</td></tr>
    </tbody>
  </table>;
}
