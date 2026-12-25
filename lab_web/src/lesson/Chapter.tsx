// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: a chapter as one page of a textbook. The question comes first, and the rest opens when it is answered or skipped.
 * A dark band is where something runs; the light parts around it say why, give the reader something to do, and show the
 * same thing in ROS 2. What is on the page, in which order and under which name is in chapters.ts.
 */
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { lessonProgress, onProgress, updateLesson } from '../course/progress';
import { evidenceHref } from '../learn/evidence';
import { reducedMotion } from '../prefs';
import { CHAPTERS, chapterOf, numberOf, partAsked, WRITE, type ChapterId, type Chapter as Info } from './chapters';
import { EVIDENCE, type Claim } from './claims';
import './lesson.css';

const BASE = import.meta.env.BASE_URL;
export const lessonHref = (id: string) => `${BASE}?view=learn&lesson=${id}`;

/** The words of a sentence that lead to what shows it is true. */
export function Shown({ by, file, children }: { by?: Claim; file?: string; children: ReactNode }) {
  const at = by ? EVIDENCE[by].at : file!;
  // a source note has no heading of its own to link to
  return <a href={evidenceHref(at.replace(/^(docs\/v2\/r4\/SOURCES\.md) > .*/, '$1'))} target="_blank" rel="noreferrer" data-testid={by && `claim-${by}`}>{children}</a>;
}

/** An answer to choose, and what to say to whoever chose it: far below the question, so it says what they chose. */
export interface Option { says: string; chose: string; why: string }
/** `options` in the course's own order, `order`: the order on the page, so that the right one is not always in the same place. */
export interface Ask { title: string; text?: ReactNode; options: readonly Option[]; answer: number; order?: readonly number[]; /** the right answer to it is the chapter's exercise in the course */ counts?: boolean }

interface Reading { info: Info; ask: Ask; picked: number | null; told: boolean; end: () => void; here: string; open: boolean; go: (part: string) => (e: React.MouseEvent) => void }
const Page = createContext<Reading | null>(null);
export const useChapter = () => useContext(Page)!;

/** Rows to choose from. The arrow keys move between them without choosing, because choosing answers at once. */
export function Choices({ ask, picked, told, onPick, labelledby, id = 'option' }: { ask: Ask; picked: number | null; told: boolean; onPick: (i: number) => void; labelledby: string; id?: string }) {
  const rows = useRef<(HTMLButtonElement | null)[]>([]), order = ask.order ?? ask.options.map((_, i) => i);
  const move = (e: React.KeyboardEvent, at: number) => {
    const by = ({ ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 } as Record<string, number>)[e.key];
    if (!by) return;
    e.preventDefault();
    rows.current[(at + by + order.length) % order.length]?.focus();
  };
  return <div className="lesson-options" role="radiogroup" aria-labelledby={labelledby}>
    {order.map((i, at) => {
      const o = ask.options[i];
      // right or wrong is said when it has been seen, not before
      const mark = told && i === ask.answer ? 'right answer' : i === picked ? 'your answer' : null;
      return <button key={o.says} ref={(b) => { rows.current[at] = b; }} type="button" role="radio" aria-checked={picked === i} aria-label={mark ? `${o.says}, ${mark}` : undefined} tabIndex={at === (picked === null ? 0 : order.indexOf(picked)) ? 0 : -1}
        data-testid={`${id}-${i}`} data-right={mark === 'right answer' ? '' : undefined} onClick={() => onPick(i)} onKeyDown={(e) => move(e, at)}><i /><span>{o.says}</span>{mark && <small>{mark}</small>}</button>;
    })}
  </div>;
}

/** What to say to the reader's answer, when the page has shown what happens. */
export function Verdict() {
  const { ask, picked } = useChapter();
  if (picked === null) return null;
  const { chose, why } = ask.options[picked];
  return <p data-testid="verdict"><b>{chose}</b> <span data-testid={picked === ask.answer ? undefined : 'misconception'}>{why}</span></p>;
}

/** The part of the page being read: the last one whose top has passed the upper part of the screen. */
function useHere(info: Info, open: boolean): string {
  const [here, setHere] = useState(info.parts[0].id);
  useEffect(() => {
    let asked = 0;
    const look = () => { asked = 0; setHere([...info.parts].reverse().find((p) => { const el = document.getElementById(p.id); return el && el.getBoundingClientRect().top < window.innerHeight * 0.4; })?.id ?? info.parts[0].id); };
    const soon = () => { asked ||= requestAnimationFrame(look); };
    look();
    window.addEventListener('scroll', soon, { passive: true });
    window.addEventListener('resize', soon);
    return () => { cancelAnimationFrame(asked); window.removeEventListener('scroll', soon); window.removeEventListener('resize', soon); };
  }, [info, open]);
  return here;
}

