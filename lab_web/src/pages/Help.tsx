// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9: Help. Short answers to what people ask most; the words themselves are explained in Learn's glossary. The names of buttons are the ones on the buttons (test/v9_small_pages.test.tsx). */
import { type ReactNode } from 'react';
import { EVIDENCE, NOT_BUILT } from '../design/EvidenceLabel';
import { NoWebGL } from './Errors';
import './pages.css';

const BASE = import.meta.env.BASE_URL;
const to = (q: string, words: string) => <a href={BASE + q}>{words}</a>;

export const ANSWERS: readonly { title: string; of: readonly [asks: string, says: ReactNode][] }[] = [
  { title: 'Driving', of: [
    ['How do I drive?', <p>On a keyboard, hold W, A, S and D or the arrow keys. On a phone, put your left thumb down on the left half of the screen and drag. {to('?view=play', 'Choose a world')} and try it.</p>],
    ['How do I stop COCO, and start it again?', <p>Press the red STOP button, or Space. COCO then stands still whatever else happens. To drive again, hold the red button for a moment, or press R.</p>],
    ['Can COCO drive by itself?', <p>Yes. Press <b>Set goal</b>, choose a place on the map, then press <b>Go</b>. COCO plans a path and follows it. You can take over at any time.</p>],
    ['What does Sensors show?', <p>What COCO knows. The dots are what its laser hits, the outlines on the floor are its map, and the orange line is the path it has planned.</p>],
    ['What can I do besides driving around?', <p>Try a <a href={`${BASE}?view=play&game=free&world=depot&challenges=1`}>challenge</a>: parking, deliveries, races, finding out where you are. While you drive, press <b>Pause</b>, then <b>Challenges</b>.</p>],
  ] },
  { title: 'What is real here', of: [
    ['Is there a real COCO?', <p>No. Nobody has built one. Everything on this site is a simulation. A page that shows one says which kind.</p>],
    ['What do the words in the corner mean?', <dl className="tl-facts">{(['MODEL', 'STACK', 'LIVE'] as const).map((k) => <div key={k}><dt>{EVIDENCE[k].name}</dt><dd>{EVIDENCE[k].says.replace(NOT_BUILT, '')}</dd></div>)}</dl>],
    ['What is ROS 2?', <p>The software that many real robots are built with. COCO has its own programs for it. They run in the Gazebo simulator, and you can {to('?view=ros2', 'start them yourself')}.</p>],
    ['Do I have to install something?', <p>No. The model runs in your browser. Real ROS&nbsp;2 runs on a computer that GitHub lends you, or on your own if you have Docker.</p>],
  ] },
  { title: 'Learning and testing', of: [
    ['Where should I start?', <p>Drive for a minute. Then open {to('?view=learn&lesson=two-wheels', 'chapter 1')}: COCO’s wheels can’t swivel, and yet it steers.</p>],
    ['Can I test my own method?', <p>Yes. {to('?view=workbench&tab=studio', 'Write a planner or a controller in Python')}, and your browser runs it against COCO’s own.</p>],
    ['Can I use my own robot?', <p>You can {to('?view=urdf', 'load its URDF file')} and look at it part by part. Does it already use ROS&nbsp;2? Then this site can {to('?view=live&robot=external', 'show what it sends')}.</p>],
  ] },
  { title: 'When something does not work', of: [
    ['The picture stays empty, or 3D is missing', <NoWebGL />],
    ['It is slow or jerky', <p>While driving, press <b>Pause</b>, then <b>Settings</b>, and choose a lower picture quality. Close other tabs that show 3D.</p>],
    ['Something else is wrong', <p>Tell us with <b>Report a problem</b> at the bottom of this page. You can read and change the text before you send it.</p>],
  ] },
];

export function Help() {
  return <main className="rs pg" data-testid="help">
    <div className="rs-top"><h1>Help</h1><p>Short answers to common questions. A word you do not know is probably in the {to('?view=learn&page=glossary', 'list of words')}.</p></div>
    {ANSWERS.map((g, i) => <section key={g.title} className="rs-group" aria-labelledby={`help-${i}`}>
      <h2 id={`help-${i}`}>{g.title}</h2>
      <dl className="pg-asks">{g.of.map(([asks, says]) => <div key={asks}><dt>{asks}</dt><dd>{says}</dd></div>)}</dl>
    </section>)}
  </main>;
}
