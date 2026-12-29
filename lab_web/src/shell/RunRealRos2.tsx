// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: Run real ROS 2, where every "Run real ROS 2" leads. Three steps with a computer that GitHub lends, one real
 * picture each; then what it costs, what can go wrong, and the two other ways. Nothing runs on this page.
 * GitHub's terms are quoted, with sources, in docs/v7/CODESPACES.md. test/v9_ros2.test.tsx holds the times and speeds
 * to what we measured, and docs/v10/MEDIA.json says where each picture is from.
 */
import { useState, type ReactNode } from 'react';
import { CODESPACE_WAIT_SEARCH, codespaceNewUrl, firstVisitIssueUrl } from '../live/codespace';
import { READY_IN } from '../live/codespace_times';
import { SAFARI } from '../live/labels';
import VSCODE_PICTURES from './vscode_pictures.json';
import { Picture } from '../drive/Picture';
import { AGREED } from './agreed';
import { DOCKER_COMMAND } from '../live/container';
import { REPO_BLOB_URL } from '../../site.config';
import '../workbench/tools.css';
import './ros2.css';

const BASE = import.meta.env.BASE_URL, SHOTS = `${BASE}guide/codespace/`;

/** What can go wrong, and what to do. */
export const CODESPACE_TROUBLE: { when: string; what: string }[] = [
  { when: 'GitHub offers “Resume codespace”', what: 'You already have one for COCO Lab. Resume it, or delete it at github.com/codespaces and start again. Each one uses your free hours while it is on.' },
  { when: 'No link and no second question', what: 'If you did not press Trust, COCO still starts, but nothing opens. Open a terminal in VS Code and type coco-codespace. It prints the link.' },
  { when: 'It has been starting for more than 15 minutes', what: 'After 20 minutes the terminal says so, and where its logs are (/tmp/coco). Reload that tab, or delete the codespace at github.com/codespaces and start a new one.' },
  { when: 'The terminal says READY, but the label still says Browser model', what: 'GitHub may have lost the connection to it. In VS Code, open the Ports tab, right-click 8766 and choose Stop Forwarding Port. Press Add Port and type 8766. Then right-click it and set Port Visibility to Public.' },
  { when: 'The Drive page says “Your codespace does not answer”', what: 'It has probably stopped: it does so after 30 idle minutes, and after 12 hours at most. Open it again from github.com/codespaces, wait for READY and click the new link. In the Ports tab, 8765 and 8766 must say Public.' },
  { when: 'You can watch, but not drive', what: 'The code is missing. The terminal prints it under the link. On the Drive page, open Pause, then The connection to ROS 2, disconnect, and connect again with the code.' },
  { when: 'GitHub says your free hours are used up', what: 'Without a payment method GitHub stops there and charges nothing. The hours come back next month. Until then you can run it on your own computer, as below.' },
];

/** The sizes of Gautham's pictures of VS Code's two questions. tools/v9/vscode_pictures.py puts one in; until then its place stays empty. */
export type Pictures = Partial<Record<'trust' | 'open', { width: number; height: number }>>;
const ASKED = [
  { id: 'trust', asks: 'Do you trust the authors of the files in this folder?', press: <>Press <b>Trust Folder &amp; Continue</b>. That lets COCO’s programs run there.</>,
    shows: 'VS Code asks whether you trust the authors of the files in this folder. The button to press is Trust Folder & Continue.' },
  { id: 'open', asks: 'Do you want Code to open the external website?', press: <>Press <b>Open</b>. It means this site.</>,
    shows: 'VS Code asks whether it may open this site. The button to press is Open. The code in the address is blacked out.' },
] as const;
export function Questions({ pictures = VSCODE_PICTURES }: { pictures?: Pictures }) {
  return <dl className="r2-asks">{ASKED.map(({ id, asks, press, shows }) => {
    const size = pictures[id];
    return <div key={id}><dt>{asks}</dt><dd>{press}</dd>{size && <dd><img className="r2-asked" src={`${SHOTS}${id}.webp`} {...size} loading="lazy" alt={shows} /></dd>}</div>;
  })}</dl>;
}

function Step({ title, picture, children }: { title: string; picture: ReactNode; children: ReactNode }) {
  return <li><h2>{title}</h2><div className="r2-do">{children}</div>{picture}</li>;
}

