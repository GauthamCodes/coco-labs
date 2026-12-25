// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: "Write it yourself": one page for each of ten pieces of a robot. The reader's file runs in the course's sandbox in
 * this browser: on one of the exercise's trips, drawn on the floor, or with its answers drawn next to the right ones; and
 * then against the course's own tests (coco_lab.course), some of them on trips that nobody has seen.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { lessonProgress, updateLesson } from '../course/progress';
import type { CheckResult, Exercise, Scenario } from '../course/types';
import { readPref, reducedMotion, writePref } from '../prefs';
import type { StudioEditor } from '../studio/editor';
import { codeFragment } from '../studio/codelink';
import { floorMap, StudioView, type Floor, type Look, type MapInfo, type RunDraw } from '../studio/StudioView';
import { saveBytes, zipFiles } from '../workbench/exports';
import '../workbench/tools.css';
import { CASES, Cases, type Answers } from './Cases';
import { lessonHref } from './Chapter';
import { chapterWriting, numberOf, WRITE } from './chapters';
import { file, useLoaded } from './data';
import { Pick } from './Dial';
import { Trouble } from './Trouble';
import { useCheck } from './useCheck';
import { TASKS } from './write_pages';
import './lesson.css';

const BASE = import.meta.env.BASE_URL;
type Wrong = { line: number; message: string };
interface Ran { success: boolean; status: string; metrics: Record<string, number | null>; draw?: { path_cells: number[][] }; report?: { error: { type: string; message: string; line: number | null } | null; problems?: { message: string }[] } }

const percent = (q: number) => `${Math.max(1, Math.round(100 * (q - 1)))}%`;
const numbers = (rs: CheckResult[]) => rs.map((r) => r.measured).filter((v): v is number => typeof v === 'number');
const good = (rs: CheckResult[]) => rs.filter((r) => r.passed).length;
const total = (rs: CheckResult[], i: 0 | 1) => rs.reduce((n, r) => n + Number(String(r.measured ?? '0/0').split('/')[i]), 0);
/** What each kind of test measured, over all trips or cases, those the reader sees and those they don't. */
export const MEASURED: Readonly<Record<string, (rs: CheckResult[]) => string>> = {
  success_all: (rs) => `${good(rs)} of ${rs.length}`,
  success_rate_min: (rs) => `${total(rs, 0)} of ${total(rs, 1)}`,
  ratio_max: (rs) => { const q = Math.max(...numbers(rs)); return numbers(rs).length < rs.length ? 'not on every trip' : q <= 1 + 1e-6 ? 'none' : `${percent(q)} more at worst`; },
  median_ratio_max: (rs) => { const q = Math.max(...numbers(rs)); return numbers(rs).length < rs.length ? 'nothing to compare' : q <= 1 + 1e-6 ? 'no longer' : `${percent(q)} longer`; },
  sum_ratio_max: (rs) => (numbers(rs).length < rs.length ? 'nothing to compare' : `${Math.round(100 * Math.max(...numbers(rs)))}%`),
  zone_avoid: (rs) => { const n = numbers(rs).reduce((a, b) => a + b, 0); return n ? `${n} squares inside` : good(rs) === rs.length ? 'none' : 'no path'; },
  metric_max: (rs) => (good(rs) === rs.length ? 'nothing' : `${rs.length - good(rs)} of ${rs.length} drives touched something`),
  metric_min: (rs) => { const least = Math.min(...numbers(rs)); return !numbers(rs).length ? 'nothing to measure' : least < 0 ? `${Math.round(-100 * least)} cm into one` : `${Math.round(100 * least)} cm left at the closest`; },
  function_cases: (rs) => (rs.some((r) => r.measured === null) ? 'it stopped' : `${total(rs, 0)} of ${total(rs, 1)}`),
  resample: (rs) => (good(rs) === rs.length ? `${total(rs, 0)} of ${total(rs, 1)}` : 'not always'),
  exports: (rs) => (good(rs) === rs.length ? `${rs[0].measured} files` : 'no'),
};
/** What went wrong first, as Python would say it: "f(0.3) returned 0, expected 113". */
export const firstWrong = (rs: readonly CheckResult[]): string | null => { const r = rs.find((x) => !x.passed && ['function_cases', 'resample', 'exports', 'load'].includes(x.check)); return r ? r.message.replace(/^.*?; first: /, '') : null; };

