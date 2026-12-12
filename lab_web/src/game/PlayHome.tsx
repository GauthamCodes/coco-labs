// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * V6.2: Play's one screen. Pick a world and drive; the world's challenges sit below as optional
 * activities, each tied to a concept. Every game that was on the old menu is still one tap away
 * (its challenge card, or "More ways to play" = the full menu at ?view=play&menu=all).
 */
import { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { HelpButton } from '../shell/help';
import { navigate } from '../ui/navigation';
import { challenges, forWorld, type PlayWorld } from './challenges';
import { readActivityBest } from './ChallengeSheet';
import './fonts.css';
import './game.css';

const BASE = import.meta.env.BASE_URL;

const WORLDS: { id: PlayWorld; title: string; text: string; art: string }[] = [
  { id: 'depot', title: 'Depot', text: 'A warehouse: shelves, racks, forklifts, rods to fetch.', art: '0% 0%' },
  { id: 'proving', title: 'Proving Ground', text: 'Open ground with ramps and obstacles.', art: '50% 0%' },
];

export function PlayHome() {
  const initial = new URLSearchParams(window.location.search).get('world') === 'proving' ? 'proving' : 'depot';
  const [world, setWorld] = useState<PlayWorld>(initial);
  useEffect(() => { document.title = 'Play · COCO Lab'; }, []);
  const pick = (w: PlayWorld) => {
    setWorld(w);
    try { const u = new URL(window.location.href); u.searchParams.set('world', w); window.history.replaceState(window.history.state, '', u); } catch { /* a sandboxed frame */ }
  };
  const drive = `${BASE}?view=play&game=free&world=${world}`;
  const list = forWorld(challenges(BASE), world);
  const go = (href: string) => (e: { preventDefault(): void }) => { e.preventDefault(); navigate(href); };
  const art = (pos: string) => ({ backgroundImage: `url(${BASE}g1/modes.svg)`, backgroundPosition: pos });
  return <main className="g1 g1-screen v6-play" data-testid="play" data-g1="play-home" data-ready="true" style={{ position: 'fixed', overflow: 'auto', touchAction: 'pan-x pan-y' }}>
    <HelpButton area="play" className="g1-icon g1-glass game-menu-help" />
    <a className="g1-icon g1-glass" href={BASE} aria-label="Back to the title" style={{ position: 'absolute', left: 'calc(12px + env(safe-area-inset-left))', top: 'calc(12px + env(safe-area-inset-top))', color: 'inherit' }}><ArrowLeft size={20} /></a>
    <header className="v6-play-head">
      <span className="g1-eyebrow">PLAY</span>
      <h1 className="g1-chooser-title">Pick a world and drive</h1>
    </header>
    <div className="v6-worlds" role="radiogroup" aria-label="World">
      {WORLDS.map((w) => <button key={w.id} role="radio" aria-checked={world === w.id} data-testid={`v6-world-${w.id}`} className={`v6-world ${world === w.id ? 'is-on' : ''}`} onClick={() => pick(w.id)}>
        <span className="art" style={art(w.art)} /><b>{w.title}</b><span>{w.text}</span></button>)}
      <a className="v6-world" data-testid="v6-world-levels" href={`${BASE}?view=workbench&tab=editor`} onClick={go(`${BASE}?view=workbench&tab=editor`)}>
        <span className="art" style={art('25% 0%')} /><b>Your levels</b><span>Build a level in the editor, then drive it here.</span></a>
    </div>
    <a className="g1-big v6-drive" data-testid="v6-drive" href={drive} onClick={go(drive)}>▶ DRIVE IN THE {world === 'depot' ? 'DEPOT' : 'PROVING GROUND'}</a>
    <section className="v6-play-challenges" aria-labelledby="v6-ch-title">
      <h2 id="v6-ch-title" className="g1-eyebrow">CHALLENGES IN THE {world === 'depot' ? 'DEPOT' : 'PROVING GROUND'} · OPTIONAL</h2>
      <div className="g1-modes" role="list">{list.map((c) => {
        const href = c.activity ? `${drive}&activity=${c.activity}` : c.href!;
        const best = c.activity ? readActivityBest(world, c.activity) : null;
        return <a key={c.id} role="listitem" className="g1-modecard v6-challenge" data-testid={`v6-challenge-${c.id}`} href={href} onClick={go(href)}>
          <span className="g1-eyebrow concept">{c.concept.toUpperCase()}</span><h3>{c.title}</h3><p>{c.text}</p>
          <div className="tags"><b className="tag">MODEL</b>{c.evidence !== 'MODEL' && <b className="tag stack">STACK</b>}{c.live && <b className="tag live" title="With ROS 2 connected, the challenge reads the stack's own pose and scan">LIVE-READY</b>}
            {best !== null && <span className="best">best {best.toFixed(1)} s</span>}</div>
        </a>;
      })}</div>
    </section>
    <section className="v6-play-live g1-glass" data-testid="v6-play-live">
      <span className="g1-eyebrow" style={{ color: 'var(--g1-live, #39d0c8)' }}>REAL ROS 2 + GAZEBO</span>
      <p>Drive COCO's full ROS 2 stack (Gazebo, Nav2, the safety arbiter). Today it runs in Docker on your computer; nothing-to-install sessions are on the way (<a href={`${BASE}?view=status`}>status</a>).</p>
      <a data-testid="v6-live-docker" href={`${drive}&live=1`} onClick={go(`${drive}&live=1`)}>Connect my own (Docker) · Advanced</a>
    </section>
    <nav className="v6-play-more"><a data-testid="v6-more" href={`${BASE}?view=play&menu=all`} onClick={go(`${BASE}?view=play&menu=all`)}>More ways to play: every game, the AUTO planner, the shifts →</a></nav>
    <p className="g1-note">Driving and challenges run COCO's model in your browser (MODEL · kinematic). STACK is a recorded ROS 2 run in Gazebo. LIVE is COCO's ROS 2 stack in Gazebo, live in a container (a simulation). No physical robot exists. Bests stay in this browser.</p>
  </main>;
}
