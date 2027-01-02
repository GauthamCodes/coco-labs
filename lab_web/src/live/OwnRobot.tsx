// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * A visitor's own ROS 2 robot or simulator (?view=live&robot=external), through Foxglove Bridge on this computer. It
 * begins read-only: map, position, laser and plan. A drive can be compared with the same one in the browser model, and
 * the robot can be driven once the visitor has said that they can see it. V9 gave it the site's design; what it sends,
 * and when, is as before.
 */
import { useEffect, useRef, useState } from 'react';
import { css, sized } from '../design/brush';
import { setLive } from '../design/evidence';
import { Swatch } from '../design/Swatch';
import { REPO_BLOB_URL } from '../../site.config';
import { compose, ExternalRead, fromPose, inverse, TOPIC_TYPES, topicNames, type Planar } from '../ros/external_read';
import { compareModel, OdomLeg } from '../ros/external_comparison';
import { FoxgloveClient, normaliseUrl } from '../ros/foxglove';
import { SAFARI } from './labels';
import { draw, gridImage, toCanvas } from './mapdraw';
import type { Side } from './model_vs_live';
import type { MapFrame } from './protocol';
import '../workbench/tools.css';
import '../design/replay.css';
import './live.css';
import { Runs } from '../design/EvidenceLabel';

const BASE = import.meta.env.BASE_URL;
const point = ([x, y, yaw]: [number, number, number]) => ({ x, y, yaw });
const TOPIC: Record<string, string> = { '/scan': 'its laser', '/odom': 'how far its wheels say it went', '/tf': 'where its parts are', '/tf_static': 'the parts that never move', '/map': 'its map', '/plan': 'the path it plans' };
/** external_read.ts's states, for a reader. */
const ARRIVES: Record<string, string> = { Receiving: 'arrives', 'Topic not advertised': 'your robot does not offer it', 'Message type or encoding differs': 'is of another type', 'Message could not be decoded': 'arrives, but cannot be read', 'Waiting for a message': 'nothing has come yet' };
const HOLD = [['Forward', 0.15, 0], ['Back', -0.15, 0], ['Left', 0, 0.35], ['Right', 0, -0.35]] as const;