function Docker() {
  const [said, setSaid] = useState('');
  return <>
    <pre className="tl-code" tabIndex={0}>{DOCKER_COMMAND}</pre>
    <p className="rs-buttons">
      <button type="button" className="cl-btn cl-btn--line" onClick={() => {
        (navigator.clipboard?.writeText(DOCKER_COMMAND) ?? Promise.reject(new Error())).then(() => setSaid('Copied.'), () => setSaid('Your browser did not allow it. Select the command and copy it.'));
      }}>Copy the command</button>
      <a className="cl-link" href={`${BASE}?view=play&game=free&world=depot&live=1`}>Open the Drive page</a>
      <a className="cl-link" data-testid="v7-guide-docker-check" href={`${BASE}?view=live&setup=docker`}>Watch it from inside: its map, its plan, its camera</a>
      <span role="status">{said}</span>
    </p>
  </>;
}

export function RunRealRos2Page() {
  return <main className="r2" data-testid="v7-ros2-guide">
    <header className="cl-open">
      <Picture of="ros2" alt="COCO in the warehouse, seen from behind. An orange path leads to a pin on the floor. Its laser measures the racks, a person at a crossing and a forklift that is passing." />
      <div className="cl-open-say">
        <h1>Run real ROS&nbsp;2</h1>
        <p>ROS&nbsp;2 is the software that many real robots are built with. Here it drives COCO in the Gazebo simulator, on a computer that GitHub lends you, free within GitHub’s monthly hours.</p>
        <p className="r2-touch">Start it from a computer: we have not tried it from a phone yet.</p>
        <a className="cl-go" data-testid="v7-guide-open" href={codespaceNewUrl()} target="_blank" rel="noopener noreferrer"
          onClick={() => { setTimeout(() => window.location.assign(`${BASE}${CODESPACE_WAIT_SEARCH}`), 0); }}>Start it on GitHub</a>
      </div>
    </header>

    <div className="rs">
    <div className="r2-first">
      <p>There is nothing to install. You need a GitHub account; a free one is enough. It takes {READY_IN}. Meanwhile this tab lets you drive the model, and tells you what to press on GitHub.</p>
      <p>There is no physical COCO. <span data-testid="r2-recorded">Recorded ROS&nbsp;2: COCO’s place, laser and path in the picture above come from a drive of this software in Gazebo, on 27 October 2026.</span></p>
    </div>

    <ol className="r2-steps">
      <Step title="Start it on GitHub" picture={<img className="r2-screen r2-form" src={`${SHOTS}create.webp`} width="651" height="298" loading="lazy" alt="GitHub’s form: branch, configuration, region, machine type, and the green button Create codespace." />}>
        <p>Press the button above. GitHub opens in a new tab. Sign in, leave everything as it is and press <b>Create codespace</b>, GitHub’s name for the computer it lends you.</p>
        <p>GitHub writes there that your account pays. That means your free monthly hours, which are used first. Without a payment method it can’t charge you anything.</p>
      </Step>
      <Step title="Answer two questions" picture={<div><Questions /><figure className="r2-shot">
        <img className="r2-screen" src={`${SHOTS}terminal.webp`} width="505" height="90" loading="lazy" alt="The terminal in VS Code. Under “Open COCO Lab, connected to this Codespace” stand a link and a control code, both blurred." />
        <figcaption>No second question? Then click the link that VS Code’s terminal prints. We blurred this one, and its code.</figcaption></figure></div>}>
        <p>When the computer is ready, GitHub shows it in an editor called VS Code. It does not know COCO Lab yet, so it asks twice.</p>
        <p>Both questions are about GitHub’s computer. Nothing runs on yours.</p>
      </Step>
      <Step title="Drive" picture={<picture><source type="image/avif" srcSet={`${SHOTS}drive.avif`} /><img className="r2-screen" src={`${SHOTS}drive.webp`} width="1232" height="770" loading="lazy" alt="Drive, just connected. It says: Real ROS 2 is connected. Hold the button for a moment, then drive." /></picture>}>
        <p>Go back to the tab where you drive the model. It changes over by itself: the label turns from <b>Browser model</b> to <b>Live ROS&nbsp;2</b>.</p>
        <p>If it says <b>Hold</b> where STOP was, hold that for a moment. Then drive as before.</p>
        <p>Or press <b>Set goal</b>, choose a place and press <b>Go</b>. Nav2, the ROS&nbsp;2 software that plans the path and follows it, takes COCO there.</p>
      </Step>
    </ol>

    <section className="rs-group" aria-labelledby="r2-facts">
      <h2 id="r2-facts">What you get, and what it costs</h2>
      <div>
        <dl className="tl-facts">
          <div><dt>What runs there</dt><dd>ROS&nbsp;2 Jazzy, Nav2 and Gazebo Harmonic, with COCO’s own nodes. You can drive, send COCO somewhere, read its topics, put a robot of yours into Gazebo, and use the terminal.</dd></div>
          <div><dt>Cost</dt><dd>Free within GitHub’s monthly hours. A free account has 120 core hours a month, which is 60 hours on the 2-core machine this uses. Without a payment method GitHub stops when they are used up, and charges nothing.</dd></div>
          <div><dt>Time to start</dt><dd>3.5 and 3.9 minutes in our two tests with a copy that GitHub keeps ready in India and Southeast Asia. Where GitHub had to build it first, ROS&nbsp;2 was ready after 8.8 minutes.</dd></div>
          <div><dt>Speed</dt><dd>About half of real time while COCO drives, because the free machine is small. Now and then COCO stops for a moment, when its laser data comes in late.</dd></div>
          <div><dt>How long it stays</dt><dd>It stops when you leave it alone for 30 minutes, and after 12 hours at most. When you are done, delete it at github.com/codespaces.</dd></div>
          <div><dt>Who can see it</dt><dd>Anyone who has its address can watch. Only someone with its 8-character code can drive or press STOP.</dd></div>
        </dl>
        <p><a className="cl-link" href={`${REPO_BLOB_URL}docs/v7/CODESPACES.md`} rel="noopener">GitHub’s rules on free hours</a></p>
      </div>
    </section>

    <section className="rs-group" aria-labelledby="r2-trouble" data-testid="v7-guide-trouble">
      <h2 id="r2-trouble">If something goes wrong</h2>
      <div>{CODESPACE_TROUBLE.map((t) => <details key={t.when} className="rs-fold"><summary>{t.when}</summary><p>{t.what}</p></details>)}</div>
    </section>

    <section className="rs-group" aria-labelledby="r2-close">
      <h2 id="r2-close">How close is the browser model to it?</h2>
      <div>
        <p className="r2-p">They plan alike: the same program found a path in both on all {AGREED.routes[1]} routes. They drive differently: of {AGREED.drives.of} drives, COCO finished {AGREED.drives.ros2.join(' to ')} in ROS 2 and only {AGREED.drives.browser.join(' to ')} in the browser, depending on how it steers.</p>
        <p><a className="cl-link" href={`${BASE}?view=workbench&tab=gap`} data-testid="r2-gap">See every comparison</a></p>
      </div>
    </section>

    <section className="rs-group" aria-labelledby="r2-own">
      <h2 id="r2-own">On your own computer</h2>
      <div>
        <p className="r2-p">If you have Docker, the same software runs there too. The first time it downloads about 900 MB. When it is ready it prints a code, which you type in on the Drive page. Your browser asks whether this site may reach your computer: allow it. {SAFARI}</p>
        <Docker />
      </div>
    </section>

    <section className="rs-group" aria-labelledby="r2-robot">
      <h2 id="r2-robot">With your own robot</h2>
      <div>
        <p className="r2-p">Does your robot already use ROS&nbsp;2? Then this site can show you what it sends, through Foxglove Bridge. It only listens, until you allow it to drive.</p>
        <p><a className="cl-link" data-testid="v7-guide-own-robot" href={`${BASE}?view=live&robot=external`}>Connect my robot</a></p>
      </div>
    </section>

    <p className="rs-next">Did it work? <a href={firstVisitIssueUrl()} target="_blank" rel="noopener noreferrer" data-testid="v8-how-did-it-go">Tell us in a short form on GitHub.</a> Please leave out your link and your code.</p>
    </div>
  </main>;
}
