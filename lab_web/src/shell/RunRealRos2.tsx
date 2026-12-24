// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: Run real ROS 2, where every "Run real ROS 2" leads. Three steps with a computer that GitHub lends, one real
 * picture each; then what it costs, what can go wrong, and the two other ways. Nothing runs on this page.
 * GitHub's terms are quoted, with sources, in docs/v7/CODESPACES.md. test/v9_ros2.test.tsx holds the times and speeds
 * to what we measured, and docs/v9/MEDIA.json says where each picture is from.
 */
import { useState, type ReactNode } from 'react';
import { CODESPACE_WAIT_SEARCH, codespaceNewUrl, firstVisitIssueUrl } from '../live/codespace';
import { READY_IN } from '../live/codespace_times';
import { DOCKER_COMMAND } from '../live/container';
import { REPO_BLOB_URL } from '../../site.config';
import '../workbench/pages.css';
import '../workbench/tools.css';
import './ros2.css';

const BASE = import.meta.env.BASE_URL, SHOTS = `${BASE}guide/codespace/`;

/** What can go wrong, and what to do. */
export const CODESPACE_TROUBLE: { when: string; what: string }[] = [
  { when: 'GitHub offers “Resume codespace”', what: 'You already have one for COCO Lab. Resume it, or delete it at github.com/codespaces and start again. Each one uses your free hours while it is on.' },
  { when: 'No link and no second question', what: 'If you did not press Trust, COCO still starts, but nothing opens. Open a terminal in VS Code and type coco-codespace. It prints the link.' },
  { when: 'It has been starting for more than 15 minutes', what: 'After 20 minutes the terminal says so, and where its logs are (/tmp/coco). Reload that tab, or delete the codespace at github.com/codespaces and start a new one.' },
  { when: 'The terminal says READY, but the label still says Browser model', what: 'GitHub may have lost the way to it. In VS Code, open the Ports tab, right-click 8766 and choose Stop Forwarding Port. Press Add Port and type 8766. Then right-click it and set Port Visibility to Public.' },
  { when: 'Drive says “Your codespace does not answer”', what: 'It has probably stopped: it does so after 30 idle minutes, and after 12 hours at most. Open it again from github.com/codespaces, wait for READY and click the new link. In the Ports tab, 8765 and 8766 must say Public.' },
  { when: 'You can watch, but not drive', what: 'The code is missing. The terminal prints it under the link. In Drive, open Pause, then The connection to ROS 2, disconnect, and connect again with the code.' },
  { when: 'GitHub says your free hours are used up', what: 'Without a payment method GitHub stops there and charges nothing. The hours come back next month. Until then you can run it on your own computer, as below.' },
];

function Step({ title, picture, children }: { title: string; picture: ReactNode; children: ReactNode }) {
  return <li><h2>{title}</h2><div className="r2-do">{children}</div>{picture}</li>;
}

function Docker() {
  const [said, setSaid] = useState('');
  return <>
    <pre className="r2-code" tabIndex={0}>{DOCKER_COMMAND}</pre>
    <p className="rs-buttons">
      <button type="button" className="cl-btn cl-btn--line" onClick={() => {
        (navigator.clipboard?.writeText(DOCKER_COMMAND) ?? Promise.reject(new Error())).then(() => setSaid('Copied.'), () => setSaid('Your browser did not allow it. Select the command and copy it.'));
      }}>Copy the command</button>
      <a className="cl-link" href={`${BASE}?view=play&game=free&world=depot&live=1`}>Connect Drive to it</a>
      <a className="cl-link" data-testid="v7-guide-docker-check" href={`${BASE}?view=live&setup=docker`}>Check it step by step</a>
      <span role="status">{said}</span>
    </p>
  </>;
}

