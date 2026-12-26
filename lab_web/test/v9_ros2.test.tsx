// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9: Run real ROS 2. Its words, held to GitHub's own terms and to what we measured in real Codespaces. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { screenOf } from '../src/design/screens';
import { CODESPACE_TOOK, READY_IN } from '../src/live/codespace_times';
import { CODESPACE_TROUBLE, Questions, RunRealRos2Page, type Pictures } from '../src/shell/RunRealRos2';
import { REPO } from './helpers';

const read = (f: string) => readFileSync(join(REPO, f), 'utf8'), data = (f: string) => JSON.parse(read(f));
const html = renderToStaticMarkup(<RunRealRos2Page />);
const text = html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');
const asked = Object.keys(data('lab_web/src/shell/vscode_pictures.json') as Pictures);
const fact = (name: string) => html.match(new RegExp(`<dt>${name}</dt><dd>(.*?)</dd>`))![1];

describe('V9 Run real ROS 2', () => {
  it('is three steps with one real picture each, and one main action, named as in Drive', () => {
    expect(html.match(/<li>/g)).toHaveLength(3);
    // the second one also shows Gautham's pictures of VS Code's questions, once they are there
    expect(html.split('<li>').slice(1).map((li) => li.split('</li>')[0].match(/<img/g)!.length)).toEqual([1, 1 + asked.length, 1]);
    const main = [...html.matchAll(/class="cl-(?:btn|go)"[^>]*>([^<]*)</g)].map((m) => m[1]);
    expect(main).toEqual(['Start it on GitHub']);
    expect(read('lab_web/src/drive/Connect.tsx')).toMatch(/className="cl-btn"[^>]*onClick=\{p\.onCodespaceOpened\}>Start it on GitHub<\/a>/);
  });

  it('opens with a recorded moment of the real software, and says that it is recorded, where and when; the words are for visitors', () => {
    expect(screenOf('ros2', new URLSearchParams('view=ros2'))).toBe('ros2');
    const moment = data('lab_web/tools/v10/recorded_ros2.json') as { evidence: string; wall: string; bag_sha256: string; plan_age_s: number };
    expect(moment.evidence).toBe('STACK'); expect(moment.bag_sha256).toMatch(/^[0-9a-f]{64}$/); expect(moment.plan_age_s).toBeLessThan(1);
    expect(text.replace(/\u00a0/g, ' ')).toContain(`Recorded ROS 2: COCO’s place, laser and path in the picture above come from a drive of this software in Gazebo, on ${new Date(moment.wall).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}.`);
    expect(text).not.toMatch(/\b(MODEL|STACK|LIVE)\b/);
  });

  it('says what ROS 2 is before anything else, and what really runs there', () => {
    expect(html.match(/<h1>.*?<\/h1><p>(.*?)<\/p>/)![1].replace(/\u00a0/g, ' ')).toMatch(/^ROS 2 is the software that many real robots are built with\. Here it drives COCO in the Gazebo simulator, /);
    expect(html.match(/<\/header>.*?<ol/s)![0]).toContain('There is no physical COCO.');
    const image = read('docker/coco-ros2/Dockerfile'), runs = fact('What runs there').replace(/\u00a0/g, ' ');
    expect(runs).toMatch(/^ROS 2 Jazzy, Nav2 and Gazebo Harmonic/);
    expect(image).toMatch(/jazzy/); expect(image).toMatch(/nav2/i); expect(image).toMatch(/harmonic|ros-gz|ros_gz/i);
  });

  it('a phone gets the warning before the button, not after it', () => {
    expect(html.indexOf('we have not tried it from a phone yet')).toBeGreaterThan(0);
    expect(html.indexOf('we have not tried it from a phone yet')).toBeLessThan(html.indexOf('Start it on GitHub</a>'));
  });

  it('gives the times of our own tests, and where GitHub keeps a ready copy', () => {
    const minutes = (s: number) => (s / 60).toFixed(1), [fast, slow] = CODESPACE_TOOK.ready_copy_s;
    expect(text).toContain(READY_IN);
    expect(fact('Time to start')).toBe(`${minutes(fast)} and ${minutes(slow)} minutes in our two tests with a copy that GitHub keeps ready in India and Southeast Asia. Where GitHub had to build it first, ROS\u00a02 was ready after ${minutes(CODESPACE_TOOK.built_s)} minutes.`);
    expect(data('docs/v8/data/combined-codespace/timeline.json').prebuild_run.target_locations).toEqual(['CentralIndia', 'SouthEastAsia']);
    expect(data('docs/v8/data/codespace-real/timings.json').first_build_s).toBeGreaterThan(300);   // GitHub built that one
  });

  it('says how slow the free machine is, and that COCO stops now and then', () => {
    const run = data('docs/v8/data/codespace-10hz/summary.json') as { rtf_nav: number[]; rtf_teleop: number[]; collision_monitor_stops: string };
    const speed = [...run.rtf_nav, ...run.rtf_teleop], mean = speed.reduce((a, b) => a + b, 0) / speed.length;
    expect(mean).toBeGreaterThan(0.45); expect(mean).toBeLessThan(0.6);
    expect(Math.min(...speed)).toBeGreaterThan(0.45); expect(Math.max(...speed)).toBeLessThan(0.6);
    expect(fact('Speed')).toMatch(/^About half of real time while COCO drives/);
    expect(Number(run.collision_monitor_stops)).toBeGreaterThan(0);
    expect(fact('Speed')).toContain('Now and then COCO stops for a moment');
  });

  it('gives GitHub’s own terms: the free hours, no charge without a payment method, when it stops, who can watch', () => {
    const terms = read('docs/v7/CODESPACES.md');
    for (const quote of ['120 hrs compute', 'usage is blocked once you use up your quota', 'By default this period is 30 minutes', 'maximum lifetime of 12 hours', 'anyone who knows the URL and port number can view']) expect(terms).toContain(quote);
    expect(fact('Cost')).toContain('120 core hours a month, which is 60 hours on the 2-core machine');
    // the page promises no more than the terms do, at the top and in the row
    expect(html.match(/<h1>[\s\S]*?<a class="cl-go/)![0]).toContain('free within GitHub’s monthly hours');
    expect(fact('Cost')).toMatch(/^Free within GitHub’s monthly hours\. /);
    expect(text).not.toMatch(/nothing to pay|not money/i);
    expect(fact('How long it stays')).toMatch(/30 minutes, and after 12 hours at most/);
    expect(fact('Who can see it')).toMatch(/^Anyone who has its address can watch\. Only someone with its 8-character code can drive/);
  });

  it('names the buttons as GitHub and VS Code do, and quotes Drive’s own message', () => {
    expect(text).toContain('Do you trust the authors of the files in this folder?');
    expect(text).toContain('Trust Folder &amp; Continue');
    expect(read('docs/v8/V8_STATUS.md')).toContain('"Do you want Code to open\n   the external website?"');
    expect(text).toContain('Do you want Code to open the external website?');
    const said = CODESPACE_TROUBLE.map((t) => t.when.match(/Drive page says “(.*)”/)?.[1]).filter(Boolean);
    expect(said).toHaveLength(1);
    expect(read('lab_web/src/game/PlayGame.tsx')).toContain(`setLiveWords('${said[0]}.`);
    const terminal = read('.devcontainer/coco-codespace');
    expect(terminal).toContain('Not ready after 20 minutes'); expect(terminal).toContain('/tmp/coco'); expect(terminal).toContain('READY: ');
  });

  it('has a place for a picture of each of VS Code’s questions, and shows nothing there until the picture exists', () => {
    const none = renderToStaticMarkup(<Questions pictures={{}} />);
    expect(none).not.toMatch(/<img|<figure|to come|soon/i);
    expect(none.match(/<dd>/g)).toHaveLength(2);   // the two answers, and no empty place
    const both = renderToStaticMarkup(<Questions pictures={{ trust: { width: 900, height: 420 }, open: { width: 1000, height: 300 } }} />);
    const [trust, open] = both.split('<dt>').slice(1);
    expect(trust).toMatch(/^Do you trust the authors .*<img[^>]* src="[^"]*guide\/codespace\/trust\.webp" width="900" height="420"[^>]* alt="VS Code asks whether you trust the authors/);
    expect(open).toMatch(/^Do you want Code to open .*<img[^>]* src="[^"]*guide\/codespace\/open\.webp" width="1000" height="300"[^>]* alt="VS Code asks whether it may open this site\. [^"]*The code in the address is blacked out/);
    for (const n of ['trust', 'open']) expect(existsSync(join(REPO, 'lab_web/public/guide/codespace', `${n}.webp`)), n).toBe(asked.includes(n));
  });

  it('ships no picture that names the owner’s account as the one that pays', () => {
    const shipped = readdirSync(join(REPO, 'lab_web/public/guide/codespace')).sort();
    expect(shipped).toEqual(['create.webp', 'drive.avif', 'drive.webp', 'terminal.webp', ...asked.map((a) => `${a}.webp`)].sort());
    for (const f of shipped) expect(html).toContain(f);
    for (const f of ['1-create.jpg', '2-ready.jpg', '3-live.jpg']) expect(existsSync(join(REPO, 'docs/v7/data/guide', f)), f).toBe(true);   // the originals stay in the records
    expect(text).toContain('GitHub writes there that your account pays. That means your free monthly hours, which are used first. Without a payment method it can’t charge you anything.');
  });

  it('the image is as large as measured', () => {
    const mb = data('docs/v2/r6/data/a_image_run_46113778162/size.json').registry_compressed_bytes / 1e6;
    expect(text).toContain(`downloads about ${Math.round(mb / 100) * 100} MB`);
  });
});