/** What the run on one trip came to. */
function ended(r: Ran, control: boolean): string {
  const e = r.report?.error, m = r.metrics, n = (v: number) => Math.round(v).toLocaleString('en-US');
  if (e) return `It stopped${e.line ? ` in line ${e.line}` : ''}: ${e.type}, ${e.message}`;
  if (control) return r.success ? `It arrived after ${m.path_length_m?.toFixed(1)} metres${m.contacts ? ', but it touched something' : ''}.` : m.contacts ? 'It touched something and did not arrive.' : 'It did not arrive.';
  if (!r.success) return r.status === 'collision' ? 'That path goes through something.' : r.status === 'no_path' ? 'It found no path.' : `It did not work: ${r.report?.problems?.[0]?.message ?? r.status.replaceAll('_', ' ')}.`;
  return `It checked ${n(m.expansions ?? 0)} squares and found a path of ${m.path_length_m?.toFixed(1)} metres.`;
}

const isLook = (v: unknown): v is Look => v === 'game' || v === 'sim';
const isText = (v: unknown): v is Record<string, string> => typeof v === 'object' && v !== null && Object.values(v).every((x) => typeof x === 'string');
const exercises = () => file(`${BASE}generated/course.json`, (j: { exercises: Record<string, Exercise> }) => j.exercises);
const floors = () => file(`${BASE}generated/r1/sets.json`, (j: { floors: Record<string, Floor> }) => j.floors);

export default function Write({ id }: { id: string }) {
  const task = TASKS[id], chapter = chapterWriting(id)!, others = chapter.write!, [all, again] = useLoaded(exercises), e = all?.[task.exercise], [passed, setPassed] = useState(() => lessonProgress(id).passed), next = others[others.indexOf(id) + 1];
  return <main className="lesson write" data-testid="course"><article data-testid="lesson" data-lesson={id}>
    <p className="lesson-chapter"><a href={`${BASE}?view=learn`}>All chapters</a><a href={lessonHref(chapter.id)}>Chapter {numberOf(chapter.id)}: {chapter.title}</a></p>
    <div className="write-top">
      <header className="lesson-top"><h1>{WRITE[id].title}</h1><p className="lesson-names">{others.length > 1 ? `Write it yourself, ${others.indexOf(id) + 1} of ${others.length} in this chapter` : 'Write it yourself'}</p>{task.text}</header>
      <section className="write-passes" aria-labelledby="passes"><h2 id="passes">It is good enough when</h2><ul>{Object.entries(task.tests).map(([k, t]) => <li key={k}>{t[0].toLowerCase() + t.slice(1)}</li>)}</ul></section>
    </div>
    {all === null ? <Trouble says="The exercise did not load." again={again} shape="3" /> : <Desk id={id} e={e} onPass={() => setPassed(true)} />}
    <div className="lesson-part write-ros2"><h2>In ROS 2</h2>{task.ros2}</div>
    <section className="lesson-part lesson-next"><p><a className={passed ? 'cl-btn' : 'cl-btn cl-btn--line'} data-testid="next" href={lessonHref(next ?? chapter.id)}>{next ? `Next: ${WRITE[next].title}` : `Back to chapter ${numberOf(chapter.id)}`}</a></p></section>
  </article></main>;
}

