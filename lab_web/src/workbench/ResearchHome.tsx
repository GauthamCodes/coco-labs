// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: Research. The questions are a list you can read, each with its answer and a small picture of every run behind
 * it; then one quiet index of the tools, with a line on what each is for.
 */
import { NUMBERS, WORDS } from './answers';
import { SmallPairs } from './PairChart';
import { QUESTIONS } from './questions';
import { TOOLS } from './tabs';
import './pages.css';

const BASE = import.meta.env.BASE_URL;
export const GROUPS = [
  { id: 'path', title: 'Finding a way', ids: ['depot-search', 'narrow-search', 'search-cost', 'any-angle'] },
  { id: 'drive', title: 'Driving', ids: ['forklift-contacts', 'corner-time'] },
  { id: 'where', title: 'Knowing where it is', ids: ['position-error'] },
  { id: 'fleet', title: 'Several robots at once', ids: ['fleet-deadlocks'] },
] as const;
export const questionHref = (id: string) => `${BASE}?view=workbench&question=${id}`;

export function ResearchHome() {
  return <main className="rs" data-testid="workbench">
    <header className="rs-top">
      <h1>Eight questions, answered by trying</h1>
      <p>For each answer, COCO’s browser model did the job over and over. The small pictures show every run: one method in blue, the other in grey, a cross where a run failed. Open a question to see which is which, and to run them yourself.</p>
    </header>
    {GROUPS.map((g) => <section key={g.id} className="rs-group" aria-labelledby={`rs-${g.id}`}>
      <h2 id={`rs-${g.id}`}>{g.title}</h2>
      <ul className="rs-list">{g.ids.map((id) => {
        const q = QUESTIONS.find((x) => x.id === id)!, w = WORDS[id], d = NUMBERS[id];
        return <li key={id}><a href={questionHref(id)} data-testid={`question-${id}`}>
          <span className="rs-q">{q.question}</span>
          {w && d && <><span className="rs-a">{w.short(d)}</span><SmallPairs pairs={d.pairs} difference={w.difference} /></>}
        </a></li>;
      })}</ul>
    </section>)}
    <section className="rs-group rs-own" aria-labelledby="rs-own">
      <h2 id="rs-own">Your own question</h2>
      <div><p>Choose a floor, the methods and the routes. Your browser runs them all and works out the answer.</p>
        <a className="cl-btn" href={`${BASE}?view=workbench&tab=experiments`} data-testid="wb-tab-experiments">Set up an experiment</a></div>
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