/**
 * The chapter and this page's contents, in the margin. A dark band goes across the whole page, so the margin stops
 * above it and begins again below it. Those that come after the first are the same list for the eye and the mouse only.
 */
function Margin({ again }: { again?: boolean }) {
  const { info, here, open, go } = useChapter(), tabIndex = again ? -1 : undefined;
  return <div className="lesson-margin" aria-hidden={again}>
    <p className="lesson-chapter"><a href={`${BASE}?view=learn`} tabIndex={tabIndex}>All chapters</a><span>Chapter {numberOf(info.id)} of {CHAPTERS.length}</span></p>
    <nav aria-label="On this page" data-open={open ? '' : undefined}><ol>{info.parts.map((p) => <li key={p.id}><a href={`#${p.id}`} tabIndex={tabIndex} aria-current={here === p.id ? 'location' : undefined} onClick={go(p.id)}>{p.title}</a></li>)}</ol></nav>
  </div>;
}

interface Props {
  id: ChapterId; at?: string | null;
  /** under the title: what this is about */
  children: ReactNode;
  picture: { alt: string; caption: ReactNode };
  ask: Ask;
  /** the button that leads on, once a question is answered */
  on: string;
  /** everything after the question */
  rest: ReactNode;
}

export function Chapter({ id, at: asked, children, picture, ask, on, rest }: Props) {
  const info = chapterOf(id)!, second = info.parts[1].id;
  const at = asked === undefined ? partAsked(info, window.location.search, window.location.hash) : asked;
  const [picked, setPicked] = useState<number | null>(() => lessonProgress(id).predicted ?? null);
  // the rest is there for whoever has answered, has done the exercise, or asked for a part of it
  const [open, setOpen] = useState(() => picked !== null || lessonProgress(id).passed || (at !== null && at !== 'question'));
  const [told, setTold] = useState(false);   // it has been watched to its end
  const end = useRef(() => setTold(true)), here = useHere(info, open);
  // a link to a part, or "skip": when the rest is on the page, go there and read on from its heading. The question
  // needs no going to: it is what the page starts with, under the title
  const goTo = useRef<string | null>(at === 'question' ? null : at);
  useLayoutEffect(() => {
    const part = goTo.current && document.getElementById(goTo.current);
    if (!part) return;
    goTo.current = null;
    part.scrollIntoView();
    part.querySelector('h2')?.focus({ preventScroll: true });
  });
  const go = (part: string) => (e: React.MouseEvent) => {
    if (open) return;   // the browser's own jump
    e.preventDefault();
    goTo.current = part; setOpen(true);
  };
  // on a low screen what comes next would appear below it
  const foot = useRef<HTMLDivElement>(null), chosen = useRef(false);
  useEffect(() => { if (chosen.current) { chosen.current = false; foot.current?.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' }); } }, [picked]);
  const pick = (i: number) => {
    chosen.current = true; setPicked(i); setOpen(true);
    updateLesson(id, (p) => ({ ...p, predicted: p.predicted ?? i }));   // the first answer is the prediction
    if (ask.counts && i === ask.answer) finish(id, { answer: { choice: i } });
  };
  return <Page.Provider value={{ info, ask, picked, told, end: end.current, here, open, go }}><main className="lesson" data-testid="course"><article data-testid="lesson" data-lesson={id}>
    <div className="lesson-spread"><Margin /><div className="lesson-first">
      <header className="lesson-top">
        <h1>{info.title}</h1>
        <p className="lesson-names">{info.names}</p>
        {children}
      </header>
      <figure className="lesson-start">
        <img src={`${BASE}learn/${id}.webp`} width={1116} height={1440} fetchPriority="high" alt={picture.alt} />
        <figcaption>{picture.caption}</figcaption>
      </figure>
      <section id="question" className="lesson-ask" aria-labelledby="lesson-question" data-testid="lesson-step" data-step="predict">
        <h2 id="lesson-question" tabIndex={-1}>{ask.title}</h2>
        {ask.text && <p>{ask.text}</p>}
        <Choices ask={ask} picked={picked} told={told} onPick={pick} labelledby="lesson-question" />
        <div className="lesson-foot" ref={foot}>{picked !== null ? <a className="cl-btn" href={`#${second}`} onClick={go(second)}>{on}</a>
          : open ? null : <p>Choose one to open the rest, or <a href={`#${second}`} onClick={go(second)}>skip the question</a>.</p>}</div>
      </section>
    </div></div>
    {open && rest}
  </article></main></Page.Provider>;
}

const stepOf = (info: Info, id: string) => info.parts.find((p) => p.id === id)?.steps?.[0];

/** Where something runs: dark, and as wide as the page. `foot` stands under it, in two columns. */
export function Band({ id, lead, children, foot }: { id: string; lead: ReactNode; children: ReactNode; foot?: ReactNode }) {
  const { info } = useChapter();
  return <section id={id} className="lesson-watch cl-live" aria-labelledby={`lesson-${id}`} data-testid="lesson-step" data-step={stepOf(info, id)}>
    <div className="lesson-watch-row">
      <h2 id={`lesson-${id}`} tabIndex={-1}>{info.parts.find((p) => p.id === id)!.title}</h2>
      <p>{lead}</p>
    </div>
    {children}
    {foot && <div className="lesson-watch-row">{foot}</div>}
  </section>;
}

/** Under a band: what it showed, when it has been seen (its place is kept until then), and what to say to the reader's answer. */
export function Told({ before, children }: { before: ReactNode; children: ReactNode }) {
  const { told } = useChapter();
  return <div role="status" className="lesson-told">{told ? <><p className="lesson-same">{children}</p><Verdict /></> : <p>{before}</p>}</div>;
}

/** The light parts of the page, one after another beside the margin. */
export function Parts({ children }: { children: ReactNode }) {
  return <div className="lesson-spread"><Margin again /><div>{children}</div></div>;
}

export function Part({ id, children }: { id: string; children: ReactNode }) {
  const { info } = useChapter();
  return <section id={id} className="lesson-part" aria-labelledby={`lesson-${id}`} data-testid="lesson-step" data-step={stepOf(info, id)}>
    <h2 id={`lesson-${id}`} tabIndex={-1}>{info.parts.find((p) => p.id === id)!.title}</h2>
    {children}
  </section>;
}

/** The end of a chapter: what the reader can write themselves, and the next chapter. */
export function End({ children }: { children?: ReactNode }) {
  const { info } = useChapter(), next = CHAPTERS[numberOf(info.id)] as Info | undefined, write = info.write ?? [];
  const [done, setDone] = useState(() => lessonProgress(info.id).passed);
  useEffect(() => onProgress(() => setDone(lessonProgress(info.id).passed)), [info.id]);
  return <section className="lesson-part lesson-next" aria-labelledby={write.length ? 'lesson-next' : undefined}>
    {children ?? (write.length > 0 && <h2 id="lesson-next">Write it yourself</h2>)}
    {write.length > 0 && <ul className="lesson-write">{write.map((id) => <li key={id}><a href={lessonHref(id)} data-testid={`write-${id}`}>{WRITE[id].title}</a><span>{WRITE[id].line}</span></li>)}</ul>}
    {done && <p className="lesson-done" role="status" data-testid="chapter-done">You have finished chapter {numberOf(info.id)}.</p>}
    <p>{next ? <a className="cl-btn" data-testid="next" href={lessonHref(next.id)}>Next: {next.title}</a> : <a className="cl-btn" data-testid="next" href={`${BASE}?view=ros2`}>Run real ROS 2</a>}</p>
  </section>;
}

/** The exercise of this chapter is done. */
export const finish = (id: string, answer?: Parameters<typeof updateLesson>[1] extends (l: infer L) => unknown ? Partial<L> : never) =>
  updateLesson(id, (p) => ({ ...p, attempts: p.attempts + 1, ...(p.passed ? {} : { passed: true, at: new Date().toISOString(), ...answer }) }));

/** One more question: right or wrong is said at once, and it can be tried again. With `counts` it is the chapter's exercise in the course. */
export function OneMore({ ask, id = 'again' }: { ask: Ask; id?: string }) {
  const { info } = useChapter(), done = ask.counts ? lessonProgress(info.id).answer?.choice : undefined;
  const [picked, setPicked] = useState<number | null>(done ?? null);
  const pick = (i: number) => {
    setPicked(i);
    if (!ask.counts) return;
    if (i === ask.answer) finish(info.id, { answer: { choice: i } });
    else updateLesson(info.id, (p) => ({ ...p, attempts: p.attempts + 1 }));
  };
  const name = `lesson-${id}-asks`;
  return <div className="lesson-more">
    <h3 id={name}>{ask.title}</h3>
    <Choices ask={ask} picked={picked} told={picked === ask.answer} onPick={pick} labelledby={name} id={id} />
    <div className="lesson-more-says" role="status">{picked !== null && <p data-testid={`${id}-verdict`} data-passed={String(picked === ask.answer)}><b>{ask.options[picked].chose}</b> {ask.options[picked].why}</p>}</div>
  </div>;
}
