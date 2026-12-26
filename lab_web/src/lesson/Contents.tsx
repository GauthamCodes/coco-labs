// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * The contents of Learn, as a picture book (V10): fourteen chapters in five parts, in order, each with a large picture of its own subject as data in the world. They are
 * one path, with one button that goes on where the reader stopped. The reader's own marks (done, begun) come from the progress that is kept in this browser.
 * What the reader can write in Python stands at the end of its chapter, and all ten together on a page of their own (About.tsx).
 */
import { useMemo } from 'react';
import { lessonProgress } from '../course/progress';
import { Key, Scale } from '../design/Scale';
import { Picture } from '../drive/Picture';
import { lessonHref } from './Chapter';
import { CHAPTERS, chapterOf, numberOf, type ChapterId } from './chapters';
import { OpeningPicture } from './OpeningPicture';
import { OPENING } from './opening';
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
  return <main className="book" data-testid="course">
    <header className="cl-open">
      <Picture of="book" alt="COCO at a crossing in the warehouse. Four hundred small arrows lie on the floor around it, each a guess of where it might be. A person and a forklift stand behind." />
      <div className="cl-open-say">
        <h1>How a robot finds its way</h1>
        <p>Fourteen short chapters. Each starts with a question, shows you what really happens and lets you try it.</p>
        {next ? <a className="cl-go" data-testid="carry-on" href={lessonHref(next.id)}>{fresh ? 'Start with chapter 1' : `Carry on with chapter ${at + 1}`}</a> : <a className="cl-go" data-testid="carry-on" href={`${BASE}?view=workbench&tab=studio`}>Write your own algorithm</a>}
        {!fresh && <p className="cl-open-note">{done === CHAPTERS.length ? 'You have done all fourteen.' : `${done === 0 ? 'None' : done} of 14 done so far.`}</p>}
      </div>
    </header>
    {/* under the picture: on it, it would lie on the guesses it explains */}
    <div className="book-key"><Scale title="How well a guess fits, the best being 1" says="The colours of the arrows: red fits best what COCO’s laser sees, green less, blue worst: 0.3 of the best." ticks={[{ name: '0.3', at: 0 }, { name: '0.6', at: 0.44 }, { name: '1', at: 1 }]} /></div>
    {GROUPS.map((g, k) => <section key={g.title} className="book-part" aria-labelledby={`g-${g.of[0]}`}>
      <h2 id={`g-${g.of[0]}`}>{g.title}</h2>
      {/* pairs of uneven width, the wide one now left, now right; what is left over stands alone */}
      <ol start={numberOf(g.of[0])} data-first={k % 2 ? 'narrow' : 'wide'}>{g.of.map((id) => { const c = chapterOf(id)!, n = numberOf(id), mark = marks[n - 1], o = OPENING[id]; return <li key={id}>
        <a href={lessonHref(id)} data-testid={`lesson-${id}`}>
          <OpeningPicture id={id} later={n > 2} />
          <h3><i>{n}</i><span>{c.title}{mark && <small data-mark={mark}>{mark}</small>}</span></h3>
          <p>{c.line}</p>
          <Key says={o.colour} from={o.from} to={o.to} />
        </a>
      </li>; })}</ol>
    </section>)}
    <nav className="book-more" aria-label="More about this book">
      <a href={`${BASE}?view=learn&page=write`}>Write it yourself, in Python</a>
      <a href={`${BASE}?view=learn&page=glossary`}>What the words mean</a>
      <a href={`${BASE}?view=learn&page=progress`}>Your progress</a>
    </nav>
  </main>;
}
