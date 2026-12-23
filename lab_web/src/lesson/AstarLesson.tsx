// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: the lesson "A* against Dijkstra" as one page of a textbook. The question comes first and the rest opens when it
 * is answered or skipped: two recorded searches, why one checks less, an exercise in COCO's model, and ROS 2.
 */
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { lessonProgress, updateLesson } from '../course/progress';
import { SearchRace } from '../design/SearchRace';
import { evidenceHref } from '../learn/LearnApp';
import { Bolder, withW } from './Bolder';
import { ANSWER, LESSON, OPTIONS, PARTS, partAsked, PROOFS, RACE, type Claim, type Part } from './content';
import { GuessFigure, QuestionMap } from './Floor';
import './lesson.css';

const BASE = import.meta.env.BASE_URL;
const N = (n: number) => n.toLocaleString('en-US');

/** One claim: its label, one sentence, and links to the files that show it. */
function Proof({ claim }: { claim: Claim }) {
  const { label, says, at } = PROOFS[claim];
  // a source note has no heading of its own to link to
  return <p className="lesson-proof" data-testid={`claim-${claim}`}><b>{label}.</b> <span>{withW(says)}</span> <span>{Object.entries(at).map(([name, file]) => <Fragment key={name}>
    <a href={evidenceHref(file.replace(/^(docs\/v2\/r4\/SOURCES\.md) > .*/, '$1'))} target="_blank" rel="noreferrer">{name}</a>{' '}</Fragment>)}</span></p>;
}

function Question({ picked, onPick }: { picked: number | null; onPick: (i: number) => void }) {
  const rows = useRef<(HTMLButtonElement | null)[]>([]);
  // arrows move between the options without choosing: choosing answers at once
  const move = (e: React.KeyboardEvent, i: number) => {
    const by = ({ ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 } as Record<string, number>)[e.key];
    if (!by) return;
    e.preventDefault();
    rows.current[(i + by + OPTIONS.length) % OPTIONS.length]?.focus();
  };
  return <div className="lesson-options" role="radiogroup" aria-labelledby="lesson-question">
    {OPTIONS.map((o, i) => {
      const mark = picked === null ? null : i === ANSWER ? 'right' : i === picked ? 'your answer' : null;
      return <button key={o.says} ref={(b) => { rows.current[i] = b; }} type="button" role="radio" aria-checked={picked === i} aria-label={mark ? `${o.says}, ${mark}` : undefined} tabIndex={i === (picked ?? 0) ? 0 : -1}
        data-testid={`option-${i}`} onClick={() => onPick(i)} onKeyDown={(e) => move(e, i)}><i /><span>{o.says}</span>{mark && <small>{mark}</small>}</button>;
    })}
  </div>;
}

/** The part of the page being read: the last one whose top has passed the upper part of the screen. */
function useHere(open: boolean): Part {
  const [here, setHere] = useState<Part>('question');
  useEffect(() => {
    let asked = 0;
    const look = () => { asked = 0; setHere([...PARTS].reverse().find((p) => { const el = document.getElementById(p.id); return el && el.getBoundingClientRect().top < window.innerHeight * 0.4; })?.id ?? 'question'); };
    const soon = () => { asked ||= requestAnimationFrame(look); };
    look();
    window.addEventListener('scroll', soon, { passive: true });
    window.addEventListener('resize', soon);
    return () => { cancelAnimationFrame(asked); window.removeEventListener('scroll', soon); window.removeEventListener('resize', soon); };
  }, [open]);
  return here;
}

/**
 * The chapter and this page's contents, in the margin. The dark band goes across the whole page, so the margin stops
 * above it and begins again below it. The second one (`again`) is the same list for the eye and the mouse only.
 */
function Margin({ here, onGo, again }: { here: Part; onGo: (part: Part) => (e: React.MouseEvent) => void; again?: boolean }) {
  const tabIndex = again ? -1 : undefined;
  return <div className="lesson-margin" aria-hidden={again}>
    <p className="lesson-chapter"><span><span>Chapter </span>1<span>:</span></span> <a href={`${BASE}?view=learn&module=find-a-path`} tabIndex={tabIndex}>How does a robot find a path?</a></p>
    <nav aria-label="On this page"><ol>{PARTS.map((p) => <li key={p.id}><a href={`#${p.id}`} tabIndex={tabIndex} aria-current={here === p.id ? 'location' : undefined} onClick={onGo(p.id)}>{p.title}</a></li>)}</ol></nav>
  </div>;
}

