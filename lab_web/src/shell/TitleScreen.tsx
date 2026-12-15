// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ArrowUpRight, Boxes, BookOpen, FlaskConical, Gamepad2, Network, Route, Shapes } from 'lucide-react';
import { Term } from './GlossaryText';
import { ModeNav } from '../ui/ModeNav';
import { warmModel } from '../arena/worker_pool';
import { reducedMotion } from '../prefs';
import { intentHref } from './intent';
import { HOSTED_SESSIONS } from '../../site.config';
import './home.css';

const BASE = import.meta.env.BASE_URL;
const STARTS = [
  { id: 'play', name: 'Play', hint: 'Drive a robot and try a challenge.', href: intentHref('play'), Icon: Gamepad2 },
  { id: 'concepts', name: 'Explore concepts', hint: 'Change one thing and see what happens.', href: BASE + '?view=concepts', Icon: Shapes },
  { id: 'learn', name: 'Learn', hint: 'Make a prediction, then test it.', href: intentHref('learn'), Icon: BookOpen },
  { id: 'research', name: 'Research', hint: 'Ask a question and run an experiment.', href: intentHref('research'), Icon: FlaskConical },
  { id: 'connect', name: 'Run real ROS 2', hint: 'COCO\u2019s real ROS 2 stack in a free Codespace, or connect your own robot.', href: intentHref('develop', '?view=ros2'), Icon: Network },
] as const;

/**
 * V6.6: one door for each kind of visitor (Gautham, 2026-12-12): Players drive, Learners watch how algorithms change
 * the motion, and the URDF Studio shows how a robot is built. Each says in one sentence what it does today; real ROS 2
 * with nothing to install is said to be coming until hosted sessions run (HOSTED_SESSIONS, V6.5).
 */
function Doors() {
  return <nav className="home-doors" aria-label="Choose your way in">
    <a href={BASE + '?view=play'} data-testid="door-play" className="home-door"
      onPointerEnter={typeof Worker !== 'undefined' ? () => void warmModel() : undefined}>
      <span className="home-door-who"><Gamepad2 size={18} aria-hidden="true" />I want to drive</span>
      <strong>Play</strong>
      <span>Drive COCO now and try a challenge: park, follow waypoints, map a room.</span>
      <small><b>MODEL · kinematic</b> in your browser. {HOSTED_SESSIONS ? 'Real ROS 2 in Gazebo: see status.' : 'Real ROS 2 in Gazebo, nothing to install: free in your own GitHub Codespace (Run real ROS 2, in Play).'}</small>
      <span className="home-door-go"><span>Play</span> <ArrowRight size={18} aria-hidden="true" /></span>
    </a>
    <a href={BASE + '?view=algorithms'} data-testid="door-algorithms" className="home-door">
      <span className="home-door-who"><Route size={18} aria-hidden="true" />I want to learn</span>
      <strong>How algorithms move the robot</strong>
      <span>Change the planner, the controller or one parameter, and watch two robots move differently, side by side.</span>
      <small><b>MODEL · kinematic</b>, plus recordings of the ROS 2 stack in Gazebo (STACK).</small>
      <span className="home-door-go"><span>Start the path</span> <ArrowRight size={18} aria-hidden="true" /></span>
    </a>
    <a href={BASE + '?view=urdf'} data-testid="door-urdf" className="home-door">
      <span className="home-door-who"><Boxes size={18} aria-hidden="true" />I want to build</span>
      <strong>URDF Studio</strong>
      <span>See how COCO is built from links and joints, edit its URDF live, or load your own robot.</span>
      <small><b>MODEL · kinematic</b> preview; your files stay in your browser.</small>
      <span className="home-door-go"><span>Open the Studio</span> <ArrowRight size={18} aria-hidden="true" /></span>
    </a>
  </nav>;
}

function RobotClip() {
  const clip = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(false);
  const auto = useRef(false);
  function tryPlay() { void clip.current?.play().catch(() => {}); }
  useEffect(() => {
    if (reducedMotion() || (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    // The navigation and poster paint without a movie download.
    const id = window.setTimeout(() => {
      if (!auto.current && !document.hidden) { auto.current = true; tryPlay(); }
    }, 1200);
    return () => window.clearTimeout(id);
  }, []);
  return <figure className="home-demo">
    <video ref={clip} muted playsInline preload="none" width="720" height="406" poster={BASE + 'hero/robot.webp'} aria-label="COCO drives into the Depot and turns across the floor"
      onPlay={() => { setPlaying(true); setStarted(true); }} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)}>
      <source src={BASE + 'hero/robot.mp4'} type="video/mp4" />
    </video>
    <figcaption><span><b>MODEL</b> · COCO driving in the Depot</span>
      <button type="button" onClick={() => {
        auto.current = true;
        if (playing) clip.current?.pause();
        else tryPlay();
      }}>{playing ? 'Pause clip' : started ? 'Play clip' : 'Watch 10 seconds'}</button></figcaption>
  </figure>;
}

export function TitleScreen() {
  return <main className="product-home" data-testid="title" data-ready="true">
    <ModeNav current="home" />
    <header className="home-intro">
      <div>
        <h1>Find out how robots work.</h1>
        <p>Drive a robot, explore what it can see and test your ideas. See how the results compare with <Term term="ROS 2">ROS 2</Term>.</p>
      </div>
      <Doors />
      <RobotClip />
    </header>
    <h2 className="home-more-title">More ways in</h2>
    <nav className="home-starts" aria-label="Where to start">
      {STARTS.map(({ id, name, hint, href, Icon }) => <a key={id} href={href} data-testid={`intent-${id}`}
        onPointerEnter={id === 'play' && typeof Worker !== 'undefined' ? () => void warmModel() : undefined}>
        <Icon size={22} aria-hidden="true" /><strong>{name}</strong><span>{hint}</span><ArrowUpRight size={18} aria-hidden="true" />
      </a>)}
    </nav>
    <footer className="home-tools">
      <a href={intentHref('develop')} data-testid="intent-develop">Test an algorithm</a>
      <a href={BASE + '?view=directory'}>Skip to everything</a>
      <a href={BASE + '?view=about'}>About COCO Lab</a>
    </footer>
  </main>;
}
