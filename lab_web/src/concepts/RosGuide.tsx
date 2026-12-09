// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { useState } from 'react';
import { conceptPath } from '../publicPages';

const BASE = import.meta.env.BASE_URL;
const STEPS = [
  { id: 'scan', name: 'Read the laser', topic: '/scan', type: 'sensor_msgs/msg/LaserScan',
    text: 'Each message gives the distance along several beams. Look for the sensor name in the message’s frame field.' },
  { id: 'odom', name: 'Track the robot’s motion', topic: '/odom', type: 'nav_msgs/msg/Odometry',
    text: 'Wheel motion gives an estimate of position and speed. It can drift as the wheels slip.' },
  { id: 'tf', name: 'Line up the frames', topic: '/tf', type: 'tf2_msgs/msg/TFMessage',
    text: 'TF tells the robot where one frame is relative to another. A laser hit only lands in the right place on the map if its frame can be connected to the map frame.' },
  { id: 'map', name: 'Read the map', topic: '/map', type: 'nav_msgs/msg/OccupancyGrid',
    text: 'The map marks squares where the robot can travel, where it sees obstacles and where it still has no information.' },
  { id: 'plan', name: 'Follow the route', topic: '/plan', type: 'nav_msgs/msg/Path',
    text: 'The Nav2 planner proposes a route on the map. A separate controller turns that route into steering commands and checks for obstacles.' },
] as const;

function readStep() {
  const step = new URLSearchParams(window.location.search).get('message');
  return STEPS.find(item => item.id === step)?.id ?? STEPS[0].id;
}

export function RosGuide({ live = false }: { live?: boolean }) {
  const initial = readStep();
  const [step, setStep] = useState(initial);
  const [share, setShare] = useState(false);
  const item = STEPS.find(value => value.id === step) ?? STEPS[0];
  const jump = (query: string) => `${BASE}?${query}&message=${step}`;
  const setup = new URL(conceptPath('ros2') + '?message=' + step, window.location.href).href;
  return <section className={live ? 'wb-section' : 'concepts-lead'} aria-label="ROS 2 message guide">
    {!live && <a href={`${BASE}?view=concepts`}>← All concepts</a>}
    {live ? <h2>Follow the ROS 2 messages</h2> : <h1>How do the parts of a ROS 2 robot talk to each other?</h1>}
    <label>Which part of the route do you want to follow? <select value={step} onChange={event => setStep(event.target.value as typeof step)}>
      {STEPS.map(value => <option key={value.id} value={value.id}>{value.name}</option>)}
    </select></label>
    <p data-testid="concept-caption">{item.text}</p>
    <details><summary>Advanced</summary><dl>
      <dt>Topic</dt><dd><code>{item.topic}</code></dd>
      <dt>Message type</dt><dd><code>{item.type}</code></dd>
    </dl></details>
    {live ? <p>Use the connection panel below. Open Topics and frames to see which messages the bridge is actually receiving.</p> : <>
      <p>Open the connection panel to follow messages from the ROS 2 process on your computer, robot or simulator.</p>
      <ul>
        <li><a href={jump('view=live&robot=external&guide=ros2')}>Follow messages from my ROS 2 setup</a></li>
        <li><a href={jump('view=live&guide=ros2')}>Open the COCO simulation connection</a></li>
        <li><a href={`${BASE}?view=learn&lesson=topics-and-frames&step=ros2`}>Read the <span className="concept-label">STACK</span> evidence</a></li>
        <li><a href={`${BASE}?view=play&game=free&world=depot`}>Drive the MODEL in the Depot</a></li>
        <li><a href={`${BASE}?view=workbench&tab=gap`}>Compare MODEL and STACK route results</a></li>
      </ul>
      <div className="concept-actions">
        <button type="button" onClick={() => { setStep(STEPS[0].id); setShare(false); }}>Reset</button>
        <button type="button" aria-expanded={share} onClick={() => setShare(open => !open)}>Share this setup</button>
      </div>
      {share && <label className="concept-share">Copy this link<input value={setup} readOnly onFocus={event => event.currentTarget.select()} /></label>}
    </>}
  </section>;
}
