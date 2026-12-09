// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { useEffect } from 'react';
import { REPO_BLOB_URL } from '../../site.config';
import { ModeNav } from '../ui/ModeNav';
import { BIBTEX, REPRODUCE_QUERY } from './citation';
import './shell.css';
const BASE = import.meta.env.BASE_URL;
/** V3: the in-site guide, one line per visitor (the full pages are docs/guide/ in the repository) */
const GUIDE: { who: string; page: string; steps: { label: string; href: string }[] }[] = [
  { who: 'First visit:', page: 'first-visit.md', steps: [{ label: 'drive COCO in Play', href: '?view=play&game=free&world=depot' }, { label: 'press V for the SIM view', href: '?view=play&game=free&world=depot' }] },
  { who: 'Student:', page: 'student.md', steps: [{ label: 'the course in Learn', href: '?view=learn' }, { label: 'predict, then check in Compare', href: '?view=compare' }] },
  { who: 'Researcher:', page: 'researcher.md', steps: [{ label: 'an experiment', href: '?view=workbench' }, { label: 'COCO-Bench', href: '?view=workbench&tab=benchmarks' }, { label: 'the leaderboard', href: '?view=workbench&tab=leaderboard' }] },
  { who: 'ROS developer:', page: 'ros-developer.md', steps: [{ label: 'write a planner in the Studio', href: '?view=workbench&tab=studio' }, { label: 'model vs ROS 2', href: '?view=workbench&tab=gap' }, { label: 'connect Play to ROS 2 (Docker)', href: '?view=play&game=free&world=depot' }] },
];

export function AboutPage() {
  useEffect(() => { document.title = 'About · COCO Lab'; }, []);
  return <main className="about-page" data-testid="about">
    <ModeNav current="about" evidence="MODEL"/>
    <h1>See what the robot computes.</h1>
    <p>Drive COCO, see what it can sense and test how it makes decisions. Research runs the same experiment for different methods so you can compare their results.</p>
    <p>The live browser model uses differential-drive kinematics. It shows decisions and geometry; it does not simulate wheel slip, tipping, friction or contact forces. COCO has two gripper fingers and a magnet; the magnet holds the object. No physical COCO robot exists.</p>
    <h2>What the evidence labels mean</h2>
    <dl>
      <dt>MODEL</dt><dd>The Python reference model, running in your browser. A simplified model, not a physical robot.</dd>
      <dt>STACK</dt><dd>The full ROS 2 stack in Gazebo, recorded on a laptop. A simulation, with its failures kept visible.</dd>
      <dt>LIVE</dt><dd>Your browser connected to COCO's ROS 2 stack running now, in Gazebo, in a Docker container on your own machine. A simulation.</dd>
      <dt>REMOTE</dt><dd>That simulated stack, controlled over a network.</dd>
      <dt>EXTERNAL</dt><dd>Messages from the visitor’s own ROS 2 system, when the browser connects to it.</dd>
      <dt>HARDWARE</dt><dd>A physical robot. There are no COCO hardware results.</dd>
      <dt>UNRESOLVED</dt><dd>A result that is unexplained, untested or statistically inconclusive.</dd>
      <dt>CONCEPT</dt><dd>An idea that has been discussed but not built.</dd>
    </dl>
    <p>MEASURED means a saved measurement; TESTED means a checked property. ASSUMPTION is a chosen value. INFERENCE is reasoning from evidence. Every teaching claim keeps its evidence link.</p>
    <h2 id="guide">Guide</h2>
    <p>Pick the line that sounds like you. Each full page is in the repository's <a href={`${REPO_BLOB_URL}docs/guide/README.md`} data-testid="guide-link">user guide</a>.</p>
    <ul className="about-guide" data-testid="about-guide">
      {GUIDE.map((g) => <li key={g.page}><b>{g.who}</b> {g.steps.map((st, i) => <span key={st.label}>{i > 0 && ' → '}<a href={`${BASE}${st.href}`}>{st.label}</a></span>)}{' · '}<a href={`${REPO_BLOB_URL}docs/guide/${g.page}`}>full page</a></li>)}
    </ul>
    <h2>Explore</h2>
    <p><a href={`${BASE}?view=live`} data-testid="live-link">Live Stack (simulated)</a> connects to the simulated ROS 2 stack when a session is available.</p>
    <p><a href={`${BASE}v1/`} data-testid="v1-labs-link">The v1 archive</a> preserves the earlier labs and their links.</p>
    <h2 id="cite">Cite</h2>
    <p>If you use COCO Lab or COCO-Bench in your work, please cite it (also in <a href={`${REPO_BLOB_URL}CITATION.cff`}>CITATION.cff</a>):</p>
    <pre className="about-cite" data-testid="cite-bibtex">{BIBTEX}</pre>
    <p><button type="button" data-testid="cite-copy" onClick={(e) => {
      const b = e.currentTarget;
      try {
        void navigator.clipboard.writeText(BIBTEX).then(() => { b.textContent = 'Copied'; }, () => { b.textContent = 'Select the text above to copy'; });
      } catch { b.textContent = 'Select the text above to copy'; }
    }}>Copy citation</button></p>
    <p><a href={`${BASE}${REPRODUCE_QUERY}`} data-testid="reproduce-paper">Reproduce this paper</a>: opens the Workbench with the paper's browser experiment (every built-in planner on depot-nav-100) and checks that your browser computes the same digest.</p>
    <h2>Credits and licences</h2>
    <p>COCO's CAD, robot and warehouse assets are Gautham Anil's work. COCO Lab is <a href={`${REPO_BLOB_URL}LICENSE`}>Apache-2.0 software</a>.</p>
    <p>Display type: Outfit. Interface type: Manrope. Both are self-hosted under the SIL Open Font License: <a href={`${BASE}licenses/outfit.txt`}>Outfit licence</a>, <a href={`${BASE}licenses/manrope.txt`}>Manrope licence</a>. Icons: Lucide, ISC, with the retained Feather MIT notice: <a href={`${BASE}licenses/lucide.txt`}>icon licence</a>.</p>
    <p><a href={`${REPO_BLOB_URL}docs/v2/ASSETS.md`}>Asset sources and checksums</a> · <a href={`${REPO_BLOB_URL}README.md`}>Project plan and contributors</a> · <a href={`${REPO_BLOB_URL}docs/RESULTS.md`}>Recorded results</a></p>
  </main>;
}
