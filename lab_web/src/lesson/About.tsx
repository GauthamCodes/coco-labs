// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: the pages about the book: what the reader can write in Python, what the words mean, the reader's progress, a link that shows what somebody has done, and
 * the two that teachers need. Nothing here leaves the browser. A completion link carries the answers themselves, so
 * whoever opens it tests them again on their own computer (src/course/links.ts).
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { grade } from '../course/grader';
import { assignmentFragment, completionFragment, csvCell, readAssignment, readCompletion, type Assignment, type Completion } from '../course/links';
import { exportProgress, importProgress, lessonProgress, resetProgress } from '../course/progress';
import { findLesson, type Course, type GlossaryTerm } from '../course/types';
import { lessonHref } from './Chapter';
import { CHAPTERS, chapterOf, chapterWriting, numberOf, WRITE } from './chapters';
import { file, useLoaded } from './data';
import { Trouble } from './Trouble';
import './about.css';

const BASE = import.meta.env.BASE_URL, HOME = `${BASE}?view=learn`, here = () => new URL(BASE, window.location.href).href;
export const titleOf = (id: string) => chapterOf(id)?.title ?? WRITE[id]?.title ?? id;
/** What can be set and tested again: the chapters that have an exercise in the course, and everything that is written in Python. */
export const TESTED: readonly string[] = [...CHAPTERS.filter((c) => 'lesson' in c).map((c) => c.id), ...Object.keys(WRITE)];
const course = () => file(`${BASE}generated/course.json`, (j: Course) => j);

function Frame({ title, says, children, id }: { title: string; says?: ReactNode; children: ReactNode; id: string }) {
  return <main className="learn-about" data-testid="course"><div data-testid={id}>
    <p className="learn-back"><a href={HOME}>All chapters</a></p>
    <h1>{title}</h1>{says && <p className="learn-says">{says}</p>}
    {children}
  </div></main>;
}
/** The course's data, or what to do when it does not come. */
function WithCourse({ children }: { children: (c: Course) => ReactNode }) {
  const [c, again] = useLoaded(course);
  return c === null ? <Trouble says="This did not load." again={again} shape="4" /> : c ? <>{children(c)}</> : <p role="status">One moment.</p>;
}

// -- what can be written ------------------------------------------------------------------------------------------------
/** The ten pages, in the order of their chapters. */
const WRITING = Object.entries(WRITE).sort(([a], [b]) => numberOf(chapterWriting(a)!.id) - numberOf(chapterWriting(b)!.id));
export function Writing() {
  return <Frame id="writing" title="Write it yourself" says="Ten pieces of a robot, written in Python in your browser. COCO runs your code, and tests tell you whether it works.">
    <ul className="learn-write">{WRITING.map(([id, w]) => <li key={id}>
      <h2><a href={lessonHref(id)} data-testid={`lesson-${id}`}>{w.title}</a>{lessonProgress(id).passed && <small data-mark="done">done</small>}</h2>
      <p>{w.line} <span>Chapter {numberOf(chapterWriting(id)!.id)}</span></p>
    </li>)}</ul>
  </Frame>;
}

// -- the words ---------------------------------------------------------------------------------------------------------
/** The chapter that a word of the glossary belongs to, by the number of its module in the course. */
export const chapterOfModule = (n: number): string | undefined => ['', 'astar-vs-dijkstra', 'why-paths-keep-distance', 'replan-or-repair', 'what-controllers-optimise', 'drift-and-kidnap', 'chicken-and-egg', 'stop-wins', 'which-bay-first', 'read-a-recording', 'topics-and-frames'][n] || undefined;
export function Glossary() {
  const [terms, again] = useLoaded(() => file(`${BASE}generated/glossary.json`, (j: GlossaryTerm[]) => j)), [find, setFind] = useState(() => new URLSearchParams(window.location.search).get('term') ?? '');
  const want = find.trim().toLowerCase(), shown = terms?.filter((t) => !want || t.term.toLowerCase().includes(want) || t.text.toLowerCase().includes(want));
  return <Frame id="glossary" title="What the words mean" says="The robotics words on this site, each in a sentence or two.">
    <label className="cl-field learn-find">Find a word<input type="search" value={find} onChange={(e) => setFind(e.target.value)} /></label>
    {terms === null && <Trouble says="The words did not load." again={again} shape="4" />}
    {shown?.length === 0 && <p role="status">No word like that here. Try a shorter one.</p>}
    <dl className="learn-words">{shown?.map((t) => { const c = t.chapter ?? chapterOfModule(t.module); return <div key={t.term}><dt>{t.term}</dt><dd>{t.text}{c && <> <a href={lessonHref(c)}>Chapter&nbsp;{numberOf(c)}</a></>}</dd></div>; })}</dl>
  </Frame>;
}

