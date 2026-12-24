// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: the contents of Learn, as in a textbook: fourteen chapters in five groups, each with its number, its picture and
 * one line; what the reader can write in Python; and the few pages about them. The reader's own marks (done, begun)
 * come from the progress that is kept in this browser.
 */
import { useMemo } from 'react';
import { lessonProgress } from '../course/progress';
import { lessonHref } from './Chapter';
import { CHAPTERS, chapterOf, chapterWriting, numberOf, WRITE, type ChapterId } from './chapters';
import './contents.css';

const BASE = import.meta.env.BASE_URL;
export const GROUPS: readonly { title: string; of: readonly ChapterId[] }[] = [
  { title: 'Moving and seeing', of: ['two-wheels', 'laser'] },
  { title: 'Knowing where it is', of: ['chicken-and-egg', 'drift-and-kidnap'] },
  { title: 'Getting somewhere', of: ['astar-vs-dijkstra', 'why-paths-keep-distance', 'what-controllers-optimise', 'replan-or-repair', 'stop-wins'] },
  { title: 'Doing a job', of: ['which-bay-first', 'grasping', 'fleet'] },
  { title: 'Behind it all', of: ['read-a-recording', 'topics-and-frames'] },
];

type Mark = 'done' | 'begun' | null;
export const markOf = (id: string): Mark => { const p = lessonProgress(id); return p.passed ? 'done' : p.predicted !== undefined || p.attempts > 0 ? 'begun' : null; };
/** Where to go on: the first chapter that was begun and not finished, or else the first one that has not been opened. */
export function goOn(marks: readonly Mark[]): number {
  const begun = marks.indexOf('begun');
  if (begun >= 0) return begun;
  const last = marks.lastIndexOf('done'), next = marks.findIndex((m, i) => i > last && m === null);
  return next >= 0 ? next : marks.indexOf(null);
}

export default function Contents() {
  const marks = useMemo(() => CHAPTERS.map((c) => markOf(c.id)), []), done = marks.filter((m) => m === 'done').length, at = goOn(marks), fresh = marks.every((m) => m === null);
  const next = CHAPTERS[at] as typeof CHAPTERS[number] | undefined;
  return <main className="contents" data-testid="course">
    <header className="contents-top">
      <div>
        <h1>How a robot finds its way</h1>
        <p>A small book in fourteen chapters. Each one begins with a question, shows you what really happens, and then lets you try it yourself. The robot in all of them is COCO.</p>
      </div>
      <div className="contents-go">
        {next ? <a className="cl-btn" data-testid="carry-on" href={lessonHref(next.id)}>{fresh ? 'Start with chapter 1' : `Carry on with chapter ${at + 1}`}</a> : <a className="cl-btn" data-testid="carry-on" href={`${BASE}?view=workbench`}>Test your own ideas</a>}
        <p>{fresh ? 'What you do stays in this browser. No account, nothing to install.' : done === CHAPTERS.length ? 'You have done all fourteen.' : `${done === 0 ? 'None' : done} of 14 done so far.`}</p>
      </div>
    </header>
    {GROUPS.map((g) => <section key={g.title} className="contents-group" aria-labelledby={`g-${g.of[0]}`}>
      <h2 id={`g-${g.of[0]}`}>{g.title}</h2>
      <ol start={numberOf(g.of[0])}>{g.of.map((id) => { const c = chapterOf(id)!, n = numberOf(id), mark = marks[n - 1]; return <li key={id}>
        <span className="contents-n" aria-hidden="true">{n}</span>
        <img src={`${BASE}learn/${id}.webp`} alt="" width={372} height={290} loading={n < 4 ? 'eager' : 'lazy'} />
        <div>
          <h3><a href={lessonHref(id)} data-testid={`lesson-${id}`}>{c.title}</a>{mark && <small data-mark={mark}>{mark === 'done' ? 'done' : 'begun'}</small>}</h3>
          <p>{c.line}</p>
        </div>
      </li>; })}</ol>
    </section>)}
    <section className="contents-group" aria-labelledby="g-write">
      <div><h2 id="g-write">Write it yourself</h2><p>Ten pieces of a robot, in Python, right in your browser. COCO runs your code, and tests tell you whether it holds.</p></div>
      <ul className="contents-write">{Object.entries(WRITE).map(([id, w]) => { const c = chapterWriting(id)!; return <li key={id}>
        <h3><a href={lessonHref(id)} data-testid={`lesson-${id}`}>{w.title}</a>{markOf(id) === 'done' && <small data-mark="done">done</small>}</h3>
        <p>{w.line} <span>Chapter {numberOf(c.id)}</span></p>
      </li>; })}</ul>
    </section>
    <nav className="contents-more" aria-label="More about this book">
      <a href={`${BASE}?view=learn&page=glossary`}>What the words mean</a>
      <a href={`${BASE}?view=learn&page=progress`}>Your progress</a>
      <a href={`${BASE}?view=learn&page=teacher`}>For teachers</a>
    </nav>
  </main>;
}
