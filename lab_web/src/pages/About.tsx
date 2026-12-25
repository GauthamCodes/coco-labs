// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9: About. What COCO is, what is simulated and what is left out, what the labels mean, guides, how to cite it. */
import { useEffect, useState } from 'react';
import { REPO_BLOB_URL as REPO } from '../../site.config';
import { EVIDENCE, NOT_BUILT } from '../design/EvidenceLabel';
import { BIBTEX, REPRODUCE_QUERY } from '../shell/citation';
import './pages.css';

const BASE = import.meta.env.BASE_URL;
/** The guides in the repository: for whom, and what each is about. */
const GUIDES: readonly [who: string, file: string, says: string][] = [
  ['On your first visit', 'first-visit.md', 'Drive, see what COCO sees, send it somewhere.'],
  ['For students', 'student.md', 'How the book works, and how to write code in it.'],
  ['For researchers', 'researcher.md', 'Experiments that others can repeat, and the fixed sets of routes.'],
  ['For ROS developers', 'ros-developer.md', 'Your planner in the browser first, then in Nav2.'],
];
/** What the data and the documents call things. The first three are explained above. */
const LABELS: readonly [name: string, means: string][] = [
  ['MODEL, STACK, LIVE', 'Browser model, recorded ROS 2, live ROS 2.'],
  ['EXTERNAL', 'What a visitor’s own robot sends, when it is connected to this site.'],
  ['MEASURED', 'A number from a saved measurement.'],
  ['TESTED', 'A test checks it with every change.'],
  ['ASSUMPTION', 'A value we chose, not one we measured.'],
  ['INFERENCE', 'Concluded from the evidence, not measured itself.'],
  ['UNRESOLVED', 'We do not know why, or the numbers do not settle it.'],
  ['HARDWARE', 'A physical robot. There is none, so nothing carries this label.'],
];

export function About() {
  const [said, setSaid] = useState('');
  useEffect(() => { if (window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView(); }, []);
  const copy = () => (navigator.clipboard?.writeText(BIBTEX) ?? Promise.reject(new Error())).then(() => setSaid('Copied.'), () => setSaid('Your browser did not allow it. Select the text and copy it.'));
  return <main className="rs pg" data-testid="about">
    <div className="rs-top"><h1>About COCO Lab</h1>
      <p>COCO is a small warehouse robot with four wheels, a laser on a post, and an arm with two fingers and a magnet. Gautham Anil designed it and built this site around it, so that anyone can drive it, see what it computes, and test ideas on it.</p>
    </div>

    <section className="rs-group" aria-labelledby="ab-real"><h2 id="ab-real">What is simulated</h2><div>
      <p>All of it. COCO has never been built. In your browser a model works out where the wheels take the robot, what its laser hits and what it decides. It leaves out friction, contact forces and tipping.</p>
      <p>COCO also has the software a real robot would have, written for ROS&nbsp;2. It runs in Gazebo, a robot simulator. We recorded many of its drives, failures included, and <a href={`${BASE}?view=ros2`}>you can start it yourself</a>.</p>
    </div></section>

    <section className="rs-group" aria-labelledby="ab-labels"><h2 id="ab-labels">What the labels mean</h2><div>
      <dl className="tl-facts">{(['MODEL', 'STACK', 'LIVE'] as const).map((k) => <div key={k}><dt>{EVIDENCE[k].name}</dt><dd>{EVIDENCE[k].says.replace(NOT_BUILT, '')}</dd></div>)}</dl>
      <details className="rs-fold"><summary>The words in the data and the documents</summary><dl className="tl-facts">{LABELS.map(([name, means]) => <div key={name}><dt>{name}</dt><dd>{means}</dd></div>)}</dl></details>
    </div></section>

    <section className="rs-group" aria-labelledby="guide"><h2 id="guide">Guides</h2>
      <ul className="rs-list" data-testid="about-guide">{GUIDES.map(([who, file, says]) => <li key={file}><a href={`${REPO}docs/guide/${file}`}><span className="rs-q">{who}</span><span className="rs-says">{says}</span></a></li>)}</ul>
    </section>

    <section className="rs-group" aria-labelledby="cite"><h2 id="cite">Cite it</h2><div>
      <p>If COCO Lab or COCO-Bench helped your work, please cite it.</p>
      <pre className="tl-code" tabIndex={0} data-testid="cite-bibtex">{BIBTEX}</pre>
      <p className="rs-buttons"><button type="button" className="cl-btn cl-btn--line" data-testid="cite-copy" onClick={() => void copy()}>Copy the citation</button>
        <a className="cl-link" href={`${BASE}${REPRODUCE_QUERY}`} data-testid="reproduce-paper">Run the experiment in our paper again</a><span role="status">{said}</span></p>
    </div></section>

    <section className="rs-group" aria-labelledby="ab-code"><h2 id="ab-code">Behind it</h2>
      <ul className="rs-list">
        <li><a href={`${REPO}README.md`}><span className="rs-q">The code</span><span className="rs-says">All of it, on GitHub, under the Apache&nbsp;2.0 licence.</span></a></li>
        <li><a href={`${REPO}docs/RESULTS.md`}><span className="rs-q">Every result</span><span className="rs-says">What we measured, when and how, including what went wrong.</span></a></li>
        <li><a href={`${REPO}CHANGELOG.md`}><span className="rs-q">Version {__LAB_VERSION__}</span><span className="rs-says">What changed, version by version.</span></a></li>
        <li><a href={`${BASE}?view=licences`}><span className="rs-q">Licences</span><span className="rs-says">You may use, change and share COCO Lab. The other people whose work is in it.</span></a></li>
        <li><a href={`${BASE}v1/`} data-testid="v1-labs-link"><span className="rs-q">The first labs</span><span className="rs-says">Version 1 of this site, kept just as it was.</span></a></li>
      </ul>
    </section>
  </main>;
}
