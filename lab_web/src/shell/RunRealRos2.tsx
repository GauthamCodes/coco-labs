// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V7.2: "Run real ROS 2" -- the one page every "Run real ROS 2" tap leads to (shell/ModelLine.tsx). The main path is
 * the visitor's own free GitHub Codespace (.devcontainer); Docker on their own computer is the second. GitHub's
 * terms are quoted, with sources, in docs/v7/CODESPACES.md; the numbers here are those.
 */
import { ModeNav } from '../ui/ModeNav';
import { codespaceNewUrl } from '../live/codespace';
import { REPO_BLOB_URL } from '../../site.config';
import { DOCKER_COMMAND } from '../game/hud/LiveConnect';

const BASE = import.meta.env.BASE_URL;
const SHOTS = `${BASE}guide/codespace/`;
/** The three screenshots come from the first real Codespace run (Gautham's approved test); until then, none. */
export const GUIDE_SHOTS_READY = false;
const Shot = ({ file, alt }: { file: string; alt: string }) => GUIDE_SHOTS_READY ? <img src={`${SHOTS}${file}`} alt={alt} loading="lazy" /> : null;

/** What can go wrong, and what to do: shown on this page and named the same in Play's messages. */
export const CODESPACE_TROUBLE: { when: string; what: string }[] = [
  { when: 'GitHub asks you to sign in', what: 'A Codespace runs on your own GitHub account; a free account is enough. Signing in is between you and GitHub; this site never sees it.' },
  { when: 'The terminal is still printing dots after 15 minutes', what: 'The first start builds COCO\'s container. If it reaches 20 minutes the terminal says so and names the logs in /tmp/coco; reload the Codespace tab, or delete it at github.com/codespaces and open a new one.' },
  { when: '"Could not reach your Codespace"', what: 'The Codespace may have stopped (it stops after your idle timeout, 30 minutes by default, and after 12 hours at most), or its ports may be private again. Open it from github.com/codespaces, wait for ready, and click the new link (or run coco-codespace in its terminal). In the PORTS tab, 8765 and 8766 must say Public.' },
  { when: 'You can watch but not drive', what: 'The link carries the control code after #code=. Without it you only watch. Copy the code from the terminal into the Connect sheet.' },
  { when: 'GitHub says your Codespaces usage is used up', what: 'Without a payment method GitHub blocks new usage when the free monthly hours run out; nothing is charged. They come back next month, or use Docker on your own computer below.' },
];

export function RunRealRos2Page() {
  return <main className="about-page v7-ros2" data-testid="v7-ros2-guide">
    <ModeNav current="connect" />
    <h1>Run real ROS 2</h1>
    <p>Everywhere else on this site, COCO is driven by a <b>browser model</b> (MODEL): fast, but not ROS 2. Here is how
      to drive the <b>real</b> one: COCO's full ROS 2 stack (Jazzy, Gazebo Harmonic, Nav2 and its safety arbiter), labelled
      <b> LIVE</b> while it runs. It is a simulation; no physical robot exists.</p>

    <section aria-labelledby="cs-h">
      <h2 id="cs-h">In a free GitHub Codespace <small>nothing to install, nothing to pay</small></h2>
      <ol className="v7-steps">
        <li><p><b>Open a Codespace.</b> It runs on your GitHub account (a free one is enough).</p>
          <p><a className="wb-primary" data-testid="v7-guide-open" href={codespaceNewUrl()} target="_blank" rel="noopener noreferrer">Open a Codespace</a></p>
          <Shot file="1-create.jpg" alt="GitHub's page to create a Codespace from COCO Lab's repository" /></li>
        <li><p><b>Wait for "ready".</b> The terminal at the bottom starts COCO's stack by itself. The first start also
          downloads and builds COCO's container (not yet timed in a real Codespace); once the container runs, the stack
          was ready in 42 s at the same machine size on GitHub's CI.</p>
          <Shot file="2-ready.jpg" alt="The Codespace terminal saying COCO is ready and printing a link" /></li>
        <li><p><b>Click "Open COCO Lab".</b> The link brings you back to Play, connected. The badge says <b>LIVE · ROS 2 in
          Gazebo</b>. Drive, tap the floor for a Nav2 goal, press STOP, or spawn a robot of your own.</p>
          <Shot file="3-live.jpg" alt="Play connected LIVE to the Codespace" /></li>
      </ol>
      <dl className="v7-facts">
        <dt>Cost</dt><dd>Nothing. GitHub Free includes 120 core-hours a month, which is 60 hours on the 2-core machine
          this uses. Without a payment method GitHub stops usage at the limit rather than charging.</dd>
        <dt>How long</dt><dd>Until you leave it idle for 30 minutes (your GitHub setting, 5 minutes to 4 hours), and at most
          12 hours. Stop or delete it at github.com/codespaces when you are done.</dd>
        <dt>Who can see it</dt><dd>Its two ports are public, so anyone with the address can watch. Only the 8-character
          control code drives, and STOP always wins.</dd>
      </dl>
      <p className="muted">GitHub's own words, with links: <a href={`${REPO_BLOB_URL}docs/v7/CODESPACES.md`} rel="noopener">CODESPACES.md</a>.</p>
      <h3>If something goes wrong</h3>
      <dl className="v7-trouble" data-testid="v7-guide-trouble">
        {CODESPACE_TROUBLE.map((t) => <div key={t.when}><dt>{t.when}</dt><dd>{t.what}</dd></div>)}
      </dl>
    </section>

    <section aria-labelledby="dk-h">
      <h2 id="dk-h">On your own computer <small>Docker</small></h2>
      <p>The same stack in a container on your computer. Then open Play's <b>Connect to ROS 2</b> sheet and enter the
        control code it prints.</p>
      <pre className="r5-cmd">{DOCKER_COMMAND}</pre>
      <p><a href={`${BASE}?view=play&game=free&world=depot`}>Open Play</a> · <a data-testid="v7-guide-docker-check" href={`${BASE}?view=live&setup=docker`}>Docker setup checklist</a></p>
    </section>

    <section aria-labelledby="own-h">
      <h2 id="own-h">Your own ROS 2 robot <small>Foxglove Bridge</small></h2>
      <p>Already run ROS 2? Watch your own robot's topics here, read-only.</p>
      <p><a data-testid="v7-guide-own-robot" href={`${BASE}?view=live&robot=external`}>Connect my ROS 2 robot</a></p>
    </section>
  </main>;
}
