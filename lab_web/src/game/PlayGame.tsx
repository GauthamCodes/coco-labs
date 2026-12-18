// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * G1.3 / G1.6: Play, as a phone game. The world renders at once; the model
 * (Pyodide + coco_lab in the worker) loads behind a loading screen driven by
 * its real stages; PLAY lights when it is ready.
 *
 * Eight always-visible controls (G1 §1.2): joystick, primary action, AUTO,
 * CAM, STOP, minimap, pause, vision. Everything the HUD shows is a quantity
 * the model has: its speed, its command source, its clock, Grasp Assist's
 * own phase and refusal reasons, Fetch Rush's own orders and counts.
 */

import { codespaceUrls, forgetLinkInAddressBar, isCodespaceTarget, parseCodespaceLink, type CodespaceLink } from '../live/codespace';
import { initialWait, listenForLink, offerLink, STAGE_WORDS, waitForCodespace, type WaitState } from '../live/codespace_wait';
import { CodespaceWait } from './hud/CodespaceWait';
import { spawnWords as spawnResultWords } from '../live/sample_cart';
import { ModelLine } from '../shell/ModelLine';
import { HelpButton } from '../shell/help';
import { PathStep } from '../shell/PathStep';
import { following } from '../shell/intent';
import type { PlayPlanner } from './planners';
import { registerRunSaver } from '../offline/updates';
import { pyReason } from '../arena/py_error';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera, Hand, Pause, PackageCheck, Route, Navigation2, Info, Network, Plug, Flag } from 'lucide-react';
import { ACTIVITY_INFO, COLLISION_ZONES, setupActivity, startActivity, stepActivity, type ActivityId, type ActivityState } from './activities';
import { ChallengeSheet, ActivityCard, keepActivityBest } from './ChallengeSheet';
import type { InputRow, World } from '../arena/protocol';
import { readPref, isBool } from '../prefs';
import { GameRenderer, type Led, type View } from './render/GameRenderer';
import { ViewSwitch } from './hud/ViewSwitch';
import { GazeboBar, RosoutConsole, TelemetryStrip } from './hud/RosHud';
import { truthGap } from '../ros/telemetry';
import { Rosout, type LogLine } from '../ros/rosout';
import { SimClock, strip } from '../ros/telemetry';
import { Recorder, TopicStats, topicsOf } from '../ros/recorder';
import { Panels } from './panels/Panels';
import { bagName, registerBagSource } from '../ros/bag_saver';
import { ghostFor, ghostForColour, ghostPoseAt, loadGhost, loadGhostIndex, type StackGhost } from './stack_ghost';
import { FETCH_COLOUR_RULES } from './fetch_colour';
import { FETCH_RUSH_RULES } from './rules_view';
import type { PanelId } from './panels/learn';
import { parseDisplays, type Displays } from '../ros/displays';
import { writePref } from '../prefs';
import { perf } from '../arena/perf';
import type { CamMode } from './render/camera';
import { describe, type Spec, type WorldLook } from './world/describe';
import type { Tier } from './world/build3d';
import { GameSession, SPEC_FOR, type Candidate, type FetchColourId, type GameInfo, type GameKind, type GameTick, type WorldId } from './session';
import { FloatJoystick } from './hud/FloatJoystick';
import { Minimap, TacticalMap, type MapMarks } from './hud/Maps';
import { GameSound, haptic } from './sound';
import { cargoOrder, hasCargoOrder, LOAD_STAGES, TIPS, colourChip, colourObjective, isFetch, primaryAction, type FetchRushMode, type Primary } from './rules_view';
import type { GameResult } from './GameApp';
import { enterPhonePlay, FrameGate, isPhone, leavePhonePlay, phoneFrameCap } from '../play/phone';
import { FpsWatch, heavier, recommendedSettings, type PlaySettings } from './fps_watch';
import { LiveSource } from '../live/live_source';
import { failureWords, type LiveGraph } from '../ros/foxglove';
import { LiveConnect } from './hud/LiveConnect';
import { HostedSession, type HostedPhase } from '../live/hosted';
import { HOSTED_SESSIONS } from '../../site.config';
import { LiveLeg, MODEL_WORLD, modelSide, modelSpec, sideWords, type Side } from '../live/model_vs_live';
import { saveBytes, zipFiles } from '../workbench/exports';
import { heldLongEnough, HOLD_RECHECK_MS, holdTimerDecision, STOP_HOLD_MS } from './hold';

const BASE = import.meta.env.BASE_URL;

export interface PlayProps {
  world: WorldId; game: GameKind; seed: number; tier: Tier;
  /** G1.12: Fetch Rush's mode: the phone round (2 orders) or the Full shift (3) */
  mode?: FetchRushMode;
  onPause: () => void; onRetry: () => void; paused: boolean; onResult: (r: GameResult) => void; restartKey: number;
  /** R5.2: bumped by the pause menu's CONNECT TO ROS 2 (Free drive only) */
  liveAsk?: number;
  /** R5.4: bumped by the pause menu's DOWNLOAD AS ROS 2 PACKAGE (Free drive only) */
  packageAsk?: number;
  /** R5.5: a world-editor level (Free drive on it; its first goal set on the map) */
  custom?: import('../editor/level_link').EditorLevel;
  showPerf: boolean; tutorialSeen: boolean; onTutorialDone: () => void;
  /** draw the planner ghost: the A* route for the current order (Settings) */
  ghost: boolean;
  /** G2.1: the player tapped "Switch to recommended settings" (never called otherwise) */
  onRecommended?: (s: PlaySettings) => void;
  /** G2.6: race the recorded Gazebo + Nav2 run of this round (STACK), when one exists */
  race?: boolean;
  /** the planner AUTO uses (src/game/planners.ts); A* when absent, always A* in a race */
  planner?: PlayPlanner;
  /** owner request 2026-10-24: Fetch by colour's chosen colour */
  colour?: FetchColourId;
  /** V6.2: an in-world activity to start with (Free drive only; src/game/activities.ts) */
  activity?: ActivityId | null;
}

const fmt = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;