// -- the reader's progress ---------------------------------------------------------------------------------------------
function save(name: string, text: string, type = 'application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
/** How it went, in words. */
export function howItWent(id: string): string {
  const p = lessonProgress(id);
  if (!p.passed) return p.predicted !== undefined || p.attempts > 0 ? 'begun' : 'not yet';
  return p.solution ? 'done, with a look at our way' : p.hints ? `done, with ${p.hints === 1 ? 'one hint' : `${p.hints} hints`}` : 'done';
}
function Rows({ ids, lead }: { ids: readonly string[]; lead: (id: string) => ReactNode }) {
  return <ol className="learn-rows">{ids.map((id) => <li key={id} data-done={lessonProgress(id).passed || undefined}><span>{lead(id)}</span><a href={lessonHref(id)}>{titleOf(id)}</a><small>{howItWent(id)}</small></li>)}</ol>;
}
export function Progress() {
  const [says, setSays] = useState(''), [sure, setSure] = useState(false), done = TESTED.filter((id) => lessonProgress(id).passed);
  return <Frame id="progress" title="Your progress" says="It is kept in this browser and nowhere else. To take it with you, save it as a file and load that somewhere else.">
    <div className="learn-do">
      <button type="button" className="cl-btn cl-btn--line" onClick={() => save('coco-lab-progress.json', exportProgress())}>Save it as a file</button>
      <label className="cl-btn cl-btn--line learn-load">Load a file<input type="file" accept="application/json,.json" onChange={async (e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (!f) return;
        try { importProgress(await f.text()); setSays('Loaded.'); } catch (x) { setSays(String((x as Error).message)); }
      }} /></label>
      {sure ? <span className="learn-sure">Really clear everything? <button type="button" className="cl-btn cl-btn--line" data-testid="clear-yes" onClick={() => { resetProgress(); setSure(false); setSays('Cleared.'); }}>Yes, clear it</button><button type="button" className="cl-btn cl-btn--line" onClick={() => setSure(false)}>No, keep it</button></span>
        : <button type="button" className="cl-btn cl-btn--line" data-testid="clear" onClick={() => setSure(true)}>Clear it</button>}
      <p role="status">{says}</p>
    </div>
    <h2>The chapters</h2>
    <Rows ids={CHAPTERS.map((c) => c.id)} lead={(id) => numberOf(id)} />
    <h2>What you wrote</h2>
    <Rows ids={Object.keys(WRITE)} lead={(id) => <i>{numberOf(chapterWriting(id)!.id)}</i>} />
    <h2>Show it to someone</h2>
    <WithCourse>{(c) => <MakeLink course={c} title="How a robot finds its way" ids={done} askName />}</WithCourse>
  </Frame>;
}

// -- a link that shows what somebody has done ---------------------------------------------------------------------------
function Copy({ link, name, testid }: { link: string; name: string; testid: string }) {
  const [copied, setCopied] = useState(false);
  return <p className="learn-link"><a href={link} data-testid={testid}>{name}</a><button type="button" className="cl-btn cl-btn--line" onClick={() => { void navigator.clipboard?.writeText(link).then(() => setCopied(true)); }}>{copied ? 'Copied' : 'Copy the link'}</button></p>;
}
/** Why there is no link yet. Some chapters have no answer that can be tested again, and who has finished only those is told so (v8.0.1: "Finish one first"). */
export function nothingYet(assignment: boolean): string {
  const none = CHAPTERS.flatMap((c, k) => ('lesson' in c ? [] : [k + 1]));
  return assignment ? 'There is no answer to put in the link yet. Finish one first.'
    : `There is no answer to put in the link yet. Chapters ${none.slice(0, -1).join(', ')} and ${none.at(-1)} have none that can be tested again. Finish another one, or write something in Python.`;
}
function MakeLink({ course: c, title, ids, askName, assignment }: { course: Course; title: string; ids: readonly string[]; askName: boolean; assignment?: string }) {
  const [name, setName] = useState(''), [link, setLink] = useState(''), [wrong, setWrong] = useState('');
  const entries = ids.flatMap((id) => { const f = findLesson(c, id), p = lessonProgress(id); return f && p.passed && p.answer ? [{ lesson: id, exercise: f.lesson.try, answer: p.answer, hints: p.hints, solution: p.solution }] : []; });
  const make = async () => {
    setWrong('');
    if (!entries.length) { setWrong(nothingYet(!!assignment)); return; }
    try { setLink(`${here()}?view=learn&page=verify#${await completionFragment({ title, name: name.trim() || undefined, assignment, issued: new Date().toISOString().slice(0, 10), entries })}`); } catch (x) { setWrong(String((x as Error).message)); }
  };
  return <div className="learn-make">
    <p>This makes a link with your answers in it. Whoever opens it sees them tested again, on their own computer. It shows that the answers are right, not who found them.</p>
    {askName && <label className="cl-field">Your name, if you like. It is only in the link.<input value={name} maxLength={80} autoComplete="off" onChange={(e) => { setName(e.target.value); setLink(''); }} /></label>}
    <button type="button" className="cl-btn cl-btn--line" data-testid="make-completion" onClick={() => void make()}>Make the link, with {entries.length === 1 ? 'one answer' : `${entries.length} answers`}</button>
    {wrong && <p role="alert">{wrong}</p>}
    {link && <Copy link={link} name="Your link" testid="completion-link" />}
  </div>;
}

export interface Row { lesson: string; title: string; passed: boolean; hints: number; solution: boolean; message: string }
/** Test every answer of a link again, one after another. */
async function testAgain(c: Course, done: Completion, onRow?: (r: Row) => void): Promise<Row[]> {
  const rows: Row[] = [];
  for (const en of done.entries) {
    const f = findLesson(c, en.lesson), e = c.exercises[en.exercise], base = { lesson: en.lesson, title: titleOf(en.lesson), hints: en.hints, solution: en.solution };
    let row: Row;
    if (!f || !e || f.lesson.try !== en.exercise) row = { ...base, passed: false, message: 'this is not in the book' };
    else if (e.type === 'predict') { const ok = en.answer.choice === e.answer; row = { ...base, passed: ok, message: ok ? 'the right answer' : 'a wrong answer' }; }
    else { const g = await grade(e, en.answer); row = { ...base, passed: g.passed, message: g.passed ? `${g.checks} tests passed` : `${g.checks_passed} of ${g.checks} tests passed` }; }
    rows.push(row); onRow?.(row);
  }
  return rows;
}
function Tested({ rows }: { rows: readonly Row[] }) {
  return <div className="learn-table"><table data-testid="verify-table"><thead><tr><th scope="col">What</th><th scope="col">Tested now</th><th scope="col">Help, as they say</th></tr></thead>
    <tbody>{rows.map((r, i) => <tr key={`${i}:${r.lesson}`} data-ok={r.passed || undefined}><th scope="row">{r.title}</th><td><b>{r.passed ? 'Right' : 'Wrong'}</b><small>{r.message}</small></td><td>{r.solution ? 'looked at our way' : r.hints ? (r.hints === 1 ? 'one hint' : `${r.hints} hints`) : 'none'}</td></tr>)}</tbody></table></div>;
}
/** What stands behind the # of a link, and of the next one that is opened in the same tab: a browser does not load the page again for that. */
function useBehind(kind: 'assign' | 'done'): string {
  const [hash, setHash] = useState(() => (typeof window === 'undefined' ? '' : window.location.hash));
  useEffect(() => {
    const on = () => { if (window.location.hash.startsWith(`#${kind}=`)) setHash(window.location.hash); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, [kind]);
  return hash;
}
function Verified({ course: c, hash }: { course: Course; hash: string }) {
  const [done, setDone] = useState<Completion | null>(null), [rows, setRows] = useState<Row[]>([]), [over, setOver] = useState(false), [wrong, setWrong] = useState('');
  useEffect(() => {
    let mine = true;
    readCompletion(hash).then(async (x) => {
      if (!mine) return;
      setDone(x); await testAgain(c, x, (r) => { if (mine) setRows((rs) => [...rs, r]); }); if (mine) setOver(true);
    }).catch(() => { if (mine) setWrong('There is nothing in this link that we can read. Perhaps a part of it is missing.'); });
    return () => { mine = false; };
  }, [c, hash]);
  if (wrong) return <p role="alert">{wrong}</p>;
  if (!done) return null;
  return <>
    <p className="learn-who"><b>{done.name || 'Somebody'}</b> made this link on {done.issued}{done.assignment ? <>, for “{done.assignment}”</> : done.title ? <>, for “{done.title}”</> : null}.</p>
    <p role="status" data-testid="verify-status">{over ? `${rows.filter((r) => r.passed).length} of ${rows.length} answers are right.` : `Testing answer ${rows.length + 1} of ${done.entries.length}.`}</p>
    <Tested rows={rows} />
  </>;
}
export function Verify() {
  const hash = useBehind('done');
  return <Frame id="verify" title="What somebody has done" says="Every answer in this link is being tested again, right now, on your computer. That shows that the answers are right. It doesn’t show who found them. The name and the help are what they say themselves.">
    <WithCourse>{(c) => <Verified key={hash} course={c} hash={hash} />}</WithCourse>
  </Frame>;
}

// -- for teachers, and what they set -------------------------------------------------------------------------------------
export function AssignmentPage() { const hash = useBehind('assign'); return <Assigned key={hash} hash={hash} />; }
function Assigned({ hash }: { hash: string }) {
  const [a, setA] = useState<Assignment | null>(null), [wrong, setWrong] = useState('');
  useEffect(() => { readAssignment(hash).then(setA).catch(() => setWrong('There is no assignment in this link that we can read. Ask for a new one.')); }, [hash]);
  const ids = a?.lessons.filter((id) => TESTED.includes(id)) ?? [];
  return <Frame id="assignment" title={a?.title || 'Something to do'} says={a?.deadline ? <>Until {a.deadline}.</> : undefined}>
    {wrong && <p role="alert">{wrong}</p>}
    {a && <><Rows ids={ids} lead={(id) => (chapterOf(id) ? numberOf(id) : <i>{numberOf(chapterWriting(id)!.id)}</i>)} />
      <h2>Hand it in</h2>
      <WithCourse>{(c) => <MakeLink course={c} title={a.title} ids={ids} askName={a.askName} assignment={a.title} />}</WithCourse></>}
  </Frame>;
}

export function Teacher() {
  const [title, setTitle] = useState(''), [until, setUntil] = useState(''), [askName, setAskName] = useState(true), [chosen, setChosen] = useState<string[]>([]), [link, setLink] = useState('');
  const pick = (id: string, on: boolean) => { setLink(''); setChosen((c) => TESTED.filter((x) => (x === id ? on : c.includes(x)))); };
  const box = (id: string) => <label key={id} className="learn-pick"><input type="checkbox" data-testid={`pick-${id}`} checked={chosen.includes(id)} onChange={(e) => pick(id, e.target.checked)} /><span>{titleOf(id)}</span></label>;
  const make = async () => setLink(`${here()}?view=learn&page=assignment#${await assignmentFragment({ title: title.trim() || 'Robots', lessons: chosen, deadline: until.trim() || undefined, askName })}`);
  return <Frame id="teacher" title="For teachers" says="Set chapters and exercises with a link, and test your students’ answers. Nobody needs an account, and nothing is sent to us.">
    <section className="learn-step" aria-labelledby="set"><h2 id="set">Set an assignment</h2><div>
      <label className="cl-field">Name<input value={title} maxLength={120} placeholder="Robots" onChange={(e) => { setTitle(e.target.value); setLink(''); }} /></label>
      <label className="cl-field">Due date (optional). It is only shown, nothing closes.<input value={until} maxLength={60} onChange={(e) => { setUntil(e.target.value); setLink(''); }} /></label>
      <fieldset><legend>Chapters, each with one task to solve</legend>{TESTED.filter((id) => chapterOf(id)).map(box)}</fieldset>
      <fieldset><legend>Code to write in Python</legend>{TESTED.filter((id) => WRITE[id]).map(box)}</fieldset>
      <label className="learn-pick"><input type="checkbox" checked={askName} onChange={(e) => { setAskName(e.target.checked); setLink(''); }} /><span>Ask for a name. It stays in the student’s own link.</span></label>
      <button type="button" className="cl-btn" data-testid="make-assignment" aria-disabled={!chosen.length || undefined} onClick={() => { if (chosen.length) void make(); }}>{chosen.length ? 'Make the link' : 'Choose a chapter or an exercise first'}</button>
      {link && <Copy link={link} name="The link for your students" testid="assignment-link" />}
    </div></section>
    <section className="learn-step" aria-labelledby="class"><h2 id="class">Test their answers</h2><div><WithCourse>{(c) => <Class course={c} />}</WithCourse></div></section>
  </Frame>;
}
function Class({ course: c }: { course: Course }) {
  const [links, setLinks] = useState(''), [doing, setDoing] = useState(''), [all, setAll] = useState<{ who: string; title: string; rows: Row[]; wrong?: string }[]>([]);
  const list = useMemo(() => links.split(/\s+/).filter(Boolean), [links]);
  const test = async () => {
    setAll([]);
    for (const [i, line] of list.entries()) {
      setDoing(`Testing link ${i + 1} of ${list.length}. An answer in Python can take up to a minute.`);
      try { const done = await readCompletion(line.includes('#') ? line.slice(line.indexOf('#')) : line), rows = await testAgain(c, done); setAll((t) => [...t, { who: done.name || 'No name', title: done.title, rows }]); }
      catch { setAll((t) => [...t, { who: `Link ${i + 1}`, title: line.slice(0, 40), rows: [], wrong: 'This link can’t be read. Perhaps a part of it is missing.' }]); }
    }
    setDoing('');
  };
  const table = () => [['name', 'set', 'what', 'tested now', 'hints', 'looked at our way', 'detail'], ...all.flatMap((t) => (t.wrong ? [[t.who, t.title, '', 'link not readable', '', '', t.wrong]] : t.rows.map((r) => [t.who, t.title, r.title, r.passed ? 'right' : 'wrong', r.hints, r.solution ? 'yes' : 'no', r.message])))].map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
  return <>
    <label className="cl-field">Paste the links your students sent you, one below the other<textarea value={links} rows={6} data-testid="class-links" onChange={(e) => setLinks(e.target.value)} /></label>
    <div className="learn-do">
      <button type="button" className="cl-btn cl-btn--line" data-testid="check-class" aria-disabled={!list.length || doing ? true : undefined} onClick={() => { if (list.length && !doing) void test(); }}>Test them all</button>
      <button type="button" className="cl-btn cl-btn--line" data-testid="class-csv" aria-disabled={!all.length || undefined} onClick={() => { if (all.length) save('coco-lab-class.csv', table(), 'text/csv'); }}>Save as a table (CSV)</button>
      <p role="status">{doing}</p>
    </div>
    {all.map((t, i) => <div key={i} className="learn-student" data-testid="class-row"><h3>{t.who}</h3>{t.wrong ? <p>{t.wrong}</p> : <Tested rows={t.rows} />}</div>)}
  </>;
}
