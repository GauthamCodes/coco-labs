// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useRef, useState } from 'react';
import { PathStep } from '../shell/PathStep';
import { draw, gridImage, toCanvas } from '../live/mapdraw';
import type { MapFrame } from '../live/protocol';
import { compose, ExternalRead, fromPose, inverse, TOPIC_TYPES, topicNames } from '../ros/external_read';
import { compareModel, OdomLeg, type GroundPoint } from '../ros/external_comparison';
import type { Side } from '../live/model_vs_live';
import { FoxgloveClient, normaliseUrl } from '../ros/foxglove';

const base = import.meta.env.BASE_URL;
const point = ([x, y, yaw]: [number, number, number]) => ({ x, y, yaw });

export function ExternalRobot({ onConnected }: { onConnected?: (connected: boolean) => void } = {}) {
  const [url, setUrl] = useState('ws://localhost:8765');
  const [status, setStatus] = useState('Disconnected');
  const [connected, setConnected] = useState(false);
  useEffect(() => { onConnected?.(connected); }, [connected, onConnected]);
  const [driving, setDriving] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [cmdTopic, setCmdTopic] = useState('/cmd_vel');
  const [driveError, setDriveError] = useState('');
  const commandTimer = useRef<number>(0);
  const connectionTimer = useRef<number>(0);
  const track = useRef<OdomLeg | null>(null);
  const [comparison, setComparison] = useState<{ leg: OdomLeg; goal: GroundPoint; model: Side | null; error: string; finished: boolean; remaining: number | null } | null>(null);
  const [active, setActive] = useState(false);
  const [stamp, setStamp] = useState(0);
  const client = useRef<FoxgloveClient | null>(null);
  const rover = useRef(new ExternalRead());
  const mapCanvas = useRef<HTMLCanvasElement>(null);
  const image = useRef<{ message: ExternalRead['map']; map: MapFrame; canvas: HTMLCanvasElement } | null>(null);
  const animation = useRef(0);
  const redraw = () => {
    if (!animation.current) animation.current = requestAnimationFrame(() => {
      animation.current = 0;
      setStamp(s => s + 1);
    });
  };
  const stop = () => {
    window.clearInterval(commandTimer.current);
    if (commandTimer.current) client.current?.commandVelocity(0, 0);
    commandTimer.current = 0;
  };
  useEffect(() => {
    window.addEventListener('blur', stop);
    document.addEventListener('visibilitychange', stop);
    return () => {
      window.removeEventListener('blur', stop);
      document.removeEventListener('visibilitychange', stop);
      stop();
      window.clearTimeout(connectionTimer.current);
      client.current?.close();
      cancelAnimationFrame(animation.current);
    };
  }, []);

  const disconnect = () => {
    window.clearTimeout(connectionTimer.current);
    stop();
    setDriving(false);
    setConfirm(false);
    setDriveError('');
    track.current = null;
    setComparison(null);
    client.current?.close();
    client.current = null;
    rover.current = new ExternalRead();
    image.current = null;
    setConnected(false);
    setActive(false);
    setStatus('Disconnected');
    redraw();
  };

  const connect = () => {
    disconnect();
    try {
      const target = normaliseUrl(url);
      const parsed = new URL(target);
      if (!['localhost', '127.0.0.1'].includes(parsed.hostname) || parsed.protocol !== 'ws:' || parsed.username || parsed.password)
        throw new Error('Use a bridge on localhost. For a robot on another computer, forward its bridge port to localhost.');
      const read = rover.current;
      const socket = new FoxgloveClient(target, {
        onOpen: (info) => {
          window.clearTimeout(connectionTimer.current);
          setConnected(true);
          setStatus(`Connected to ${info.name || 'Foxglove Bridge'} · read-only`);
        },
        onChannels: channels => { read.advertise(channels); redraw(); },
        onMessage: (topic, type, bytes) => {
          read.accept(topic, type, bytes);
          if (topic === '/odom' && read.state.odom) track.current?.sample(read.state.odom);
          redraw();
        },
        onFailure: f => {
          window.clearTimeout(connectionTimer.current);
          stop();
          if (track.current) setComparison(c => c && { ...c, finished: true, remaining: null });
          track.current = null;
          setDriving(false);
          setConfirm(false);
          setConnected(false);
          setActive(false);
          setStatus(`Connection failed. ${f.detail} Check the bridge port and allow local network access if your browser asks.`);
        },
        onStatus: (level, message) => { if (level >= 2) setDriveError(message); },
      }, undefined, true);
      client.current = socket;
      socket.subscribe(topicNames);
      socket.connect();
      setActive(true);
      setStatus('Waiting for Foxglove Bridge…');
      connectionTimer.current = window.setTimeout(() => {
        disconnect();
        setStatus('No Foxglove welcome message arrived. Check the bridge address and browser permissions.');
      }, 10000);
    } catch (e) { setStatus(e instanceof Error ? e.message : String(e)); }
  };

  const read = rover.current;
  const grid = read.map;
  const mapFrame = grid?.header.frame_id ?? '';
  const robot = read.robotPose(mapFrame);
  const scanFrame = read.state.scan?.header.frame_id ?? '';
  const planFrame = read.state.plan?.header.frame_id ?? '';
  const laser = read.relative(mapFrame, scanFrame);
  const planInMap = read.relative(mapFrame, planFrame);

  useEffect(() => {
    const canvas = mapCanvas.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !grid || !connected) return;
    if (image.current?.message !== grid) {
      const bytes = grid.data;
      let raw = '';
      for (let i = 0; i < bytes.length; i += 8192)
        raw += String.fromCharCode(...new Uint8Array(bytes.buffer, bytes.byteOffset + i, Math.min(8192, bytes.length - i)));
      const map: MapFrame = { type: 'map', width: grid.info.width, height: grid.info.height, resolution: grid.info.resolution,
        origin: { x: 0, y: 0 }, data: btoa(raw) };
      const background = document.createElement('canvas');
      background.width = map.width;
      background.height = map.height;
      background.getContext('2d')?.putImageData(gridImage(map, false), 0, 0);
      image.current = { message: grid, map, canvas: background };
    }
    const bg = image.current;
    const frameToGrid = inverse(fromPose(grid.info.origin));
    const localRobot = robot && point(compose(frameToGrid, robot));
    const path = read.state.plan?.poses.flatMap(p => {
      const relative = p.header.frame_id && p.header.frame_id !== planFrame ? read.relative(mapFrame, p.header.frame_id) : planInMap;
      if (!relative) return [];
      const [x, y] = compose(frameToGrid, compose(relative, fromPose(p.pose)));
      return [[x, y] as [number, number]];
    }) ?? [];
    const view = draw(ctx, { map: bg.map, grid: bg.canvas, world: null, path, local: comparison?.model?.path ?? [], pose: localRobot,
      belief: null, truth: null, showTruth: false, goal: null, colours: {} }, canvas.width, canvas.height, '#111');
    const scan = read.state.scan;
    if (!scan || !laser || !view) return;
    const [x, y, yaw] = compose(frameToGrid, laser);
    ctx.fillStyle = '#c048aa';
    scan.ranges.forEach((range, i) => {
      if (!Number.isFinite(range) || range < scan.range_min || range > scan.range_max) return;
      const angle = yaw + scan.angle_min + i * scan.angle_increment;
      const [px, py] = toCanvas(view, x + range * Math.cos(angle), y + range * Math.sin(angle));
      ctx.fillRect(px - 1, py - 1, 2, 2);
    });
  }, [connected, grid, laser, mapFrame, planFrame, planInMap, read, robot, stamp, comparison]);

  const last = read.state.plan?.poses.at(-1);
  const planToMap = last && read.relative(mapFrame, last.header.frame_id || planFrame);
  const startComparison = () => {
    if (!grid || !robot || !last || !planToMap || !read.state.odom) return;
    const gridFromMap = inverse(fromPose(grid.info.origin));
    const start = compose(gridFromMap, robot);
    const [x, y] = compose(gridFromMap, compose(planToMap, fromPose(last.pose)));
    const goal: GroundPoint = [x, y];
    const leg = new OdomLeg();
    leg.sample(read.state.odom);
    track.current = leg;
    setComparison({ leg, goal, model: null, error: '', finished: false, remaining: null });
    void compareModel(grid, start, goal)
      .then(model => setComparison(c => c?.leg === leg ? { ...c, model, error: model ? '' : 'The model returned no run.' } : c))
      .catch((error: Error) => setComparison(c => c?.leg === leg ? { ...c, error: error.message } : c));
  };
  const finishComparison = () => {
    track.current = null;
    const end = grid && robot && compose(inverse(fromPose(grid.info.origin)), robot);
    setComparison(c => c && {
      ...c, finished: true, remaining: end ? Math.hypot(end[0] - c.goal[0], end[1] - c.goal[1]) : null,
    });
  };
  const liveValues = comparison?.leg.values();
  const frames = read.frames();
  return <main className="wb-section">
    <PathStep intent="develop" step="Connect your robot" />
    <p><a href={`${base}?view=live`}>COCO simulation</a></p>
    <h2>Connect your ROS 2 robot</h2>
    <p>Open a Foxglove Bridge on your ROS 2 network. COCO Lab shows the map, the robot’s position estimate, the laser scan and its planned route.</p>
    {/* V5.5 audit D4: the page named the bridge but gave no command (the same steps as docs/v4/ROS2.md) */}
    <ol className="ext-steps" data-testid="ext-bridge-steps">
      <li>On the computer that runs your ROS 2 nodes, with the <code>foxglove_bridge</code> package installed, start the bridge:
        <pre><code>ros2 run foxglove_bridge foxglove_bridge --ros-args -p address:=127.0.0.1 -p port:=8765</code></pre></li>
      <li>If the robot is another computer you can reach with SSH, keep the bridge on loopback and forward its port from this computer:
        <pre><code>ssh -N -L 8765:127.0.0.1:8765 robot-host</code></pre></li>
      <li>Connect to <code>ws://localhost:8765</code>, and allow local network access if the browser asks. The connection starts read-only.</li>
    </ol>
    <form onSubmit={e => { e.preventDefault(); connect(); }}>
      <label>Foxglove Bridge address <input type="text" value={url} onChange={e => setUrl(e.target.value)} /></label>{' '}
      <button type="submit" className="ext-connect" disabled={active}>Connect</button>{' '}
      {active && <button type="button" onClick={disconnect}>Disconnect</button>}
    </form>
    <p role="status">{driving ? status.replace('read-only', 'driving enabled') : status}</p>
    {connected && <>
      <h3>Topics and frames</h3>
      <ul>{topicNames.map(topic => <li key={topic}><code>{topic}</code> — {read.topicStatus(topic)}
        {read.topicStatus(topic) === 'Message type or encoding differs' && <> · expected <code>{TOPIC_TYPES[topic]}</code></>}</li>)}</ul>
      <p>Frames received over TF · {frames.length ? frames.join(', ') : 'Waiting for transform messages'}</p>
      {mapFrame && <p>Map frame · <code>{mapFrame}</code>. {robot ? 'Odometry reaches the map.' : 'Waiting for odometry and a transform to the map.'}</p>}
      {scanFrame && !laser && <p>Missing transform from <code>{scanFrame}</code> to the map. Publish the laser frame through TF.</p>}
      {planFrame && !planInMap && <p>Missing transform from <code>{planFrame}</code> to the map. Check the route’s frame.</p>}
      <section aria-label="Model versus live">
        <h3>Model vs LIVE</h3>
        <p>Start recording just before the robot follows its planned route, then finish when it stops. The browser runs the same start and goal on a copy of the current map.</p>
        <p>MODEL uses COCO’s robot size and steering limits. LIVE measures wheel odometry, which can drift. Vehicles, map updates and surface grip can change the live drive.</p>
        {!robot || !planToMap ? <p>Waiting for a robot pose and a route in the map frame.</p> : null}
        <button onClick={startComparison} disabled={!robot || !planToMap || !!track.current}>Start comparison</button>{' '}
        {track.current && <button onClick={finishComparison}>Finish recording</button>}
        {comparison && <div>
          {liveValues ? <p>LIVE · {liveValues.metres.toFixed(2)} m in {liveValues.seconds.toFixed(1)} s
            {!comparison.finished ? ' · recording' : comparison.remaining === null ? ' · final position unavailable' : <> · ended {comparison.remaining.toFixed(2)} m from the original goal</>}</p> : <p>LIVE · the odometry frame or clock changed during recording.</p>}
          {comparison.model ? <p>MODEL · {comparison.model.length_m?.toFixed(2) ?? '—'} m in {comparison.model.time_s?.toFixed(1) ?? '—'} simulated seconds · {comparison.model.status}</p>
            : <p>{comparison.error || 'MODEL · running…'}</p>}
        </div>}
      </section>
      <details>
        <summary>Drive this robot</summary>
        <p><strong>The robot can move.</strong> Clear the area, keep the hardware stop in reach and check that the base stops when velocity messages stop.</p>
        <label>Velocity topic (Twist) <input disabled={driving} value={cmdTopic} onChange={e => setCmdTopic(e.target.value)} /></label>
        <label><input type="checkbox" checked={confirm} disabled={driving} onChange={e => setConfirm(e.target.checked)} />
          I can see the robot and have checked its stop behaviour.</label>
        {driving ? <button onClick={() => { stop(); client.current?.disableVelocity(); setDriving(false); setConfirm(false); }}>Disable driving</button>
          : <button disabled={!confirm} onClick={() => {
            try { client.current?.enableVelocity(cmdTopic); setDriving(true); setDriveError(''); }
            catch (e) { setDriveError(String(e)); }
          }}>Enable driving</button>}
        {driveError && <p role="alert">{driveError}</p>}
        {driving && <div aria-label="Hold to drive">{([
          ['Forward', 0.15, 0], ['Back', -0.15, 0], ['Left', 0, 0.35], ['Right', 0, -0.35],
        ] as const).map(([name, x, yaw]) => <button key={name} style={{ touchAction: 'none', minHeight: 44 }}
          onPointerDown={e => {
            e.currentTarget.setPointerCapture(e.pointerId);
            stop();
            client.current?.commandVelocity(x, yaw);
            commandTimer.current = window.setInterval(() => client.current?.commandVelocity(x, yaw), 100);
          }} onPointerUp={stop} onLostPointerCapture={stop}>
          {name}
        </button>)} <button onClick={() => { stop(); client.current?.commandVelocity(0, 0); }}>Stop</button></div>}
      </details>
      {grid && <figure>
        <canvas ref={mapCanvas} width={780} height={460} style={{ display: 'block', width: '100%', maxWidth: 780 }}
          aria-label="LIVE occupancy map, robot position estimate, laser scan and route" />
        <figcaption>LIVE · orange robot, purple laser returns, blue route{comparison?.model ? ' · orange MODEL route' : ''}</figcaption>
      </figure>}
    </>}
  </main>;
}
