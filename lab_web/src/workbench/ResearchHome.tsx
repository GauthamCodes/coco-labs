// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: Research. The questions are a list you can read: under each group what is compared and why, beside each question its
 * answer and who did better how often. Then one quiet index of the tools, with a line on what each is for.
 */
import { NUMBERS, tally, WORDS } from './answers';
import { QUESTIONS } from './questions';
import { TOOLS } from './tabs';
import { TallyBar, TwoPictures } from './TwoPictures';
import './pages.css';

const BASE = import.meta.env.BASE_URL;
export const GROUPS = [
  { id: 'path', title: 'Finding a way', ids: ['depot-search', 'narrow-search', 'search-cost', 'any-angle'],
    says: 'In robotics: path planning. A*, Dijkstra and Theta* search a map of squares for a path. The fewer squares they check, the sooner COCO can set off.' },
  { id: 'drive', title: 'Driving', ids: ['forklift-contacts', 'corner-time'],
    says: 'In robotics: control. A steering method turns the path into wheel speeds, ten times a second. DWA tries out many short moves and takes the best. Regulated Pure Pursuit steers for a point a little way ahead.' },
  { id: 'where', title: 'Knowing where it is', ids: ['position-error'],
    says: 'In robotics: localisation. COCO works out where it is from its wheels and its laser. A Kalman filter keeps one best guess, a particle filter many.' },
  { id: 'fleet', title: 'Several robots at once', ids: ['fleet-deadlocks'],
    says: 'In robotics: multi-robot planning. Each robot can plan its own way, or one planner can fit their ways together.' },
] as const;
export const questionHref = (id: string) => `${BASE}?view=workbench&question=${id}`;

export function ResearchHome() {
  return <main className="rs" data-testid="workbench">
    <header className="rs-top rs-lead">
      <div>
        <h1>Eight questions, answered by trying</h1>
        <p>COCO is a simulated warehouse robot. For each question its browser model did the same jobs with two methods, 30 to 100 times.</p>
        <p>The bars count those runs: dark where the first method did better, grey where the second did, pale where it made no difference.</p>
      </div>
      <TwoPictures id="depot-search" href={questionHref('depot-search')} link="Is that always so?" brief />
    </header>
    {GROUPS.map((g) => <section key={g.id} className="rs-group" aria-labelledby={`rs-${g.id}`}>
      <div><h2 id={`rs-${g.id}`}>{g.title}</h2><p className="rs-about">{g.says}</p></div>
      <ul className="rs-list">{g.ids.map((id) => {
        const q = QUESTIONS.find((x) => x.id === id)!, w = WORDS[id], d = NUMBERS[id], t = tally(id);
        return <li key={id}><a href={questionHref(id)} data-testid={`question-${id}`}>
          <span className="rs-q">{q.question}</span><span className="rs-a">{w.short(d)}{w.rest && <small>{w.rest(t)}</small>}</span><TallyBar t={t} />
        </a></li>;
      })}</ul>
    </section>)}
    <section className="rs-group rs-own" aria-labelledby="rs-own">
      <h2 id="rs-own">Another question?</h2>
      <div><p>Choose a floor, the methods and the routes. Your browser runs them all and works out the answer.</p>
        <a className="cl-btn cl-btn--line" href={`${BASE}?view=workbench&tab=experiments`} data-testid="wb-tab-experiments">Set up an experiment</a></div>
    </section>
    <ToolIndex />
  </main>;
}

/** The tools behind Research, in two groups, one line each. */
export function ToolIndex() {
  return <div id="tools" className="rs-tools">{TOOLS.map((g) => <section key={g.title} className="rs-group" aria-label={g.title}>
    <h2>{g.title}</h2>
    <ul className="rs-list">{g.tools.map((t) => <li key={t.id}><a href={BASE + t.href} data-testid={`wb-tab-${t.id}`}><span className="rs-q">{t.label}</span><span className="rs-says">{t.says}</span></a></li>)}</ul>
  </section>)}</div>;
}