/** The file on one side; on the other what it does, and under both what the tests say. */
function Desk({ id, e, onPass }: { id: string; e: Exercise | undefined; onPass: () => void }) {
  const task = TASKS[id], told = lessonProgress(id), runs = task.drawing === 'floor' || task.drawing === 'drive', control = task.drawing === 'drive';
  const check = useCheck<{ code: string }>(task.exercise, id, false, 'Testing it. Some of the trips are new to everyone.', task.family);
  const host = useRef<HTMLDivElement>(null), editor = useRef<StudioEditor | null>(null), code = useRef(''), view = useRef<HTMLDivElement>(null), result = useRef<HTMLDivElement>(null);
  const [wrong, setWrong] = useState<Wrong[]>([]), [hints, setHints] = useState(told.hints), [solution, setSolution] = useState(told.solution), [, again] = useState(0);
  const [look, setLook] = useState<Look>(() => readPref<Look>('view', 'game', isLook)), [plans] = useLoaded(floors, runs), [map, setMap] = useState<MapInfo | null>(null);
  const [trip, setTrip] = useState(task.trip ?? 0), [extra, setExtra] = useState<Scenario | null>(null), [run, setRun] = useState<RunDraw | null>(null), [says, setSays] = useState(''), [turn, setTurn] = useState(0), [answers, setAnswers] = useState<Answers | null>(null);
  const trips = [...(e?.public_scenarios ?? []), ...(extra ? [extra] : [])], at = trips[Math.min(trip, trips.length - 1)];
  const floor = useMemo(() => map ?? (plans && e?.world ? floorMap(plans[e.world]) : null), [map, plans, e?.world]);

  useEffect(() => {
    if (!e) return;
    let here = true;
    code.current = readPref('writing', {}, isText)[id] ?? (told.answer?.code as string | undefined) ?? e.starter_code!;
    void import('../studio/editor').then(({ createEditor }) => {
      if (here && host.current) editor.current = createEditor(host.current, code.current, (text) => { code.current = text; check.clear(); writePref('writing', { ...readPref('writing', {}, isText), [id]: text }); });
    });
    return () => { here = false; editor.current?.destroy(); editor.current = null; };
  }, [e]);   // eslint-disable-line react-hooks/exhaustive-deps
  const show = (list: Wrong[]) => { setWrong(list); editor.current?.mark(list); };
  const bring = () => { const r = view.current?.getBoundingClientRect(); if (r && (r.top > window.innerHeight * 0.6 || r.top < 0)) view.current?.scrollIntoView({ block: 'start' }); };

  const tryIt = async (which = trip, one: Scenario | undefined = at) => {
    if (!e || check.doing) return;
    show([]); bring();
    if (!runs) {
      const got = await check.ask({ op: 'cases', exercise: e.id, code: [code.current], cases: CASES[task.drawing as keyof typeof CASES] }, 'Running your function.');
      if (got) { const a = JSON.parse(got) as Answers; setAnswers(a); show(a.problems ?? (a.error ? [{ line: a.error.line ?? 0, message: `${a.error.type}: ${a.error.message}` }] : [])); }
      return;
    }
    if (!one) return;
    setTrip(which);
    const bad = await check.ask({ op: 'check', code: [code.current] }, 'Reading your file.');
    if (!bad) return;
    const c = JSON.parse(bad) as { ok: boolean; problems?: Wrong[]; error?: { type: string; message: string; line: number | null } };
    if (!c.ok) { show(c.problems ?? (c.error ? [{ line: c.error.line ?? 0, message: `${c.error.type}: ${c.error.message}` }] : [])); return; }
    if (!map) { const got = await check.ask({ op: 'map', world: e.world }, 'Fetching the floor.'); if (got) setMap(JSON.parse(got) as MapInfo); }
    const draw: RunDraw = { family: control ? 'control' : 'planning', frames: [], expand: [], push: [], pathCells: [], start: one.start, goal: one.goal, done: false, label: 'Your code' };
    setRun({ ...draw }); setSays(''); setTurn((n) => n + 1);
    let soon = 0;
    const got = await check.ask({ op: 'trip', exercise: e.id, code: [code.current], trip: one }, control ? 'COCO is driving with your number.' : 'Your code is looking for a path.', (chunk) => {
      draw.frames.push(...chunk.frames);
      for (const [k, list] of Object.entries(chunk.events)) { const to = k === 'expand' ? draw.expand : k === 'push' || k === 'frontier' ? draw.push : null; if (to) for (const d of list) { const x = Number(d.x), y = Number(d.y); if (Number.isFinite(x) && Number.isFinite(y)) to.push(x, y); } }
      soon ||= requestAnimationFrame(() => { soon = 0; setRun({ ...draw }); });
    });
    cancelAnimationFrame(soon);
    draw.done = true;
    if (got) { const r = JSON.parse(got) as Ran; draw.pathCells = r.draw?.path_cells ?? []; setSays(ended(r, control)); const err = r.report?.error; if (err?.line) show([{ line: err.line, message: `${err.type}: ${err.message}` }]); }
    setRun({ ...draw });
  };
  const testIt = async () => { show([]); await check.test({ code: code.current }); again((n) => n + 1); if (lessonProgress(id).passed) onPass(); requestAnimationFrame(() => result.current?.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' })); };

  const g = check.found?.grade, kinds = Object.entries(task.tests).map(([kind, name]) => ({ kind, name, rs: g?.results.filter((r) => r.check === kind) ?? [] })), first = g ? firstWrong(g.results) : null;
  const lost = g && !g.passed && runs ? [...(g.scenarios?.public ?? []), ...(g.scenarios?.hidden ?? [])].find((s) => g.results.some((r) => !r.passed && r.scenario === s.id)) : undefined;
  const showLost = () => {
    const known = (e?.public_scenarios ?? []).findIndex((s) => s.id === lost!.id);
    if (known < 0) setExtra(lost!);
    void tryIt(known < 0 ? (e?.public_scenarios?.length ?? 0) : known, lost);
  };
  const p = lessonProgress(id), open = (n: number) => { setHints(n); updateLesson(id, (l) => ({ ...l, hints: Math.max(l.hints, n) })); };
  const toResearch = useCallback(async () => { window.location.href = `${BASE}?view=workbench&tab=studio#${await codeFragment({ code: code.current, file: `${id.replaceAll('-', '_')}.py` })}`; }, [id]);
  const pack = async () => {
    const got = await check.ask({ op: 'export', code: [code.current], name: 'my_planner' }, 'Packing it up.');
    if (got) { const text = new TextEncoder(); saveBytes('coco_user_my_planner.zip', zipFiles(Object.fromEntries(Object.entries(JSON.parse(got) as Record<string, string>).map(([k, v]) => [k, text.encode(v)])))); }
  };
  return <section className="write-desk" aria-label="Your file, and what it does">
    <div className="write-code">
      <div className="st-paper"><div className="st-lines" ref={host} data-testid="editor" /><p className="st-leave" id="code-leave">Tab moves a line in. To leave the code, press Esc and then Tab.</p></div>
      {wrong.length > 0 && <div className="tl-wrong" role="alert" data-testid="write-wrong">{wrong.map((w, i) => <p key={i}>{w.line ? <><button type="button" className="tl-plain" onClick={() => editor.current?.goto(w.line)}>Line {w.line}</button>: </> : null}{w.message}</p>)}</div>}
      <div className="write-do">
        <button type="button" className={g?.passed ? 'cl-btn cl-btn--line' : 'cl-btn'} data-testid="check" aria-disabled={check.doing || !e ? true : undefined} onClick={() => void testIt()}>Test it</button>
        <button type="button" className="cl-btn cl-btn--line" data-testid="write-run" aria-disabled={check.doing || !e ? true : undefined} onClick={() => void tryIt()}>Run it</button>
        <button type="button" className="tl-plain" disabled={!e} onClick={() => editor.current?.setText(e!.starter_code!)}>Start over</button>
      </div>
      <p className="write-now" role="status">{check.doing ? `${check.doing}${check.seconds > 2 ? ` ${check.seconds} s` : ''}` : check.lost ?? check.found?.trouble ?? ''}</p>
    </div>
    <div className="write-view" ref={view}>
      {runs ? <>
        {trips.length > 1 && <Pick name="Which trip" plain value={String(Math.min(trip, trips.length - 1))} testid="trip" onPick={(i) => { setTrip(Number(i)); setRun(null); setSays(''); }} of={trips.map((_, i) => ({ id: String(i), name: extra && i === trips.length - 1 ? 'The one that failed' : `Trip ${i + 1}` }))} />}
        <StudioView map={floor} ends={at ? { start: at.start, goal: at.goal } : null} zone={at?.zone} turn={turn} look={look} onLook={(l) => { setLook(l); writePref('view', l); }} says=""
          panes={[{ title: 'Your code', says: says || (run && !run.done ? 'It is still running.' : 'From the dot to the ring.'), run }]} />
      </> : <Cases kind={task.drawing as keyof typeof CASES} answers={answers} />}
    </div>

    <div className="write-result" ref={result} data-testid={g ? 'check-result' : undefined}>
      {g ? <>
        <h2 data-testid="verdict" data-passed={String(g.passed)} data-digest={g.digest}><span role="status">{g.passed ? 'It passes.' : 'Not yet.'}</span></h2>
        <ul>{kinds.map(({ kind, name, rs }) => rs.length > 0 && <li key={kind} data-ok={rs.every((r) => r.passed) || undefined}><i aria-hidden="true" /><span>{name}<small>{MEASURED[kind](rs)}</small></span><b className="cl-sr">{rs.every((r) => r.passed) ? 'passed' : 'failed'}</b></li>)}</ul>
        {first && <p><code>{first}</code></p>}
        {lost && <p><button type="button" className="cl-btn cl-btn--line" data-testid="show-lost" onClick={showLost}>Show me where</button></p>}
        {g.passed && id === 'export-a-node' && <p><button type="button" className="cl-btn cl-btn--line" data-testid="write-export" onClick={() => void pack()}>Download the ROS 2 package</button></p>}
        {g.passed && runs && id !== 'export-a-node' && <p><button type="button" className="tl-plain" data-testid="write-to-research" onClick={() => void toResearch()}>Take it to Research</button>, and try it on a hundred trips.</p>}
      </> : p.passed ? <p>You have done this one.{p.solution ? ' You had a look at our way of doing it.' : p.hints ? ` You used ${p.hints} of 3 hints.` : ''}</p> : <p>“Run it” shows what your file does. “Test it” tells you whether it is good enough.</p>}
    </div>
    <div className="write-help">
      <h2>Stuck?</h2>
      {task.hints.slice(0, hints).map((h, i) => <p key={i}>{h}</p>)}
      {hints < 3 && <button type="button" className="tl-plain" data-testid="hint" onClick={() => open(hints + 1)}>{hints === 0 ? 'Give me a hint' : hints === 1 ? 'Another hint' : 'One more. This one almost gives it away'}</button>}
      {solution ? <details open><summary>How we did it</summary><pre data-testid="solution">{e?.solution_code}</pre></details>
        : p.attempts > 0 && <button type="button" className="tl-plain" data-testid="show-solution" onClick={() => { setSolution(true); updateLesson(id, (l) => ({ ...l, solution: true })); }}>Show me how you did it</button>}
    </div>
  </section>;
}
