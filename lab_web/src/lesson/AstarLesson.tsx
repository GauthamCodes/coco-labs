// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: the lesson "A* against Dijkstra" as one page of a textbook. The question comes first and the rest opens when it
 * is answered or skipped: two recorded searches, whose end answers it, why one checks less, an exercise in COCO's
 * model, and the same two searches in ROS 2.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { lessonProgress, updateLesson } from '../course/progress';
import { SearchRace } from '../design/SearchRace';
import { evidenceHref } from '../learn/LearnApp';
import { reducedMotion } from '../prefs';
import { Bolder } from './Bolder';
import { ANSWER, BETTER, EVIDENCE, GUESS, LESSON, OPTIONS, PARTS, partAsked, PICTURE, RACE, RUNS, SQUARES, type Claim, type Part } from './content';
import { NextFigure, WhyFigure } from './Floor';
import './lesson.css';

const BASE = import.meta.env.BASE_URL;
const N = (n: number) => n.toLocaleString('en-US');

/** The words of a sentence that lead to what shows it is true. */
function Shown({ by, file, children }: { by?: Claim; file?: string; children: React.ReactNode }) {
  const at = by ? EVIDENCE[by].at : file!;
  // a source note has no heading of its own to link to
  return <a href={evidenceHref(at.replace(/^(docs\/v2\/r4\/SOURCES\.md) > .*/, '$1'))} target="_blank" rel="noreferrer" data-testid={by && `claim-${by}`}>{children}</a>;
}

