// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { useEffect, useState } from 'react';
import { Info, Settings } from 'lucide-react';
import { HeroStage } from '../game/HeroStage';
import { StageBoundary, WebGLHelp } from '../ui/StageBoundary';
import { warmModel } from '../arena/worker_pool';
import { navigate } from '../ui/navigation';
import { openSettings } from './settings_events';
import { Welcome, welcomeSeen } from './Welcome';
import '../game/fonts.css';
import '../game/game.css';
import './title_doors.css';
const BASE = import.meta.env.BASE_URL;

/**
 * G1.2: the title. G2.7: a ROS 2 tagline (G2.9, Gautham 2026-10-27: "Drive COCO, a ROS 2 robot,
 * modelled in your browser.") and a line of
 * plain-text badges (no logos); the ⓘ says what is model and what is recorded.
 * A full-bleed 3D hero shot of COCO in the Depot, the logo and three equal doors (R1,
 * Gautham 2026-10-31): Play · Learn · Workbench. Any key still plays: the game stays the
 * front door. A small ⓘ says what is real.
 * The model warms only after the first scene has drawn, at idle or on first input (M5
 * review decision 1); any key plays.
 */
export function TitleScreen() {
  const [ready, setReady] = useState(false);
  const [info, setInfo] = useState(false);
  // V3: the three-step welcome, on the first visit only
  const [welcome, setWelcome] = useState(() => !welcomeSeen());
  useEffect(() => { document.title = 'COCO Lab'; }, []);
  // V3 (audit A-P2-2): Escape closes "What is real here"
  useEffect(() => {
    if (!info) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setInfo(false); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [info]);
  useEffect(() => {
    if (!ready) return;
    let idle: number | undefined;
    let started = false;
    const start = () => { if (started) return; started = true; warmModel(); };
    window.addEventListener('pointerdown', start, { once: true });
    window.addEventListener('keydown', start, { once: true });
    const frame = requestAnimationFrame(() => { if ('requestIdleCallback' in window) idle = window.requestIdleCallback(start); });
    return () => {
      cancelAnimationFrame(frame);
      if (idle !== undefined) window.cancelIdleCallback(idle);
      window.removeEventListener('pointerdown', start);
      window.removeEventListener('keydown', start);
    };
  }, [ready]);
  useEffect(() => {
    let started = false;
    const play = (event: KeyboardEvent) => {
      if (started || event.repeat || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || ['Tab', 'Shift', 'Escape', 'Control', 'Alt', 'Meta'].includes(event.key)) return;
      if (event.target instanceof Element && event.target.closest('a,button,input,select,textarea,dialog')) return;
      started = true; event.preventDefault();
      navigate(`${BASE}?view=play`);
    };
    window.addEventListener('keydown', play); return () => window.removeEventListener('keydown', play);
  }, []);
  const doors = [{ label: '▶ Play', copy: 'Drive COCO in the Depot', view: 'play', testid: 'title-play' },
    { label: 'Learn', copy: 'Ten modules, three tracks', view: 'learn', testid: 'title-learn' },
    { label: 'Workbench', copy: 'Run experiments, share them', view: 'workbench', testid: 'title-workbench' }];
  return <main className="g1" data-testid="title" data-g1="title" data-ready={ready ? 'true' : 'false'} style={{ touchAction: 'manipulation' }}>
    {/* no WebGL: the title stays usable (every door below is a link) on a plain background */}
    <StageBoundary onError={() => setReady(true)} fallback={() => <div className="g1-canvas" data-testid="title-no-3d">
      <div className="g1-sheet g1-glass" role="note" style={{ top: 'calc(64px + env(safe-area-inset-top))' }}>
        <h3>3D IS OFF IN THIS BROWSER RIGHT NOW</h3>
        <p>The browser did not give this page WebGL, so the Depot is not drawn. Play and Compare need it.</p>
        <WebGLHelp />
      </div>
    </div>}><HeroStage onReady={() => setReady(true)} /></StageBoundary>
    <div className="g1-title-top">
      <button className="g1-icon g1-glass" aria-label="Settings" onClick={openSettings}><Settings size={20} /></button>
      <button className="g1-icon g1-glass" aria-label="What is real here" aria-expanded={info} onClick={() => setInfo((x) => !x)}><Info size={20} /></button>
      <a className="g1-icon g1-glass" href={`${BASE}?view=about`} aria-label="About COCO Lab" style={{ color: 'inherit', fontWeight: 700, textDecoration: 'none' }}>?</a>
    </div>
    {welcome && <Welcome onClose={() => setWelcome(false)} />}
    {info && <div className="g1-sheet g1-glass" role="note" style={{ top: 'calc(64px + env(safe-area-inset-top))' }}>
      <h3>WHAT IS REAL HERE</h3>
      <p><b>MODEL</b> · in your browser: a model of COCO's ROS 2 stack (Play, Compare). Its topic names, frames and message shapes mirror the real stack — you can even save a run as a rosbag2 file — but the browser does not run ROS 2. COCO is a kinematic model: no physics engine.</p>
      <p><b>STACK</b> · recorded: COCO's full ROS 2 stack (Nav2, MoveIt) driving COCO in Gazebo Harmonic, a simulation (Workbench › Recordings).</p>
      {/* V3 (re-audit R-P1-5): LIVE, the third thing every view can be */}
      <p><b>LIVE</b> · that stack running now in your own Docker container, driven from Play's Connect to ROS 2: a simulation in Gazebo.</p>
      <p><b>REMOTE</b> · the simulated stack over the internet (About › Live).</p>
      <p><b>HARDWARE</b> · a physical robot. None exists.</p>
    </div>}
    <div className="g1-title-bottom">
      <div className="g1-title-copy"><h1 className="g1-logo" aria-label="COCO Lab">COCO<span>·</span>LAB</h1><p className="g1-tag">Drive COCO, a ROS 2 robot, modelled in your browser.</p>
        <p className="g2-badges" data-testid="title-badges" aria-label="What COCO Lab is built from"><span>Model of COCO's ROS 2 stack</span><span className="g2-badges-sep"> · </span><span>Nav2 · Gazebo Harmonic · MoveIt <button className="g2-badges-i" onClick={() => setInfo((x) => !x)} aria-label="What is model and what is recorded">ⓘ</button></span></p></div>
      <nav className="g1-cards r1-doors" aria-label="Modes">{doors.map((d) => <a key={d.view} className="g1-card g1-glass" href={`${BASE}?view=${d.view}`} data-testid={d.testid}><h3>{d.label}</h3><p>{d.copy}</p></a>)}</nav>
      <p className="r1-compare-link"><a href={`${BASE}?view=compare`}>Compare algorithms side by side →</a></p>
    </div>
  </main>;
}