export function OwnRobot() {
  const [url, setUrl] = useState('ws://localhost:8765');
  const [status, setStatus] = useState('This page contacts nothing until you press Connect.');
  const [connected, setConnected] = useState(false);
  const [name, setName] = useState('');
  useEffect(() => { setLive(connected ? 'EXTERNAL' : null); return () => setLive(null); }, [connected]);
  const [driving, setDriving] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [cmdTopic, setCmdTopic] = useState('/cmd_vel');
  const [driveError, setDriveError] = useState('');
  const commandTimer = useRef<number>(0);
  const connectionTimer = useRef<number>(0);
  const track = useRef<{ leg: OdomLeg; from: Planar; toward: ExternalRead['state']['plan'] } | null>(null);   // the drive that is recorded, and the newest plan since it began
  const [comparison, setComparison] = useState<{ leg: OdomLeg; model: Side | null; error: string; finished: boolean; remaining: number | null } | null>(null);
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
    setStatus('Not connected.');
    redraw();
  };

  const connect = () => {
    disconnect();
    try {
      const target = normaliseUrl(url);
      const parsed = new URL(target);
      if (!['localhost', '127.0.0.1'].includes(parsed.hostname) || parsed.protocol !== 'ws:' || parsed.username || parsed.password)
        throw new Error('The bridge has to be on this computer (localhost). For a robot on another one, bring its port here with SSH, as in step 2.');
      const read = rover.current;
      const socket = new FoxgloveClient(target, {
        onOpen: (info) => {
          window.clearTimeout(connectionTimer.current);
          setConnected(true);
          setName(info.name || 'Foxglove Bridge');
          setStatus('Connected. This page only listens.');
        },
        onChannels: channels => { read.advertise(channels); redraw(); },
        onMessage: (topic, type, bytes) => {
          read.accept(topic, type, bytes);
          if (topic === '/odom' && read.state.odom) track.current?.leg.sample(read.state.odom);
          if (topic === '/plan' && track.current && read.state.plan?.poses.length) track.current.toward = read.state.plan;
          redraw();
        },
        onFailure: f => {
          window.clearTimeout(connectionTimer.current);
          stop();
          if (track.current) setComparison(null);
          track.current = null;
          setDriving(false);
          setConfirm(false);
          setConnected(false);
          setActive(false);
          setStatus(`It did not connect. ${f.detail} Is the bridge running, on this port? And has your browser been allowed to reach this computer? ${SAFARI}`);
        },
        onStatus: (level, message) => { if (level >= 2) setDriveError(message); },
      }, undefined, true);
      client.current = socket;
      socket.subscribe(topicNames);
      socket.connect();
      setActive(true);
      setStatus('Waiting for the bridge …');
      connectionTimer.current = window.setTimeout(() => {
        disconnect();
        setStatus(`The bridge did not answer within ten seconds. Is it running, on this port? And has your browser been allowed to reach this computer? ${SAFARI}`);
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
    const canvas = mapCanvas.current, size = canvas && sized(canvas), ctx = canvas?.getContext('2d');
    if (!canvas || !size || !ctx || !grid || !connected) return;
    if (image.current?.message !== grid) {
      const bytes = grid.data;
      let raw = '';
      for (let i = 0; i < bytes.length; i += 8192)
        raw += String.fromCharCode(...new Uint8Array(bytes.buffer, bytes.byteOffset + i, Math.min(8192, bytes.length - i)));
      const map: MapFrame = { type: 'map', width: grid.info.width, height: grid.info.height, resolution: grid.info.resolution, origin: { x: 0, y: 0 }, data: btoa(raw) };
      image.current = { message: grid, map, canvas: gridImage(map) };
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
    const view = draw(ctx, { map: bg.map, grid: bg.canvas, world: null, path, local: comparison?.model?.path ?? [], pose: localRobot, solid: true, belief: null, truth: null, showTruth: false, goal: null }, size.w, size.h, size.px);
    const scan = read.state.scan;
    if (!scan || !laser || !view) return;
    const [x, y, yaw] = compose(frameToGrid, laser), r = 1.6 * size.px;
    ctx.fillStyle = css([127, 168, 245]);
    scan.ranges.forEach((range, i) => {
      if (!Number.isFinite(range) || range < scan.range_min || range > scan.range_max) return;
      const angle = yaw + scan.angle_min + i * scan.angle_increment;
      const [px, py] = toCanvas(view, x + range * Math.cos(angle), y + range * Math.sin(angle));
      ctx.beginPath(); ctx.arc(px, py, r, 0, 7); ctx.fill();
    });
  }, [connected, grid, laser, mapFrame, planFrame, planInMap, read, robot, stamp, comparison]);

  const startComparison = () => {
    if (!robot || !read.state.odom) return;
    const leg = new OdomLeg();
    leg.sample(read.state.odom);
    track.current = { leg, from: robot, toward: null };
    setComparison({ leg, model: null, error: '', finished: false, remaining: null });
  };
  const finishComparison = () => {
    const drive = track.current;
    track.current = null;
    if (!drive || !grid || !robot) { setComparison(null); return; }
    const gridFromMap = inverse(fromPose(grid.info.origin)), { leg, from, toward } = drive, last = toward?.poses.at(-1);
    // its goal is the end of the newest plan since Start; without one, for a robot driven by hand, the place where it stands
    const planToMap = last && read.relative(mapFrame, last.header.frame_id || toward!.header.frame_id);
    const planned = last && planToMap ? compose(planToMap, fromPose(last.pose)) : null, [x, y] = compose(gridFromMap, planned ?? robot);
    const moved = (leg.values()?.metres ?? 1) > 0.05;
    setComparison({ leg, model: null, error: moved ? '' : 'Your robot has not moved, so there is nothing to compare.', finished: true, remaining: planned && Math.hypot(robot[0] - planned[0], robot[1] - planned[1]) });
    if (moved) void compareModel(grid, compose(gridFromMap, from), [x, y])
      .then(model => setComparison(c => c?.leg === leg ? { ...c, model, error: model ? '' : 'The model has no drive for this.' } : c))
      .catch((error: Error) => setComparison(c => c?.leg === leg ? { ...c, error: error.message } : c));
  };
  const values = comparison?.leg.values(), frames = read.frames(), ready = !!robot;
  return <main className="rs lv" data-tool="own" data-bench="" data-testid="own-robot" data-connected={connected || undefined}>
    <div className="rs-top">
      <Runs evidence={connected ? 'EXTERNAL' : null} />
      <p className="rs-up"><a href={`${BASE}?view=ros2`}>Run real ROS&nbsp;2</a></p>
      <h1>Connect your own robot</h1>
      <p>Does your robot, or your simulator, use ROS&nbsp;2? Then you can see here what it sends: its map, where it is, what its laser sees and the path it plans.</p>
    </div>
    {!connected && <ol className="lv-steps" data-testid="ext-bridge-steps">
      <li><h2>Start the bridge</h2><div>
        <p>On the computer where your ROS&nbsp;2 programs run, with the package <code>foxglove_bridge</code> installed:</p>
        <pre className="tl-code" tabIndex={0}>ros2 run foxglove_bridge foxglove_bridge --ros-args -p address:=127.0.0.1 -p port:=8765</pre>
      </div></li>
      <li><h2>Bring it here</h2><div>
        <p>Is that another computer? Then run this on yours. It needs SSH, and keeps the bridge off the network. Replace <code>robot-host</code> with your robot’s name.</p>
        <pre className="tl-code" tabIndex={0}>ssh -N -L 8765:127.0.0.1:8765 robot-host</pre>
      </div></li>
      <li><h2>Connect</h2><div>
        <form onSubmit={e => { e.preventDefault(); connect(); }}>
          <label className="cl-field">The bridge’s address<input type="text" value={url} onChange={e => setUrl(e.target.value)} data-testid="ext-url" spellCheck={false} autoComplete="off" autoCapitalize="off" /></label>
          {active ? <button type="button" className="cl-btn cl-btn--line" onClick={disconnect}>Give up</button> : <button type="submit" className="cl-btn" data-testid="ext-connect">Connect</button>}
        </form>
        <p className="lv-says" role="status" data-testid="ext-status">{status}</p>
        <p className="tl-quiet">Your browser may ask whether this site may reach your computer: allow it. {SAFARI} At first the page only listens. <a href={`${REPO_BLOB_URL}docs/v4/ROS2.md`} target="_blank" rel="noreferrer">More about the bridge</a></p>
      </div></li>
    </ol>}
    {connected && <>
      <section className="tl-band cl-live lv-band" aria-label="What your robot sends">
        <div className="lv-map">
          <canvas ref={mapCanvas} data-testid="ext-map" data-empty={!grid || undefined} role="img" aria-label="Your robot’s map from above, with the robot, what its laser sees, and the path it plans" />
          {!grid && <p className="lv-quiet">Your robot has not sent a map yet.</p>}
          <ul className="race-key lv-key"><li><Swatch shape="square" colour="var(--live-ink)" />Your robot</li><li><Swatch shape="dots" colour="var(--known)" />What its laser sees</li><li><Swatch shape="line" colour="var(--orange)" />The path it plans</li>{comparison?.model && <li><Swatch shape="line" colour="var(--live-ink)" />The browser model’s way</li>}</ul>
        </div>
        <div className="lv-side">
          <h2>{name}</h2>
          <p role="status" data-testid="ext-status" data-driving={driving || undefined}>{driving ? 'Connected. You can drive it.' : status}</p>
          <dl className="lv-facts" data-testid="ext-topics">{topicNames.map(topic => { const s = read.topicStatus(topic); return <div key={topic} data-topic={topic} data-state={s}><dt><code>{topic}</code> <span>{TOPIC[topic]}</span></dt><dd>{ARRIVES[s] ?? s}{s === 'Message type or encoding differs' && <>; it should be <code>{TOPIC_TYPES[topic]}</code></>}</dd></div>; })}</dl>
          {mapFrame && !robot && <p>Where the robot is on the map, it does not say: it takes <code>/odom</code>, and a transform from there to <code>{mapFrame}</code>.</p>}
          {scanFrame && !laser && <p>Nothing says where <code>{scanFrame}</code> is on the map, so its laser cannot be drawn. Publish that frame with TF.</p>}
          {planFrame && !planInMap && <p>Nothing says where <code>{planFrame}</code> is on the map, so its path cannot be drawn.</p>}
          <details className="tl-more"><summary>Its frames</summary><p data-testid="ext-frames"><code>{frames.length ? frames.join(', ') : 'none yet'}</code></p></details>
          <p><button type="button" className="tl-plain" onClick={disconnect}>Disconnect</button></p>
        </div>
      </section>
      <section className="rs-group" aria-labelledby="ext-model"><h2 id="ext-model">The same drive in the browser</h2><div>
        <p className="tl-says">Press Start, then send your robot somewhere. Press Finish when it has arrived. The browser model then drives from the same start to the same goal, on a copy of your map.</p>
        <p className="tl-quiet">The model has COCO’s size and COCO’s speeds. Your robot’s numbers come from its wheels, which can slip.</p>
        <p className="rs-buttons">{track.current ? <button type="button" className="cl-btn" data-testid="ext-finish" onClick={finishComparison}>Finish</button> : <button type="button" className="cl-btn cl-btn--line" data-testid="ext-start" onClick={startComparison} disabled={!ready}>Start</button>}{!ready && <span>It needs a map, and a place on it.</span>}</p>
        {comparison && <dl className="tl-facts" data-testid="ext-compared">
          <div><dt>Your robot</dt><dd data-testid="ext-live">{values ? `${values.metres.toFixed(2)} m in ${values.seconds.toFixed(1)} s${!comparison.finished ? ' so far' : comparison.remaining === null ? '' : `. It ended ${comparison.remaining.toFixed(2)} m from the goal`}.` : 'Its clock or its frames changed while it drove, so there is no number.'}</dd></div>
          <div><dt>The model</dt><dd data-testid="ext-modelled" data-status={comparison.model?.status}>{comparison.model ? `${comparison.model.length_m?.toFixed(2) ?? '–'} m in ${comparison.model.time_s?.toFixed(1) ?? '–'} s of its own time${comparison.model.status === 'succeeded' ? ', and it arrived' : `. It ended with “${comparison.model.status}”`}.` : comparison.error || (comparison.finished ? 'It is driving …' : 'It drives when your robot has arrived.')}</dd></div>
        </dl>}
      </div></section>
      <section className="rs-group" aria-labelledby="ext-drive"><h2 id="ext-drive">Drive it from here</h2><div>
        <p className="tl-says"><b>Your robot will move.</b> Clear the space around it, keep its own stop button in reach, and check first that it stands still when no more speeds arrive.</p>
        <div className="tl-fields lv-allow"><label className="cl-field">The topic it takes its speeds from<input disabled={driving} value={cmdTopic} onChange={e => setCmdTopic(e.target.value)} data-testid="ext-topic" spellCheck={false} /></label></div>
        <label className="tl-check"><input type="checkbox" checked={confirm} disabled={driving} data-testid="ext-confirm" onChange={e => setConfirm(e.target.checked)} />I can see the robot, and I have checked that it stops.</label>
        <p className="rs-buttons">{driving ? <button type="button" className="cl-btn cl-btn--line" data-testid="ext-disable" onClick={() => { stop(); client.current?.disableVelocity(); setDriving(false); setConfirm(false); }}>Only listen again</button>
          : <button type="button" className="cl-btn cl-btn--line" data-testid="ext-enable" disabled={!confirm} onClick={() => {
            try { client.current?.enableVelocity(cmdTopic); setDriving(true); setDriveError(''); }
            catch (e) { setDriveError((e as Error).message); }
          }}>Let me drive it</button>}</p>
        {driveError && <p className="tl-wrong" role="alert">{driveError}</p>}
        {driving && <><div className="lv-hold" aria-label="Hold to drive">{HOLD.map(([label, x, yaw]) => <button key={label} type="button" data-testid={`ext-${label.toLowerCase()}`}
          onPointerDown={e => {
            e.currentTarget.setPointerCapture(e.pointerId);
            stop();
            client.current?.commandVelocity(x, yaw);
            commandTimer.current = window.setInterval(() => client.current?.commandVelocity(x, yaw), 100);
          }} onPointerUp={stop} onLostPointerCapture={stop}>{label}</button>)}
          <button type="button" className="cl-stop" data-testid="ext-stop" onClick={() => { stop(); client.current?.commandVelocity(0, 0); }}>STOP</button></div>
          <p className="tl-quiet">It drives while you hold a button: at most 0.15 metres a second.</p></>}
      </div></section>
    </>}
  </main>;
}