function Question({ picked, told, onPick }: { picked: number | null; told: boolean; onPick: (i: number) => void }) {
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
      // right or wrong is said when both searches have been watched, not before
      const mark = told && i === ANSWER ? 'right answer' : i === picked ? 'your answer' : null;
      return <button key={o.says} ref={(b) => { rows.current[i] = b; }} type="button" role="radio" aria-checked={picked === i} aria-label={mark ? `${o.says}, ${mark}` : undefined} tabIndex={i === (picked ?? 0) ? 0 : -1}
        data-testid={`option-${i}`} data-right={mark === 'right answer' ? '' : undefined} onClick={() => onPick(i)} onKeyDown={(e) => move(e, i)}><i /><span>{o.says}</span>{mark && <small>{mark}</small>}</button>;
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
function Margin({ here, open, onGo, again }: { here: Part; open: boolean; onGo: (part: Part) => (e: React.MouseEvent) => void; again?: boolean }) {
  const tabIndex = again ? -1 : undefined;
  return <div className="lesson-margin" aria-hidden={again}>
    <p className="lesson-chapter">Chapter 1: <a href={`${BASE}?view=learn&module=find-a-path`} tabIndex={tabIndex}>How does a robot find a path?</a></p>
    <nav aria-label="On this page" data-open={open ? '' : undefined}><ol>{PARTS.map((p) => <li key={p.id}><a href={`#${p.id}`} tabIndex={tabIndex} aria-current={here === p.id ? 'location' : undefined} onClick={onGo(p.id)}>{p.title}</a></li>)}</ol></nav>
  </div>;
}

export function AstarLesson({ at = partAsked(window.location.search, window.location.hash) }: { at?: Part | null }) {
  const [picked, setPicked] = useState<number | null>(() => lessonProgress(LESSON).predicted ?? null);
  // the rest is there for whoever has answered, has done the exercise, or asked for a part of it
  const [open, setOpen] = useState(() => picked !== null || lessonProgress(LESSON).passed || (at !== null && at !== 'question'));
  const [told, setTold] = useState(false);   // both searches have been watched to their end
  const end = useCallback(() => setTold(true), []);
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
  // on a low screen what comes next would appear below it
  const foot = useRef<HTMLDivElement>(null), chosen = useRef(false);
  useEffect(() => { if (chosen.current) { chosen.current = false; foot.current?.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' }); } }, [picked]);
  const pick = (i: number) => {
    chosen.current = true; setPicked(i); setOpen(true);
    updateLesson(LESSON, (p) => ({ ...p, predicted: p.predicted ?? i }));   // the first answer is the prediction
  };
  const [, wrongWay] = SQUARES;

  return <main className="lesson" data-testid="course"><article data-testid="lesson">
    <div className="lesson-spread"><Margin here={here} open={open} onGo={openAt} /><div className="lesson-first">
      <header className="lesson-top">
        <h1>Two ways to find a path</h1>
        <p className="lesson-names">A* against Dijkstra</p>
        <p>Before COCO moves, its computer looks for a route. It lays a grid over the floor, in squares of 5&nbsp;cm, and checks one square after another until it reaches the goal.</p>
        <p>Dijkstra’s algorithm (say “dike-stra”) always picks the square that is cheapest to reach from the start. A* (say “A&nbsp;star”) also guesses how far each square still is from the goal, and picks the most promising one.</p>
      </header>

      <figure className="lesson-start">
        <img src={`${BASE}learn/start.webp`} width={1116} height={1440} fetchPriority="high" alt="COCO on a floor divided into small squares. Those around it are blue and carry numbers, from 2 beside its wheels to 9 at the edge of the blue area." />
        <figcaption>COCO at the start. Each number is what it costs to get to that square. Dijkstra checks the lowest first, and here it has checked everything up to {PICTURE.reach}.</figcaption>
      </figure>

      <section id="question" className="lesson-ask" aria-labelledby="lesson-question" data-testid="lesson-step" data-step="predict">
        <h2 id="lesson-question" tabIndex={-1}>Which of the two finds the cheaper path?</h2>
        <p>A path’s cost is its length in squares, plus extra for squares close to a wall.</p>
        <Question picked={picked} told={told} onPick={pick} />
        <div className="lesson-foot" ref={foot}>{picked !== null ? <a className="cl-btn" href="#watch" onClick={openAt('watch')}>Watch both</a>
          : open ? null : <p>Choose one to open the rest, or <a href="#watch" onClick={openAt('watch')}>skip the question</a>.</p>}</div>
      </section>
    </div></div>

    {open && <>
      <section id="watch" className="lesson-watch cl-live" aria-labelledby="lesson-watch" data-testid="lesson-step" data-step="observe">
        <div className="lesson-watch-row">
          <h2 id="lesson-watch" tabIndex={-1}>Watch both</h2>
          <p>Both searches start together and check one square per turn.</p>
        </div>
        <SearchRace seconds={12} costs onEnd={end} />
        <div className="lesson-watch-row">
          <div role="status" className="lesson-told">{told ? <>
            <p className="lesson-same">Two different paths, the same cost.</p>
            {picked !== null && <p data-testid="verdict"><b>{OPTIONS[picked].chose}</b> <span data-testid={picked === ANSWER ? undefined : 'misconception'}>{OPTIONS[picked].why}</span></p>}
          </> : <p>The orange path appears when a search reaches the goal.</p>}</div>
          <div>
            <p>Here A* took {RACE.seconds[0]} seconds and Dijkstra {RACE.seconds[1]}. COCO’s computer normally plans again every second while it drives, so a quick search matters.</p>
            <p className="lesson-source">Both are <Shown file={RUNS}>recorded runs</Shown> in the Gazebo simulator: COCO’s computer searched once, and COCO drove that path to the goal.</p>
          </div>
        </div>
      </section>

      <div className="lesson-spread"><Margin here={here} open={open} onGo={openAt} again /><div>
      <section id="why" className="lesson-part" aria-labelledby="lesson-why" data-testid="lesson-step" data-step="explain">
        <h2 id="lesson-why" tabIndex={-1}>Why A* checks less</h2>
        <p>Dijkstra’s algorithm gives each square one number, <i>g</i>: what it cost to get there from the start. It checks the square with the smallest <i>g</i> next, so the search spreads like a ripple, away from the goal as much as towards it.</p>
        <p>A* adds a second number, <i>h</i>: its guess of what is left. Here that is the straight line to the goal, as if nothing stood in the way. It checks the square with the smallest <i>g + h</i> next.</p>
        <WhyFigure />
        <p>So A* never comes to the lower square in the drawing, two metres from the start in the wrong direction. Any path through it costs at least {(wrongWay.g + wrongWay.h).toFixed(1)}, and the whole path to the goal costs {Math.round(RACE.cost)}. Dijkstra doesn’t know where the goal is, so it checks that square too.</p>
        <p>The guess is <Shown file={GUESS}>never too high</Shown>, because no path is shorter than the straight line. That is why A* can leave those squares out and still find the cheapest path.</p>
        <p className="lesson-source">We <Shown by="astar-equals-dijkstra">test this</Shown> on 1,000 random maps: the two costs are the same on every one.</p>
      </section>

      <section id="bolder" className="lesson-part" aria-labelledby="lesson-bolder" data-testid="lesson-step" data-step="try">
        <h2 id="lesson-bolder" tabIndex={-1}>Make the guess bolder</h2>
        <p>What if A* trusted its guess more? Multiply the guess by a number <i>w</i>, and check the square with the smallest <i>g + w × h</i> next. With <i>w</i>&nbsp;=&nbsp;1 that is plain A*. A larger <i>w</i> heads for the goal harder and checks fewer squares, but its path can cost more. How much more? In <Shown by="bounds">our tests</Shown> on random maps, never over <i>w</i> times the cheapest. This is called weighted A*.</p>
        <p>Here are three trips across the Depot, COCO’s warehouse.</p>
        <p><b>Your task: find a <i>w</i> that checks at most half the squares plain A* checks, with no path more than 10% longer.</b> Then test it on four more trips that you can’t see, to make sure it was not luck.</p>
        <Bolder />
      </section>

      <section id="ros2" className="lesson-part" aria-labelledby="lesson-ros2" data-testid="lesson-step" data-step="ros2">
        <h2 id="lesson-ros2" tabIndex={-1}>Both are in real robot software</h2>
        <p>Many robots are built with ROS 2, free software that connects a robot’s sensors, motors and programs. One part of it, Nav2, plans the route and drives it. Going by <Shown by="navfn-default">its source code</Shown>, one of its planners runs Dijkstra unless you switch A* on. Another, the one COCO uses, runs A*.</p>
        <p>We gave our searches and COCO’s planner the same 50 trips, on a map recorded in Gazebo. <Shown by="real-stack-50">On all 50</Shown>, our A* and our Dijkstra cost the same. COCO’s planner ended on the goal square in 36 of them, and <Shown by="smac-agrees">every one of those</Shown> cost exactly what ours did. In the other 14 it stopped a square or two early.</p>
      </section>

      <section className="lesson-part lesson-next" aria-labelledby="lesson-next">
        <h2 id="lesson-next">Next, write your own guess</h2>
        <p>The straight line is a safe guess, but not the best one. COCO’s path goes from square to square, straight or diagonally, so it is nearly always longer than the line. A guess that knows this checks {N(BETTER)} squares on the trip above instead of {N(RACE.astar)}, for a path that costs the same.</p>
        <p>In the next lesson you write that guess, in a few lines of Python, and try it on trips you can’t see.</p>
        <NextFigure />
        <p><a className="cl-btn" data-testid="next" href={`${BASE}?view=learn&lesson=write-the-heuristic&step=predict`}>Write your own guess</a></p>
      </section>
      </div></div>
    </>}
  </article></main>;
}
