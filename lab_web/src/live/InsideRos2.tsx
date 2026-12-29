// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * Inside COCO's ROS 2 (?view=live): the full stack, running in Gazebo, through coco.v1. First how to start it and connect
 * (&setup=docker), or straight there with &live=<socket>; then its map, its plan, its camera and who turns the wheels.
 * The 3D way to drive the same stack is Drive. V9 gave it the site's design; what it sends and when is as before.
 *
 * It shows what the server sends and sends intents; it decides nothing about the robot (rule 8). Safety stays where it is
 * enforced: the server latches STOP, and the arbiter lets a person's stick go first. No physical robot exists.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { does } from '../arena/lens/mission';
import { setLive } from '../design/evidence';
import { sized } from '../design/brush';
import { Swatch } from '../design/Swatch';
import { alongTabs, tab } from '../design/tabs';
import { useMedia } from '../design/useMedia';
import { LiveClient, type ConnState } from './client';
import { DOCKER_COMMAND } from './container';
import { isZero, keysVelocity, KEYS, stickVelocity, type Velocity } from './drive';
import { loadFrameDecoder, type DecodedFrame } from './frame';
import { openWhenReachable, RETRY_FIRST_MS, type ProbeReport } from './gate';
import { autonomousLabel, controlHolder, endsIn, fallbackWarning, idleLine, isLocal, localisationNote, overriding, refusalWords, role, searchLine, sourceWords, SAFARI } from './labels';
import { draw, gridImage, toCanvas, toMap, type View } from './mapdraw';
import type { Intent, MapFrame, Telemetry, Welcome } from './protocol';
import '../workbench/tools.css';
import '../design/replay.css';
import './live.css';
import { Runs } from '../design/EvidenceLabel';

const BASE = import.meta.env.BASE_URL;
// V3 (audit A-P0-4): the coco-ros2 image's gateway (docker run -p 8765:8765 -p 8766:8766 ...); a native
// `ros2 launch coco_web platform.launch.py` serves ws://localhost:8080/ws instead (the page says so)
export const DEFAULT_URL = 'ws://localhost:8766/ws';
type Panel = 'teleop' | 'nav2' | 'auto';
const PANELS: readonly (readonly [Panel, string])[] = [['teleop', 'Drive it'], ['nav2', 'Send it'], ['auto', 'Let it fetch']];

declare global {
  // Read-only hooks for the measurement harness (scripts/live_check): the
  // client's wall-clock send log, the latest telemetry, and map -> screen.
  interface Window {
    __cocoLive?: LiveClient;
    __cocoLiveTele?: Telemetry | null;
    __cocoLiveToScreen?: (x: number, y: number) => [number, number] | null;
  }
}

/**
 * The socket target, and whether someone ASKED for it. A `?live=` link is a
 * request; the prefilled localhost default is not, so nothing is contacted
 * until Connect is pressed. See gate.ts for why.
 */
function initialTarget(): { url: string; explicit: boolean } {
  const q = new URLSearchParams(window.location.search).get('live');
  return q && /^wss?:\/\//.test(q) ? { url: q, explicit: true } : { url: DEFAULT_URL, explicit: false };
}

/** Whether the browser lets this site reach the visitor's own computer: a permission apart from other private addresses. */
function useLoopbackPermission() {
  const [permission, setPermission] = useState<PermissionState | null>(null);
  useEffect(() => {
    let mounted = true, status: PermissionStatus | undefined;
    const update = () => { if (mounted && status) setPermission(status.state); };
    void navigator.permissions?.query({ name: 'loopback-network' as PermissionName }).then((result) => { if (!mounted) return; status = result; status.addEventListener('change', update); update(); }).catch(() => {});
    return () => { mounted = false; status?.removeEventListener('change', update); };
  }, []);
  return permission;
}

