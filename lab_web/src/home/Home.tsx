// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: Home. COCO fills the first screen. Below it, one scroll of real pieces: two recordings, two searches replayed,
 * the robot taken apart, one measured answer. Each destination is linked once.
 */
import { useEffect, useRef, useState } from 'react';
import { warmModel } from '../arena/worker_pool';
import { reducedMotion } from '../prefs';
import { SearchRace } from '../design/SearchRace';
import { V9_LESSON } from '../design/scope';
import { Coco } from './Coco';
import { TakeApart } from './TakeApart';
import { savesData, useSeen } from './useSeen';
import agreement from './agreement.json';
import './home.css';

const BASE = import.meta.env.BASE_URL;
const warm = () => { if (typeof Worker !== 'undefined') void warmModel(); };

/** A silent recording that plays while it is on screen, with its own pause (WCAG 2.2.2). */
function Clip({ name, width, height, says, children }: { name: string; width: number; height: number; says: string; children: React.ReactNode }) {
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
    <figcaption><span>{children}</span>
      <button type="button" aria-label={`${playing ? 'Pause' : 'Play'}: ${says}`} onClick={() => {
        const v = video.current!;
        paused.current = playing;
        if (playing) v.pause(); else void v.play().catch(() => {});
      }}>{playing ? 'Pause' : 'Play'}</button></figcaption>
  </figure>;
}

function Agreement() {
  return <table className="home-same">
    <caption className="cl-sr">Jobs with the same result in the browser model and in ROS 2 with Gazebo</caption>
    <tbody>{agreement.rows.map((r) => <tr key={r.id}>
      <th scope="row">{r.name}</th>
      <td className="home-same-squares" aria-hidden="true"><div>{Array.from({ length: r.of }, (_, i) => <i key={i} data-same={i < r.same || undefined} />)}</div></td>
      <td className="home-same-n"><b>{r.same}</b> of {r.of}</td>
    </tr>)}</tbody>
  </table>;
}

export function Home() {
  return <main className="home" data-testid="title" data-ready="true">
    <section className="home-top" aria-labelledby="home-title">
      <Coco />
      <div className="home-say">
        <h1 id="home-title">COCO is a simulated warehouse robot you can drive in your browser.</h1>
        <p>
          <a className="cl-btn" href={`${BASE}?view=play`} data-testid="home-drive" onPointerEnter={warm} onFocus={warm}>Drive COCO</a>
          <a className="cl-link" href={`${BASE}?view=ros2`} data-testid="home-ros2">Run real ROS 2</a>
        </p>
      </div>
    </section>

    <section className="home-drive" aria-labelledby="home-drive-title">
      <h2 id="home-drive-title">Drive a model of COCO, or run its real software</h2>
      <p>The quick way is a model that runs in this page. The other way is COCO’s own ROS 2 software in the Gazebo simulator. It runs on GitHub’s computers, on the free hours in your GitHub account, so there is nothing to install.</p>
      <Clip name="depot" width={1280} height={720} says="COCO driving between the shelves of the Depot, seen from behind">The model driving through the Depot</Clip>
      <Clip name="gazebo" width={1024} height={800} says="COCO picking up a red can in the Gazebo simulator">The real software picking up a can, recorded in Gazebo and shown twice as fast</Clip>
    </section>

    <section className="home-learn cl-live" aria-labelledby="home-learn-title">
      <div className="home-learn-say">
        <h2 id="home-learn-title">Two searches, equally good paths</h2>
        <p>COCO needs a way from start to goal that stays clear of the walls. A* and Dijkstra both find one, and both cost exactly the same. Here they are, recorded in the Gazebo simulator. One of them checks far more of the floor first.</p>
      </div>
      <SearchRace />
      <a className="cl-link" href={`${BASE}?view=learn&lesson=${V9_LESSON}`} data-testid="home-learn">Learn why A* checks less</a>
    </section>

    <section className="home-build" aria-labelledby="home-build-title">
      <div className="home-build-say">
        <h2 id="home-build-title">COCO is one text file</h2>
        <p>It lists 16 links and the 15 joints between them, in a format called URDF. Change a number and the 3D model changes. You can open your own robot there too.</p>
        <a className="cl-link" href={`${BASE}?view=urdf`} data-testid="home-build">Open COCO’s file</a>
      </div>
      <TakeApart />
    </section>

    <section className="home-research" aria-labelledby="home-research-title">
      <h2 id="home-research-title">Does the browser model get the same answer as ROS 2?</h2>
      <p>When COCO plans a route, nearly always. When it drives among moving forklifts, mostly not. That is why every page tells you which one you are looking at.</p>
      <Agreement />
      <p className="home-research-note">Each square is one job, done once in the model and compared with ROS 2 in Gazebo. Filled means both managed it, or both failed. The driving rows compare the model’s DWA with Nav2’s DWB.</p>
      <a className="cl-link" href={`${BASE}?view=workbench&intent=research`} data-testid="home-research">See the other questions</a>
    </section>
  </main>;
}
