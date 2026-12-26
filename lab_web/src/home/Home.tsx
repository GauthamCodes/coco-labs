// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * Home (V10): four scenes, to the edges of the screen. COCO in the warehouse, live; two searches running over its floor; COCO's file; and a recorded drive of its real
 * software. Each leads to one place: driving, Learn, Build, real ROS 2.
 */
import { Scale } from '../design/Scale';
import { SearchHall, WAY_M } from '../design/SearchHall';
import { Picture } from '../drive/Picture';
import { FirstScene } from './FirstScene';
import './home.css';

const BASE = import.meta.env.BASE_URL;

export function Home() {
  return <main className="home" data-testid="title" data-ready="true">
    <FirstScene />

    <section className="home-search" aria-labelledby="home-search-title">
      <header><h2 id="home-search-title">Watch it search for a way</h2>
        <p>Two methods, one warehouse, the same start and goal. Each square is 10 cm of the floor, and its colour is how far it is from the start. The fewer squares a method checks, the sooner COCO sets off.</p></header>
      <SearchHall />
      <div className="home-search-end">
        <a className="cl-more" href={`${BASE}?view=learn`} data-testid="home-learn">Learn how a robot finds its way</a>
        <Scale title="How far a square is from the start" says={`The colours of the squares: blue is near the start, green about ${WAY_M / 2} metres away, red ${WAY_M} metres.`} ticks={[0, 10, 20, WAY_M].map((m) => ({ name: `${m} m`, at: m / WAY_M }))} />
      </div>
    </section>

    <section className="home-full home-file" aria-labelledby="home-file-title">
      <Picture of="file" later alt="COCO on a blue grid. Red, green and blue lines show the axes of its body, its wheels and its arm, as its file gives them." />
      <div className="home-say">
        <h2 id="home-file-title">Change a number, change the robot</h2>
        <p>COCO’s file says how large each part is and where it sits. Red, green and blue are each part’s own x, y and z axes.</p>
        <pre>{'<link name="wheel1">\n  …\n  <cylinder length="0.04"\n            radius="'}<em>0.0585</em>{'"/>\n</link>'}</pre>
        <a className="cl-more" href={`${BASE}?view=urdf`} data-testid="home-build">Open COCO’s file</a>
      </div>
    </section>

    <section className="home-full home-ros" aria-labelledby="home-ros-title">
      <Picture of="recorded" later alt="COCO in the warehouse, driving past pallets towards its goal. Its laser measures the pallets and the floor beside it, an orange path leads ahead, and a forklift stands behind." />
      <div className="home-say">
        <h2 id="home-ros-title">Then run its real software</h2>
        <p>ROS 2 is what many real robots run on. COCO’s own ROS 2 software drives it in the Gazebo simulator, on a computer that GitHub lends you, free for 60 hours a month.</p>
        <a className="cl-go" href={`${BASE}?view=ros2`} data-testid="home-run-ros2">Start real ROS 2</a>
        <p className="home-recorded">Recorded ROS 2: COCO’s place, laser and path in this picture come from a drive of that software in Gazebo, on 27 October 2026.</p>
      </div>
    </section>
  </main>;
}