/** How far the connection is, for the checks (`state`) and for the reader. */
export function connection(url: string, explicit: boolean, reach: ProbeReport | null, conn: ConnState, permission: PermissionState | null): { state: string; says: string } {
  const host = (() => { try { return new URL(url).host; } catch { return url; } })();
  if (!explicit) return { state: 'not connected', says: 'This page contacts nothing until you press Connect.' };
  if (conn === 'open') return { state: 'connected', says: 'Connected.' };
  if (conn === 'silent') return { state: 'silent', says: 'COCO has gone quiet. This page waits for it.' };
  if (reach?.reachable) return conn === 'connecting' ? { state: 'connecting', says: 'It answers. Connecting …' } : { state: 'closed', says: 'It answers, but the connection was closed. Press Connect again.' };
  if (!reach) return { state: 'checking', says: `Asking ${host} …` };
  if (permission === 'denied' && isLocal(url)) return { state: 'offline', says: 'Your browser does not let this site reach your computer. Allow it in the browser’s settings for this site, then press Connect again.' };
  return { state: 'offline', says: `Nobody answers at ${host}. Does the terminal say READY?${reach.nextInMs ? ` This page asks again in ${Math.max(1, Math.round(reach.nextInMs / 1000))} seconds.` : ''}` };
}

export function InsideRos2() {
  const [target] = useState(initialTarget);
  const [url, setUrl] = useState(target.url);
  const [explicit, setExplicit] = useState(target.explicit);
  const [attempt, setAttempt] = useState(0);
  const [reach, setReach] = useState<ProbeReport | null>(null);
  const [draftUrl, setDraftUrl] = useState(url);
  const [conn, setConn] = useState<ConnState>('closed');
  const [welcome, setWelcome] = useState<Welcome | null>(null);
  const [tele, setTele] = useState<Telemetry | null>(null);
  const [map, setMap] = useState<MapFrame | null>(null);
  const [panel, setPanel] = useState<Panel>('teleop');
  const [showTruth, setShowTruth] = useState(false);
  const [colour, setColour] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [timeline, setTimeline] = useState<{ state: string; at: number }[]>([]);
  const [frameErr, setFrameErr] = useState<string | null>(null);
  const [rate, setRate] = useState(0);
  const permission = useLoopbackPermission(), touch = useMedia('(pointer: coarse)');
  const client = useRef<LiveClient | null>(null);
  const camera = useRef<HTMLCanvasElement | null>(null);
  const uiMode = useRef<'teleop' | 'auto' | 'stop' | null>(null);
  const afterDrop = useRef(false);   // the next check follows a dropped connection: it waits a moment first

  // QA 2026-12-11: the page says LIVE only while a stack is connected
  useEffect(() => { setLive(conn === 'open' ? (isLocal(url) ? 'LIVE' : 'REMOTE') : null); return () => setLive(null); }, [conn, url]);
  const connectTo = useCallback((ws: string) => { setUrl(ws); setExplicit(true); setAttempt((n) => n + 1); }, []);

  // ── connection ───────────────────────────────────────────────────────
  useEffect(() => {
    setReach(null); setWelcome(null);
    if (!explicit) return undefined;
    let alive = true;
    let c: LiveClient | null = null;
    const wait = afterDrop.current ? RETRY_FIRST_MS : 0;
    afterDrop.current = false;
    const open = () => loadFrameDecoder(BASE).catch((e: Error) => setFrameErr(e.message)).finally(() => {
      if (!alive) return;
      c = new LiveClient(url, {
        onState: setConn,
        onWelcome: (w) => { setWelcome(w); c?.send({ type: 'subscribe', streams: ['camera'] }); },
        onTelemetry: (t) => { window.__cocoLiveTele = t; setTele(t); },
        onMap: setMap,
        onSensor: (f) => { if (f.stream === 'camera') void paint(camera.current, f); },
        onError: (code, message) => setNote(refusalWords(code, message)),
        // v8.0.1: the stack went away. Nothing answers until /healthz says so again: close this client (its
        // reconnects would try the socket blindly, each a console error) and start the check over.
        onDropped: () => { if (alive) { afterDrop.current = true; setAttempt((n) => n + 1); } },
      });
      client.current = c;
      window.__cocoLive = c;
      c.connect();
    });
    // The socket opens only after /healthz answered as coco.v1; until then
    // the page backs off (2 s doubling to 30 s) and opens no socket at all.
    const cancel = openWhenReachable(url, (u, init) => fetch(u, init), () => { void open(); }, (r) => { if (alive) setReach(r); }, undefined, wait);
    const t = setInterval(() => setRate(client.current?.telemetryRate() ?? 0), 1000);
    return () => { alive = false; cancel(); clearInterval(t); c?.close(); client.current = null; };
  }, [url, explicit, attempt]);

  // ── the mission's steps, as the executive reports them ──────────────
  useEffect(() => {
    const s = tele?.mission?.state;
    if (s) setTimeline((tl) => (tl.length && tl[tl.length - 1].state === s ? tl : [...tl, { state: s, at: Date.now() }].slice(-40)));
  }, [tele?.mission?.state]);

  const send = useCallback((intent: Intent) => client.current?.send(intent) ?? null, []);
  // In a code-access session the SERVER decides who may command COCO
  // (coco_web/control.py) and refuses spectators. The page also holds a
  // spectator's commands back, so a watcher's keys do not flood refusals.
  const myRole = role(tele, welcome?.you);
  const spectator = myRole === 'spectator';
  const spectatorRef = useRef(false);
  spectatorRef.current = spectator;
  const command = useCallback((intent: Intent) => (spectatorRef.current ? null : send(intent)), [send]);
  const missionActive = !!tele?.mission?.active;
  const latched = !!tele?.platform.stop?.latched;

  /** Pick a mode explicitly (releases a latched STOP). Not mid-mission. */
  const pickMode = useCallback((m: 'teleop' | 'auto') => {
    if (missionActive) return;
    uiMode.current = m;
    command({ type: 'set_mode', mode: m });
  }, [missionActive, command]);

  // ── driving: one 10 Hz loop for stick and keys, 3 zeros on release ──
  const stick = useRef<Velocity>({ linear: 0, angular: 0 }), pad = useRef<HTMLDivElement | null>(null);
  const held = useRef(new Set<string>());
  const zeros = useRef(0);
  const limits = welcome?.limits ?? { linear: 0.5, angular: 1.2 };
  const startDriving = useCallback(() => {
    // Preempting a mission needs no mode change: teleop outranks every
    // mode in the arbiter. Otherwise driving IS the explicit choice.
    if (!missionActive && uiMode.current !== 'teleop') pickMode('teleop');
  }, [missionActive, pickMode]);
  useEffect(() => {
    const t = setInterval(() => {
      let v = stick.current;
      if (held.current.size) v = keysVelocity(held.current, limits);
      if (isZero(v)) {
        if (zeros.current <= 0) return;
        zeros.current--;
      } else {
        zeros.current = 3;
      }
      command({ type: 'drive', linear: v.linear, angular: v.angular });
    }, 100);
    return () => clearInterval(t);
  }, [limits, command]);

  const stop = useCallback(() => {
    held.current.clear();
    stick.current = { linear: 0, angular: 0 };
    zeros.current = 3;
    uiMode.current = 'stop';
    if (spectatorRef.current) { setNote('Only the person who drives, and the host, can stop COCO here. You are watching.'); return; }
    setNote(send({ type: 'stop' }) !== null ? null : 'You are not connected, so nothing was sent. COCO stops by itself when the last page leaves.');
  }, [send]);

  const connected = conn === 'open';
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.matches?.('input, textarea, select')) return;
      if (!connected) return;   // before there is a robot, the space bar scrolls and the arrows are the page's
      if (e.code === 'Space') { e.preventDefault(); stop(); return; }
      const k = KEYS[e.key];
      if (!k || (e.key.startsWith('Arrow') && (e.target as HTMLElement)?.matches?.('[role=tab]'))) return;   // on a tab the arrows go to the next one
      e.preventDefault();
      if (e.repeat && !held.current.has(k)) return; // held through a STOP
      if (!held.current.size) startDriving();
      held.current.add(k);
    };
    const up = (e: KeyboardEvent) => { const k = KEYS[e.key]; if (k) held.current.delete(k); };
    const blur = () => { held.current.clear(); stick.current = { linear: 0, angular: 0 }; };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    document.addEventListener('visibilitychange', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
      document.removeEventListener('visibilitychange', blur);
    };
  }, [connected, stop, startDriving]);

  // ── the plan ─────────────────────────────────────────────────────────
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const view = useRef<View | null>(null);
  // the bays and what lies on them belong to COCO's own arena, where its mission runs; the server names them on every level
  const fetches = !!tele?.mission?.online;
  const grid = useMemo(() => (map ? gridImage(map) : null), [map]);
  const [size, setSize] = useState(0);
  useEffect(() => { const o = new ResizeObserver(() => setSize((n) => n + 1)); if (canvas.current) o.observe(canvas.current); return () => o.disconnect(); }, [connected]);
  useEffect(() => {
    const cv = canvas.current, room = cv && sized(cv), ctx = cv?.getContext('2d');
    if (!cv || !room || !ctx) return;
    view.current = draw(ctx, {
      map, grid, world: fetches ? welcome?.world : null, path: tele?.nav.path ?? [], local: tele?.nav.local_path ?? [],
      pose: tele?.robot.pose ?? null, belief: tele?.robot.belief, truth: tele?.robot.truth, showTruth, goal: tele?.nav.goal,
    }, room.w, room.h, room.px);
  }, [map, grid, welcome, tele, showTruth, size, fetches]);

  useEffect(() => {
    window.__cocoLiveToScreen = (x, y) => {
      const cv = canvas.current;
      const v = view.current;
      if (!cv || !v) return null;
      const r = cv.getBoundingClientRect();
      const [px, py] = toCanvas(v, x, y);
      return [r.left + px * (r.width / cv.width), r.top + py * (r.height / cv.height)];
    };
    return () => { window.__cocoLiveToScreen = undefined; };
  }, []);

  const onMapClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (panel !== 'nav2') { setNote('To send COCO there, choose “Send it” first.'); return; }
    if (missionActive) { setNote('COCO is on a mission, and decides for itself where to go. Stop the mission first.'); return; }
    const cv = canvas.current!;
    const r = cv.getBoundingClientRect();
    if (!view.current) return;
    const [x, y] = toMap(view.current, (e.clientX - r.left) * (cv.width / r.width), (e.clientY - r.top) * (cv.height / r.height));
    if (spectator) { setNote(refusalWords('spectator', '')); return; }
    if (uiMode.current !== 'auto') pickMode('auto');
    command({ type: 'nav_goal', x, y });
    setNote(null);
  };

  // ── render ───────────────────────────────────────────────────────────
  const warning = fallbackWarning(welcome), locNote = localisationNote(tele), goal = tele?.nav.goal, m = tele?.mission, ctl = tele?.platform.control;
  const now = connection(url, explicit, reach, conn, permission), auto = autonomousLabel(m?.search), found = searchLine(m?.search);
  // who watches has no STOP (Gautham, 2026-10-02): the driver's, and the host's, always work
  const halt = spectator ? null : <button type="button" className="cl-stop" onClick={stop} data-testid="live-stop">STOP{!touch && <kbd>Space</kbd>}</button>;
  return <main className="rs lv" data-tool="live" data-bench="" data-testid="live" data-connected={connected || undefined}>
    <div className="rs-top">
      <Runs evidence={connected ? isLocal(url) ? 'LIVE' : 'REMOTE' : null} />
      <p className="rs-up"><a href={`${BASE}?view=ros2`}>Run real ROS&nbsp;2</a></p>
      <h1>COCO’s ROS&nbsp;2, live</h1>
      <p>What COCO’s own programs know while they run in Gazebo: their map, the path they planned, and who turns the wheels. To drive it in 3D, <a data-testid="live-open-play" href={`${BASE}?view=play&game=free&world=depot&live=1`}>open Drive</a>.</p>
    </div>
    {frameErr && <p className="tl-wrong lv-wrong" role="alert">The camera’s pictures cannot be shown ({frameErr}).</p>}
    {!connected && <Connect url={draftUrl} onUrl={setDraftUrl} now={now} onConnect={() => connectTo(draftUrl.trim())} />}
    <section className="tl-band cl-live lv-band" hidden={!connected} aria-label="COCO’s ROS 2, live">
      <div className="lv-map">
        <canvas ref={canvas} onClick={onMapClick} data-testid="live-map" data-goal={panel === 'nav2' || undefined} role="img" aria-label="COCO’s map from above, with COCO on it" />
        <ul className="race-key lv-key">
          <li><Swatch shape="outline" colour="var(--known)" />Where it believes it is</li><li><Swatch shape="line" colour="var(--orange)" />The path it planned</li><li><Swatch shape="line" colour="var(--live-ink)" />What it does next</li>
          <li><label><input type="checkbox" checked={showTruth} onChange={(e) => setShowTruth(e.target.checked)} data-testid="live-truth" />Show where it really is. Gazebo knows; COCO is never told.</label></li>
        </ul>
        {locNote && <p className="lv-quiet" data-testid="live-localised">{locNote}</p>}
      </div>
      <div className="lv-side">
        {warning && <p className="tl-wrong" role="alert" data-testid="live-fallback">{warning}</p>}
        {!touch && halt}
        {ctl?.access === 'code' && myRole !== 'driver' && <div className="lv-session" data-testid="live-session">{ctl.over ? <p><b>This session has ended.</b> COCO is stopped.</p>
          : <ClaimBox driverPresent={!!ctl.driver} onClaim={(code) => send({ type: 'claim', code })} />}</div>}
        {!spectator && <div className="tl-tabs" role="tablist" aria-label="What to do with COCO" onKeyDown={alongTabs}>{PANELS.filter(([p]) => p !== 'auto' || fetches || panel === 'auto').map(([p, name]) => <button key={p} type="button" {...tab(panel === p)} data-testid={`live-panel-${p}`} onClick={(e) => { setPanel(p); if (p === 'teleop') { pickMode('teleop'); if (e.detail) requestAnimationFrame(() => pad.current?.focus()); } if (p === 'nav2') pickMode('auto'); }}>{name}</button>)}</div>}
        <div className="lv-do">
          {latched && !spectator && <div className="lv-latched" data-testid="live-latched"><p><b>COCO is stopped.</b> Choose what to do, and it moves again.</p>{panel !== 'auto' && <button type="button" className="cl-btn cl-btn--line" data-testid="live-go-on" onClick={() => pickMode(panel === 'teleop' ? 'teleop' : 'auto')}>Let it drive again</button>}</div>}
          {overriding(tele) && <p data-testid="live-override">You drive now, and COCO’s mission waits. Let go, and it goes on.</p>}
          {spectator ? m?.active && <Mission m={m} timeline={timeline} /> : <>{panel === 'teleop' && <div className="lv-drive"><Joystick pad={pad} onMove={(dx, dy) => { if (isZero(stick.current)) startDriving(); stick.current = stickVelocity(dx, dy, limits); }} onEnd={() => { stick.current = { linear: 0, angular: 0 }; }} />
            <p>{touch ? 'Drag the stick. The further you drag it, the faster COCO goes.' : 'Drag the stick, or hold W, A, S, D or the arrows. The space bar is STOP.'}</p></div>}
          {panel === 'nav2' && <p data-testid="live-goal">Choose a place on the map. Nav2 finds the path and drives COCO there.{goal && !latched && <> <b>{GOAL[goal.status] ?? `Nav2 says: ${goal.status}.`}</b></>}</p>}
          {panel === 'auto' && <Fetch m={m ?? null} colours={welcome?.limits.colours ?? []} colour={colour} timeline={timeline}
            onColour={(c) => { setColour(c); command({ type: 'select_target', colour: c }); }} onStart={() => command({ type: 'mission', action: 'start' })} onAbort={() => command({ type: 'mission', action: 'abort' })}><p className="lv-quiet" data-testid="live-autonomous-label" data-kind={auto.kind}>{auto.text}</p>{found && <p data-testid="live-search">{found}</p>}</Fetch>}</>}
          {note && <p className="lv-note" role="status">{note}</p>}
        </div>
        {ctl?.access === 'code' && myRole === 'driver' && <p className="lv-quiet" data-testid="live-session">You are the driver.{idleLine(ctl)}{endsIn(ctl.session_left_s)} <button type="button" className="tl-plain" data-testid="live-release" onClick={() => send({ type: 'release' })}>Let go of COCO. It stops.</button></p>}
        <dl className="lv-facts">
          <div><dt>Who turns the wheels</dt><dd data-testid="live-source">{sourceWords(tele?.nav.active_source, latched)}</dd></div>
          <div><dt>Who may tell COCO what to do</dt><dd data-testid="live-holder">{controlHolder(tele, welcome?.you)}</dd></div>
          <div><dt>The arbiter’s mode</dt><dd data-testid="live-mode" className="lv-code">{tele?.platform.arbiter?.mode ?? '–'}</dd></div>
          <div><dt>Its programs</dt><dd>{HEALTH[tele?.platform.health ?? ''] ?? tele?.platform.health ?? '–'}</dd></div>
          <div><dt>News from it</dt><dd data-testid="live-rate">{rate ? `${rate.toFixed(1)} times a second` : '–'}{!!rate && client.current?.rttMs != null && `, ${client.current.rttMs.toFixed(0)} ms there and back`}</dd></div>
        </dl>
      </div>
      <figure className="lv-camera"><canvas ref={camera} width={320} height={240} role="img" aria-label="What COCO’s camera sees" /><figcaption>What its camera sees</figcaption></figure>
    </section>
    {connected && <p className="lv-under" data-testid="live-conn" data-state={now.state}>Connected to <code>{url}</code>. <button type="button" className="tl-plain" onClick={() => { setExplicit(false); setConn('closed'); }}>Disconnect</button></p>}
    {connected && touch && halt && <div className="cl-stop-bar"><p>{latched ? 'COCO is stopped.' : 'COCO is live in Gazebo.'}</p>{halt}</div>}
  </main>;
}

