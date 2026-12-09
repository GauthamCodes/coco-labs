// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, BookOpen, FlaskConical, Gamepad2, Network, Shapes } from 'lucide-react';
import { Term } from './GlossaryText';
import { ModeNav } from '../ui/ModeNav';
import { warmModel } from '../arena/worker_pool';
import { reducedMotion } from '../prefs';
import { intentHref } from './intent';
import './home.css';

const BASE = import.meta.env.BASE_URL;
const STARTS = [
  { id: 'play', name: 'Play', hint: 'Drive a robot and try a challenge.', href: intentHref('play'), Icon: Gamepad2 },
  { id: 'concepts', name: 'Explore concepts', hint: 'Change one thing and see what happens.', href: BASE + '?view=concepts', Icon: Shapes },
  { id: 'learn', name: 'Learn', hint: 'Make a prediction, then test it.', href: intentHref('learn'), Icon: BookOpen },
  { id: 'research', name: 'Research', hint: 'Ask a question and run an experiment.', href: intentHref('research'), Icon: FlaskConical },
  { id: 'connect', name: 'Connect ROS 2', hint: 'See messages from your robot or simulator.', href: intentHref('develop', '?view=live'), Icon: Network },
] as const;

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
      <RobotClip />
    </header>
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
