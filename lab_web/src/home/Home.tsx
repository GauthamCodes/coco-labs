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
import { Coco } from './Coco';
import { TakeApart } from './TakeApart';
import { savesData, useSeen } from './useSeen';
import agreement from './agreement.json';
import './home.css';

const BASE = import.meta.env.BASE_URL;
const warm = () => { if (typeof Worker !== 'undefined') void warmModel(); };

/** A silent recording that plays while it is on screen, with its own pause (WCAG 2.2.2), and what it is, right under it. */
function Clip({ name, width, height, says, title, children }: { name: string; width: number; height: number; says: string; title: string; children: React.ReactNode }) {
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
    <figcaption><h3>{title}</h3><p>{children}</p>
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

/** "4 of 15": in how many jobs of a kind the model and ROS 2 ended the same way. */
const same = (id: string) => { const r = agreement.rows.find((row) => row.id === id)!; return `${r.same} of ${r.of}`; };

export function Home() {
  return <main className="home" data-testid="title" data-ready="true">
    <section className="home-top" aria-labelledby="home-title">
      <Coco />
      <div className="home-say">
        <h1 id="home-title">COCO is a simulated warehouse robot you can drive in your browser.</h1>
        <p>You can also learn how a robot finds its way, and test your own ideas on it.</p>
        <p className="home-go">
          <a className="cl-btn" href={`${BASE}?view=play`} data-testid="home-drive" onPointerEnter={warm} onFocus={warm}>Drive COCO</a>
          <a className="cl-link" href={`${BASE}?view=ros2`} data-testid="home-ros2">Run real ROS 2</a>
        </p>
      </div>
    </section>

    <section className="home-drive" aria-labelledby="home-drive-title">
      <h2 id="home-drive-title">Drive a model of COCO, or run its real software</h2>
      <Clip name="depot" width={1280} height={720} title="The model" says="COCO driving between the shelves of the Depot, seen from behind">It runs in this page. It is simpler than the real thing: its wheels never slip, and it can’t tip over.</Clip>
      <Clip name="gazebo" width={1024} height={800} title="COCO’s real software" says="COCO picking up a red can in the Gazebo simulator">It is built with ROS 2, the software that many real robots run on, and drives COCO in Gazebo, a robot simulator. There is no physical COCO. You start it on one of GitHub’s computers, within your account’s free hours, with nothing to install. The clip runs at twice the speed.</Clip>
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
        <a className="cl-link" href={`${BASE}?view=urdf`} data-testid="home-build">Open COCO’s file</a>
      </div>
      <TakeApart />
    </section>

    <section className="home-research" aria-labelledby="home-research-title">
      <h2 id="home-research-title">Does the browser model get the same answer as ROS 2?</h2>
      <p>When COCO plans a route, nearly always. When it drives, often not: in narrow corridors in {same('ctrl-corridor-30')} jobs, and among moving forklifts and people in only {same('ctrl-dynamic-30')}. So wherever you see COCO at work, a label at the top says which of the two it is.</p>
      <Agreement />
      <p className="home-research-note">Each square is one job, done once in the model and once by the real software in Gazebo. It is filled when the result was the same: both managed it, or both failed. In the driving rows the model steers with a method called DWA, and the real software with DWB. Both try out many short arcs and pick the best one.</p>
      <a className="cl-link" href={`${BASE}?view=workbench`} data-testid="home-research">See the other questions</a>
    </section>
  </main>;
}