/** Nav2's own words for a goal, and what they mean. */
const GOAL: Record<string, string> = { sent: 'Nav2 has been asked.', accepted: 'It is on its way.', executing: 'It is on its way.', canceling: 'It is being called off.', succeeded: 'It is there.', aborted: 'Nav2 gave up.', canceled: 'It was called off.' };
/** coco_web/session.py: whether the programs COCO needs, and those it should have, are up. */
const HEALTH: Record<string, string> = { HEALTHY: 'all running', DEGRADED: 'it can drive, but not all are running', UNHEALTHY: 'one that it needs is not running' };

/** Before anything is connected: start COCO's programs, then connect to them. */
function Connect({ url, onUrl, now, onConnect }: { url: string; onUrl: (v: string) => void; now: { state: string; says: string }; onConnect: () => void }) {
  const [said, setSaid] = useState('');
  return <ol className="lv-steps" data-testid="live-checklist">
    <li><h2>Start COCO</h2><div>
      <p>With Docker on this computer, run this and wait until it says READY. The first time it downloads about 900 MB.</p>
      <pre className="tl-code" tabIndex={0}>{DOCKER_COMMAND}</pre>
      <p className="rs-buttons"><button type="button" className="cl-btn cl-btn--line" data-testid="live-copy-command" onClick={() => { (navigator.clipboard?.writeText(DOCKER_COMMAND) ?? Promise.reject(new Error())).then(() => setSaid('Copied.'), () => setSaid('Your browser did not allow it. Select the command and copy it.')); }}>Copy the command</button><span role="status">{said}</span></p>
      <p className="tl-quiet">Without Docker, <a href={`${BASE}?view=ros2`}>GitHub lends you a computer for it</a>.</p>
    </div></li>
    <li><h2>Connect</h2><div>
      <form onSubmit={(e) => { e.preventDefault(); onConnect(); }}>
        <label className="cl-field">Its address<input value={url} onChange={(e) => onUrl(e.target.value)} data-testid="live-url" spellCheck={false} autoComplete="off" autoCapitalize="off" /></label>
        <button type="submit" className="cl-btn" data-testid="live-connect">Connect</button>
      </form>
      <p className="lv-says" role="status" data-testid="live-conn" data-state={now.state}>{now.says}</p>
      <p className="tl-quiet">Your browser may ask whether this site may reach your computer: allow it. {SAFARI} If you started COCO’s programs with <code>ros2 launch coco_web platform.launch.py</code>, its address is <code>ws://localhost:8080/ws</code>.</p>
    </div></li>
  </ol>;
}