export function AstarLesson({ at = partAsked(window.location.search, window.location.hash) }: { at?: Part | null }) {
  const [picked, setPicked] = useState<number | null>(() => lessonProgress(LESSON).predicted ?? null);
  // the rest is there for whoever has answered, has done the exercise, or asked for a part of it
  const [open, setOpen] = useState(() => picked !== null || lessonProgress(LESSON).passed || (at !== null && at !== 'question'));
  const here = useHere(open);
  // a link to a part, or "skip": when the rest is on the page, go there and read on from its heading. The question
  // needs no going to: it is what the page starts with, under the title
  const goTo = useRef<Part | null>(at === 'question' ? null : at);
  useLayoutEffect(() => {
    const part = goTo.current && document.getElementById(goTo.current);
    if (!part) return;
    goTo.current = null;
    part.scrollIntoView();
    part.querySelector('h2')?.focus({ preventScroll: true });
  });
  const openAt = (part: Part) => (e: React.MouseEvent) => {
    if (open) return;   // the browser's own jump
    e.preventDefault();
    goTo.current = part; setOpen(true);
  };
  const pick = (i: number) => {
    setPicked(i); setOpen(true);
    updateLesson(LESSON, (p) => ({ ...p, predicted: p.predicted ?? i }));   // the first answer is the prediction
  };

  return <main className="lesson" data-testid="course"><article data-testid="lesson">
    <div className="lesson-spread"><Margin here={here} onGo={openAt} /><div>
    <header className="lesson-top">
      <h1>A* against Dijkstra</h1>
      <p>To plan a route, COCO splits the floor into small squares and checks them one after another until it reaches the goal. Dijkstra’s algorithm always picks the one that is cheapest to reach from the start. A* (say “A&nbsp;star”) also guesses how far each square still is from the goal, and picks the most promising one.</p>
    </header>

    <section id="question" className="lesson-part" aria-labelledby="lesson-question" data-testid="lesson-step" data-step="predict">
      <h2 id="lesson-question" tabIndex={-1}>Which of the two finds the cheaper path?</h2>
      <p>A path’s cost is its length in squares, plus extra for squares close to a wall. Choose before you read on.</p>
      <QuestionMap />
      <Question picked={picked} onPick={pick} />
      <div role="status">{picked !== null && <p className="lesson-why" data-testid="verdict"><b>{picked === ANSWER ? 'Yes.' : 'Not quite.'}</b> <span data-testid={picked === ANSWER ? undefined : 'misconception'}>{OPTIONS[picked].why}</span></p>}</div>
      {!open && <p className="lesson-skip"><a className="cl-link" href="#watch" onClick={openAt('watch')}>Skip the question</a></p>}
    </section>
    </div></div>

    {open && <>
      <section id="watch" className="lesson-watch cl-live" aria-labelledby="lesson-watch" data-testid="lesson-step" data-step="observe">
        <div className="lesson-watch-row">
          <h2 id="lesson-watch" tabIndex={-1}>Watch both</h2>
          <p>Both searches start together and check one square per turn. Drag the line under the maps to go back and look closely.</p>
        </div>
        <SearchRace seconds={12} />
        <div className="lesson-watch-row">
          <p>A* was done after {N(RACE.astar)} squares. Dijkstra needed {N(RACE.dijkstra)}, almost five times as many, and its path costs exactly the same: {RACE.cost}.</p>
          <p className="quiet">The map is a costmap: it says what each square costs to cross. Nav2, the software that plans COCO’s routes, drew it during a recorded run in the Gazebo simulator. Both searches ran on it afterwards, from the same start to the same goal.</p>
        </div>
      </section>

      <div className="lesson-spread"><Margin here={here} onGo={openAt} again /><div>
      <section id="why" className="lesson-part" aria-labelledby="lesson-why" data-testid="lesson-step" data-step="explain">
        <h2 id="lesson-why" tabIndex={-1}>Why A* checks less</h2>
        <p>Dijkstra’s algorithm gives every square one number, <i>g</i>: what it cost to get there from the start. It checks the smallest <i>g</i> next, so the search spreads like a ripple, away from the goal as much as towards it.</p>
        <p>A* adds a second number, <i>h</i>, called the heuristic: a guess of what is left. Here that is the straight line to the goal, as if nothing stood in the way. It checks the smallest <i>g + h</i> next, so squares that lead away from the goal have to wait.</p>
        <GuessFigure />
        <p>The straight line is never longer than the real way. A guess that is never too high is called admissible, and it is why A* can stop early and still be right: no square it left unchecked could have led to a cheaper path.</p>
        <Proof claim="astar-equals-dijkstra" />
      </section>

      <section id="bolder" className="lesson-part" aria-labelledby="lesson-bolder" data-testid="lesson-step" data-step="try">
        <h2 id="lesson-bolder" tabIndex={-1}>Make the guess bolder</h2>
        <p>What if A* trusted its guess more? Multiply the guess by a number <i>w</i>, and check the smallest <i>g + w × h</i> next. With <i>w</i>&nbsp;=&nbsp;1 that is plain A*. A bigger <i>w</i> heads for the goal harder and checks fewer squares, but it can miss the cheapest path. This is called weighted A*.</p>
        <p>Find a <i>w</i> that checks at most half as many squares as A*, with no path more than 10&nbsp;% longer. The button tries yours on three routes across the Depot, COCO’s warehouse in the browser, and then on four more that you don’t see, so that it has to work in general.</p>
        <div className="lesson-side"><Proof claim="bounds" /></div>
        <Bolder />
      </section>

      <section id="ros2" className="lesson-part" aria-labelledby="lesson-ros2" data-testid="lesson-step" data-step="ros2">
        <h2 id="lesson-ros2" tabIndex={-1}>The same two in ROS 2</h2>
        <p>ROS 2 is the software many real robots run on, and Nav2 is the navigation software built on it. It has both searches. Its NavFn planner runs Dijkstra unless you switch A* on. Its SmacPlanner2D, the planner COCO uses, runs A* on the same kind of grid.</p>
        <p>We gave the searches on this page and Nav2’s own planner the same 50 pairs of start and goal, on a costmap recorded in Gazebo.</p>
        <div className="lesson-side"><Proof claim="real-stack-50" /><Proof claim="smac-agrees" /><Proof claim="navfn-default" /></div>
      </section>

      <section className="lesson-part lesson-next" aria-labelledby="lesson-next">
        <h2 id="lesson-next">Next, write the guess yourself</h2>
        <p>The straight line is a safe guess, but not the best one. COCO’s path goes from square to square, straight or diagonally, so the real way is nearly always a little longer. In the next lesson you write a guess that knows this.</p>
        <p><a className="cl-btn" data-testid="next" href={`${BASE}?view=learn&lesson=write-the-heuristic&step=predict`}>Write the heuristic</a></p>
      </section>
      </div></div>
    </>}
  </article></main>;
}
