// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: Research. One question in large type, its answer, and two searches that show it. The other six follow as rows, each with its answer and one block for every
 * run behind it; then the two tools somebody comes for. The others are linked from the questions they belong to (AnswerPage.tsx), and All pages lists them.
 */
import { Scale } from '../design/Scale';
import { SearchHall, WAY_M } from '../design/SearchHall';
import { NUMBERS, tally, WORDS } from './answers';
import { QUESTIONS } from './questions';
import { TallyBar } from './TwoPictures';
import './research.css';

const BASE = import.meta.env.BASE_URL;
/** The seven questions. The eighth, about narrow aisles, is a part of the first one's page and keeps its own (AnswerPage.tsx). */
export const GROUPS = [
  { id: 'path', title: 'Finding a path', ids: ['depot-search', 'search-cost', 'any-angle'],
    says: 'In robotics: path planning. A*, Dijkstra and Theta* search a map of squares for a path. The fewer squares they check, the less work it is for COCO’s computer.' },
  { id: 'drive', title: 'Driving', ids: ['forklift-contacts', 'corner-time'],
    says: 'In robotics: control. A steering method turns the path into wheel speeds, ten times a second. DWA tries out many short moves and takes the best. Regulated Pure Pursuit steers for a point a little farther along the path.' },
  { id: 'where', title: 'Knowing where it is', ids: ['position-error'],
    says: 'In robotics: localisation. COCO works out where it is from its wheels and its laser. A Kalman filter keeps one best guess, a particle filter many.' },
  { id: 'fleet', title: 'Several robots at once', ids: ['fleet-deadlocks'],
    says: 'In robotics: multi-robot planning. Each robot can plan its own path, or one planner can fit their paths together.' },
] as const;
export const questionHref = (id: string) => `${BASE}?view=workbench&question=${id}`;

const FIRST = 'depot-search';

export function ResearchHome() {
  const ask = (id: string) => QUESTIONS.find((x) => x.id === id)!.question;
  return <main className="ask" data-testid="workbench">
    <header><h1>{ask(FIRST)}</h1>
      <p><b>{WORDS[FIRST].short(NUMBERS[FIRST])}</b> <a className="cl-more" href={questionHref(FIRST)} data-testid={`question-${FIRST}`}>Run them yourself</a></p></header>
    <SearchHall />
    <div className="ask-key"><p>One more route, to watch: from the docks to an aisle, on squares of 10 cm.</p>
      <Scale title="How far a square is from the start" says={`The colours of the squares: blue is near the start, green about ${WAY_M / 2} metres away, red ${WAY_M} metres.`} ticks={[0, 10, 20, WAY_M].map((m) => ({ name: `${m} m`, at: m / WAY_M }))} /></div>
    <section aria-labelledby="ask-more">
      <h2 id="ask-more" className="cl-sr">Six more questions</h2>
      <p className="ask-blocks">Each block is one route, drive or round, done both ways: <i className="ty-first" /> the method in the answer did better (where neither wins, the first one named), <i className="ty-second" /> the other one did, <i className="ty-none" /> it made no difference.</p>
      <ul>{GROUPS.flatMap((g) => g.ids).filter((id) => id !== FIRST).map((id) => { const w = WORDS[id]; return <li key={id}><a href={questionHref(id)} data-testid={`question-${id}`} id={`rs-${id}`}>
        <h3>{ask(id)}</h3><p>{w.short(NUMBERS[id]).replace(/\.$/, '')}</p><TallyBar t={tally(id)} />
      </a></li>; })}</ul>
      <nav aria-label="Tools"><a className="cl-go" href={`${BASE}?view=workbench&tab=studio`} data-testid="wb-tab-studio">Test your own method</a>
        <a className="cl-go" data-line="" href={`${BASE}?view=compare`} data-testid="wb-tab-compare">Compare two methods</a></nav>
    </section>
  </main>;
}