export function RunRealRos2Page() {
  return <main className="rs r2" data-testid="v7-ros2-guide">
    <div className="r2-top">
      <div className="r2-say">
        <h1>Run real ROS&nbsp;2</h1>
        <p>Elsewhere on this site you drive a model of COCO in your browser. Here COCO’s own ROS&nbsp;2 software drives it, in a robot simulator called Gazebo.</p>
        <p>It runs on a computer that GitHub lends you. There is nothing to install and nothing to pay.</p>
        <p className="r2-go"><a className="cl-btn" data-testid="v7-guide-open" href={codespaceNewUrl()} target="_blank" rel="noopener noreferrer"
          onClick={() => { setTimeout(() => window.location.assign(`${BASE}${CODESPACE_WAIT_SEARCH}`), 0); }}>Start it on GitHub</a></p>
        <p className="tl-quiet">It is ready in {READY_IN}. You drive the model in this tab until then.<span className="r2-touch"> We have only started it from a computer so far, not from a phone.</span></p>
      </div>
      <figure className="r2-shot">
        <img src={`${SHOTS}aisle.webp`} srcSet={`${SHOTS}aisle_small.webp 956w, ${SHOTS}aisle.webp 1912w`} sizes="(min-width: 1240px) 74vw, (min-width: 700px) 56vw, 100vw" width="1912" height="1195" fetchPriority="high"
          alt="Drive, with the label Live ROS 2. COCO stands between two rows of shelves. An orange line runs from it to a pin on the floor, and blue dots mark the shelves on both sides." />
        <figcaption>COCO’s ROS&nbsp;2 software taking it down an aisle. Orange is the way it planned, the dots are what its laser hits. We took this picture on our own computer, with the same software.</figcaption>
      </figure>
    </div>

    <ol className="r2-steps">
      <Step title="Start it on GitHub" picture={<img className="r2-screen" src={`${SHOTS}create.webp`} width="651" height="298" loading="lazy" alt="GitHub’s form: branch, configuration, region, machine type, and the green button Create codespace." />}>
        <p>Press the button above. GitHub opens in a new tab. Sign in, a free account is enough. Leave everything as it is and press <b>Create codespace</b>, GitHub’s name for the computer it lends you.</p>
        <p>GitHub says there that your account pays. It means your free hours.</p>
      </Step>
      <Step title="Say yes twice" picture={<figure className="r2-shot">
        <img className="r2-screen" src={`${SHOTS}terminal.webp`} width="757" height="192" loading="lazy" alt="The terminal in VS Code. It says that COCO’s ROS 2 stack is starting, and prints a link and a control code, both blurred." />
        <figcaption>No second question? Then click the link that VS Code’s terminal prints. We blurred this one, and its code.</figcaption></figure>}>
        <p>When the computer is ready, GitHub shows it in an editor called VS Code, which asks two things:</p>
        <p><q>Do you trust the authors of the files in this folder?</q> Press <b>Trust Folder &amp; Continue</b>. Without it you get no link to COCO.</p>
        <p><q>Do you want Code to open the external website?</q> That is this site. Press <b>Open</b>.</p>
      </Step>
      <Step title="Drive" picture={<img className="r2-screen" src={`${SHOTS}drive.webp`} width="1232" height="770" loading="lazy" alt="Drive, just connected. It says: Real ROS 2 is connected. Hold the red button, then drive." />}>
        <p>Go back to the tab where you drive the model. It changes over by itself: the label turns from <b>Browser model</b> to <b>Live ROS&nbsp;2</b>.</p>
        <p>If the red button says Hold, hold it for a moment. Then drive as before, or click the floor and press Go. Nav2, the ROS&nbsp;2 software that finds the way, takes COCO there.</p>
      </Step>
    </ol>

    <section className="rs-group" aria-labelledby="r2-facts">
      <h2 id="r2-facts">Cost, time and speed</h2>
      <div>
        <dl className="tl-facts">
          <div><dt>Cost</dt><dd>Nothing. A free GitHub account has 120 core hours a month, which is 60 hours on the 2-core machine this uses. Without a payment method GitHub stops when they are used up, and charges nothing.</dd></div>
          <div><dt>Time to start</dt><dd>3.5 and 3.9 minutes in our two tests with a copy that GitHub keeps ready in India and Southeast Asia. 8.8 minutes in the test where GitHub had to build it first.</dd></div>
          <div><dt>Speed</dt><dd>About half of real time while COCO drives, because the free machine is small. Now and then COCO stops for a moment, when its laser data comes in late.</dd></div>
          <div><dt>How long it stays</dt><dd>Until you leave it alone for 30 minutes, and 12 hours at most. When you are done, delete it at github.com/codespaces.</dd></div>
          <div><dt>Who can see it</dt><dd>Anyone who has its address can watch. Only someone with its 8-character code can drive or press STOP.</dd></div>
        </dl>
        <p><a className="cl-link" href={`${REPO_BLOB_URL}docs/v7/CODESPACES.md`} rel="noopener">GitHub’s own words, with links</a></p>
      </div>
    </section>

    <section className="rs-group" aria-labelledby="r2-trouble" data-testid="v7-guide-trouble">
      <h2 id="r2-trouble">If something goes wrong</h2>
      <div>{CODESPACE_TROUBLE.map((t) => <details key={t.when} className="rs-fold"><summary>{t.when}</summary><p>{t.what}</p></details>)}</div>
    </section>

    <section className="rs-group" aria-labelledby="r2-own">
      <h2 id="r2-own">On your own computer</h2>
      <div>
        <p className="r2-p">If you have Docker, the same software runs there too. The first time it downloads about 900 MB. When it is ready it prints a code to type into Drive. Your browser asks whether this site may reach your computer: allow it.</p>
        <Docker />
      </div>
    </section>

    <section className="rs-group" aria-labelledby="r2-robot">
      <h2 id="r2-robot">With your own robot</h2>
      <div>
        <p className="r2-p">Does your robot use ROS&nbsp;2 already? Then you can look at what it sends here, through Foxglove Bridge. This site only watches it and cannot move it.</p>
        <p><a className="cl-link" data-testid="v7-guide-own-robot" href={`${BASE}?view=live&robot=external`}>Connect my robot</a></p>
      </div>
    </section>

    <p className="rs-next">Did it work? <a href={firstVisitIssueUrl()} target="_blank" rel="noopener noreferrer" data-testid="v8-how-did-it-go">Tell us in a short form on GitHub.</a> Please leave out your link and your code.</p>
  </main>;
}
