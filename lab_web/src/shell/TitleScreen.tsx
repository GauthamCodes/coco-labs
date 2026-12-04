// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { useEffect, useState } from 'react';
import { Info, Settings } from 'lucide-react';
import { HeroStage } from '../game/HeroStage';
import { StageBoundary, WebGLHelp } from '../ui/StageBoundary';
import { warmModel } from '../arena/worker_pool';
import { INTENTS, intentHref, type Intent } from './intent';
import { openSettings } from './settings_events';
import '../game/fonts.css';
import '../game/game.css';
import './title_doors.css';
const BASE = import.meta.env.BASE_URL;

export function TitleScreen() {
  const [ready, setReady] = useState(false);
  const [info, setInfo] = useState(false);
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
    const start = () => { if (started) return; started = true; void warmModel(); };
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
    {info && <div className="g1-sheet g1-glass" role="note" style={{ top: 'calc(64px + env(safe-area-inset-top))' }}>
      <h3>What am I seeing?</h3>
      <p><b>MODEL</b> · Your browser models how COCO moves. The model does not run ROS 2.</p>
      <p><b>STACK</b> · A recording of ROS 2 driving COCO in Gazebo, a simulation of the warehouse.</p>
      <p><b>LIVE</b> · ROS 2 driving the simulated COCO on your computer right now.</p>
      <a href={`${BASE}?view=about`}>See all evidence labels</a>
    </div>}
    <div className="g1-title-bottom intent-home">
      <div className="g1-title-copy">
        <div className="g1-logo" aria-label="COCO Lab">COCO<span>·</span>LAB</div>
        <p className="g1-tag">Explore how robots find their way. Test ideas in your browser and check them against ROS 2.</p>
        <h1>What do you want to do?</h1>
      </div>
      <nav className="intent-choices" aria-label="Choose your goal">
        {(Object.keys(INTENTS) as Intent[]).map((intent) =>
          <a key={intent} href={intentHref(intent)} data-testid={`intent-${intent}`}>
            <span>{INTENTS[intent].label}</span><span aria-hidden="true">↗</span>
          </a>)}
      </nav>
      <a className="intent-skip" href={`${BASE}?view=directory`}>Skip to everything</a>
    </div>
  </main>;
}
