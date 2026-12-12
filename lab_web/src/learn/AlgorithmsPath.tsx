// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V6.4 (?view=algorithms): "How algorithms move the robot". One path through what already exists: Compare
 * (side by side, one thing changed), the lessons, the recorded-Stack tours and the Concepts playgrounds.
 */
import { ModeNav } from '../ui/ModeNav';
import { compareHref, conceptHref, PATH, storyHref } from './algorithmsPath';
import { TryRealRos2 } from './TryRealRos2';
import './algorithms.css';
const BASE = import.meta.env.BASE_URL;
const LABEL: Record<string, string> = { astar: 'A*', dijkstra: 'Dijkstra', dwa: 'DWA-style sampler', rpp: 'Pure pursuit', mcl: 'MCL', mcl_augmented: 'MCL with recovery' };

export function AlgorithmsPath() {
  const core = PATH.filter((s) => s.core), more = PATH.filter((s) => !s.core);
  return <main className="algo-path" data-testid="algorithms-path">
    <ModeNav current="learn" evidence="MODEL" />
    <header className="wb-head">
      <p className="eyebrow">LEARN · HOW ALGORITHMS MOVE THE ROBOT</p>
      <h1>Change one thing. Watch the robot move differently.</h1>
      <p>Each step keeps the map, the start, the goal and the random seed the same, and changes one thing: the planner, the
        controller, or one parameter. The two robots run side by side in your browser (MODEL · kinematic), and a caption
        says why they move differently. Each step also links to what happened when the real ROS 2 stack did the same in
        Gazebo (STACK, recorded).</p>
    </header>
    <ol className="algo-steps">
      {core.map((s, i) => <Step key={s.id} n={i + 1} s={s} />)}
    </ol>
    {more.length > 0 && <section className="wb-section"><h2>One more comparison</h2><ol className="algo-steps" start={core.length + 1}>{more.map((s, i) => <Step key={s.id} n={core.length + i + 1} s={s} />)}</ol></section>}
    <section className="wb-section algo-more">
      <h2>Go further</h2>
      <ul>
        <li><a href={`${BASE}?view=learn`}>The free course</a>: ten modules, from finding a path to testing your own code.</li>
        <li><a href={`${BASE}?view=compare&tour=`}>All seven lessons and the recorded tours</a> in Compare.</li>
        <li><a href={`${BASE}?view=concepts`}>Concept playgrounds</a>: one idea at a time, with sliders.</li>
        <li><a href={`${BASE}?view=workbench`}>Research</a>: run your own experiments, or bring your own algorithm.</li>
      </ul>
    </section>
  </main>;
}

function Step({ n, s }: { n: number; s: (typeof PATH)[number] }) {
  return <li className="algo-step" data-testid={`algo-step-${s.id}`}>
    <div className="algo-step-n" aria-hidden="true">{n}</div>
    <div>
      <h2>{s.title}</h2>
      <p className="algo-q">{s.question}</p>
      <p className="algo-vs"><b>{LABEL[s.compares[0]] ?? s.compares[0]}</b> vs <b>{LABEL[s.compares[1]] ?? s.compares[1]}</b>{s.id === 'parameter' ? ', with one parameter moved' : ''}</p>
      <p>{s.why}</p>
      <div className="algo-actions">
        <a className="wb-primary" href={`${BASE}${compareHref(s)}`} data-testid={`algo-open-${s.id}`}>Watch them side by side</a>
        <a href={`${BASE}${storyHref(s)}`}>The real stack's story</a>
        <a href={`${BASE}${conceptHref(s)}`}>Try the idea alone</a>
      </div>
      <TryRealRos2 step={s.id} />
    </div>
  </li>;
}