export function PlayGame(p: PlayProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const r = useRef<GameRenderer | null>(null);
  const s = useRef<GameSession | null>(null);
  /** R5.4: this level's World Spec, as loaded (a level package is generated from it) */
  const specRef = useRef<unknown>(null);
  // R5.2: LIVE -- COCO's ROS 2 stack in the coco-ros2 container; while connected, the model is paused
  const liveSrc = useRef<LiveSource | null>(null);
  const [liveOn, setLiveOn] = useState(false);
  const [liveSheet, setLiveSheet] = useState(false);
  // V8.3: waiting for a Codespace (the model keeps playing); the waiter polls its gateway, the listener hears another tab's link
  const [csWait, setCsWait] = useState<{ w: WaitState; t0: number } | null>(null);
  const csWaiter = useRef<{ stop(): void } | null>(null);
  const csListen = useRef<(() => void) | null>(null);
  const [csReady, setCsReady] = useState<CodespaceLink | null>(null);
  const [csHandedOff, setCsHandedOff] = useState(false);
  const [spawnWords, setSpawnWords] = useState('');
  const [liveWords, setLiveWords] = useState('');
  // V6.5: a hosted session (HOSTED_SESSIONS); null until configured, and then only when the visitor asks
  const hosted = useRef<HostedSession | null>(null);
  const hostedAbort = useRef<AbortController | null>(null);
  const [hostedPhase, setHostedPhase] = useState<HostedPhase | null>(null);
  const [hostedLeft, setHostedLeft] = useState<number | null>(null);
  const [liveGraph, setLiveGraph] = useState<LiveGraph | null>(null);
  useEffect(() => { if (p.liveAsk) setLiveSheet(true); }, [p.liveAsk]);
  // V6.2: the in-world activity (judged in activities.ts from the ticks; markers only, no input)
  const act = useRef<ActivityState | null>(null);
  const [actView, setActView] = useState<ActivityState | null>(null);
  const [askedAct, setAskedAct] = useState<{ id: ActivityId; k: number } | null>(() => (p.game === 'free' && p.activity ? { id: p.activity, k: 0 } : null));
  const [challenges, setChallenges] = useState(false);
  /** R5.4: this level and the goal set on the map, as a ROS 2 package (coco_lab.level_package in the worker), zipped */
  const downloadPackage = async () => {
    const ss = s.current, spec = specRef.current;
    if (!ss || !spec) return;
    if (!goal) { say('Set a goal on the map first: it becomes the package\'s scenario'); return; }
    say('Building the ROS 2 package…');
    try {
      // as text: JSON.parse + stringify would turn 0.0 into 0, and ROS 2 refuses an integer for a double parameter
      const templatesJson = await (await fetch(`${BASE}generated/levels/templates.json`, { credentials: 'omit' })).text();
      const res = await ss.client.game<Record<string, string> | { error: string }>('level_package', { spec, goals: [goal], scenario: 'play_goal', templates_json: templatesJson });
      if ('error' in res && typeof res.error === 'string') { say(`Could not build the package: ${res.error.slice(0, 120)}`); return; }
      const files = Object.fromEntries(Object.entries(res as Record<string, string>).map(([k, v]) => [k, Uint8Array.from(atob(v), (c) => c.charCodeAt(0))]));
      const name = Object.keys(files)[0]?.split('/')[0] ?? 'coco_level';
      saveBytes(`${name}.zip`, zipFiles(files));
      say(`Downloaded ${name}.zip: see its README for the commands`);
    } catch (e) { say(`Could not build the package: ${String(e).slice(0, 120)}`); }
  };
  useEffect(() => { if (p.packageAsk) void downloadPackage(); }, [p.packageAsk]); // eslint-disable-line react-hooks/exhaustive-deps
  // R5.3: Model vs LIVE for the last LIVE goal
  const leg = useRef<LiveLeg | null>(null);
  const modelPath = useRef<[number, number][] | null>(null);
  const [cmp, setCmp] = useState<{ goal: [number, number]; model: Side | null; modelNote: string; live: Side } | null>(null);
  const sound = useRef(new GameSound(readPref('sound', false, isBool)));
  const hapticsOn = readPref('haptics', true, isBool);
  const [stage, setStage] = useState<string>('worker');
  const [sceneReady, setSceneReady] = useState(false);
  const [modelReady, setModelReady] = useState(false);
  const [slowStart, setSlowStart] = useState(false);
  const readyToPlay = modelReady && sceneReady;
  useEffect(() => {
    if (readyToPlay) return;
    const timer = window.setTimeout(() => setSlowStart(true), 15000);
    return () => window.clearTimeout(timer);
  }, [readyToPlay]);
  const [started, setStarted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [world, setWorld] = useState<(World & { game: GameInfo }) | null>(null);
  const occ = useRef<Uint8Array | null>(null);
  const [tick, setTick] = useState<GameTick | null>(null);
  const [latched, setLatched] = useState(false);
  // G2.2: GAME or SIM (the eye's place), and SIM's displays; both remembered in this browser
  const [view, setView] = useState<View>(() => readPref<View>('view', 'game', (v): v is View => v === 'game' || v === 'sim'));
  const [displays, setDisplays] = useState<Displays>(() => parseDisplays(readPref<unknown>('displays', null, (_v): _v is unknown => true), isPhone()));
  // G2.4: the panels (Displays, ROS 2 graph, Topic echo, Plot), the run's frames and each topic's rate
  const [panels, setPanels] = useState(false);
  const [panelTab, setPanelTab] = useState<PanelId>('displays');
  const [echo, setEcho] = useState('/scan');
  const recorder = useRef(new Recorder());
  const stats = useRef(new TopicStats());
  const planGoal = useRef<[number, number] | null>(null);
  const stackGhost = useRef<StackGhost | null>(null);
  // G2.3: the /rosout console's lines and the Gazebo-style clock (model events and times)
  const rosout = useRef(new Rosout());
  const liveRosout = useRef(new Rosout());
  const clock = useRef(new SimClock());
  const [log, setLog] = useState<LogLine[]>([]);
  const [cam, setCam] = useState<CamMode>('chase');
  const [mapOpen, setMapOpen] = useState(false);
  const [toast, setToast] = useState<{ text: string; key: number } | null>(null);
  const [flash, setFlash] = useState<{ side: string; key: number } | null>(null);
  const [cands, setCands] = useState<Candidate[]>([]);
  const [goal, setGoal] = useState<[number, number] | null>(null);
  const [auto, setAuto] = useState(false);
  const [info, setInfo] = useState(false);
  const [tip, setTip] = useState(0);
  const [holdStart, setHoldStart] = useState<number | null>(null);
  /** the latched STOP's hold: Event.timeStamp of the finger going down, or null (see game/hold.ts) */
  const holdDownTs = useRef<number | null>(null);
  /** a tick the model is still computing after 0.8 s (never expected in normal play since G1.11; shown if it happens) */
  const [busy, setBusy] = useState(false);
  const [tutorial, setTutorial] = useState(false);
  const finishTutorial = useCallback(() => {
    setTutorial(false);
    p.onTutorialDone();
  }, [p.onTutorialDone]);
  // V3 (audit A-P1-1): the visitor chose to play in portrait (a browser refused the landscape lock)
  const [portraitOk, setPortraitOk] = useState(false);
  const look = useRef<WorldLook | null>(null);
  const prev = useRef<GameTick | null>(null);
  const shown = useRef<{ from: [number, number, number]; to: [number, number, number]; at: number; z0: number; z1: number }>({ from: [0, 0, 0], to: [0, 0, 0], at: 0, z0: 0, z1: 0 });
  const held = useRef(new Set<string>());
  const stick = useRef<[number, number]>([0, 0]);
  const fps = useRef({ frames: 0, t0: performance.now(), fps: 0 });
  const [perfText, setPerfText] = useState('');
  // G2.1: a phone drawing under 55 fps for 10 s while playing, on settings heavier than recommended
  const watch = useRef(new FpsWatch());
  const [recommend, setRecommend] = useState<{ fps: number; to: PlaySettings } | null>(null);
  const say = useCallback((text: string) => setToast({ text, key: performance.now() }), []);

  // the frame loop calls the latest input handlers (they close over this render's state)
  const live = useRef({ pollGamepad: () => {}, applyHeld: () => {}, watching: false, onSlow: (_fps: number) => {} });
  // the world (renders at once) and the model (loads behind it)
  useEffect(() => {
    const c = canvas.current!;
    const renderer = new GameRenderer(c, p.tier);
    r.current = renderer;
    renderer.cam.reducedMotion = readPref('motion', false, isBool) || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    renderer.cam.setMode('orbit');
    let alive = true;
    const specUrl = `${BASE}generated/arena/${SPEC_FOR[p.world]}`;
    void (async () => {
      try {
        const spec = (p.custom ? p.custom.spec : await (await fetch(specUrl, { credentials: 'omit' })).json()) as Spec & { start: { x: number; y: number; theta: number } };
        specRef.current = spec;
        const lk = describe(spec);
        look.current = lk;
        const lightName = p.world === 'depot' || p.world === 'depot_colours' ? p.world : 'proving_v1';
        await renderer.loadWorld(lk, `${BASE}generated/g1/${lightName}.light.png`, (spec as unknown as { robot?: { radius?: number } }).robot?.radius ?? 0.22);
        const st = spec.start as unknown as { x: number; y: number; theta: number };
        const pose: [number, number, number] = [st.x + spec.world_to_map[0], st.y + spec.world_to_map[1], st.theta];
        renderer.pose = pose;
        shown.current = { from: pose, to: pose, at: 0, z0: 0, z1: 0 };
        await renderer.loadRobot(`${BASE}assets3d/robot_${p.tier === 'high' ? 'high' : 'low'}.glb`);
        // G2.6: Race Nav2 -- the recorded run, loaded with the world; its ghost compiles with the rest
        if (p.race && (p.game === 'fetch_rush' || p.game === 'fetch_colour')) {
          const index = await loadGhostIndex();
          const entry = p.game === 'fetch_colour' ? ghostForColour(index, FETCH_COLOUR_RULES, p.colour ?? 'red') : ghostFor(index, FETCH_RUSH_RULES, p.mode ?? 'phone', p.seed);
          if (entry) { stackGhost.current = await loadGhost(entry); renderer.prepareStackGhost(); }
        }
        // G1.11: every shader now, behind the loading screen, not on first use in play
        await renderer.precompile();
        if (alive) setSceneReady(true);
      } catch (e) { if (alive) setError(`The world could not load: ${String(e)}`); }
    })();
    const session = new GameSession(p.world, p.game, p.seed, {
      onWorld: (w, o) => {
        occ.current = o; setWorld(w); setModelReady(true); setStage('ready');
        // R5.5: an editor level's first goal, set on the map (GO drives to it)
        const g0 = p.custom?.goals?.[0];
        if (g0) { setGoal([g0[0], g0[1]]); r.current?.setGoal([g0[0], g0[1]]); }
        // G2.2: SIM view's map, frames and scan constants; their materials compile now, behind the loading screen
        if (w.game.ros) { renderer.setRos(w.game.ros, { width: w.width, height: w.height, resolution: w.resolution, origin: w.origin }, o); void renderer.precompile(); }
      },
      onTick: (t, ranges) => onTick(t, ranges),
      // a traceback in words: its last line (the reader's own reason); the frames go to the console
      onError: (stg, m) => { if (m !== pyReason(m)) console.warn(m); setError(`${stg}: ${pyReason(m)}`); },
      onFamily: (msg) => {
        // SIM's Global and Local Costmap displays: the model's costmap cells (coco_lab.costmap)
        if (msg.channel === 'coco.costmap.layers.cells.v1' && msg.columns) {
          const c = msg.columns as Record<string, ArrayLike<number>>;
          r.current?.costmapCells(c.row, c.col, c.combined_cost);
        }
        // Grasp Assist's arm script, on COCO's real joints (presentation of the model's own state)
        if (msg.channel === 'coco.arm.state.v1' && msg.columns) {
          const cols = msg.columns as Record<string, ArrayLike<number>>;
          const n = cols.joint1?.length ?? 0;
          if (n) { const row = Object.fromEntries(['joint1', 'joint2', 'finger_left', 'finger_right'].map((k) => [k, Number(cols[k]?.[n - 1])])); r.current?.setArm(row); recorder.current.setArm(row); }
        }
      },
    }, p.mode ?? 'phone', p.race ? 'astar' : p.planner ?? 'astar', p.colour ?? 'red', p.custom ? JSON.stringify(p.custom.spec) : undefined);
    s.current = session;
    session.client.worker.addEventListener('message', (m: MessageEvent) => {
      const d = m.data as { type: string; name?: string };
      if (d.type === 'mark' && d.name) {
        const k = LOAD_STAGES.findIndex((x) => (x.marks as readonly string[]).includes(d.name!));
        if (k >= 0) setStage(LOAD_STAGES[k + 1]?.id ?? 'ready'); // that stage is done: the next one is under way
      }
    });
    let raf = 0, last = performance.now();
    // G1.13: on a phone, draw at most phoneFrameCap() frames a second (M5's 60, or 120 when chosen
    // in settings), as M5's Play does. Measured on the real Nothing Phone (1): uncapped, full-screen
    // Play drew at the display's 120 Hz. Drawing only: the model's clock never depends on it.
    const gate = new FrameGate(), phone = isPhone();
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (phone && !gate.due(now, phoneFrameCap())) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const sh = shown.current, rr = r.current!;
      const f = Math.min(1, (now - sh.at) / 100);
      const lerpA = (a: number, b: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * f;
      rr.pose = [sh.from[0] + (sh.to[0] - sh.from[0]) * f, sh.from[1] + (sh.to[1] - sh.from[1]) * f, lerpA(sh.from[2], sh.to[2])];
      rr.z = sh.z0 + (sh.z1 - sh.z0) * f;
      live.current.pollGamepad();
      live.current.applyHeld();
      if (!document.hidden) { rr.frame(dt); perf.drawnPose(rr.pose); }
      if (live.current.watching && !document.hidden) { if (watch.current.frame(now)) live.current.onSlow(watch.current.last); }
      else watch.current.reset();
      const fp = fps.current;
      fp.frames += 1;
      if (now - fp.t0 > 1000) { fp.fps = (fp.frames * 1000) / (now - fp.t0); fp.frames = 0; fp.t0 = now; if (p.showPerf) setPerfText(`${fp.fps.toFixed(0)} fps · ${rr.stats.draws} draws · ${(rr.stats.triangles / 1000).toFixed(0)}k tris · ${p.tier}`); }
    };
    raf = requestAnimationFrame(frame);
    const resize = () => renderer.resize();
    window.addEventListener('resize', resize);
    (window as unknown as { __cocoGame?: unknown }).__cocoGame = { renderer, session, get tick() { return s.current?.lastTick; },
      // V6.2: the running activity (setup and state), for the browser checks
      get activity() { const a = act.current; return a ? { id: a.id, setup: { bay: a.setup.bay, points: a.setup.points, room: a.setup.room }, done: a.done, progress: a.progress, status: a.status, next: a.next, zone: a.zone, zonesSeen: a.zonesSeen, result: a.result } : null; } };
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      // G1.13: leaving Play releases the landscape lock (M5's leavePhonePlay; it keeps the lock
      // when the next view is Play again). Seen on the real phone: the lock outlived the game.
      void leavePhonePlay();
      window.removeEventListener('resize', resize);
      session.close();
      renderer.dispose();
      sound.current.dispose();
    };
  }, [p.restartKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (modelReady && sceneReady) (canvas.current!.parentElement as HTMLElement).dataset.ready = 'true'; }, [modelReady, sceneReady]);
  useEffect(() => { const t = setInterval(() => setTip((k) => (k + 1) % TIPS.length), 4000); return () => clearInterval(t); }, []);
  // G1.8: "Save run" on the New version notice downloads this session's record (spec, seed, input log)
  useEffect(() => registerRunSaver(async () => {
    const g = s.current;
    if (!g || !g.client.world) return null;
    return { name: `coco-${p.game}-${p.world}-${p.game === 'fetch_colour' ? p.colour ?? 'red' : `seed-${p.seed}`}-run.json`, data: await g.query('record') };
  }), [p.game, p.world, p.seed, p.colour]);
  useEffect(() => { if (liveOn) return; if (p.paused) s.current?.pause(); else if (started) s.current?.resume(); }, [p.paused, started, liveOn]);
  // G2.5: "Save as rosbag2 (MCAP)" (pause menu, results): this run's model messages, written in the browser
  useEffect(() => registerBagSource(async () => {
    const w = s.current?.world;
    if (!w?.game.ros || !occ.current) throw new Error('the model has not started yet');
    const { writeBag } = await import('../ros/bag');
    // Fetch by colour names its colour where Fetch Rush names its mode
    const bagMode = p.game === 'fetch_rush' ? p.mode ?? 'phone' : p.game === 'fetch_colour' ? p.colour ?? 'red' : undefined;
    const name = bagName(p.game, bagMode, p.seed);
    const rec = recorder.current;
    const bytes = await writeBag(rec.frames, w.game.ros, { width: w.width, height: w.height, resolution: w.resolution, origin: w.origin }, occ.current,
      { game: p.game, seed: p.seed, mode: bagMode, world: p.world, hashVersion: 3, app: `COCO Lab ${__BUILD_COMMIT__}`, ticks: rec.frames.length, dropped: rec.dropped }, name);
    return { name, bytes };
  }), [p.game, p.mode, p.seed, p.world, p.colour]);
  useEffect(() => { const now = performance.now(); if (started && !p.paused) clock.current.resume(now); else clock.current.pause(now); }, [p.paused, started]);
  // G2.2: the view and the displays (presentation only: the model is never told)
  useEffect(() => { r.current?.setView(view); writePref('view', view); }, [view, sceneReady]);
  useEffect(() => { r.current?.setDisplays(displays); }, [displays, sceneReady, modelReady]);
  const changeDisplays = useCallback((d: Displays) => { setDisplays(d); writePref('displays', d); }, []);
  useEffect(() => { r.current?.setCandidates(view === 'sim' ? cands : []); }, [view, cands]);
  const toggleView = useCallback(() => setView((v) => (v === 'game' ? 'sim' : 'game')), []);
  // R5.2: LIVE's socket callbacks outlive a render; they call the current onTick through this ref
  const onTickRef = useRef<(t: GameTick, ranges: Float32Array) => void>(() => {});

  /** Every tick from the model (or, R5.2, LIVE): draw it, and turn its changes into toasts, flashes and sounds. */
  useEffect(() => {
    const w = s.current?.world, o = occ.current, rr = r.current;
    if (!askedAct || !w || !o || !rr) return;
    const m = { width: w.width, height: w.height, resolution: w.resolution, origin: w.origin };
    const setup = setupActivity(askedAct.id, m, o, w.start);
    if (setup.unavailable) { say(`${ACTIVITY_INFO[askedAct.id].title}: ${setup.unavailable}`); act.current = null; setActView(null); rr.setActivity(null); return; }
    act.current = startActivity(setup, m);
    setActView(act.current);
    rr.setActivity({ bay: setup.bay, points: setup.points, next: 0, zones: askedAct.id === 'safety' ? { stop: COLLISION_ZONES.stop.radius, slow: COLLISION_ZONES.slow.half, limit: COLLISION_ZONES.limit.half } : undefined });
    // the link names the activity, so it can be shared (history only: no reload, no storage)
    try { const u = new URL(window.location.href); u.searchParams.set('activity', askedAct.id); window.history.replaceState(window.history.state, '', u); } catch { /* a sandboxed frame */ }
  }, [askedAct, world]); // eslint-disable-line react-hooks/exhaustive-deps
  const endActivity = () => {
    act.current = null; setActView(null); setAskedAct(null); r.current?.setActivity(null);
    try { const u = new URL(window.location.href); u.searchParams.delete('activity'); window.history.replaceState(window.history.state, '', u); } catch { /* a sandboxed frame */ }
  };

  const onTick = (t: GameTick, ranges: Float32Array) => {
    const rr = r.current;
    if (!rr) return;
    // R5.3: the LIVE leg of a Model vs LIVE comparison
    const lg = leg.current;
    if (lg && liveSrc.current) {
      const done = lg.add(t);
      const live = lg.side();
      setCmp((c) => (c ? { ...c, live } : c));
      rr.setCompare(modelPath.current, live.path);
      if (done) leg.current = null;
    }
    const before = prev.current;
    prev.current = t;
    const now = performance.now();
    const cur = shown.current;
    shown.current = { from: rr.pose, to: t.pose, at: now, z0: rr.z, z1: t.tilt?.[0] ?? 0 };
    void cur;
    rr.tilt = t.tilt ? [t.tilt[1], t.tilt[2]] : [0, 0];
    rr.speed = t.v;
    rr.wheelSpeed = t.wheels ?? [0, 0];
    const led: Led = t.source === 'stop' ? 'stop' : t.source === 'teleop' ? 'manual' : t.source === 'planner' || t.source === 'mission' ? 'auto' : 'idle';
    rr.setLed((liveSrc.current ? liveSrc.current.latched : s.current?.latched) ? 'stop' : led);
    const w = s.current?.world;
    const g = t.game;
    if (g?.objects && w?.game.objects) rr.setObjects(new Map(w.game.objects.map((o) => [o.id, o])), g.objects);
    if (g?.actors) rr.setActors(g.actors);
    const last = t.plans.length ? t.plans[t.plans.length - 1] : null;
    if (last) { rr.setPlan([[t.pose[0], t.pose[1]], ...last.waypoints]); planGoal.current = last.goal; }
    // G2 rules 5: AUTO re-planned around an actor this tick (the model's own new route)
    const av = g?.avoid, bav = before?.game?.avoid;
    if (av?.waypoints) rr.setPlan([[t.pose[0], t.pose[1]], ...av.waypoints]);
    // V5.5 audit D7: reaching a goal the visitor set was silent (COCO just went IDLE)
    if (t.arrived && !before?.arrived && planGoal.current) say('Arrived at the goal');
    if (t.arrived || (t.source === 'teleop' && before?.source !== 'teleop')) { rr.setPlan([]); setGoal(null); rr.setGoal(null); setAuto(false); planGoal.current = null; }
    rr.setScan(ranges, { min: w?.lidar.angle_min ?? -2.09, max: w?.lidar.angle_max ?? 2.09, samples: w?.lidar.samples ?? ranges.length }, (w?.lidar.mount ?? [0, 0, 0]) as [number, number, number], w?.lidar.range_max ?? 12,
      { tf: t.ros?.tf ?? null, tickPose: t.pose, v: t.v, w: t.w, goal: planGoal.current });
    sound.current.motor(t.v, (w?.limits as Record<string, number> | undefined)?.teleop_linear ?? 0.5);
    // V6.2: step the activity on this tick (the paused clock sends no ticks, so time is simulated time)
    const a0 = act.current;
    if (a0 && !a0.done && w) {
      const m = { width: w.width, height: w.height, resolution: w.resolution, origin: w.origin };
      const a1 = stepActivity(a0, { t: t.t_world, pose: t.pose, v: t.v, w: t.w, blocked: t.blocked }, ranges, w.lidar, m);
      act.current = a1;
      rr.setActivity({ bay: a1.setup.bay, points: a1.setup.points, next: a1.next, done: a1.done, zone: a1.zone,
        zones: a1.id === 'safety' ? { stop: COLLISION_ZONES.stop.radius, slow: COLLISION_ZONES.slow.half, limit: COLLISION_ZONES.limit.half } : undefined });
      if (a1.status !== a0.status || a1.done || Math.abs(a1.progress - a0.progress) > 0.02) setActView(a1);
      if (a1.done && !a0.done) {
        const best = keepActivityBest(p.custom ? null : p.world, a1);
        say(`${ACTIVITY_INFO[a1.id].title}: ${a1.status}${best ? ' · new best' : ''}`);
      }
    }
    // transitions
    const bf = before?.game?.fetch, f = g?.fetch;
    if (f && bf && f.deliveries > bf.deliveries) { say('Delivered +1'); sound.current.deliver(); haptic('deliver', hapticsOn); }
    const contact = (f && bf && f.contacts > bf.contacts) || (t.blocked && !before?.blocked);
    if (contact) {
      setFlash({ side: t.v < -0.01 ? 'back' : 'front', key: now });
      sound.current.contact(); haptic('contact', hapticsOn);
      if (f) say('Contact! −1');
    }
    const a = g?.assist, ba = before?.game?.assist;
    if (a && ba && a.phase !== ba.phase) {
      if (a.phase === 'carry') { say('Got it! Take it to the drop zone'); sound.current.grab(); haptic('grab', hapticsOn); }
      else if (a.phase === 'idle' && ba.phase !== 'idle' && ba.phase !== 'release' && a.reason) { say(a.reason.length > 46 ? a.reason.slice(0, 44) + '…' : a.reason); sound.current.refuse(); }
    }
    // V5.5 audit D2: the clearance is to the nearest actor, walker or forklift; name the nearest one
    if (g?.clearance !== undefined && g.clearance < 1.2 && (before?.game?.clearance ?? 9) >= 1.2) {
      const nearest = (g.actors ?? []).reduce<{ id: string; d: number } | null>((best, [id, x, y]) => {
        const d = Math.hypot(x - t.pose[0], y - t.pose[1]);
        return !best || d < best.d ? { id, d } : best;
      }, null);
      say(nearest?.id.startsWith('walker') ? 'Someone walking ahead!' : 'Forklift ahead!');
    }
    if (av && av.state !== bav?.state) {
      const who = av.actor.startsWith('walker') ? 'walker' : 'forklift';
      if (av.state === 'waiting') say(`AUTO: waiting for the ${who}`);
      else if (av.state === 'replanned') say(`AUTO: new route around the ${who}`);
      else if (av.state === 'go' && bav?.state === 'waiting') say(`AUTO: going on (the ${who} stops for COCO)`);
    }
    if (g?.actors_held?.length && !before?.game?.actors_held?.length) say(g.actors_held[0].startsWith('walker') ? 'The walker stopped for COCO' : 'The forklift stopped for COCO');
    if (stackGhost.current && f) rr.setStackGhost(ghostPoseAt(stackGhost.current.track, f.t));
    if ((f?.over && !bf?.over) || (g?.rush?.over && !before?.game?.rush?.over)) void finish();
    // G2.3: the model's events as /rosout lines; the clock's sim time and iterations
    const scan = w?.game.ros?.scan;
    const stopLatched = liveSrc.current?.latched ?? s.current?.latched ?? false;
    const console = liveSrc.current ? liveRosout.current : rosout.current;
    if (console.feed({ tick: t.tick, t_world: t.t_world, source: t.source ?? 'idle', stopLatched, blocked: t.blocked, arrived: t.arrived, plans: t.plans, pose: t.pose, avoid: av ?? null },
      ranges, scan ?? null, { resolution: w?.resolution ?? 0.1 }).length) setLog([...console.lines]);
    clock.current.tick(t.t_world, t.tick, performance.now());
    // G2.4 / G2.5: the frame (what the model produced this tick) and the topics it published
    const tele = (t.inputs ?? []).filter((x) => x.kind === 'teleop').pop() as { linear?: number; angular?: number } | undefined;
    const frame = { tick: t.tick, t: t.t_world, pose: t.pose, v: t.v, w: t.w, source: t.source ?? 'idle', tf: t.ros?.tf ?? null, ranges: ranges.slice(),
      plan: last ? last.waypoints as [number, number][] : null, goal: planGoal.current, teleop: tele ? [tele.linear ?? 0, tele.angular ?? 0] as [number, number] : null, arm: recorder.current.arm };
    const first = recorder.current.frames.length === 0;
    recorder.current.push(frame);
    const wall = performance.now();
    for (const topic of topicsOf(frame, first)) stats.current.mark(topic, wall, t.t_world);
    setTick(t);
  };
  onTickRef.current = onTick;

  // SIM's costmap displays ask the model for its costmap: at once, then every 4 s while shown
  // (view-only, no tick; only the cells that changed after the first: G1.13's delta view)
  const costmapOn = view === 'sim' && (displays.global_costmap.on || displays.local_costmap.on);
  useEffect(() => {
    if (!costmapOn || !started) return;
    s.current?.client.requestCostmap(true);
    const t = setInterval(() => s.current?.client.requestCostmap(true), 4000);
    return () => clearInterval(t);
  }, [costmapOn, started]);

  // the planner ghost: the round's precomputed route for each order (G1.11: no search while playing)
  const ghostOrder = useRef<number | null>(null);
  const [ghostPts, setGhostPts] = useState<[number, number][] | null>(null);
  useEffect(() => {
    const k = tick?.game?.fetch?.k;
    if (!p.ghost || k === undefined) { if (!p.ghost) { r.current?.setGhost(null); setGhostPts(null); ghostOrder.current = null; } return; }
    if (ghostOrder.current === k) return;
    ghostOrder.current = k;
    void s.current?.query<{ order: number; points: [number, number][] } | null>('ghost').then((g) => { r.current?.setGhost(g?.points ?? null); setGhostPts(g?.points ?? null); });
  }, [p.ghost, tick?.game?.fetch?.k]); // eslint-disable-line react-hooks/exhaustive-deps

  // the wheel (and a touchpad pinch: ctrl + wheel) zooms COCO's camera, never the page (Gautham,
  // 2026-10-25: a pinch zoomed the whole page); a native listener, not passive, so it can prevent it
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const wheel = (e: WheelEvent) => { e.preventDefault(); r.current?.cam.zoom(e.ctrlKey ? Math.exp(e.deltaY * 0.01) : e.deltaY > 0 ? 1.1 : 1 / 1.1); setCam(r.current?.cam.mode ?? 'chase'); };
    c.addEventListener('wheel', wheel, { passive: false });
    return () => c.removeEventListener('wheel', wheel);
  }, []);
  // the browser can take the GPU away (WebGL context lost): say so, never leave a silent black screen
  const [glLost, setGlLost] = useState(false);
  useEffect(() => { const t = setInterval(() => setGlLost(!!r.current?.contextLost), 1000); return () => clearInterval(t); }, []);

  // a long tick is shown, never hidden: the model's clock waits with it (every timer is model time)
  useEffect(() => {
    if (!started) return;
    const t = setInterval(() => { const ss = s.current; setBusy(!!ss && !ss.paused && ss.stepAge() > 800); }, 200);
    return () => clearInterval(t);
  }, [started]);

  // GRAB's preview: Grasp Assist's own candidates near COCO, asked twice a second while idle
  useEffect(() => {
    if (!started || !world?.game.v3) return;
    let alive = true;
    const t = setInterval(async () => {
      const lt = s.current?.lastTick, objs = world.game.objects ?? [];
      if (!lt || lt.game?.assist?.phase !== 'idle') { if (cands.length) setCands([]); return; }
      const near = objs.some((o) => { const row = lt.game?.objects?.find((x) => x[0] === o.id); return row && row[4] === 'placed' && Math.hypot(row[1] - lt.pose[0], row[2] - lt.pose[1]) < 1.6; });
      if (!near) { setCands([]); return; }
      const res = await s.current!.query<{ rows: Candidate[] }>('preview');
      if (alive && res?.rows) {
        const was = cands.some((c) => !c.reason);
        setCands(res.rows);
        if (!was && res.rows.some((c) => !c.reason && (!hasCargoOrder(p.game) || c.object_id === cargoOrder(lt)?.[0]))) say('In range: tap GRAB');
      }
    }, 500);
    return () => { alive = false; clearInterval(t); };
  }, [started, world, cands]); // eslint-disable-line react-hooks/exhaustive-deps

  const order = cargoOrder(tick);
  const zones = world?.game.zones ?? [];
  const primary: Primary = useMemo(() => primaryAction({ game: p.game, tick, cands, zones, goal, auto, latched }), [p.game, tick, cands, zones, goal, auto, latched]);

  // the target glow and the drop zone glow follow the objective
  useEffect(() => {
    const rr = r.current;
    if (!rr || !tick) return;
    const a = tick.game?.assist;
    const target = hasCargoOrder(p.game) ? (a?.carried ? null : order?.[0] ?? null) : (primary.kind === 'grab' ? primary.target ?? null : a?.target ?? null);
    const stages = ['approach', 'align', 'reach'];
    rr.setTarget(target, a && stages.includes(a.phase) ? (stages.indexOf(a.phase) + 1) / (stages.length + 1) : null);
    rr.setDropZone(hasCargoOrder(p.game) ? order?.[1] ?? null : primary.kind === 'drop' ? primary.target ?? null : null, !!a?.carried);
  }, [tick, primary]); // eslint-disable-line react-hooks/exhaustive-deps

  const begin = () => {
    if (!modelReady || !sceneReady) return;
    // G1.13: on a phone, PLAY (a user gesture) asks for full screen and a landscape lock, as
    // M5's Play did (src/play/phone.ts); a refusal leaves the rotate card. Found on the real
    // Nothing Phone (1): without it Play stayed in the tab, 710 x 269 CSS px under the address bar.
    void enterPhonePlay();
    sound.current.unlock();
    r.current!.setGameCamera('chase');
    setCam('chase');
    s.current!.start();
    setStarted(true);
    if (!p.tutorialSeen) setTutorial(true);
  };

  const showStop = useCallback(() => {
    setLatched(true); setAuto(false);
    r.current?.setLed('stop');
    sound.current.stop(); haptic('stop', hapticsOn);
  }, [hapticsOn]);
  const stop = useCallback(() => {
    if (liveSrc.current) { liveSrc.current.stop(); return; }
    if (!s.current) return;
    s.current.stop();
    showStop();
  }, [showStop]);
  const release = useCallback(() => {
    holdDownTs.current = null;
    setHoldStart(null);
    if (liveSrc.current) { liveSrc.current.manual(); return; }
    s.current?.release();
    setLatched(false);
  }, []);

  /** R5.2: connect to COCO's ROS 2 stack (coco-ros2): the model pauses and LIVE ticks drive the views */
  const connectLive = (url: string, code: string, gateway?: string) => {
    liveSrc.current?.close();
    s.current?.pause();
    let L: LiveSource;
    try {
      L = new LiveSource(url, code, {
        onTick: (t, ranges) => onTickRef.current(t, ranges),
        // a failure's words come from onFailure (with the docker command), a disconnect's from disconnectLive: phases must not overwrite them
        onPhase: (ph, words) => {
          if (ph === 'failed' || ph === 'closed') return;
          setLiveWords(words);
          if (ph === 'live') {
            liveRosout.current = new Rosout();
            setLog([]);
            setLatched(L.latched); setLiveOn(true); setLiveSheet(false);
            say('LIVE: COCO\'s ROS 2 stack, running now. Tap or click the floor for a goal, then GO');
          }
        },
        onGraph: (g) => setLiveGraph({ publishers: new Map(g.publishers), subscribers: new Map(g.subscribers) }),
        onFailure: (f) => {
          if (f.kind === 'control') { setLiveWords(`Control: ${f.detail}`); return; }
          // R5.6: a public https page reaching localhost needs the visitor's permission; say so (Chrome reports a denial)
          let target = ''; try { target = new URL(url.includes('://') ? url : `ws://${url}`).hostname; } catch { /* the words without it */ }
          const ctx = { pageHost: window.location.hostname, pageSecure: window.location.protocol === 'https:', targetHost: target };
          // V7.2: a Codespace's forwarded port, not a local container: say what to check there
          if (target.endsWith('.app.github.dev')) {
            setLiveWords('Could not reach your Codespace. Check that it is still running (github.com/codespaces), that its terminal said ready, and that ports 8765 and 8766 are Public (PORTS tab). Running coco-codespace in its terminal prints a fresh link.');
            disconnectLive(false); return;
          }
          setLiveWords(failureWords(f, ctx)); disconnectLive(false);
          void navigator.permissions?.query({ name: 'local-network-access' as PermissionName })
            .then((st) => { if (f.kind === 'unreachable' && st.state === 'denied') setLiveWords(failureWords(f, { ...ctx, localNetwork: st.state })); })
            .catch(() => undefined);
        },
        onControl: (words) => { setLiveWords(words); say(words); if (/URDF refused|spawn/i.test(words)) setSpawnWords(words); },   // V7.5: a refused spawn is said where it was asked
        onSpawn: (res) => { const w = spawnResultWords(res); setSpawnWords(w); say(w); },
        onStop: (confirmed) => {
          if (liveSrc.current !== L) return;
          if (confirmed) showStop();
          else { setLatched(false); holdDownTs.current = null; setHoldStart(null); }
        },
      }, gateway);
    } catch (e) { setLiveWords(String(e)); if (started && !p.paused) s.current?.resume(); return; }
    liveSrc.current = L; L.connect(); setLiveWords('Connecting…');
  };
  /** V7.2: the visitor's own Codespace: its two forwarded ports over wss://, with the control code */
  const connectCodespace = (link: CodespaceLink) => {
    const u = codespaceUrls(link);
    connectLive(u.bridge, link.code, u.gateway);
    if (!link.code) setLiveWords('Connecting to your Codespace without a control code: you can watch, not drive.');
  };
  const spawnUrdf = (urdf: string, name: string) => {
    if (!liveSrc.current?.spawn(urdf, name)) { setSpawnWords('COCO\'s pose is not known yet; try again in a moment.'); return; }
    setSpawnWords(`Spawning ${name} in Gazebo…`);
  };
  /** V8.3: poll the Codespace's gateway; the model plays until it says welcome, then LIVE as before */
  const waitCodespace = (link: CodespaceLink, t0 = performance.now()) => {
    csWaiter.current?.stop();
    csWaiter.current = waitForCodespace(link, {
      onState: (w) => setCsWait({ w, t0 }),
      onReady: () => { csWaiter.current = null; setCsReady(link); },
    }, { startedMs: t0 });
  };
  /** V8.3: the visitor asked GitHub for a Codespace: only the time is known until its terminal's link arrives from the other tab */
  const startCodespaceWait = () => {
    const t0 = performance.now();
    csListen.current?.();
    setLiveSheet(false); setCsWait({ w: initialWait(), t0 });
    csListen.current = listenForLink((l) => { csListen.current?.(); csListen.current = null; waitCodespace(l, t0); }, isCodespaceTarget);
  };
  const stopWaiting = () => {
    csWaiter.current?.stop(); csWaiter.current = null; csListen.current?.(); csListen.current = null; setCsWait(null);
    setLiveWords('Stopped waiting. A Codespace keeps running, on your free hours, until its idle timeout: stop it at github.com/codespaces.');
  };
  // ?live=codespace&cs=…#code=… (the link a Codespace's terminal prints): forget the code's address; hand it to a waiting tab
  // if there is one (V8.3), else wait here (the stack may still be starting) and connect when its gateway answers.
  // ?live=codespace-wait (the guide's "Open a Codespace"): play the model and wait for the link from the other tab.
  // Both start when the page opens (not at PLAY), so the hand-over and the stages do not wait for the visitor.
  useEffect(() => {
    const link = parseCodespaceLink(location.search, location.hash);
    if (link) {
      forgetLinkInAddressBar();
      void offerLink(link).then((taken) => {
        if (taken) { setCsHandedOff(true); setLiveWords('Your other COCO Lab tab took this Codespace: it switches to LIVE there when ROS 2 is ready. You can close this tab.'); return; }
        waitCodespace(link);
      });
      return;
    }
    if (new URLSearchParams(location.search).get('live') === 'codespace-wait') startCodespaceWait();
  }, []);
  // LIVE begins only once Play has started (the gateway may answer while the title screen still shows)
  useEffect(() => { if (started && csReady) { const l = csReady; setCsReady(null); connectCodespace(l); } }, [started, csReady]);
  useEffect(() => { if (liveOn) setCsWait(null); }, [liveOn]);
  useEffect(() => () => { csWaiter.current?.stop(); csListen.current?.(); }, []);
  /** V6.5: ask the broker for a session; queue and start are shown in the sheet; READY connects like local LIVE */
  const tryHosted = async () => {
    if (!HOSTED_SESSIONS || hostedAbort.current) return;
    const ac = new AbortController(); hostedAbort.current = ac;
    const h = new HostedSession(HOSTED_SESSIONS.base); hosted.current = h;
    try {
      const end = await h.start(setHostedPhase, ac.signal);
      if (end.kind === 'ready') { setHostedLeft(end.remaining_s); connectLive(end.bridge, end.code, end.gateway); }
      else { hosted.current = null; setLiveWords(end.kind === 'refused' ? end.words : ''); }
    } catch { hosted.current = null; void h.end(); setHostedPhase(null); }
    finally { hostedAbort.current = null; }
  };
  const endHosted = () => { hostedAbort.current?.abort(); hostedAbort.current = null; void hosted.current?.end(); hosted.current = null; setHostedPhase(null); setHostedLeft(null); };
  // the time left while a hosted session runs (the broker's clock, polled; a poll also keeps the session alive)
  useEffect(() => {
    if (!liveOn || !hosted.current) return;
    const t = setInterval(() => { void hosted.current?.poll().then((tk) => {
      if (!tk) return;
      if (tk.state === 'ended') { setLiveWords(`The session ended (${tk.end_reason ?? 'time is up'}); you're in the browser model`); disconnectLive(false); endHosted(); }
      else setHostedLeft(tk.remaining_s ?? null);
    }); }, 5000);
    return () => clearInterval(t);
  }, [liveOn]);
  // ?live=hosted (the site's "Try it in real ROS 2" buttons): open the sheet and ask once
  useEffect(() => { if (started && HOSTED_SESSIONS && new URLSearchParams(location.search).get('live') === 'hosted') { setLiveSheet(true); void tryHosted(); } }, [started]);
  const disconnectLive = (byUser = true) => {
    const was = !!liveSrc.current;
    liveSrc.current?.close(); liveSrc.current = null;
    setLatched(s.current?.latched ?? false); holdDownTs.current = null; setHoldStart(null);
    setLog([...rosout.current.lines]);
    setLiveOn(false); setLiveGraph(null); leg.current = null; modelPath.current = null; setCmp(null); r.current?.setCompare(null, null);
    if (was && started && !p.paused) s.current?.resume();
    if (byUser) setLiveWords('Disconnected: back to the browser model (MODEL)');
    if (byUser && hosted.current) endHosted();
  };
  useEffect(() => () => { liveSrc.current?.close(); liveSrc.current = null; hostedAbort.current?.abort(); void hosted.current?.end(); }, []);
  // V6.5: closing or leaving the page ends a hosted session at once (DELETE with keepalive), so the slot is free
  // again and a reload from the same address is not refused for long (one session per address)
  useEffect(() => { const bye = () => { void hosted.current?.end(); }; window.addEventListener('pagehide', bye); return () => window.removeEventListener('pagehide', bye); }, []);

  /** R5.3: the same goal to the model, from the LIVE robot's pose now (an R1 experiment run in this worker) */
  const c_live = () => leg.current?.path ?? null;
  const startCompare = (goalXY: [number, number]) => {
    const lt = liveSrc.current?.lastTick;
    const worldId = MODEL_WORLD[p.world];
    if (!lt || !worldId || !s.current) return;
    // the same start for both: where Nav2 believes COCO is (the map frame both plan in); truth is reported beside it
    const start = lt.pose as [number, number, number];
    leg.current = new LiveLeg(goalXY, start, lt.t_world);
    modelPath.current = null;
    setCmp({ goal: goalXY, model: null, modelNote: 'MODEL: running the same goal…', live: leg.current.side() });
    const frames: { truth: [number, number, number] }[] = [];
    const w = s.current.client.worker;
    const onMsg = (m: MessageEvent) => { const d = m.data as { type: string; frames?: { truth: [number, number, number] }[] }; if (d.type === 'experiment_frames' && d.frames) frames.push(...d.frames); };
    w.addEventListener('message', onMsg);
    s.current.client.experiment<{ status: string; metrics: Record<string, number | null> }[]>('replay', JSON.stringify(modelSpec(worldId, start, goalXY)), worldId, [0])
      .then((recs) => { const m = modelSide(recs?.[0] ?? null, frames); modelPath.current = m?.path ?? null; setCmp((c) => (c && c.goal === goalXY ? { ...c, model: m } : c)); r.current?.setCompare(modelPath.current, c_live()); })
      .catch((e) => setCmp((c) => (c && c.goal === goalXY ? { ...c, modelNote: `MODEL: could not run (${String(e).slice(0, 120)})` } : c)))
      .finally(() => w.removeEventListener('message', onMsg));
  };

  const doPrimary = () => {
    const ss = s.current;
    if (!ss || latched) return;
    sound.current.unlock();
    if (primary.kind === 'grab') { ss.grasp(primary.target); haptic('tick', hapticsOn); }
    else if (primary.kind === 'drop') { ss.grasp(); haptic('tick', hapticsOn); }
    else if (primary.kind === 'go' && goal) { if (liveSrc.current) { liveSrc.current.goal(goal[0], goal[1]); startCompare(goal); } else ss.goal(goal[0], goal[1]); setAuto(true); }
    else { say(primary.why ?? 'Nothing to do here'); sound.current.refuse(); }
  };

  const toggleAuto = async () => {
    const ss = s.current;
    if (!ss || latched) return;
    if (liveSrc.current) {                       // LIVE: Nav2 drives to the goal; leaving AUTO hands the stick back
      if (auto) { liveSrc.current.manual(); setAuto(false); say('Manual: you drive (LIVE)'); return; }
      if (!goal) { say('Set a goal on the map first'); return; }
      liveSrc.current.goal(goal[0], goal[1]); startCompare(goal); setAuto(true); say('AUTO: Nav2 to the goal (LIVE)'); return;
    }
    if (auto) { ss.manual(); setAuto(false); say('Manual: you drive'); return; }
    if (hasCargoOrder(p.game)) {
      const gTo = await ss.query<{ x: number; y: number; why: string } | null>('auto_goal');
      if (!gTo) { say('No path for the planner from here'); return; }
      ss.goal(gTo.x, gTo.y); setGoal([gTo.x, gTo.y]); r.current?.setGoal([gTo.x, gTo.y]);
      say(gTo.why === 'drop' ? 'AUTO: to the drop zone' : p.game === 'fetch_colour' ? `AUTO: to the ${p.colour ?? 'red'} rod` : 'AUTO: to the next pick');
    } else if (goal) ss.goal(goal[0], goal[1]);
    else { say('Set a goal on the map first'); return; }
    setAuto(true);
  };

  const setGoalAt = (x: number, y: number) => {
    setGoal([x, y]);
    r.current?.setGoal([x, y]);
    setMapOpen(false);
    say('Goal set: tap GO or AUTO');
  };

  const cycleCam = () => { const m = r.current!.cam.next(); setCam(m); say(m === 'chase' ? 'Chase camera' : m === 'tactical' ? 'Tactical view' : 'Free orbit'); };

  const finish = async () => {
    const ss = s.current!;
    ss.pause();
    // the reference card for this shift (committed M6 reference runs); no reference, no stars
    const refs = await fetch(`${BASE}generated/g1/references.json`, { credentials: 'omit' }).then((x) => x.json()).catch(() => null) as { fetch_rush?: Record<string, unknown> } | null;
    // (a round -- Fetch Rush rules 2+ or Fetch by colour -- carries its own reference; the glue uses that)
    const reference = p.game === 'fetch_rush' ? refs?.fetch_rush?.[String(p.seed)] ?? null : null;
    const [card, rec] = await Promise.all([ss.query<{ card: Record<string, unknown>; stars: number | null; reference: Record<string, unknown> | null }>('stars', reference), ss.query<Record<string, unknown>>('record')]);
    const w = ss.world;
    const inset = w && occ.current && w.game.round ? { map: { width: w.width, height: w.height, resolution: w.resolution, origin: w.origin }, occupancy: occ.current,
      planned: w.game.round.routes, driven: recorder.current.frames.filter((_, k) => k % 3 === 0).map((f) => [f.pose[0], f.pose[1]] as [number, number]) } : undefined;
    const ghost = stackGhost.current;
    const stack = ghost ? { driving_s: ghost.driving_s, driven_m: ghost.driven_m, legs: ghost.legs.map((l) => ({ id: l.id, status: l.status })), not: ghost.not } : undefined;
    const planner = w?.game.round ? { route_m: w.game.round.ghost_m.reduce((a, b) => a + b, 0), reference_time_s: w.game.round.reference_time_s } : undefined;
    p.onResult({ game: p.game, seed: p.seed, world: p.world, card: card?.card ?? null, stars: card?.stars ?? null, reference: card?.reference ?? null, record: rec, objects: ss.world?.game.objects, inset,
      driven_m: recorder.current.frames.reduce((acc, f, k, a) => acc + (k ? Math.hypot(f.pose[0] - a[k - 1].pose[0], f.pose[1] - a[k - 1].pose[1]) : 0), 0), planner, stack });
  };

  // keyboard: WASD/arrows drive; G grab; F auto; C camera; V vision; Space STOP; R release; M map; N restart; Esc pause
  useEffect(() => {
    const keyMap: Record<string, string> = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' };
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target instanceof Element && e.target.closest('input,select,textarea,dialog')) return;
      if (e.code === 'Space') {
        if (e.target instanceof Element && e.target.closest('button,summary')) return;
        e.preventDefault();
        if (!latched) stop();
        return;
      }
      if (e.code === 'Escape') { e.preventDefault(); if (mapOpen) setMapOpen(false); else p.onPause(); return; }
      if (!started || p.paused) return;
      if (keyMap[e.code]) { e.preventDefault(); if (!e.repeat && !held.current.size) perf.driveInput(e.timeStamp); held.current.add(keyMap[e.code]); sound.current.unlock(); return; }
      if (e.repeat) return;
      if (e.code === 'KeyN' && !liveOn) p.onRetry();
      else if (e.code === 'KeyG' || e.code === 'KeyE') doPrimary();
      else if (e.code === 'KeyF') void toggleAuto();
      else if (e.code === 'KeyC') { if (view === 'game') cycleCam(); }
      else if (e.code === 'KeyV' || e.code === 'KeyX') toggleView();
      else if (e.code === 'KeyR' && latched) release();
      else if (e.code === 'KeyP') setPanels((x) => !x);
      else if (e.code === 'KeyM') setMapOpen((m) => !m);
    };
    const up = (e: KeyboardEvent) => { if (keyMap[e.code]) { held.current.delete(keyMap[e.code]); if (!held.current.size) perf.driveRelease(); } };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  });

  /** R5.2: every drive input, to the model or (LIVE) to COCO's coco.v1 gateway, scaled to the robot's teleop limits */
  const driveCmd = (f: number, t: number) => {
    const L = liveSrc.current;
    if (!L) { s.current?.drive(f, t); return; }
    const lim = (s.current?.world?.limits ?? {}) as Record<string, number>;
    const sent = L.drive(f * (lim.teleop_linear ?? 0.5), t * (lim.teleop_angular ?? 1.2));
    // STOP latched in Gazebo (yours, or the gateway's when the last driver left): say how to release, at most every 4 s
    if (!sent && (f || t) && performance.now() - stopHint.current > 4000) { stopHint.current = performance.now(); say('STOP is on in Gazebo: hold STOP to release it, then drive (LIVE)'); }
  };
  const stopHint = useRef(-1e9);
  const lastKeys = useRef('');
  const applyHeld = () => {
    const h = held.current, ss = s.current;
    if (!ss || !started) return;
    const k = [...h].sort().join('');
    if (k === lastKeys.current && stick.current[0] === 0 && stick.current[1] === 0) return;
    if (stick.current[0] !== 0 || stick.current[1] !== 0) return;
    lastKeys.current = k;
    const f = (h.has('f') ? 1 : 0) - (h.has('b') ? 1 : 0), t = (h.has('l') ? 1 : 0) - (h.has('r') ? 1 : 0);
    if (f || t) setAuto(false);
    driveCmd(f, t);
  };

  // gamepad: left stick drives, triggers scale throttle and brake; A grab, X auto, Y camera, B STOP, Start pause
  const pads = useRef<boolean[]>([]);
  const pollGamepad = () => {
    const gp = navigator.getGamepads?.().find((x) => x);
    if (!gp || !s.current || !started) return;
    const b = gp.buttons.map((x) => x.pressed);
    const edge = (i: number) => b[i] && !pads.current[i];
    if (edge(1)) { if (!(liveSrc.current ? liveSrc.current.latched : s.current.latched)) stop(); else release(); }
    if (edge(9)) p.onPause();
    if (!p.paused) {
      if (edge(0)) doPrimary();
      if (edge(2)) void toggleAuto();
      if (edge(3)) cycleCam();
      const ax = Math.abs(gp.axes[0]) > 0.12 ? gp.axes[0] : 0, ay = Math.abs(gp.axes[1]) > 0.12 ? gp.axes[1] : 0;
      const rt = gp.buttons[7]?.value ?? 0, lt = gp.buttons[6]?.value ?? 0;
      const fwd = rt > 0.05 || lt > 0.05 ? rt - lt : -ay;
      if (ax || ay || rt > 0.05 || lt > 0.05) { if (!stick.current[0] && !stick.current[1]) perf.driveInput(); stick.current = [fwd, -ax]; driveCmd(fwd, -ax); }
      else if (stick.current[0] || stick.current[1]) { stick.current = [0, 0]; perf.driveRelease(); driveCmd(0, 0); }
    }
    pads.current = b;
  };

  const onSlow = (fps: number) => {
    if (!isPhone()) return;
    const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    const now: PlaySettings = { quality: p.tier, phone120: readPref('phone120', false, isBool) };
    const rec = recommendedSettings(coarse);
    if (heavier(now, rec)) setRecommend({ fps, to: rec });
  };
  live.current = { pollGamepad, applyHeld, watching: started && !p.paused, onSlow };

  // canvas: mouse drag orbits, wheel zooms, a click on the floor sets a goal (desktop); two fingers orbit and pinch
  const touches = useRef(new Map<number, { x: number; y: number; x0: number; y0: number; t0: number }>());
  const onCanvasDown = (e: React.PointerEvent) => {
    canvas.current!.setPointerCapture(e.pointerId);
    touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: performance.now() });
  };
  const onCanvasMove = (e: React.PointerEvent) => {
    const t = touches.current.get(e.pointerId);
    if (!t || !r.current) return;
    const dx = e.clientX - t.x, dy = e.clientY - t.y;
    const all = [...touches.current.values()];
    const sim = r.current.view === 'sim';
    if (all.length === 2) {
      const [a, b] = all;
      const before = Math.hypot(a.x - b.x, a.y - b.y);
      t.x = e.clientX; t.y = e.clientY;
      const after = Math.hypot(all[0].x - all[1].x, all[0].y - all[1].y);
      if (before > 0) r.current.cam.zoom(before / Math.max(1, after));
      // SIM (RViz's Orbit view): two fingers pan; GAME: they orbit, as in G1
      if (sim) r.current.cam.pan(dx / 2, dy / 2); else r.current.cam.drag(dx / 2, dy / 2);
    } else {
      t.x = e.clientX; t.y = e.clientY;
      if (Math.hypot(e.clientX - t.x0, e.clientY - t.y0) > 6) {
        if (sim && (e.shiftKey || (e.buttons & 2) || (e.buttons & 4))) r.current.cam.pan(dx, dy);   // RViz: right / middle / shift drag
        else r.current.cam.drag(dx, dy);
      }
    }
    setCam(r.current.cam.mode);
  };
  const onCanvasUp = (e: React.PointerEvent) => {
    const t = touches.current.get(e.pointerId);
    touches.current.delete(e.pointerId);
    if (!t || !r.current || !started) return;
    // V3 (audit A-P1-4): a short tap sets a goal with a finger or a pen too (it was mouse only; a drag still looks around)
    const slop = e.pointerType === 'mouse' ? 5 : 10;
    if (touches.current.size === 0 && Math.hypot(e.clientX - t.x0, e.clientY - t.y0) < slop && performance.now() - t.t0 < 400) {
      const at = r.current.pick(e.clientX, e.clientY);
      if (at) setGoalAt(at[0], at[1]);
    }
  };

  // STOP: down stops at once (any finger, any time); latched, a HOLD releases it
  const stopDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    if (!s.current) return;
    if (!(liveSrc.current?.latched ?? s.current.latched)) { stop(); return; }
    holdDownTs.current = e.timeStamp;
    setHoldStart(performance.now());
  };
  // the finger came up: release if it was down long enough by the input's own times, even if the timer has not run
  const stopUp = (e: React.PointerEvent) => {
    if (heldLongEnough(holdDownTs.current, e.timeStamp)) { release(); return; }
    holdDownTs.current = null;
    setHoldStart(null);
  };
  const stopCancel = () => { holdDownTs.current = null; setHoldStart(null); };
  useEffect(() => {
    if (holdStart === null) return;
    // V8 close: release only from a timer that ran on time; a late one found the page stalled with the finger's
    // lift possibly queued behind it, so it looks again shortly (a lift decides by its timestamps; game/hold.ts)
    let t: ReturnType<typeof setTimeout> | undefined;
    const arm = (ms: number) => {
      const dueAt = performance.now() + ms;
      t = setTimeout(() => {
        const d = holdTimerDecision(dueAt, performance.now(), holdDownTs.current !== null);
        if (d === 'release') release(); else if (d === 'recheck') arm(HOLD_RECHECK_MS);
      }, ms);
    };
    arm(STOP_HOLD_MS);
    return () => clearTimeout(t);
  }, [holdStart, release]);

  const fr = tick?.game?.fetch;
  const v = tick?.v ?? 0;
  const vmax = (world?.limits as Record<string, number> | undefined)?.teleop_linear ?? 0.5;
  const mode = latched || tick?.source === 'stop' ? 'stopped' : tick?.source === 'teleop' ? 'manual' : tick?.source === 'planner' || tick?.source === 'mission' ? 'auto' : 'idle';
  const angle = Math.PI * Math.min(1, Math.abs(v) / vmax);
  const marks: MapMarks = {
    pose: tick?.pose ?? null,
    plan: tick?.plans.length ? tick.plans[tick.plans.length - 1].waypoints : [],
    target: (() => { const o = order?.[0] ? tick?.game?.objects?.find((x) => x[0] === order[0]) : null; return o && !tick?.game?.assist?.carried ? [o[1], o[2]] as [number, number] : null; })(),
    drop: (() => { const z = order?.[1] ? zones.find((x) => x.id === order[1]) : null; return z ? { min: [z.center[0] - z.size[0] / 2, z.center[1] - z.size[1] / 2] as [number, number], max: [z.center[0] + z.size[0] / 2, z.center[1] + z.size[1] / 2] as [number, number] } : null; })(),
    goal,
    actors: (tick?.game?.actors ?? []).map((a) => [a[1], a[2]] as [number, number]),
    ghost: ghostPts ?? undefined,
    targets: actView?.setup.bay ? [{ xy: [actView.setup.bay.x, actView.setup.bay.y], state: actView.done ? 'done' : 'next' }]
      : actView?.setup.points?.map((xy, k) => ({ xy, state: k < (actView.next ?? 0) ? 'done' as const : k === (actView.next ?? 0) ? 'next' as const : 'later' as const })),
    fog: actView?.setup.roomMask && actView.seen ? { mask: actView.setup.roomMask, seen: actView.seen, version: Math.floor((actView.seenCount ?? 0) / 150) } : undefined,
  };
  const desktop = typeof window !== 'undefined' && window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;
  const guidedPlay = useMemo(() => following('play'), []);
  const loadIndex = Math.max(0, LOAD_STAGES.findIndex((x) => x.id === stage));

  return <div className={`g1 g1-play coco-play ${view === 'sim' ? 'is-sim' : ''} ${panels ? 'has-panels' : ''} ${portraitOk ? 'portrait-ok' : ''}`} data-g1="play" data-testid="arena" data-ready="false" data-view={view}>
    <canvas ref={canvas} className="g1-canvas" data-testid="arena-canvas" data-scene-ready={sceneReady ? 'true' : 'false'} tabIndex={0}
      onPointerDown={onCanvasDown} onPointerMove={onCanvasMove} onPointerUp={onCanvasUp} onPointerCancel={onCanvasUp} onContextMenu={(e) => e.preventDefault()}
      aria-label="COCO's world. Drive with WASD or the left thumb; click the floor for a goal" />
    {!started && <section className="g1-screen" data-testid="g1-loading" style={{ justifyContent: 'flex-end' }}>
      <PathStep intent="play" step="Play · Start Free Drive" />
      <div className="g1-eyebrow">{modelReady ? 'COCO IS AWAKE' : `GETTING COCO READY · STEP ${Math.min(loadIndex + 1, LOAD_STAGES.length)} OF ${LOAD_STAGES.length}`}</div>
      <div className="g1-loading-bar">
        <div className="g1-bar" role="progressbar" aria-valuemin={0} aria-valuemax={LOAD_STAGES.length} aria-valuenow={modelReady ? LOAD_STAGES.length : loadIndex}><i style={{ width: `${(modelReady ? 1 : loadIndex / LOAD_STAGES.length) * 100}%` }} /></div>
        <div className="g1-stages">{LOAD_STAGES.map((x, k) => <span key={x.id} className={modelReady || k < loadIndex ? 'done' : k === loadIndex ? 'now' : ''}>{modelReady || k < loadIndex ? '✓' : k === loadIndex ? '●' : '○'} {x.label}</span>)}</div>
      </div>
      <p className="g1-tip g1-glass">{p.game === 'rush_hour' ? 'Take the canister to Dispatch. Stop and watch for forklifts before you cross a lane.' : <>💡 {TIPS[tip]}</>}</p>
      <HelpButton area="play" className="g1-icon g1-glass game-menu-help" />
      <button className="g1-big" data-testid="g1-play" onClick={begin} disabled={!modelReady || !sceneReady}>▶ PLAY</button>
      {(!sceneReady || !modelReady) && <p className="g1-eyebrow">{sceneReady ? 'Drag to look around' : 'Loading the world'}</p>}
      {csHandedOff && <p className="g1-tip g1-glass" data-testid="v8-handed" role="status">Your other COCO Lab tab took this Codespace: it switches to LIVE there when ROS 2 is ready. You can close this tab.</p>}
      {csWait && !csHandedOff && <p className="g1-tip g1-glass" data-testid="v8-wait-title" role="status">Your Codespace is starting: {STAGE_WORDS[csWait.w.stage]}. Press PLAY to drive the browser model (MODEL) meanwhile; Play switches to LIVE by itself.</p>}
      {error && <p role="alert" className="g1-note" style={{ color: 'var(--g1-danger)' }}>{error}</p>}
      {!readyToPlay && (slowStart || error) && <div className="g1-menu g1-glass">
        {!error && <p role="status">The robot is still loading. You can wait here or try again.</p>}
        <button onClick={p.onRetry}>Try again</button>
        <a href={BASE + '?view=play'}>Back to games</a>
      </div>}
    </section>}
    {started && <div className="g1-safe">
      <FloatJoystick enabled={!latched && !p.paused} hint={desktop ? 'WASD / ARROWS' : 'DRAG TO DRIVE'} onChange={(f, t) => { if ((f || t) && !stick.current[0] && !stick.current[1]) perf.driveInput(); else if (!f && !t) perf.driveRelease(); stick.current = [f, t]; if (f || t) setAuto(false); driveCmd(f, t); }} />
      {world && occ.current && <Minimap world={world} occupancy={occ.current} marks={marks} headingUp={false} onOpen={() => setMapOpen(true)} />}
      <div className="g1-pill g1-glass" data-testid="objective">{p.game === 'fetch_colour'
        ? fr ? <><span className="g2-colour-dot" data-colour={p.colour ?? 'red'} aria-hidden /><span data-testid="colour-objective">{fr.deliveries ? `DELIVERED THE ${(p.colour ?? 'red').toUpperCase()} ROD` : colourObjective(p.colour ?? 'red', !!tick?.game?.assist?.carried, world?.game.colour?.drop_label)}</span><span className="sep">·</span><span className={`num${fr.seconds - fr.t < 30 ? ' low' : ''}`}>⏱ {fmt(fr.seconds - fr.t)}</span>{fr.contacts > 0 && <><span className="sep">·</span><span className="num">✖ {fr.contacts}</span></>}</> : <span>FETCH BY COLOUR · {colourChip(p.colour ?? 'red')}</span>
        : p.game === 'rush_hour'
          ? <span>Rush Hour · {tick?.game?.assist?.carried ? 'Take it to dispatch' : 'Pick up the canister'} · {tick?.game?.rush?.contacts ?? 0} contacts</span>
        : p.game === 'fetch_rush'
        ? fr ? <><span>DELIVER {fr.deliveries}/{fr.orders}</span><span className="sep">·</span><span className={`num${fr.seconds - fr.t < 30 ? ' low' : ''}`}>⏱ {fmt(fr.seconds - fr.t)}</span>{fr.contacts > 0 && <><span className="sep">·</span><span className="num">✖ {fr.contacts}</span></>}</> : <span>FETCH RUSH</span>
        : <><span>{guidedPlay ? 'You are here · Free Drive' : 'FREE DRIVE'}</span><span className="sep">·</span><span>{p.custom ? String(p.custom.spec.title ?? 'EDITOR LEVEL').toUpperCase() : p.world === 'depot' ? 'DEPOT' : 'PROVING GROUND'}</span></>}</div>
      <HelpButton area="play" className="g1-icon g1-glass g1-drive-help" beforeOpen={() => { if (!p.paused && !liveOn) p.onPause(); }} />
      <div className="g1-top-right">
        <button className="g1-icon g1-glass" data-testid="g1-pause" aria-label="Pause (Esc)" onClick={p.onPause}><Pause size={20} />{desktop && <kbd>ESC</kbd>}</button>
        {p.game === 'free' && <button className={`g1-icon g1-glass ${challenges || actView ? 'is-on' : ''}`} data-testid="v6-challenges-button" aria-pressed={challenges} aria-label="Challenges in this world" onClick={() => setChallenges((x) => !x)}><Flag size={20} /></button>}
        {p.game === 'free' && <button className={`g1-icon g1-glass ${liveOn ? 'is-on' : ''}`} data-testid="r5-live-button" aria-pressed={liveOn} aria-label={liveOn ? 'ROS 2: LIVE (connected)' : 'Connect to ROS 2 (LIVE)'} onClick={() => setLiveSheet((x) => !x)}><Plug size={20} /></button>}
        <button className={`g1-icon g1-glass ${panels ? 'is-on' : ''}`} data-testid="g2-panels-button" aria-pressed={panels} aria-label="ROS 2 panels (P): displays, graph, topic echo, plot (model)" onClick={() => setPanels((x) => !x)}><Network size={20} />{desktop && <kbd>P</kbd>}</button>
        <ViewSwitch view={view} desktop={!!desktop} onView={(v) => { setView(v); if (v !== view) say(v === 'sim' ? 'SIM: the same moment, as RViz would show it (model)' : 'GAME view'); }} />
      </div>
      {view === 'sim' && (liveOn
        ? <p className="g2-sim-caption g1-glass" data-testid="g2-sim-caption">SIM · RViz-style view of COCO's ROS 2 stack, running now <b>LIVE</b> (Gazebo simulation)<span className="g2-sim-frame"> · Fixed Frame: map</span></p>
        : <p className="g2-sim-caption g1-glass" data-testid="g2-sim-caption">SIM · RViz-style view of the browser model <b>MODEL</b><span className="g2-sim-frame"> · Fixed Frame: map</span>{p.game === 'free' && <> · <button className="link" data-testid="r5-sim-connect" onClick={() => setLiveSheet(true)}>Connect to ROS 2</button></>}</p>)}
      <button className="g1-chip g1-glass" data-testid="r5-evidence-chip" onClick={() => setInfo((x) => !x)} aria-expanded={info} aria-label="What is real here"><Info size={11} style={{ verticalAlign: '-2px' }} /> {liveOn ? 'LIVE · ROS 2 in Gazebo' : 'MODEL · kinematic'}</button>
      {!liveOn && <ModelLine where="play" onRun={p.game === 'free' ? () => setLiveSheet(true) : undefined} />}
      {csWait && !liveOn && !liveSheet && <CodespaceWait wait={csWait.w} startedAt={csWait.t0} onCancel={stopWaiting} />}
      {cmp && !liveSheet && <section className="g1-sheet g1-glass r5-compare" data-testid="r5-compare" aria-label="Model vs LIVE: the same goal from the same start">
        <h3>MODEL vs LIVE <small>same goal, same start</small></h3>
        <p data-testid="r5-compare-model"><span className="r5-dot" style={{ background: '#a78bfa' }} aria-hidden /> {sideWords(cmp.model, cmp.modelNote)}</p>
        <p data-testid="r5-compare-live"><span className="r5-dot" style={{ background: '#f59e0b' }} aria-hidden /> {sideWords(cmp.live, 'LIVE: driving…')}</p>
        <p className="r5-note">Start: where Nav2 believes COCO is (AMCL), in the map frame both plan in.</p>
        <p className="r5-note">Both times are simulated seconds: the model's, and Gazebo's. The MODEL is a Workbench experiment run (kinematic, Regulated Pure Pursuit); LIVE is Nav2 with RPP in your container.</p>
        <button className="x" aria-label="Close the comparison" onClick={() => { setCmp(null); modelPath.current = null; r.current?.setCompare(null, null); }}>✕</button>
      </section>}
      {actView && <ActivityCard a={actView} live={liveOn} onRestart={() => setAskedAct((x) => (x ? { id: x.id, k: x.k + 1 } : x))} onEnd={endActivity}
        onNext={() => setChallenges(true)} world={p.custom ? null : p.world} />}
      {challenges && <ChallengeSheet world={p.world} custom={!!p.custom} current={actView?.id ?? null} live={liveOn}
        onStart={(id) => { setChallenges(false); setAskedAct((x) => ({ id, k: (x?.k ?? 0) + 1 })); }} onClose={() => setChallenges(false)} />}
      {liveSheet && <LiveConnect on={liveOn || !!liveSrc.current} words={liveWords} level={p.world === 'depot' ? 'Depot (--level depot)' : 'Proving Ground (--level arena)'}
        onConnect={connectLive} onDisconnect={() => disconnectLive(true)} onClose={() => setLiveSheet(false)}
        hosted={HOSTED_SESSIONS ? { phase: hostedPhase, left: hostedLeft, onTry: () => void tryHosted(), onCancel: endHosted } : undefined}
        onCodespace={(l) => { setLiveSheet(false); waitCodespace(l); }} onCodespaceOpened={startCodespaceWait}
        spawn={{ onSpawn: spawnUrdf, words: spawnWords }} />}
      {info && <div className="g1-sheet g1-glass" role="note">
        <h3>WHAT IS REAL HERE</h3>
        {liveOn && <p data-testid="r5-info-live"><b>LIVE · ROS 2 in Gazebo.</b> COCO is driven by its full ROS 2 stack (Jazzy, Nav2, cmd_vel_arbiter), running now in your coco-ros2 container: a simulation, never hardware. The world drawn here is COCO Lab's model of the same level; the robot, scan and plan are the stack's.</p>}
        <p><b>MODEL · kinematic.</b> COCO is driven by the Arena model (coco_lab, in your browser): planar kinematics with the robot's real speed and acceleration limits, its real LiDAR geometry. No physics engine; nothing tips or slips.</p>
        {world?.game.v3 && <p><b>MODEL · MoveIt-style.</b> Grasp Assist decides each pick from COCO's own reach envelope and gripper limits. Two fingers and a magnet; the magnet holds.</p>}
        {p.game === 'fetch_colour' && <p><b>SIMPLIFIED.</b> Here COCO is handed the {p.colour ?? 'red'} rod's id; in COCO's real stack (Gazebo) the camera found the rod by its colour (target_finder).</p>}
        {isFetch(p.game) && <p><b>Game rules are not physics.</b> Orders, timer and stars are scoring rules (GAMES.md); stars compare with the reference bot's run.</p>}
        <p>No physical robot exists. Recorded ROS 2 runs in Gazebo (STACK) are in Workbench › Recordings.</p>
      </div>}
      <section className="g1-gauge" data-testid="speed"><svg viewBox="0 0 150 66" aria-hidden><path d="M20 62 A55 55 0 0 1 130 62" stroke="#2A3344" strokeWidth="7" fill="none" strokeLinecap="round" />
        {Math.abs(v) > 0.002 && <path d={`M20 62 A55 55 0 0 1 ${(75 - 55 * Math.cos(angle)).toFixed(2)} ${(62 - 55 * Math.sin(angle)).toFixed(2)}`} stroke={v < 0 ? '#22D3EE' : '#FF7A1A'} strokeWidth="7" fill="none" strokeLinecap="round" />}</svg>
        <div className="v num">{Math.abs(v).toFixed(2)}<small>m/s{v < -0.002 ? ' ◂' : ''}</small></div><span className={`g1-mode ${mode}`} data-testid="mode-chip">{mode.toUpperCase()}</span></section>
      <TelemetryStrip s={tick ? strip(tick) : null} live={liveOn} rtf={liveOn ? clock.current.rtf() : null}
        gap={liveOn ? truthGap(liveSrc.current?.welcome?.config?.truth_frame, tick?.truth, tick?.pose) : null} />
      {panels && <Panels tab={panelTab} onTab={setPanelTab} onClose={() => setPanels(false)} displays={displays} onDisplays={changeDisplays}
        info={world?.game.ros ?? null} stats={stats.current} recorder={recorder.current} frame={recorder.current.frames[recorder.current.frames.length - 1] ?? null}
        map={world ? { width: world.width, height: world.height, resolution: world.resolution, origin: world.origin } : null} occupancy={occ.current} goal={planGoal.current}
        echo={echo} onEcho={(topic) => { setEcho(topic); setPanelTab('echo'); }} live={liveOn ? { graph: liveGraph } : null} />}
      {desktop && view === 'sim' && !liveOn && <GazeboBar clock={clock.current} now={performance.now()} />}
      <RosoutConsole lines={log} live={liveOn} />
      <button className={`g1-btn g1-primary ${primary.enabled ? (primary.kind === 'drop' ? 'is-drop' : '') : 'is-grey'}`} data-testid="hud-primary" aria-disabled={!primary.enabled} onClick={doPrimary}
        aria-label={`${primary.label}${primary.why ? `: ${primary.why}` : ''} (G)`}>
        {primary.progress !== undefined && <span className="ring" style={{ background: `conic-gradient(var(--g1-safe) 0 ${Math.round(primary.progress * 100)}%, transparent ${Math.round(primary.progress * 100)}%)` }} />}
        <span>{primary.kind === 'drop' ? <PackageCheck className="ic" size={24} /> : primary.kind === 'go' ? <Navigation2 className="ic" size={24} /> : <Hand className="ic" size={24} />}{primary.label}{!primary.enabled && primary.why && <span className="why">{primary.why}</span>}{desktop && <kbd>G</kbd>}</span>
      </button>
      <button className={`g1-btn g1-small g1-auto ${auto ? 'is-on' : ''}`} data-testid="hud-autonomy" aria-pressed={auto} onClick={() => void toggleAuto()} aria-label="AUTO (F): the planner drives"><span><Route className="ic" size={20} />AUTO{desktop && <kbd>F</kbd>}</span></button>
      <button className="g1-btn g1-small g1-cam" data-testid="hud-camera" onClick={cycleCam} aria-label={`Camera (C): ${cam}`}><span><Camera className="ic" size={20} />CAM{desktop && <kbd>C</kbd>}</span></button>
      {busy && <p className="g1-busy g1-glass" role="status" data-testid="g1-busy">COCO's planner is computing… <small>(the clock waits)</small></p>}
      {toast && !p.paused && <p key={toast.key} className="g1-toast g1-glass" role="status">{toast.text}</p>}
      {stackGhost.current && <p className="g2-race g1-glass" data-testid="g2-race-chip">RACING Nav2 · <b>STACK</b> recording (Gazebo, driving only — no grasp)</p>}
      {recommend && <div className="g2-recommend g1-glass" role="status" data-testid="g2-recommend">
        <span>Drawing {recommend.fps.toFixed(0)} fps on your saved settings.</span>
        <button className="go" onClick={() => { const to = recommend.to; setRecommend(null); p.onRecommended?.(to); }}>Switch to recommended settings<small>{recommend.to.quality} quality · 60 fps cap · restarts this run</small></button>
        <button className="x" aria-label="Keep my settings" onClick={() => setRecommend(null)}>✕</button>
      </div>}
      {flash && <div key={flash.key} className={`g1-flash ${flash.side}`} />}
      {p.showPerf && <details className="g1-perf g1-glass"><summary>perf</summary>{perfText}</details>}
    </div>}
    {/* STOP: always visible, never covered: its own top layer above every overlay (the rotate card carries its own) */}
    {createPortal(<div className={`g1 g1-stop-layer ${portraitOk ? 'portrait-ok' : ''}`}><button className={`g1-stop ${latched ? 'is-latched' : ''}`} data-testid={latched ? 'hud-release' : 'hud-stop'} onPointerDown={stopDown}
      onPointerUp={stopUp} onPointerCancel={stopCancel} onPointerLeave={stopCancel} onClick={(e) => { if (e.detail === 0) { if (latched) release(); else stop(); } }}
      aria-label={latched ? 'STOPPED: hold to release (R)' : 'STOP (Space)'}>
      <span>{latched ? 'HOLD' : 'STOP'}{desktop && <kbd>{latched ? 'R' : 'SPACE'}</kbd>}</span>
      {holdStart !== null && <i className="hold" style={{ width: '100%', transition: `width ${STOP_HOLD_MS}ms linear` }} />}
    </button></div>, document.body)}
    {glLost && <section className="g1-screen dim" data-testid="g1-gl-lost" role="alert" style={{ position: 'fixed', zIndex: 30 }}>
      <div className="g1-eyebrow">THE 3D VIEW STOPPED</div>
      <p className="g1-note">The browser took the graphics (GPU) away from this page, so the 3D view went black. It usually comes back by itself in a moment. If it does not, reload: the run restarts.</p>
      <nav className="g1-menu"><button className="main" onClick={() => window.location.reload()}>RELOAD</button><a href={`${BASE}?view=play`}>GAMES</a></nav>
    </section>}
    {mapOpen && world && occ.current && <TacticalMap world={world} occupancy={occ.current} marks={marks} onGoal={setGoalAt} onClose={() => setMapOpen(false)} />}
    {tutorial && <Tutorial desktop={!!desktop} onDone={finishTutorial} />}
    <section className="g1-rotate"><Navigation2 size={32} /><h2>Rotate your phone</h2><p className="g1-note">COCO has room to play in landscape.</p>
      {/* G1.13: on the real Nothing Phone (1) the card covered PLAY, so nothing could ask for full
          screen; this tap can (a user gesture): full screen + a landscape lock, then the game starts.
          A browser that refuses (iPhone Safari) leaves this card, as before. */}
      <button className="g1-big small" data-testid="g1-rotate-play" onClick={() => { void enterPhonePlay(); if (!started) begin(); }}>▶ PLAY IN LANDSCAPE</button>
      <button className="g1-big ghost small" data-testid="g1-rotate-portrait" onClick={() => { setPortraitOk(true); if (!started) begin(); }}>Play in portrait</button>
      <p className="g1-note">If turning the phone does nothing, your browser will not switch for this page: play in portrait instead.</p>
      <button className={`g1-stop ${latched ? 'is-latched' : ''}`} onPointerDown={(e) => { e.stopPropagation(); if (!latched) stop(); }} onClick={(e) => { if (e.detail === 0 && !latched) stop(); }}>STOP</button>
      <a className="g1-big ghost small" href={`${BASE}?view=play`}>Back to games</a></section>
  </div>;
}

const TUT = [
  { title: 'Drag to drive', text: 'Put your left thumb anywhere on the left half and drag.', desk: { title: 'Drive with W A S D', text: 'Or the arrow keys, or drag on the left half.' }, thumb: { left: '18%', bottom: '22%' } },
  { title: 'Tap GRAB when the can glows', text: 'Grasp Assist drives in and picks it up with the arm.', desk: { title: 'Press G (or GRAB) when the can glows', text: 'Grasp Assist drives in and picks it up with the arm.' }, thumb: { right: '6%', bottom: '8%' } },
  { title: 'STOP stops everything', text: 'Hold it to release. STOP always wins.', desk: { title: 'STOP stops everything', text: 'Space or the STOP button; R (or holding STOP) releases it. STOP always wins.' }, thumb: { right: '6%', bottom: '36%' } },
  { title: 'SIM shows what COCO computes', text: 'The browser model’s moment as RViz would draw it (not ROS 2): frames, LiDAR, costmaps, the plan.', thumb: { right: '4%', top: '4%' } },
];
function Tutorial({ onDone, desktop }: { onDone: () => void; desktop: boolean }) {
  const [k, setK] = useState(0);
  useEffect(() => { const t = setTimeout(() => (k + 1 < TUT.length ? setK(k + 1) : onDone()), 5000); return () => clearTimeout(t); }, [k, onDone]);
  const step = TUT[k];
  const words = desktop && 'desk' in step && step.desk ? step.desk : step;
  // V3 (audit A-P0-3, re-audit R-P1-4): the overlay and the card's body let input through (CSS), so a drag drives
  // and a tap on the floor sets a goal wherever it lands; the card sits at the top, clear of COCO; NEXT and SKIP
  // are its only controls
  const next = () => (k + 1 < TUT.length ? setK(k + 1) : onDone());
  return <div className="g1-tut" data-testid="g1-tutorial">
    {!desktop && <div className="g1-thumb" style={step.thumb} />}
    <div className="g1-tut-card g1-glass"><div className="g1-eyebrow">{k + 1} / {TUT.length}</div><h2>{words.title}</h2><p className="g1-note">{words.text}</p>
      <div className="g1-tut-actions"><button className="g1-big ghost small" data-testid="g1-tut-next" onClick={next}>NEXT</button>
        <button className="g1-big ghost small" onClick={onDone}>SKIP</button></div></div>
  </div>;
}

export type { InputRow };
