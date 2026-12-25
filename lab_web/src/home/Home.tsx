// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: Home. COCO fills the first screen. Below it, one scroll of real pieces: two recordings, two searches replayed,
 * the robot taken apart. Each leads to one of the places in the header.
 */
import { useEffect, useRef, useState } from 'react';
import { warmModel } from '../arena/worker_pool';
import { reducedMotion } from '../prefs';
import { SearchRace } from '../design/SearchRace';
import { DEPOT, driveOff } from '../drive/start';
import { Coco } from './Coco';
import { TakeApart } from './TakeApart';
import { savesData, useSeen } from './useSeen';
import './home.css';

const BASE = import.meta.env.BASE_URL;
/** The model is fetched when a mouse comes near the button, not when a thumb that scrolls passes over it. */
const warm = (e: { pointerType?: string }) => { if (typeof Worker !== 'undefined' && e.pointerType === 'mouse' && !savesData()) void warmModel(); };
/** On how many jobs the browser model and ROS 2 ended the same way (docs/v2/r3; test/v9_home.test.ts holds them to the results): planned routes, and drives, by steering method. */
export const AGREED = { routes: [77, 80], drives: [25, 39, 70] } as const;

/** A silent recording that plays while it is on screen, with its own pause (WCAG 2.2.2), and what it is, right under it. */
function Clip({ name, width, height, says, title, go, children }: { name: string; width: number; height: number; says: string; title: string; /** what somebody who has watched it can do now */ go: React.ReactNode; children: React.ReactNode }) {
  const [box, near] = useSeen<HTMLElement>('300px 0px');
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const paused = useRef(reducedMotion() || savesData());
  useEffect(() => {
    const v = video.current;
    if (!near || !v) return;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !paused.current) void v.play().catch(() => {});
      else if (!e.isIntersecting) v.pause();
    }, { threshold: 0.35 });
    io.observe(v);
    return () => io.disconnect();
  }, [near]);
  return <figure ref={box} className="home-clip">
    <video ref={video} muted playsInline loop preload="none" width={width} height={height} poster={near ? `${BASE}home/${name}.webp` : undefined} aria-label={says}
      onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}>
      <source src={`${BASE}home/${name}.mp4`} type="video/mp4" />
    </video>
    <figcaption><h3>{title}</h3><p>{children}</p>{go}
      <button type="button" aria-label={`${playing ? 'Pause' : 'Play'}: ${says}`} onClick={() => {
        const v = video.current!;
        paused.current = playing;
        if (playing) v.pause(); else void v.play().catch(() => {});
      }}>{playing ? 'Pause' : 'Play'}</button></figcaption>
  </figure>;
}

export function Home() {
  return <main className="home" data-testid="title" data-ready="true">
    <section className="home-top" aria-labelledby="home-title">
      <Coco />
      <div className="home-say">
        <h1 id="home-title">COCO is a simulated warehouse robot you can drive in your browser.</h1>
        <p>You can also learn how a robot finds its way, and test your own ideas on it.</p>
        <p className="home-go">
          <a className="cl-btn" href={DEPOT} data-testid="home-drive" onClick={driveOff(DEPOT)} onPointerEnter={warm}>Drive COCO</a>
          <a className="cl-link" href={`${BASE}?view=ros2`} data-testid="home-ros2">Run real ROS 2</a>
        </p>
      </div>
    </section>

    <section className="home-drive" aria-labelledby="home-drive-title">
      <h2 id="home-drive-title">Drive a model of COCO, or run its real software</h2>
      <Clip name="depot" width={960} height={540} title="The model" says="COCO driving between the shelves of the Depot, seen from behind" go={<a className="cl-link" href={DEPOT} data-testid="home-drive-model" onClick={driveOff(DEPOT)} onPointerEnter={warm}>Drive the model</a>}>It runs in this page. It is simpler than the real thing: its wheels never slip, and it can’t tip over.</Clip>
      <Clip name="gazebo" width={768} height={600} title="COCO’s real software" says="COCO picking up a red can in the Gazebo simulator" go={<a className="cl-link" href={`${BASE}?view=ros2`} data-testid="home-run-ros2">Run real ROS 2</a>}>It is built with ROS 2, the software that many real robots run on, and drives COCO in Gazebo, a robot simulator. There is no physical COCO. You start it on one of GitHub’s computers, within your account’s free hours, with nothing to install. The clip runs at twice the speed.</Clip>
      <p className="home-agree">The two agree on nearly every planned route ({AGREED.routes[0]} of {AGREED.routes[1]}), but often not on the drive itself ({AGREED.drives[0]} to {AGREED.drives[1]} of {AGREED.drives[2]}, depending on how COCO steers). <a href={`${BASE}?view=workbench&tab=gap`} data-testid="home-gap">See how they compare</a></p>
    </section>

    <section className="home-learn cl-live" aria-labelledby="home-learn-title">
      <div className="home-learn-say">
        <h2 id="home-learn-title">Two methods looking for a path</h2>
        <p>COCO needs a path from start to goal that stays clear of the walls. A* and Dijkstra are two methods of finding one, both recorded with its real software in Gazebo. Blue is the floor each has checked so far. The less a method checks, the sooner COCO can set off.</p>
      </div>
      <SearchRace />
      <a className="cl-link" href={`${BASE}?view=learn&lesson=astar-vs-dijkstra`} data-testid="home-learn">Which one finds the better path?</a>
    </section>

    <section className="home-build" aria-labelledby="home-build-title">
      <div className="home-build-say">
        <h2 id="home-build-title">One text file describes COCO</h2>
        <p>It lists COCO’s 16 parts, called links, and the 15 joints between them, in a format called URDF. The names in the picture are the names in the file. Change a number in it, and the 3D model changes. You can open a robot of your own there, too.</p>
        <a className="cl-link" href={`${BASE}?view=urdf#file`} data-testid="home-build">Open COCO’s file</a>
      </div>
      <TakeApart />
    </section>
  </main>;
}