/** A watcher's way in: the code that the container prints when it is ready (docker/coco-ros2/entrypoint.sh). */
function ClaimBox({ driverPresent, onClaim }: { driverPresent: boolean; onClaim(code: string): void }) {
  const [code, setCode] = useState('');
  if (driverPresent) return <p><b>You are watching.</b> Somebody else is driving. You can take over when they let go.</p>;
  return <form onSubmit={(e) => { e.preventDefault(); if (code.trim()) onClaim(code.trim()); }}>
    <p><b>You are watching.</b> To drive, enter the code that COCO’s container printed when it was ready, after the words “CONTROL CODE”.</p>
    <label className="cl-field">The code<input type="password" value={code} onChange={(e) => setCode(e.target.value)} data-testid="live-code" autoComplete="off" spellCheck={false} /></label>
    <button type="submit" className="cl-btn" data-testid="live-claim">Drive COCO</button>
  </form>;
}

/** What COCO's mission is doing, and what it did. */
function Mission({ m, timeline }: { m: Telemetry['mission']; timeline: { state: string; at: number }[] }) {
  return <>
    {m?.state && <p data-testid="live-mission" data-state={m.state}><b>{does(m.state, '')}</b>{m.step && m.steps ? ` Step ${m.step} of ${m.steps}.` : ''}{m.reason ? ` ${m.reason_words ?? m.reason}.`.replace(/\.\.$/, '.') : ''}</p>}
    {!!timeline.length && <details className="tl-more"><summary>Every step so far</summary><ol data-testid="live-timeline">{timeline.map((s, i) => <li key={`${s.state}-${i}`} data-state={s.state}>{does(s.state, '')}</li>)}</ol></details>}
  </>;
}

/** Which colour to fetch, and the way to call it off. */
function Fetch({ m, colours, colour, timeline, onColour, onStart, onAbort, children }: { m: Telemetry['mission']; colours: string[]; colour: string | null; timeline: { state: string; at: number }[]; onColour: (c: string) => void; onStart: () => void; onAbort: () => void; children: React.ReactNode }) {
  return <div className="lv-fetch">
    <div className="lv-colours" role="radiogroup" aria-label="Which one">{colours.map((c) => <button key={c} type="button" role="radio" aria-checked={colour === c} data-testid={`live-colour-${c}`} onClick={() => onColour(c)}>{c}</button>)}</div>
    <p className="rs-buttons">{m?.active ? <button type="button" className="cl-btn cl-btn--line" data-testid="live-abort" onClick={onAbort}>Call it off</button>
      : <button type="button" className="cl-btn" disabled={!colour} data-testid="live-start" onClick={onStart}>{colour ? `Fetch the ${colour} one` : 'Choose a colour'}</button>}</p>
    {children}
    <Mission m={m} timeline={timeline} />
  </div>;
}

/** A stick for mouse, pen and touch alike. */
function Joystick({ pad, onMove, onEnd }: { pad: React.RefObject<HTMLDivElement | null>; onMove(dx: number, dy: number): void; onEnd(): void }) {
  const [knob, setKnob] = useState<[number, number]>([0, 0]);
  const at = (e: React.PointerEvent) => {
    const r = pad.current!.getBoundingClientRect();
    const rad = r.width / 2;
    const dx = (e.clientX - (r.left + rad)) / rad;
    const dy = -(e.clientY - (r.top + rad)) / rad;
    const n = Math.hypot(dx, dy);
    const k = n > 1 ? 1 / n : 1;
    setKnob([dx * k, dy * k]);
    onMove(dx, dy);
  };
  const end = () => { setKnob([0, 0]); onEnd(); };
  return <div ref={pad} className="lv-stick" data-testid="live-joystick" tabIndex={0} role="application" aria-label="A stick that drives COCO"
    onPointerDown={(e) => { pad.current!.setPointerCapture(e.pointerId); at(e); }}
    onPointerMove={(e) => { if (e.buttons || e.pointerType === 'touch') at(e); }}
    onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
    <i style={{ transform: `translate(${knob[0] * 50}%, ${-knob[1] * 50}%)` }} />
  </div>;
}

async function paint(cv: HTMLCanvasElement | null, f: DecodedFrame) {
  if (!cv) return;
  const bmp = await createImageBitmap(new Blob([f.payload], { type: 'image/jpeg' }));
  const ctx = cv.getContext('2d');
  if (!ctx) return;
  if (cv.width !== bmp.width) { cv.width = bmp.width; cv.height = bmp.height; }
  ctx.drawImage(bmp, 0, 0);
  bmp.close();
}
