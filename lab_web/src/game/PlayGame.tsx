// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * Drive: COCO in one of its two worlds (G1; V9: one screen for everything that is driven). The world is drawn at once;
 * the model (Pyodide + coco_lab in the worker) loads behind a page that says how far it is.
 *
 * On the screen stay the map with the speed and Sensors, the label and Pause, the stick, one action button and STOP
 * (src/drive/). Everything shown is a quantity the model has: its speed, its command source, its clock, Grasp Assist's
 * own phases and refusals, a round's own orders and counts. `game` says what the model was started with: driving
 * freely, or a round with things to carry.
 */

import { codespaceUrls, forgetLinkInAddressBar, isCodespaceTarget, parseCodespaceLink, type CodespaceLink } from '../live/codespace';
import { initialWait, listenForLink, offerLink, STAGE_WORDS, waitForCodespace, type WaitState } from '../live/codespace_wait';
import { spawnWords as spawnResultWords } from '../live/sample_cart';
import type { PlayPlanner } from './planners';
import { registerRunSaver } from '../offline/updates';
import { keepOfflineCopy } from '../offline/register';
import { UpdateNotice } from '../shell/UpdateNotice';
import { pyReason } from '../arena/py_error';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ACTIVITY_INFO, clearAt, COLLISION_ZONES, ghostAt, movedWords, pointTo, roomNear, setupActivity, startActivity, stepActivity, type ActivityId, type ActivityState, type RaceLevel } from './activities';
import { driveAction } from '../drive/action';
import { keepActivityBest, keepRoundBest, readActivityBest, type RoundId } from '../drive/best';
import { ChallengeNote, ChallengeSheet } from '../drive/Challenges';
import { CompareNote, type Comparison } from '../drive/Compare';
import { ConnectSheet } from '../drive/Connect';
import { Data, type DataTab } from '../drive/Data';
import { LaserScale } from '../design/Scale';
import { ActionButton, Corner, ThumbButton, Getting, Instruments, Note } from '../drive/Hud';
import { HeldKeys } from '../drive/held';
import { PadDrive, PadInUse, PadStop, padDrive } from '../drive/pad';
import { assistWords, avoidWords, framePlan, HeldNotice, touchWords } from '../drive/notices';
import { Picture } from '../drive/Picture';
import { HelpSheet, PauseSheet, SettingsSheet, type Page } from '../drive/PauseSheet';
import { FullPlan, MiniPlan, type PlanMarks } from '../drive/Plan';
import { fullRound, RoundNote, RoundOver, roundNow, type RoundEnd } from '../drive/Round';
import { SentNote } from '../drive/Sent';
import { askToStart, fromHome, opensDrive } from '../drive/start';
import { TurnPhone, useTurn } from '../drive/Turn';
import { Stick } from '../drive/Stick';
import { StopButton } from '../drive/StopButton';
import { WaitingNote, WaitingSheet } from '../drive/Waiting';
import '../drive/drive.css';
import type { InputRow, World } from '../arena/protocol';
import { readPref, isBool } from '../prefs';
import { Backlog } from './render/backlog';
import type { GameRenderer, Led, View } from './render/GameRenderer';
import { placeOf, shot, TURNED } from './places';
import { stageFor, type Stage } from './stage';
import { Rosout, type LogLine } from '../ros/rosout';
import { SimClock, simSpeedText, strip, truthGap } from '../ros/telemetry';
import { Recorder, TopicStats, topicsOf } from '../ros/recorder';
import { bagName, registerBagSource } from '../ros/bag_saver';
import { ghostPoseAt, type StackGhost } from './stack_ghost';
import { parseDisplays, type Displays } from '../ros/displays';
import { writePref } from '../prefs';
import { perf } from '../arena/perf';
import type { CamMode } from './render/camera';
import type { WorldLook } from './world/describe';
import { RAMP_WORDS, stoppedByRamp } from './world/ramps';
import type { Tier } from './world/build3d';
import type { GameSession, AvoidState, Candidate, FetchColourId, GameInfo, GameKind, GameTick, WorldId } from './session';
import { GameSound, haptic } from './sound';
import { cargoOrder, FETCH_RUSH_SHIFTS, hasCargoOrder, type FetchRushMode } from './rules_view';
import { loadLevels } from '../play/levels';
import { enterPhonePlay, FrameGate, isHandset, isPhone, phoneFrameCap, UPRIGHT } from '../play/phone';
import { FpsWatch, heavier, recommendedSettings, type PlaySettings } from './fps_watch';
import { LiveSource } from '../live/live_source';
import { failureWords, type LiveGraph } from '../ros/foxglove';
import { HostedSession, type HostedPhase } from '../live/hosted';
import { HOSTED_SESSIONS } from '../../site.config';
import { LiveLeg, MODEL_WORLD, modelSide, modelSpec } from '../live/model_vs_live';
import { saveBytes, zipFiles } from '../workbench/exports';
import { heldLongEnough, STOP_HOLD_MS } from './hold';
import { navigate } from '../ui/navigation';

const BASE = import.meta.env.BASE_URL;
/** What a challenge puts into the world. */
const marksOf = (a: ActivityState) => ({ bay: a.setup.bay, points: a.setup.race ? [a.setup.race.goal] : a.found ? [a.setup.marker!] : a.setup.points, next: a.next ?? 0, done: a.done, zone: a.zone,
  zones: a.id === 'safety' ? { stop: COLLISION_ZONES.stop.radius, slow: COLLISION_ZONES.slow.half, limit: COLLISION_ZONES.limit.half } : undefined });

export interface PlayProps {
  world: WorldId; game: GameKind; seed: number; tier: Tier;
  /** G1.12: Fetch Rush's mode: the phone round (2 orders) or the Full shift (3) */
  mode?: FetchRushMode;
  onPause: () => void; onRetry: () => void; paused: boolean; restartKey: number;
  /** open or close Pause */
  onPaused: (to: boolean) => void;
  /** Settings chose another picture quality, or another planner for COCO (the drive starts again) */
  onTier: (t: Tier) => void; onPlanner: (id: PlayPlanner) => void;
  /** R5.2: an &live=1 link: open the page that connects to ROS 2 as the drive starts */
  connectFirst?: boolean;
  /** R5.5: a world-editor level (Free drive on it; its first goal set on the map) */
  custom?: import('../editor/level_link').EditorLevel;
  showPerf: boolean;
  /** the stick has been used before, so its hint is not needed */
  hasDriven: boolean; onDriven: () => void;
  /** G2.1: the player tapped "Switch to recommended settings" (never called otherwise) */
  onRecommended?: (s: PlaySettings) => void;
  /** G2.6: race the recorded Gazebo + Nav2 run of this round (STACK), when one exists */
  race?: boolean;
  /** the planner AUTO uses (src/game/planners.ts); A* when absent, always A* in a race */
  planner?: PlayPlanner;
  /** owner request 2026-10-24: Fetch by colour's chosen colour */
  colour?: FetchColourId;
  /** V6.2: a challenge to begin with (driving freely only; src/game/activities.ts), and its level */
  activity?: ActivityId | null; level?: string | null;
}

/** For whom COCO waits. `blocked`: they have stopped for COCO, and it finds no way round them. */
const waitWords = (av: AvoidState | undefined): string | null => {
  if (av?.state !== 'waiting' && av?.state !== 'blocked') return null;
  const person = av.actor.startsWith('walker'), who = person ? 'person' : 'forklift';
  return av.state === 'waiting' ? `COCO is waiting for the ${who}.` : `A ${who} has stopped for COCO and stands in its way. Drive round ${person ? 'them' : 'it'} yourself.`;
};
/** Where every third beam of a scan ends, in the map's frame. */
const lookedAt = (ranges: Float32Array, w: World | null | undefined, [x, y, th]: readonly number[]) => {
  if (!w) return [];
  const { angle_min, angle_max, samples, range_max, mount } = w.lidar, out = [], step = (angle_max - angle_min) / Math.max(1, samples - 1);
  const ox = x + mount[0] * Math.cos(th) - mount[1] * Math.sin(th), oy = y + mount[0] * Math.sin(th) + mount[1] * Math.cos(th);
  for (let i = 0; i < ranges.length; i += 3) { const r = ranges[i], a = th + angle_min + i * step; if (Number.isFinite(r) && r < range_max) out.push({ x: ox + r * Math.cos(a), y: oy + r * Math.sin(a), r }); }
  return out;
};
/** What COCO's arm cannot take, and why (Grasp Assist's own reasons: they are about the thing, not about where COCO stands). */
const CANNOT: Record<string, string> = { too_wide: 'COCO can’t take that: it is too wide for its gripper.', out_of_reach: 'COCO can’t take that: its arm does not reach it.', not_magnetic: 'COCO can’t take that: its gripper holds with a magnet, and that is not magnetic.' };
/** v8.0.1 D1: in the Proving Ground's browser model a ramp is its footprint at the laser's height, so it stops COCO like a wall */
const rampStops = (t: GameTick, world: WorldId, custom: unknown, radius = 0.22) =>
  t.mode !== 'live' && !custom && world === 'proving' && t.blocked && stoppedByRamp(t.pose[0], t.pose[1], radius);
/** Who is nearest to COCO: a forklift or a person, by its id. */
const nearestActor = (actors: readonly (readonly [string, number, number, ...unknown[]])[], [x, y]: readonly number[]): string | undefined =>
  actors.reduce<{ id: string; d: number } | null>((best, [id, ax, ay]) => { const d = Math.hypot(ax - x, ay - y); return !best || d < best.d ? { id, d } : best; }, null)?.id;

export function PlayGame(p: PlayProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const r = useRef<GameRenderer | null>(null);
  const s = useRef<GameSession | null>(null);
  /** R5.4: this level's World Spec, as loaded (a level package is generated from it) */
  const specRef = useRef<unknown>(null);
  /** a round with things to carry: the model has its orders and its clock. Everything else is driving freely */
  const round = p.game !== 'free';
  const worldName = p.custom ? String(p.custom.spec.title ?? 'Your world') : p.world === 'proving' ? 'Proving Ground' : 'Depot';
  const desktop = typeof window !== 'undefined' && window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;
  const [page, setPage] = useState<Page>('pause');   // which page is open behind Pause
  // the LIVE and Codespace callbacks outlive a render: they read these
  const paused = useRef(p.paused); paused.current = p.paused;
  const pageNow = useRef(page); pageNow.current = page;
  /**
   * 2026-12-28: the model stops the moment a page is asked for, not after React's next commit and its effect (below). In CI
   * the effect ran a few ticks late under software WebGL, COCO went on behind the open page, and Drive's browser check failed
   * now and then ("the model went on behind the page"). The effect still pauses and resumes it; this only comes first.
   */
  const holdModel = () => { if (!liveSrc.current?.lastTick) s.current?.pause(); };
  const openPage = (to: Page) => { holdModel(); setPage(to); p.onPaused(true); };
  const closePage = () => { p.onPaused(false); if (isHandset()) void enterPhonePlay(); };
  useEffect(() => { if (!p.paused) setPage('pause'); }, [p.paused]);
  // R5.2: LIVE -- COCO's ROS 2 stack in the coco-ros2 container; while connected, the model is paused
  const liveSrc = useRef<LiveSource | null>(null);
  const [liveOn, setLiveOn] = useState(false);
  /** the stack, once its ticks arrive; null while it is still connecting: until then the model is what moves, and what STOP stops */
  const liveNow = () => (liveSrc.current?.lastTick ? liveSrc.current : null);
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
  // V6.2: the in-world activity (judged in activities.ts from the ticks; markers only, no input)
  const act = useRef<ActivityState | null>(null);
  const [actView, setActView] = useState<ActivityState | null>(null);
  /** a challenge is timed by one clock: it starts again when the clock changes (the model's, or Gazebo's) */
  const again = () => setAskedAct((x) => (x ? { ...x, k: x.k + 1 } : x));
  const [askedAct, setAskedAct] = useState<{ id: ActivityId; k: number; level?: string } | null>(() => (!round && p.activity ? { id: p.activity, k: 0, level: p.level ?? undefined } : null));
  /** R5.4: this level and the goal set on the map, as a ROS 2 package (coco_lab.level_package in the worker), zipped */
  const downloadPackage = async (to = goal) => {
    const ss = s.current, spec = specRef.current;
    if (!ss || !spec) return;
    if (!to) { setMapOpen('package'); return; }   // the map asks for one, and setGoalAt comes back here with it
    say('Making the ROS 2 package');
    try {
      // as text: JSON.parse + stringify would turn 0.0 into 0, and ROS 2 refuses an integer for a double parameter
      const templatesJson = await (await fetch(`${BASE}generated/levels/templates.json`)).text();
      const res = await ss.client.game<Record<string, string> | { error: string }>('level_package', { spec, goals: [to], scenario: 'play_goal', templates_json: templatesJson });
      if ('error' in res && typeof res.error === 'string') { say(`The package could not be made: ${res.error.slice(0, 120)}`); return; }
      const files = Object.fromEntries(Object.entries(res as Record<string, string>).map(([k, v]) => [k, Uint8Array.from(atob(v), (c) => c.charCodeAt(0))]));
      const name = Object.keys(files)[0]?.split('/')[0] ?? 'coco_level';
      saveBytes(`${name}.zip`, zipFiles(files));
      say(`Downloaded ${name}.zip. Its README has the commands.`);
    } catch (e) { say(`The package could not be made: ${String(e).slice(0, 120)}`); }
  };
  // R5.3: Model vs LIVE for the last LIVE goal
  const leg = useRef<LiveLeg | null>(null);
  /** LIVE: Nav2 has the wheels, or STOP holds them while its goal waits */
  const navDrives = useRef(false);
  /** the two paths of the comparison on the floor; none once its note is closed, and a new goal starts a new pair */
  const paths = useRef<{ model: [number, number][] | null; live: [number, number][] | null } | null>(null);
  const [cmp, setCmp] = useState<Comparison | null>(null);
  const sound = useRef(new GameSound(readPref('sound', false, isBool)));
  const hapticsOn = readPref('haptics', true, isBool);
  const [share, setShare] = useState(0);   // how much of Python and the model is there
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
  /** the gamepad was used last, so the buttons name its buttons; a key or a touch gives them back */
  const [padOn, setPadOn] = useState(false);
  const [panelTab, setPanelTab] = useState<DataTab>('graph');
  const [echo, setEcho] = useState('/scan');
  const recorder = useRef(new Recorder());
  const stats = useRef(new TopicStats());
  // V9: LIVE has its own, so a saved model run never holds a frame that came from Gazebo
  const liveRecorder = useRef(new Recorder());
  const liveStats = useRef(new TopicStats());
  const planGoal = useRef<[number, number] | null>(null);
  const stackGhost = useRef<StackGhost | null>(null);
  // G2.3: the /rosout console's lines and the Gazebo-style clock (model events and times)
  const rosout = useRef(new Rosout());
  const liveRosout = useRef(new Rosout());
  const clock = useRef(new SimClock());
  const [log, setLog] = useState<LogLine[]>([]);
  const [cam, setCam] = useState<CamMode>('chase');
  /** the full map; 'package': it is open to choose the goal that Download this world needs */
  const [mapOpen, setMapOpen] = useState<boolean | 'package'>(false);
  const [toast, setToast] = useState<{ text: string; key: number } | null>(null);
  const [cands, setCands] = useState<Candidate[]>([]);
  const [goal, setGoal] = useState<[number, number] | null>(null);
  const [auto, setAuto] = useState(false);
  const [sent, setSent] = useState<[number, number] | null>(null);   // the goal COCO was last sent to
  const [route, setRoute] = useState<[number, number][]>([]);        // the way it is taking there, for the map
  const [driven, setDriven] = useState(p.hasDriven);                 // the stick's hint goes once it has been used
  /** a round that is over: how it went */
  const [over, setOver] = useState<RoundEnd | null>(null);
  const [holdStart, setHoldStart] = useState<number | null>(null);
  /** the latched STOP's hold: Event.timeStamp of the finger going down, or null (see game/hold.ts) */
  const holdDownTs = useRef<number | null>(null);
  /** a tick the model is still computing after 0.8 s (never expected in normal play since G1.11; shown if it happens) */
  const [busy, setBusy] = useState(false);
  const look = useRef<WorldLook | null>(null);
  const prev = useRef<GameTick | null>(null);
  const shown = useRef<{ from: [number, number, number]; to: [number, number, number]; at: number; z0: number; z1: number }>({ from: [0, 0, 0], to: [0, 0, 0], at: 0, z0: 0, z1: 0 });
  const held = useRef(new HeldKeys());
  /** "stopped for COCO", once per actor and not as its hold flickers (drive/notices.ts) */
  const heldNotice = useRef(new HeldNotice());
  /** the drive keys that are down, lit on the stick (2026-12-28) */
  const [keysDown, setKeysDown] = useState<string[]>([]);
  const showKeys = () => setKeysDown((was) => { const now = held.current.letters(); return was.join() === now.join() ? was : now; });
  const stick = useRef<[number, number]>([0, 0]);
  const fps = useRef({ frames: 0, t0: performance.now(), fps: 0 });
  const [perfText, setPerfText] = useState('');
  // G2.1: a phone drawing under 55 fps for 10 s while playing, on settings heavier than recommended
  const watch = useRef(new FpsWatch());
  const [recommend, setRecommend] = useState<{ fps: number; to: PlaySettings } | null>(null);
  const say = useCallback((text: string) => setToast({ text, key: performance.now() }), []);
  const hits = useRef<{ x: number; y: number; r: number }[]>([]);   // what the laser met at the last tick, for the small map
  const hung = useRef(0);   // for how many ticks COCO, on its way, has pushed against something
  // V9: a message stays for as long as it takes to read
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), Math.max(2600, 60 * toast.text.length));
    return () => clearTimeout(t);
  }, [toast]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { document.title = `${worldName} · COCO Lab`; }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const touches = useRef(new Map<number, { x: number; y: number; x0: number; y0: number; t0: number }>());
  // the frame loop calls the latest input handlers (they close over this render's state)
  const live = useRef({ pollGamepad: () => {}, applyHeld: () => {}, watching: false, running: false, onSlow: (_fps: number) => {} });
  // the world and the model: those Home has made ready (stage.ts), or this page's own
  const holder = useRef<HTMLDivElement>(null), stageNow = useRef<Stage | null>(null);
  /** a new start is a new model: one that got stuck while it loaded must not be handed on to it */
  const startAgain = () => { if (stageNow.current) stageNow.current.driven = true; p.onRetry(); };
  /** V10: where this drive begins there is a picture first, and the live world follows in the same frame */
  const [place] = useState(() => placeOf(p));
  // (in the Depot's aisle, whoever comes from Home begins in Home's picture; so does a phone held upright, because it leaves room for the words that ask for it to be turned)
  const [picture] = useState(() => (place && !(place === 'aisle' && (fromHome() || (isHandset() && matchMedia(UPRIGHT).matches))) ? `at-${place}` as const : 'home' as const));
  const turn = useTurn(), asked = turn.wait !== 'no';   // (asked: a phone has to be turned first; until then only STOP does anything)
  useLayoutEffect(() => {
    const stage = stageFor({ world: p.world, game: p.game, seed: p.seed, tier: p.tier, mode: p.mode ?? 'phone', planner: p.race ? 'astar' : p.planner ?? 'astar', colour: p.colour ?? 'red', race: !!p.race, custom: p.custom, place });
    const { renderer, canvas: c } = stage, done = stage.claim();
    stageNow.current = stage; canvas.current = c; r.current = renderer;
    c.dataset.testid = 'arena-canvas';
    holder.current!.append(c);
    renderer.cam.hand = isHandset();
    renderer.cam.reducedMotion = readPref('motion', false, isBool) || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (renderer.cam.mode !== 'scene' && place) { renderer.cam.scene = shot(picture); renderer.cam.setMode('scene'); }
    renderer.resize();
    const onScene = () => {
      specRef.current = stage.spec; look.current = stage.look; stackGhost.current = stage.ghost;
      const pose = renderer.pose;
      shown.current = { from: pose, to: pose, at: 0, z0: 0, z1: 0 };
      renderer.frame(0);   // the picture's own frame, or Home's
      setSceneReady(true);
    };
    const onWorld = (w: World & { game: GameInfo }, o: Uint8Array) => {
      s.current = stage.session; occ.current = o; setWorld(w); setModelReady(true);
      // R5.5: an editor level's first goal, set on the map (GO drives to it)
      const g0 = p.custom?.goals?.[0];
      if (g0) { setGoal([g0[0], g0[1]]); r.current?.setGoal([g0[0], g0[1]]); }
    };
    stage.listen({
      onScene, onWorld, onLoading: setShare, onFailed: setError,
      onTick: (t, ranges) => onTickRef.current(t, ranges),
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
    });
    // what had happened before this page came
    setShare(stage.share);
    if (stage.failed) setError(stage.failed);
    if (stage.sceneReady) onScene();
    if (stage.session?.world && stage.occupancy) onWorld(stage.session.world, stage.occupancy);
    if (stage.latest) onTickRef.current(...stage.latest);
    void stage.start();
    let raf = 0, last = performance.now(), same = 0;
    // G1.13: on a phone, draw at most phoneFrameCap() frames a second (M5's 60, or 120 when chosen
    // in settings), as M5's Play does. Measured on the real Nothing Phone (1): uncapped, full-screen
    // Play drew at the display's 120 Hz. Drawing only: the model's clock never depends on it.
    const gate = new FrameGate(), phone = isPhone(), backlog = new Backlog(renderer.renderer.getContext() as WebGL2RenderingContext);
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (phone && !gate.due(now, phoneFrameCap())) return;
      live.current.pollGamepad();
      live.current.applyHeld();
      if (!stage.sceneReady || backlog.full(now)) return;
      // until the model is there nothing moves by itself, and drawing the same picture again would only slow its start
      same = live.current.running || r.current!.cam.flying || touches.current.size ? 0 : same + 1;
      if (same > 3) { last = now; return; }
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const sh = shown.current, rr = r.current!;
      const f = Math.min(1, (now - sh.at) / 100);
      const lerpA = (a: number, b: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * f;
      rr.pose = [sh.from[0] + (sh.to[0] - sh.from[0]) * f, sh.from[1] + (sh.to[1] - sh.from[1]) * f, lerpA(sh.from[2], sh.to[2])];
      rr.z = sh.z0 + (sh.z1 - sh.z0) * f;
      if (!document.hidden) { rr.frame(dt); backlog.drew(now); perf.drawnPose(rr.pose); }
      if (live.current.watching && !document.hidden) { if (watch.current.frame(now)) live.current.onSlow(watch.current.last); }
      else watch.current.reset();
      const fp = fps.current;
      fp.frames += 1;
      if (now - fp.t0 > 1000) { fp.fps = (fp.frames * 1000) / (now - fp.t0); fp.frames = 0; fp.t0 = now; if (p.showPerf) setPerfText(`${fp.fps.toFixed(0)} fps · ${rr.stats.draws} draws · ${(rr.stats.triangles / 1000).toFixed(0)}k tri · step ${(perf.snapshot().stepMsMedian ?? 0).toFixed(1)} ms`); }
    };
    raf = requestAnimationFrame(frame);
    // (a canvas whose size changes is empty until it is drawn again: so in the same moment)
    const resize = () => { renderer.resize(); if (stage.sceneReady) renderer.frame(0); same = 0; };
    window.addEventListener('resize', resize);
    (window as unknown as { __cocoGame?: unknown }).__cocoGame = { renderer, get session() { return s.current; }, get tick() { return s.current?.lastTick; },
      // V9: an activity that is no longer in the list of challenges, begun in this drive (its own address begins it too)
      begin: (id: ActivityId) => setAskedAct((x) => ({ id, k: x ? x.k + 1 : 0 })),
      // V6.2: the running activity (setup and state), for the browser checks
      get activity() { const a = act.current; return a ? { id: a.id, setup: { bay: a.setup.bay, points: a.setup.points, room: a.setup.room, marker: a.setup.marker, goal: a.setup.race?.goal }, done: a.done, progress: a.progress, status: a.status, next: a.next, zone: a.zone, zonesSeen: a.zonesSeen, result: a.result } : null; } };
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      done();
      sound.current.dispose();
    };
  }, [p.restartKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (modelReady && sceneReady) (canvas.current!.closest('main') as HTMLElement).dataset.ready = 'true'; }, [modelReady, sceneReady]);
  // (the canvas is the stage's, not React's)
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;   // no 3D here: the page for that (pages/Errors) stands instead, and it needs the first error, not this one
    c.dataset.sceneReady = String(sceneReady); c.tabIndex = started && !p.paused ? 0 : -1;
    c.setAttribute('aria-label', desktop ? `The ${worldName}. Drive with W, A, S and D. Click the floor to choose a goal.` : `The ${worldName}. Tap the floor to choose a goal.`);
  });
  // G1.8: "Save run" on the New version notice downloads this session's record (spec, seed, input log)
  useEffect(() => registerRunSaver(async () => {
    const g = s.current;
    if (!g || !g.client.world) return null;
    return { name: `coco-${p.game}-${p.world}-${p.game === 'fetch_colour' ? p.colour ?? 'red' : `seed-${p.seed}`}-run.json`, data: await g.query('record') };
  }), [p.game, p.world, p.seed, p.colour]);
  // while LIVE the model always stands still: a sheet closed during connecting had set it going again
  // (v8.0.1 D4: and the motor falls silent: only a step sets its hum, and none comes while paused. LIVE's own steps set it again.)
  useEffect(() => { if (liveOn || p.paused || over) { s.current?.pause(); sound.current.motor(0, 1); } else if (started) s.current?.resume(); }, [p.paused, started, liveOn, over]);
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
  useEffect(() => {
    const rr = r.current; let asked = true;
    writePref('view', view);
    if (view === 'sim') void rr?.prepareSim().catch(() => {}).then(() => { if (asked) rr.setView('sim'); }); else rr?.setView(view);
    return () => { asked = false; };
  }, [view, sceneReady]);
  useEffect(() => { r.current?.setDisplays(displays); }, [displays, sceneReady, modelReady]);
  const changeDisplays = useCallback((d: Displays) => { setDisplays(d); writePref('displays', d); }, []);
  useEffect(() => { r.current?.setCandidates(view === 'sim' ? cands : []); }, [view, cands]);
  const toggleView = useCallback(() => setView((v) => (v === 'game' ? 'sim' : 'game')), []);
  // V10: the laser is on from the start. In the RViz-style view, which shows the same its own way, V leads back here with it on
  const [sensors, setSensors] = useState(true);
  useEffect(() => { r.current?.setSensors(sensors); }, [sensors, sceneReady]);
  const toggleSensors = () => {
    const on = view === 'sim' || !sensors;
    setView('game'); setSensors(on);
    say(on ? 'COCO’s laser is shown.' : 'COCO’s laser is hidden. It goes on measuring.');
  };
  // R5.2: LIVE's socket callbacks outlive a render; they call the current onTick through this ref
  const onTickRef = useRef<(t: GameTick, ranges: Float32Array) => void>(() => {});

  /** A challenge begins: its marks in the world, and, where it says so, COCO is put somewhere first. */
  useEffect(() => {
    const w = s.current?.world, o = occ.current, rr = r.current;
    if (!askedAct || !w || !o || !rr) return;
    let mine = true;
    void (async () => {
      const { id, k, level } = askedAct, m = { width: w.width, height: w.height, resolution: w.resolution, origin: w.origin };
      const races = id === 'race' && p.world === 'proving' && !p.custom ? (await loadLevels()).challenges['race-the-ghost'].levels as unknown as RaceLevel[] : [];
      if (!mine) return;
      const setup = setupActivity(id, m, o, w.start, k, races.find((x) => x.id === level) ?? races[0]);
      rr.setStackGhost(null);
      if (setup.unavailable) { say(`${ACTIVITY_INFO[id].title}: ${setup.unavailable}`); act.current = null; setActView(null); rr.setActivity(null); return; }
      // (a zero teleop first: what drove it last, a goal too, must not drive it off from there: v8.0.1 C2)
      if (setup.from) { s.current!.manual(); s.current!.send([{ kind: 'kidnap', x: setup.from[0], y: setup.from[1], theta: setup.from[2], has_theta: true }]); sendNowhere(); }
      act.current = startActivity(setup, m);
      setActView(act.current);
      rr.setActivity(marksOf(act.current));
      // the link names the challenge, so it can be shared (history only: no reload, no storage)
      try { const u = new URL(window.location.href); u.searchParams.set('activity', id); if (setup.race) u.searchParams.set('level', setup.race.id); else u.searchParams.delete('level'); window.history.replaceState(window.history.state, '', u); } catch { /* a sandboxed frame */ }
    })().catch(() => { if (mine) say('This challenge did not load. Check your connection.'); });
    return () => { mine = false; };
  }, [askedAct, world]); // eslint-disable-line react-hooks/exhaustive-deps
  const endActivity = () => {
    act.current = null; setActView(null); setAskedAct(null); r.current?.setActivity(null); r.current?.setStackGhost(null);
    try { const u = new URL(window.location.href); for (const k of ['activity', 'level', 'c', 'l', 's', 'z']) u.searchParams.delete(k); window.history.replaceState(window.history.state, '', u); } catch { /* a sandboxed frame */ }
  };
  /** nothing is set or planned any more: COCO is somewhere else now */
  const sendNowhere = () => { setGoal(null); r.current?.setGoal(null); r.current?.setPlan([]); setAuto(false); setSent(null); setRoute([]); planGoal.current = null; };

  /** Every tick from the model (or, R5.2, LIVE): draw it, and turn its changes into words, flashes and sounds. */
  const onTick = (t: GameTick, ranges: Float32Array) => {
    const rr = r.current;
    if (!rr) return;
    // R5.3: the LIVE leg of a Model vs LIVE comparison
    const lg = leg.current, isLive = t.mode === 'live';   // the tick says whose it is
    if (lg && isLive) {
      const done = lg.add(t);
      const live = lg.side();
      setCmp((c) => (c ? { ...c, live } : c));
      if (paths.current) { paths.current.live = live.path; rr.setCompare(paths.current.model, live.path); }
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
    const stopLatched = (isLive ? liveSrc.current?.latched : s.current?.latched) ?? false;
    rr.setLed(stopLatched ? 'stop' : led);
    const w = s.current?.world;
    const g = t.game;
    if (g?.objects && w?.game.objects) rr.setObjects(new Map(w.game.objects.map((o) => [o.id, o])), g.objects);
    if (g?.actors) rr.setActors(g.actors);
    const navStatus = (x: GameTick | null) => x?.plans.at(-1)?.summary?.nav_status ?? null;
    // V9: the gateway keeps reporting the last goal and its route, as under way even when STOP or a stick has taken the wheels from
    // Nav2. The route is drawn from when Nav2 drives until the goal is over or somebody else drives; under STOP it waits, as the model's does.
    const ended = (x: GameTick | null) => ['succeeded', 'aborted', 'canceled'].includes(String(navStatus(x))), had = navDrives.current;
    if (isLive) navDrives.current = !ended(t) && (t.source === 'planner' || (had && t.source === 'stop'));
    if (isLive && had && !navDrives.current) { rr.setPlan([]); setRoute([]); }
    const last = t.plans.length && (!isLive || navDrives.current) ? t.plans[t.plans.length - 1] : null;
    if (last) { rr.setPlan([[t.pose[0], t.pose[1]], ...last.waypoints]); planGoal.current = last.goal; setRoute(last.waypoints); }
    // V9: say when there is no way to the goal: the model's planner found none, or Nav2 gave up on it
    if (last && last.status !== 'found') { say('COCO can’t find a path there.'); setAuto(false); rr.setPlan([]); setRoute([]); }
    else if (navStatus(t) === 'aborted' && navStatus(before) !== 'aborted' && isLive) { say('Nav2 gave up on that goal.'); setAuto(false); }
    // G2 rules 5: AUTO re-planned around an actor this tick (the model's own new route)
    const av = g?.avoid, bav = before?.game?.avoid;
    if (av?.waypoints) rr.setPlan([[t.pose[0], t.pose[1]], ...av.waypoints]);
    // V5.5 audit D7: reaching a goal the visitor set was silent (COCO just went IDLE)
    // (not when its arm has driven it the last few centimetres to a thing)
    if (t.arrived && !before?.arrived && planGoal.current && auto) say('COCO is there.');
    // (somebody takes over from a drive COCO does itself: its goal goes. One that was only set stays: one drives there oneself, by the arrow)
    if (t.arrived || (t.source === 'teleop' && before?.source !== 'teleop' && (sent || planGoal.current))) {
      if (!t.arrived && goal) say(round ? 'You drive now.' : 'You drive now, and the goal is gone.');
      sendNowhere(); showWay();
    }
    hits.current = lookedAt(ranges, w, t.pose);
    rr.setScan(ranges, { min: w?.lidar.angle_min ?? -2.09, max: w?.lidar.angle_max ?? 2.09, samples: w?.lidar.samples ?? ranges.length }, (w?.lidar.mount ?? [0, 0, 0]) as [number, number, number], w?.lidar.range_max ?? 12,
      { tf: t.ros?.tf ?? null, tickPose: t.pose, v: t.v, w: t.w, goal: planGoal.current });
    // (a step that was under way when Pause was pressed still arrives, and it is no reason to hum)
    sound.current.motor(!isLive && s.current?.paused ? 0 : t.v, (w?.limits as Record<string, number> | undefined)?.teleop_linear ?? 0.5);
    // V6.2: step the activity on this tick (the paused clock sends no ticks, so time is simulated time)
    const a0 = act.current;
    if (a0 && !a0.done && w) {
      const m = { width: w.width, height: w.height, resolution: w.resolution, origin: w.origin };
      const a1 = stepActivity(a0, { t: t.t_world, pose: t.pose, v: t.v, w: t.w, blocked: t.blocked }, ranges, w.lidar, m);
      act.current = a1;
      rr.setActivity(marksOf(a1));
      if (a1.id === 'race') rr.setStackGhost(a1.done ? null : ghostAt(a1));
      if (a1.status !== a0.status || a1.done || Math.abs(a1.progress - a0.progress) > 0.02) setActView(a1);
      if (a1.done && !a0.done) {
        keepActivityBest(p.custom || isLive ? null : p.world, a1);   // a best is the model's; the note at the top says how it went
      }
    }
    // transitions
    const bf = before?.game?.fetch, f = g?.fetch;
    if (f && bf && f.deliveries > bf.deliveries) { say(f.deliveries < f.orders ? 'Delivered. Now the next one.' : 'Delivered.'); sound.current.deliver(); haptic('deliver', hapticsOn); }
    const contact = (f && bf && f.contacts > bf.contacts) || (t.blocked && !before?.blocked);
    if (contact) {
      sound.current.contact(); haptic('contact', hapticsOn);
      // the hall stops COCO 11 cm from its middle: with something of it as near as that, it need not have been the forklift
      const wall = !!w && !!occ.current && !clearAt(w, occ.current, t.pose[0], t.pose[1], 0.16);
      const touched = rampStops(t, p.world, p.custom, w?.radius) ? RAMP_WORDS : touchWords(wall ? undefined : g?.clearance, g?.actors?.length ? nearestActor(g.actors, t.pose) : null);
      say(f ? `${touched} That takes one delivery away.` : touched);
    }
    const a = g?.assist, ba = before?.game?.assist;
    const hand = assistWords(a, ba, isStopped());
    if (hand) { say(hand.says); if (hand.grabbed) { sound.current.grab(); haptic('grab', hapticsOn); } else if (hand.refused) sound.current.refuse(); }
    // V5.5 audit D2: the clearance is to the nearest actor, walker or forklift; name the nearest one
    if (g?.clearance !== undefined && g.clearance < 1.2 && (before?.game?.clearance ?? 9) >= 1.2) {
      say(nearestActor(g.actors ?? [], t.pose)?.startsWith('walker') ? 'Someone is walking close by.' : 'A forklift is close by.');
    }
    const avSays = avoidWords(av, bav);   // (drive/notices.ts: what the model's ActorAvoid did, in words)
    if (avSays) say(avSays);
    hung.current = t.mode === 'goal' && t.blocked ? hung.current + 1 : 0;
    const heldSays = heldNotice.current.next(g?.actors_held, performance.now());
    if (heldSays) say(heldSays);
    if (stackGhost.current && f) rr.setStackGhost(ghostPoseAt(stackGhost.current.track, f.t));
    if ((f?.over && !bf?.over) || (g?.rush?.over && !before?.game?.rush?.over)) void finish();
    // G2.3: the model's events as /rosout lines; the clock's sim time and iterations
    const scan = w?.game.ros?.scan;
    const console = isLive ? liveRosout.current : rosout.current;
    if (console.feed({ tick: t.tick, t_world: t.t_world, source: t.source ?? 'idle', stopLatched, blocked: t.blocked, arrived: t.arrived, plans: t.plans, pose: t.pose, avoid: av ?? null },
      ranges, scan ?? null, { resolution: w?.resolution ?? 0.1 }).length) setLog([...console.lines]);
    clock.current.tick(t.t_world, t.tick, performance.now(), isLive ? 'live' : 'model');
    // G2.4 / G2.5: the frame (what the model produced this tick) and the topics it published
    const tele = (t.inputs ?? []).filter((x) => x.kind === 'teleop').pop() as { linear?: number; angular?: number } | undefined;
    const frame = { tick: t.tick, t: t.t_world, pose: t.pose, v: t.v, w: t.w, source: t.source ?? 'idle', tf: t.ros?.tf ?? null, ranges: ranges.slice(),
      plan: framePlan(last, av), goal: planGoal.current, teleop: tele ? [tele.linear ?? 0, tele.angular ?? 0] as [number, number] : null, arm: recorder.current.arm };
    const [rec, rates] = isLive ? [liveRecorder.current, liveStats.current] : [recorder.current, stats.current];
    const first = rec.frames.length === 0;
    rec.push(frame);
    const wall = performance.now();
    for (const topic of topicsOf(frame, first)) rates.mark(topic, wall, t.t_world);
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

  // a round shows the way to the next thing, and then to its dock: the planner's own, worked out with the round (G1.11: no search while playing)
  const way = useRef<[number, number][]>([]), wayOf = useRef(-1);
  // 2026-12-28 (v8.0.1 fourth look): that way is A*'s (arena_glue.game_ghost), whatever COCO looks for its path with. With another
  // planner it is not "the path COCO has found", so it is not drawn: Go draws the chosen planner's own
  const astarWay = !!p.race || !p.planner || p.planner === 'astar';
  const showWay = () => { if (!way.current.length || s.current?.latched) return; r.current?.setPlan(way.current); setRoute(way.current); };
  const orderNow = tick?.game?.fetch?.k;
  useEffect(() => {
    if (orderNow === undefined || wayOf.current === orderNow) return;
    wayOf.current = orderNow;
    void s.current?.query<{ order: number; points: [number, number][] } | null>('ghost').then((g) => { way.current = astarWay ? g?.points ?? [] : []; if (!auto) showWay(); });
  }, [orderNow]); // eslint-disable-line react-hooks/exhaustive-deps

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
  const refused = useRef(new Set<string>());
  useEffect(() => {
    if (!started || !world?.game.v3) return;
    let alive = true;
    const t = setInterval(async () => {
      const lt = s.current?.lastTick, objs = world.game.objects ?? [];
      if (!lt || liveNow() || lt.game?.assist?.phase !== 'idle') { if (cands.length) setCands([]); return; }   // LIVE: the model stands still, so what it could reach says nothing
      const near = objs.some((o) => { const row = lt.game?.objects?.find((x) => x[0] === o.id); return row && row[4] === 'placed' && Math.hypot(row[1] - lt.pose[0], row[2] - lt.pose[1]) < 1.6; });
      if (!near) { setCands([]); return; }
      const res = await s.current!.query<{ rows: Candidate[] }>('preview');
      if (alive && res?.rows) {
        const was = cands.some((c) => !c.reason);
        setCands(res.rows);
        if (!was && res.rows.some((c) => !c.reason && (!hasCargoOrder(p.game) || c.object_id === cargoOrder(lt)?.[0]))) say('COCO can reach it. Press Grab.');
        const no = hasCargoOrder(p.game) ? null : res.rows.find((c) => c.rank === 0 && c.reason && CANNOT[c.reason]);
        if (no && !refused.current.has(no.object_id)) { refused.current.add(no.object_id); say(CANNOT[no.reason!]!); }
      }
    }, 500);
    return () => { alive = false; clearInterval(t); };
  }, [started, world, cands]); // eslint-disable-line react-hooks/exhaustive-deps

  const order = cargoOrder(tick);
  const zones = world?.game.zones ?? [], lost = actView?.id === 'lost' && !actView.done, racing = actView?.id === 'race' && !actView.done;
  const action = useMemo(() => driveAction({ game: p.game, lost, tick, cands, zones, goal, sent, auto, latched }), [p.game, lost, tick, cands, zones, goal, sent, auto, latched]);

  // the marks in the world follow what the button offers, or what the order asks for
  useEffect(() => {
    const rr = r.current;
    if (!rr || !tick) return;
    const a = tick.game?.assist;
    const target = hasCargoOrder(p.game) ? (a?.carried ? null : order?.[0] ?? null) : (action.kind === 'grab' ? action.target ?? null : a?.target ?? null);
    const stages = ['approach', 'align', 'reach'];
    rr.setTarget(target, a && stages.includes(a.phase) ? (stages.indexOf(a.phase) + 1) / (stages.length + 1) : null);
    rr.setDropZone(hasCargoOrder(p.game) ? order?.[1] ?? null : action.kind === 'drop' ? action.target ?? null : null, !!a?.carried);
  }, [tick, action]); // eslint-disable-line react-hooks/exhaustive-deps

  const begin = () => {
    if (!modelReady || !sceneReady) return;
    stageNow.current!.driven = true;
    keepOfflineCopy();   // somebody uses the site: their browser keeps a copy of it
    setCam('chase');
    s.current!.start();
    live.current.running = true;   // (from here on STOP goes to the model)
    if (stopFirst.current) { stopFirst.current = false; s.current!.stop(); }
    setStarted(true);
    if (p.connectFirst) openPage('connect');
  };
  // V10: whoever is here has asked to drive: it begins as soon as it can. A phone gives the whole screen only to a finger: the first one on the world
  useEffect(() => { if (readyToPlay && !started && turn.wait === 'no') begin(); }, [readyToPlay, turn.wait]); // eslint-disable-line react-hooks/exhaustive-deps
  // 2026-12-29, landscape only: a phone turned upright during a drive is asked to turn back, and the model pauses behind that screen (STOP stays)
  useEffect(() => { if (started && turn.wait === 'ask' && !p.paused) openPage('pause'); }, [turn.wait, p.paused, started]); // eslint-disable-line react-hooks/exhaustive-deps
  // from the picture's place the camera flies in behind COCO: on a phone once the screen has turned, so that it flies in the picture one drives in
  useEffect(() => {
    if (!sceneReady || turn.wait !== 'no') return;
    const rr = r.current!;
    if (rr.cam.hand && picture === 'home') rr.cam.scene = TURNED;
    rr.resize(); rr.frame(0);
    rr.setGameCamera('chase');
  }, [sceneReady, turn.wait]);
  const wholeScreen = useRef(false);
  /** (a browser gives a page its whole screen when a finger is lifted, and refuses it on the way down: a drive that began from a link kept the browser's bar until 2026-12-27) */
  const lifted = (e: React.PointerEvent) => { if (e.pointerType === 'mouse' || wholeScreen.current || turn.wait !== 'no' || p.paused) return; wholeScreen.current = true; void enterPhonePlay(); };
  // a phone's way back leaves the whole screen first. Then COCO stands still behind Pause, and the next one leads out of the drive
  const outside = useRef(() => {});
  outside.current = () => { if (started && !over && !p.paused && isHandset() && !document.fullscreenElement && opensDrive(new URLSearchParams(window.location.search))) openPage('pause'); };
  useEffect(() => { const on = () => outside.current(); document.addEventListener('fullscreenchange', on); return () => document.removeEventListener('fullscreenchange', on); }, []);

  const showStop = useCallback(() => {
    setLatched(true); setAuto(false); setToast(null);   // whatever was said before gives way to how to drive again
    r.current?.setLed('stop');
    sound.current.stop(); haptic('stop', hapticsOn);
  }, [hapticsOn]);
  /** V10: the controls stand there before COCO can move, and what is held then drives as soon as it can. So STOP counts then, too: the drive begins with it on. */
  const stopFirst = useRef(false);
  const isStopped = () => { const L = liveNow(); return L ? L.latched && !L.releasing : stopFirst.current || !!s.current?.latched; };   // (let go of, but not yet reported by Gazebo: a new STOP counts)
  const stop = useCallback(() => {
    const L = liveNow();
    if (L) { L.stop(); setToast(null); return; }
    if (live.current.running) s.current!.stop(); else stopFirst.current = true;
    showStop();
  }, [showStop]);
  const release = useCallback(() => {
    holdDownTs.current = null;
    setHoldStart(null);
    // a key held since before STOP does not drive on, and is not lit as if it did, until it is pressed again
    held.current.drop(); lastKeys.current = ''; heldBack.current = false; showKeys();
    const L = liveNow();
    if (L) { L.manual(); return; }
    stopFirst.current = false;
    s.current?.release();
    setLatched(false);
  }, []);

  /** R5.2: connect to COCO's ROS 2 stack (coco-ros2). The model carries on until LIVE's first tick; then it stands still and LIVE drives the views */
  const connectLive = (url: string, code: string, gateway?: string) => {
    liveSrc.current?.close();
    let L: LiveSource;
    try {
      L = new LiveSource(url, code, {
        onTick: (t, ranges) => onTickRef.current(t, ranges),
        // a failure's words come from onFailure (with the docker command), a disconnect's from disconnectLive: phases must not overwrite them
        onPhase: (ph, words) => {
          if (ph === 'failed' || ph === 'closed') return;
          setLiveWords(ph === 'live' ? '' : ph === 'connecting' ? 'Connected. Waiting to hear where COCO is.' : words);
          if (ph === 'live') {
            s.current?.pause();
            liveRosout.current = new Rosout(); liveRecorder.current = new Recorder(); liveStats.current = new TopicStats();
            setLog([]);
            again();
            setLatched(L.latched); setLiveOn(true);
            if (['connect', 'waiting'].includes(pageNow.current)) closePage();
            say(!L.driving ? 'Real ROS 2 is connected. You are watching: to drive you need the control code.'
              : L.latched ? 'Real ROS 2 is connected. Hold the button for a moment, then drive.' : 'Real ROS 2 is connected. You are driving COCO in Gazebo now.');
          }
        },
        onGraph: (g) => setLiveGraph({ publishers: new Map(g.publishers), subscribers: new Map(g.subscribers) }),
        onFailure: (f) => {
          if (f.kind === 'control') { setLiveWords(`Control: ${f.detail}`); return; }
          openPage('connect');   // V9: the reason is there; it used to be written on a closed sheet
          // R5.6: a public https page reaching localhost needs the visitor's permission; say so (Chrome reports a denial)
          let target = ''; try { target = new URL(url.includes('://') ? url : `ws://${url}`).hostname; } catch { /* the words without it */ }
          const ctx = { pageHost: window.location.hostname, pageSecure: window.location.protocol === 'https:', targetHost: target };
          // V7.2: a Codespace's forwarded port, not a local container: say what to check there
          if (target.endsWith('.app.github.dev')) {
            setLiveWords('Your codespace does not answer. See at github.com/codespaces whether it is still on. In its Ports tab, 8765 and 8766 must say Public. Type coco-codespace in its terminal for a new link.');
            disconnectLive(false); return;
          }
          setLiveWords(failureWords(f, ctx)); disconnectLive(false);
          void navigator.permissions?.query({ name: 'local-network-access' as PermissionName })
            .then((st) => { if (f.kind === 'unreachable' && st.state === 'denied') setLiveWords(failureWords(f, { ...ctx, localNetwork: st.state })); })
            .catch(() => undefined);
        },
        onControl: (raw) => { const words = raw.replace(/^[a-z_]+: /, ''); setLiveWords(words); say(words); if (/URDF refused|spawn/i.test(raw)) setSpawnWords(words); },   // V7.5: a refused spawn is said where it was asked
        onSpawn: (res) => { const w = spawnResultWords(res); setSpawnWords(w); say(w); },
        onStop: (confirmed) => {
          if (liveNow() !== L) return;
          if (confirmed) showStop();
          else { setLatched(false); holdDownTs.current = null; setHoldStart(null); }
        },
      }, gateway);
    } catch (e) { setLiveWords(String(e)); return; }
    liveSrc.current = L; L.connect(); setLiveWords('Connecting');
  };
  /** V7.2: the visitor's own Codespace: its two forwarded ports over wss://, with the control code */
  const connectCodespace = (link: CodespaceLink) => {
    const u = codespaceUrls(link);
    connectLive(u.bridge, link.code, u.gateway);
    if (!link.code) setLiveWords('Connecting without a control code: you can watch, but not drive.');
  };
  const spawnUrdf = (urdf: string, name: string) => {
    if (!liveSrc.current?.spawn(urdf, name)) { setSpawnWords('COCO has not said where it is yet. Try again in a moment.'); return; }
    setSpawnWords(`Putting ${name} into Gazebo`);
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
    if (paused.current) setPage('waiting');   // V9: the open page turns into the five stages
    setCsWait({ w: initialWait(), t0 });
    csListen.current = listenForLink((l) => { csListen.current?.(); csListen.current = null; waitCodespace(l, t0); }, isCodespaceTarget);
  };
  const stopWaiting = () => {
    csWaiter.current?.stop(); csWaiter.current = null; csListen.current?.(); csListen.current = null; setCsWait(null);
    setPage('connect');
    setLiveWords('This page stopped waiting. The codespace itself goes on using your free hours until it has been idle for a while. You can stop it at github.com/codespaces.');
  };
  // ?live=codespace&cs=…#code=… (the link a Codespace's terminal prints): forget the code's address; hand it to a waiting tab
  // if there is one (V8.3), else wait here (the stack may still be starting) and connect when its gateway answers.
  // ?live=codespace-wait (the guide's "Open a Codespace"): play the model and wait for the link from the other tab.
  // Both start when the page opens (not at PLAY), so the hand-over and the stages do not wait for the visitor.
  useEffect(() => {
    if (round) return;   // only driving freely goes live: a round has the model's orders
    const link = parseCodespaceLink(location.search, location.hash);
    if (link) {
      forgetLinkInAddressBar();
      void offerLink(link).then((taken) => {
        if (taken) { setCsHandedOff(true); return; }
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
      if (tk.state === 'ended') { setLiveWords(`The session ended: ${tk.end_reason ?? 'time is up'}. You are driving the model again.`); disconnectLive(false); endHosted(); openPage('connect'); }
      else setHostedLeft(tk.remaining_s ?? null);
    }); }, 5000);
    return () => clearInterval(t);
  }, [liveOn]);
  // ?challenges=1 ("Challenges" on the page where a world is chosen): the world, with its list open. Once: a reload just drives
  useEffect(() => {
    const u = new URL(window.location.href);
    if (!started || !u.searchParams.has('challenges')) return;
    u.searchParams.delete('challenges'); window.history.replaceState(window.history.state, '', u); openPage('challenges');
  }, [started]); // eslint-disable-line react-hooks/exhaustive-deps
  // ?live=hosted (the site's "Try it in real ROS 2" buttons): open the sheet and ask once
  useEffect(() => { if (started && HOSTED_SESSIONS && new URLSearchParams(location.search).get('live') === 'hosted') { openPage('connect'); void tryHosted(); } }, [started]);
  const disconnectLive = (byUser = true) => {
    const was = !!liveNow();
    liveSrc.current?.close(); liveSrc.current = null;
    if (!was) return;   // it never got as far as LIVE: the model has been driving all along
    s.current?.manual();   // V10: it stood still meanwhile, with what drove it last still in force: a key that was held then, or a goal
    setLatched(s.current?.latched ?? false); holdDownTs.current = null; setHoldStart(null);
    setLog([...rosout.current.lines]);
    setLiveOn(false); setLiveGraph(null); navDrives.current = false; endCompare();
    setAuto(false); setSent(null); setRoute([]); setTick(s.current?.lastTick ?? null);   // (liveOn going false sets the model going again, unless a page is open)
    again();
    if (byUser) setLiveWords('Disconnected. You are driving the model again.');
    if (byUser && hosted.current) endHosted();
  };
  useEffect(() => () => { liveSrc.current?.close(); liveSrc.current = null; hostedAbort.current?.abort(); void hosted.current?.end(); }, []);
  // V6.5: closing or leaving the page ends a hosted session at once (DELETE with keepalive), so the slot is free
  // again and a reload from the same address is not refused for long (one session per address)
  useEffect(() => { const bye = () => { void hosted.current?.end(); }; window.addEventListener('pagehide', bye); return () => window.removeEventListener('pagehide', bye); }, []);

  /** R5.3: the same goal to the model, from the LIVE robot's pose now (an R1 experiment run in this worker) */
  const endCompare = () => { leg.current = null; paths.current = null; setCmp(null); r.current?.setCompare(null, null); };
  const startCompare = (goalXY: [number, number]) => {
    const lt = liveSrc.current?.lastTick;
    const worldId = MODEL_WORLD[p.world];
    if (!lt || !worldId || !s.current) return;
    // the same start for both: where Nav2 believes COCO is (the map frame both plan in); truth is reported beside it
    const start = lt.pose as [number, number, number];
    leg.current = new LiveLeg(goalXY, start, lt.t_world);
    const mine = paths.current = { model: null, live: null } as NonNullable<typeof paths.current>;
    setCmp({ goal: goalXY, model: null, modelNote: 'is working it out', live: leg.current.side() });
    const frames: { truth: [number, number, number] }[] = [];
    const w = s.current.client.worker;
    const onMsg = (m: MessageEvent) => { const d = m.data as { type: string; frames?: { truth: [number, number, number] }[] }; if (d.type === 'experiment_frames' && d.frames) frames.push(...d.frames); };
    w.addEventListener('message', onMsg);
    s.current.client.experiment<{ status: string; metrics: Record<string, number | null> }[]>('replay', JSON.stringify(modelSpec(worldId, start, goalXY)), worldId, [0])
      .then((recs) => { if (paths.current !== mine) return; const m = modelSide(recs?.[0] ?? null, frames); mine.model = m?.path ?? null; setCmp((c) => (c && c.goal === goalXY ? { ...c, model: m } : c)); r.current?.setCompare(mine.model, mine.live); })
      .catch((e) => setCmp((c) => (c && c.goal === goalXY ? { ...c, modelNote: `could not run: ${String(e).slice(0, 120)}` } : c)))
      .finally(() => w.removeEventListener('message', onMsg));
  };

  /** send COCO to a place: the model's planner takes it there, or Nav2 while LIVE */
  const sendTo = (to: [number, number]) => {
    const L = liveNow();
    if (L) { L.goal(to[0], to[1]); startCompare(to); } else s.current?.goal(to[0], to[1]);
    setSent(to); setAuto(true);
  };
  const stoppedWords = padOn ? 'COCO is stopped. Hold B for a moment to drive again.' : desktop ? 'COCO is stopped. Press R, or hold the button for a moment, to drive again.' : 'COCO is stopped. Hold the button for a moment to drive again.';

  /** Why COCO stands still although it is on its way, or somebody pushes it: said for as long as that lasts. */
  const standing = !tick ? null : !auto ? (tick.blocked && tick.source === 'teleop' ? (rampStops(tick, p.world, p.custom, s.current?.world?.radius) ? `${RAMP_WORDS} Drive the other way, or turn.` : 'Something is in the way. Drive the other way, or turn.') : null) : hung.current >= 10 ? 'COCO is stuck on something. Drive it free yourself.' : waitWords(tick.game?.avoid);

  const doPrimary = () => {
    const ss = s.current;
    if (!ss || over || racing) return;
    if (latched) { say(stoppedWords); return; }
    sound.current.unlock();
    if (action.kind === 'set' || action.kind === 'point') { setMapOpen(true); return; }
    if (action.kind === 'auto') { void toggleAuto(); return; }
    if (action.can) {
      if (auto && (action.kind === 'grab' || action.kind === 'drop')) sendNowhere();   // the arm's own small drive takes the wheels: COCO is not on its way any more
      if (action.kind === 'grab') { ss.grasp(action.target); haptic('tick', hapticsOn); say('COCO lines up with it first. It may have to turn round for that.'); return; }
      if (action.kind === 'drop') { ss.grasp(); haptic('tick', hapticsOn); return; }
      if (action.kind === 'go' && goal) { sendTo(goal); say('On its way. Drive at any time to take over.'); return; }
    }
    if (action.kind === 'busy') return;
    say(action.why ? `${action.why}.` : 'Nothing to do here.'); sound.current.refuse();
  };

  const toggleAuto = async () => {
    const ss = s.current;
    if (!ss || over) return;
    if (latched) { say(stoppedWords); return; }
    if (racing) { say('This is a race: you drive.'); return; }
    if (auto) { const L = liveNow(); (L ?? ss).manual(); setAuto(false); if (L) say('You drive.'); return; }   // (the model's next tick says so)
    if (hasCargoOrder(p.game)) {
      const to = await ss.query<{ x: number; y: number; why: string } | null>('auto_goal');
      if (!to) { say('COCO can’t find a path from here.'); return; }
      const there: [number, number] = [to.x, to.y];
      ss.goal(to.x, to.y); setGoal(there); setSent(there); r.current?.setGoal(to.why === 'drop' ? there : null);   // what it is to fetch has a pin of its own
      setAuto(true);
      say(to.why === 'drop' ? 'COCO drives to the dock. Drive at any time to take over.' : 'COCO drives there. Drive at any time to take over.');
    } else if (goal) { sendTo(goal); say('On its way. Drive at any time to take over.'); }
    else setMapOpen(true);   // it can only drive itself to a place
  };

  const setGoalAt = (px: number, py: number) => {
    let [x, y] = [px, py];
    setMapOpen(false);
    if (lost && act.current) {   // the driver says where COCO is
      const a = act.current = pointTo(act.current, [x, y]);
      setActView(a); keepActivityBest(p.custom ? null : p.world, a);
      return;
    }
    // the browser model needs a little room round a goal; Nav2 finds a place of its own
    const place = world && occ.current && !liveNow() ? roomNear(world, occ.current, px, py) : [px, py] as const;
    if (!place) { say('COCO can’t get there. Choose a place on the open floor.'); return; }
    [x, y] = place;
    setGoal([x, y]);
    r.current?.setGoal([x, y]);
    if (mapOpen === 'package') { void downloadPackage([x, y]); return; }
    say(latched ? `Goal set. ${stoppedWords}` : movedWords(Math.hypot(x - px, y - py)));
  };

  /** V9: what the rows behind Pause do */
  const rows = {
    auto: () => { closePage(); void toggleAuto(); },
    again: () => startAgain(),
    senses: () => { closePage(); toggleView(); },
    data: () => { closePage(); setPanels(true); },
  };

  const cycleCam = () => { if (!r.current) return; const m = r.current.cam.next(); setCam(m); say(m === 'chase' ? 'Camera behind COCO' : m === 'tactical' ? 'Camera above COCO' : 'Camera free: drag to look around'); };
  /** What View, C and a gamepad's Y do: the next camera; from RViz's view back to the usual one. */
  const changeView = () => { if (view === 'sim') toggleView(); else cycleCam(); };

  const me: RoundId = { game: p.game, seed: p.seed, mode: p.mode ?? 'phone', planner: p.race ? 'astar' : p.planner ?? 'astar', colour: p.colour };
  /** The round is over: the model's own card, the reference bot's (the round carries it) and, in a race, the recording */
  const finish = async () => {
    const ss = s.current!, w = ss.world, ghost = stackGhost.current;
    ss.pause(); sound.current.motor(0, 1);   // (D4: no hum over the results)
    const refs = await fetch(`${BASE}generated/g1/references.json`).then((x) => x.json()).catch(() => null) as { fetch_rush?: Record<string, unknown> } | null;
    const got = await ss.query<{ card: Record<string, unknown>; stars: number | null; reference: Record<string, unknown> | null }>('stars', p.game === 'fetch_rush' ? refs?.fetch_rush?.[String(p.seed)] ?? null : null);
    const f = recorder.current.frames, card = got?.card ?? null, stars = got?.stars ?? null;
    const best = !!card && !!stars && keepRoundBest(me, { stars, net: Number(card.net_deliveries ?? 0), time: Number(card.time_used ?? 0) }) && fullRound(card, got?.reference ?? null);
    sendNowhere(); way.current = []; r.current?.setTarget(null, null); r.current?.setStackGhost(null);
    setOver({ card, stars, reference: got?.reference ?? null, reference_s: w?.game.round?.reference_time_s ?? null, route_m: w?.game.round && me.planner === 'astar' ? w.game.round.ghost_m.reduce((a, b) => a + b, 0) : null,   // (the stored route is A*'s)
     
      driven_m: f.reduce((sum, x, k) => sum + (k ? Math.hypot(x.pose[0] - f[k - 1].pose[0], x.pose[1] - f[k - 1].pose[1]) : 0), 0), stack: ghost && { driving_s: ghost.driving_s, driven_m: ghost.driven_m }, best });
  };
  /** Somewhere else in the same world: asking for it was the tap */
  const open = (q: string) => { askToStart(); navigate(`${BASE}?view=play&${q}`); };
  const seed = FETCH_RUSH_SHIFTS[(FETCH_RUSH_SHIFTS.indexOf(p.seed) + 1) % FETCH_RUSH_SHIFTS.length];
  const next = p.race || p.game === 'rush_hour' ? null : p.game === 'fetch_colour' ? { name: 'Another rod', go: () => open('game=fetch_colour') }
    : { name: 'The next round', go: () => open(`game=fetch_rush&seed=${seed}${p.mode === 'full' ? '&mode=full' : ''}${p.planner && p.planner !== 'astar' ? `&planner=${p.planner}` : ''}`) };
  const leaveRound = () => open('game=free&world=depot');
  /** the page that connects to real ROS 2. A round is the model's own, so it goes on from driving freely */
  const goLive = () => { if (round) open('game=free&world=depot&live=1'); else openPage(csWait ? 'waiting' : 'connect'); };

  // keyboard: WASD/arrows drive; G the button; F COCO drives; C camera; V sensors; X RViz's view; P data; Space STOP; R release; M map; N again; Esc pause
  // V9: Space is STOP wherever the focus is while COCO can move (Enter presses buttons). A model behind an open page stands
  // still, so there Space presses buttons as usual. A box or a list that was clicked gives the keys back to COCO.
  const byPointer = useRef(false), spaceTaken = useRef(false);
  useEffect(() => {
    const keyMap: Record<string, string> = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' };
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'Tab') byPointer.current = false;
      if (padShown.current && !e.repeat) { padShown.current = false; setPadOn(false); }
      if (e.code === 'Tab' || e.code === 'Enter') document.documentElement.removeAttribute('data-pointer');
      const at = e.target instanceof Element ? e.target : null, field = at?.closest('input,select,textarea,dialog');
      const still = p.paused && !liveOn;   // the model stands still behind an open page
      const clicked = !still && byPointer.current && field?.matches('select,input[type=checkbox]');
      if (field && !clicked && e.code !== 'Escape') return;
      if (e.code === 'Space') {
        if (!started && (turn.wait !== 'no' || at?.closest('a,button:not(.dr-stop),summary'))) return;
        if (at?.closest('button,summary') && still) return;
        e.preventDefault();
        spaceTaken.current = true;
        if (!latched || !isStopped()) stop();
        return;
      }
      if (asked) return;
      if (e.code === 'Escape') {
        if (!started) return;
        e.preventDefault();
        if (p.paused) closePage();
        else if (mapOpen) setMapOpen(false);
        else if (panels) setPanels(false);
        else { holdModel(); p.onPause(); }
        return;
      }
      if (e.code === 'KeyR' && started && latched) { if (!e.repeat) { release(); if (!p.paused) say('You can drive again.'); } return; }   // (the sign names it, also beside an open page)
      if (started && p.paused && page === 'pause' && !e.repeat) {   // the keys Pause lists work while it is open
        const row = { KeyF: rows.auto, KeyN: liveOn ? undefined : rows.again, KeyX: rows.senses, KeyP: rows.data }[e.code];
        if (row) { e.preventDefault(); row(); }
        return;
      }
      // V10: the controls are there before the model is. What is held then drives as soon as COCO can (applyHeld, at every picture)
      if (!started && keyMap[e.code]) { held.current.press(e.code, e.repeat); showKeys(); return; }
      if (!started || p.paused || (over && e.code !== 'KeyN')) return;
      if (keyMap[e.code]) { e.preventDefault(); if (!e.repeat && !held.current.size) perf.driveInput(e.timeStamp); if (held.current.press(e.code, e.repeat)) { showKeys(); live.current.applyHeld(); } sound.current.unlock(); return; }
      if (e.repeat) return;
      if (e.code === 'KeyN' && !liveOn) startAgain();
      else if (e.code === 'KeyG' || e.code === 'KeyE') doPrimary();
      else if (e.code === 'KeyF') void toggleAuto();
      else if (e.code === 'KeyC') changeView();
      else if (e.code === 'KeyV') toggleSensors();
      else if (e.code === 'KeyX') toggleView();
      else if (e.code === 'KeyP') setPanels((x) => !x);
      else if (e.code === 'KeyM') { if (racing) say('This is a race: you drive.'); else setMapOpen((m) => !m); }
    };
    const up = (e: KeyboardEvent) => { if (e.code === 'Space' && spaceTaken.current) { spaceTaken.current = false; e.preventDefault(); } if (keyMap[e.code]) { held.current.release(e.code); showKeys(); if (!held.current.size) perf.driveRelease(); live.current.applyHeld(); } };
    // drive.css: keys steer here, so what a mouse pressed last would get the keyboard's ring as soon as COCO is driven
    const pointer = () => { byPointer.current = true; document.documentElement.setAttribute('data-pointer', ''); if (padShown.current) { padShown.current = false; setPadOn(false); } };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('pointerdown', pointer, true);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('pointerdown', pointer, true); };
  });

  /** R5.2: every drive input, to the model or (LIVE) to COCO's coco.v1 gateway, scaled to the robot's teleop limits */
  const driveCmd = (f: number, t: number) => {
    const L = liveNow();
    if (!L) { heldBack.current = false; s.current?.drive(f, t); return; }
    const lim = (s.current?.world?.limits ?? {}) as Record<string, number>;
    const sent = L.drive(f * (lim.teleop_linear ?? 0.5), t * (lim.teleop_angular ?? 1.2));
    heldBack.current = !sent && !!(f || t);   // it is tried again at every picture (applyHeld): what is held drives as soon as Gazebo says that STOP is off
    // STOP latched in Gazebo (yours, or the gateway's when the last driver left): say how to release, at most every 4 s. Not while it is only asked for, or being let go
    if (!sent && (f || t) && L.latched && !L.releasing && performance.now() - stopHint.current > 4000) { stopHint.current = performance.now(); say(stoppedWords); }
  };
  const heldBack = useRef(false);
  const stopHint = useRef(-1e9);
  /** the stick, or the keys that mean the same */
  const steer = (f: number, t: number) => {
    if ((f || t) && !stick.current[0] && !stick.current[1]) perf.driveInput(); else if (!f && !t) perf.driveRelease();
    stick.current = [f, t];
    if (!started) { early.current = !!(f || t); return; }
    if (f || t) setAuto(false); else lastKeys.current = '';   // the stick is let go: a key that is still down drives on (applyHeld)
    driveCmd(f, t);
  };
  /** a thumb was on the stick before the model was there */
  const early = useRef(false);
  // V9: a page, the map or the data over the controls: let go of whatever is held, so COCO never drives on under it
  useEffect(() => {
    if (!(p.paused || mapOpen || panels || over)) return;
    if (!held.current.size && !stick.current[0] && !stick.current[1]) return;   // nothing held: leave a drive COCO does itself alone
    held.current.drop(); lastKeys.current = ''; showKeys(); pad.current.drive.letGo(true);
    steer(0, 0);
  }, [p.paused, mapOpen, panels, over]); // eslint-disable-line react-hooks/exhaustive-deps
  // V9: a window that loses the focus is never sent the key's release, and COCO drove on. Let go of the keys, as the stick does (drive/Stick)
  useEffect(() => {
    // (V10: and of a gamepad's stick, which is only read while pictures are drawn)
    const away = () => { if (!held.current.size && !stick.current[0] && !stick.current[1]) return; held.current.clear(); lastKeys.current = ''; showKeys(); pad.current.drive.letGo(); stick.current = [0, 0]; perf.driveRelease(); driveCmd(0, 0); };
    window.addEventListener('blur', away);
    document.addEventListener('visibilitychange', away);
    return () => { window.removeEventListener('blur', away); document.removeEventListener('visibilitychange', away); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // the hint over the stick goes for good once it has been used
  const moved = tick?.source === 'teleop';
  useEffect(() => { if (moved && !driven) { setDriven(true); p.onDriven(); } }, [moved]); // eslint-disable-line react-hooks/exhaustive-deps
  const lastKeys = useRef('');
  /** the keys that are down, as a drive command: at every key (V9: one let go and pressed again within a slow frame was lost), and every frame */
  const applyHeld = () => {
    const h = held.current, ss = s.current;
    if (!ss || !started) return;
    if (early.current) { early.current = false; if (stick.current[0] || stick.current[1]) { setAuto(false); driveCmd(...stick.current); return; } }
    if (heldBack.current) { if (stick.current[0] || stick.current[1]) { driveCmd(...stick.current); return; } lastKeys.current = ''; }
    const k = h.key();
    if (k === lastKeys.current && stick.current[0] === 0 && stick.current[1] === 0) return;
    if (stick.current[0] !== 0 || stick.current[1] !== 0) return;
    lastKeys.current = k;
    const { forward: f, turn: t } = h.dirs();
    if (f || t) setAuto(false);
    driveCmd(f, t);
  };

  // gamepad: left stick drives, triggers scale throttle and brake; A grab, X auto, Y camera, B STOP, Start pause
  // 2026-12-28: a scaled radial dead zone and the pad used last (drive/pad.ts). A page, the map or the data that opens lets go of
  // the stick as of the keys: it drives again once it has been back in the middle. A pad that is plugged in says so once.
  const pad = useRef<{ use: PadInUse; was: boolean[]; told: boolean; b: PadStop; drive: PadDrive }>({ use: new PadInUse(), was: [], told: false, b: new PadStop(), drive: new PadDrive() });
  const padShown = useRef(false); padShown.current = padOn;
  const pollGamepad = () => {
    const { pad: gp, other } = pad.current.use.pick(navigator.getGamepads?.()), P = pad.current;
    const send = (c: [number, number] | null) => {   // (drive/pad.ts: the pad sends only for a drive it started)
      if (!c) return;
      if (c[0] || c[1]) { if (!stick.current[0] && !stick.current[1]) perf.driveInput(); } else perf.driveRelease();
      stick.current = c; driveCmd(c[0], c[1]);
    };
    // gone, or another one: a button that was down on the old one was not let go by anybody, and a B held there lets nothing drive
    if (other) { P.was = []; if (P.b.holding) { P.b = new PadStop(); setHoldStart(null); } }
    if (!gp) { send(P.drive.step(null, true)); return; }
    const { forward, turn, pressed: b } = padDrive(gp);
    const edge = (i: number) => b[i] && !P.was[i];
    if ((b.some(Boolean) || forward || turn) && !padShown.current) { padShown.current = true; setPadOn(true); }
    if (!P.told && started && (b.some(Boolean) || forward || turn)) { P.told = true; say('Gamepad: the left stick drives, A is the button, B is STOP (hold it to drive again), Start pauses.'); }
    if (over) { P.was = b; return; }
    // B is STOP: at once when pressed; stopped, a hold and a lift let COCO drive again (drive/pad.ts), as with a finger on the sign
    if (edge(1)) { if (P.b.press(performance.now(), isStopped()) === 'stop') stop(); else setHoldStart(performance.now()); }
    else if (!b[1] && P.was[1]) { const go = P.b.lift(performance.now(), isStopped()) === 'release'; setHoldStart(null); if (go) release(); }
    if (!s.current || !started) { P.was = b; return; }
    // Start is what Esc is: it closes the map, which A opens, and the data, before it opens Pause
    if (edge(9) && !asked) { if (!p.paused && mapOpen) setMapOpen(false); else if (!p.paused && panels) setPanels(false); else { if (!p.paused) holdModel(); p.onPause(); } }
    if (!p.paused && !mapOpen) {
      if (edge(0)) { doPrimary(); haptic('tick', hapticsOn); }
      if (edge(2)) void toggleAuto();
      if (edge(3)) changeView();
    }
    send(P.drive.step({ forward, turn }, !p.paused && !mapOpen));
    P.was = b;
  };

  const onSlow = (fps: number) => {
    if (!isPhone()) return;
    const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    const now: PlaySettings = { quality: p.tier, phone120: readPref('phone120', false, isBool) };
    const rec = recommendedSettings(coarse);
    if (heavier(now, rec)) setRecommend({ fps, to: rec });
  };
  live.current = { pollGamepad, applyHeld, watching: started && !p.paused, running: started, onSlow };

  // canvas: mouse drag orbits, wheel zooms, a click on the floor sets a goal (desktop); two fingers orbit and pinch
  const onCanvasDown = (e: React.PointerEvent) => {
    canvas.current!.setPointerCapture(e.pointerId);
    touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: e.timeStamp });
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
    if (!t || !r.current || !started || over || lost || racing) return;
    // V3 (audit A-P1-4): a short tap sets a goal with a finger or a pen too (it was mouse only; a drag still looks around)
    // (how long it took by the input's own times, as for STOP: on a computer that draws slowly a picture came between press and release, and the click did nothing)
    const slop = e.pointerType === 'mouse' ? 5 : 10;
    if (touches.current.size === 0 && Math.hypot(e.clientX - t.x0, e.clientY - t.y0) < slop && e.timeStamp - t.t0 < 400) {
      const at = r.current.pick(e.clientX, e.clientY);
      if (at) setGoalAt(at[0], at[1]);
    }
  };

  // STOP: down stops at once (any finger, any time); latched, a HOLD releases it
  const stopDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    if (!isStopped()) { stop(); return; }
    holdDownTs.current = e.timeStamp;
    setHoldStart(performance.now());
  };
  // the finger came up: release if it was down long enough, by the input's own times (the only place a hold releases)
  const stopUp = (e: React.PointerEvent) => {
    e.stopPropagation();
    if (heldLongEnough(holdDownTs.current, e.timeStamp)) { release(); return; }
    holdDownTs.current = null;
    setHoldStart(null);
  };
  const stopCancel = () => { holdDownTs.current = null; setHoldStart(null); };
  // V8 close: the hold releases on the lift only (stopUp, by the input's own timestamps). A timer here may show
  // that the hold is long enough, never release: a page cannot know of a lift it has not yet been given, and in CI
  // a timer released a 200 ms tap whose lift was still queued (game/hold.ts)
  const [holdReady, setHoldReady] = useState(false);
  useEffect(() => {
    setHoldReady(false);
    if (holdStart === null) return;
    const t = setTimeout(() => setHoldReady(true), STOP_HOLD_MS);
    return () => clearTimeout(t);
  }, [holdStart]);

  // (the model stands still when it is stopped and when a round is over; its last tick may be from before. Gazebo's own speed is said as it is)
  const v = !liveOn && (latched || over) ? 0 : tick?.v ?? 0;
  const mode = latched || tick?.source === 'stop' ? 'stopped' : over && !liveOn ? 'idle' : tick?.source === 'teleop' ? 'manual' : tick?.source === 'planner' || tick?.source === 'mission' ? 'auto' : 'idle';
  const cargo = order?.[0] ? tick?.game?.objects?.find((x) => x[0] === order[0]) : null, dock = order?.[1];
  const marks: PlanMarks = {
    pose: lost ? null : tick?.pose ?? null,   // that is the question
    plan: route,
    goal: actView?.guess ?? goal,
    actors: (tick?.game?.actors ?? []).map((a) => [a[1], a[2]] as [number, number]),
    targets: (cargo && !tick?.game?.assist?.carried ? [{ xy: [cargo[1], cargo[2]], state: 'next' }]
      : actView?.setup.bay ? [{ xy: [actView.setup.bay.x, actView.setup.bay.y], state: actView.done ? 'done' : 'next' }]
        : actView && marksOf(actView).points?.map((xy, k) => ({ xy, state: k < (actView.next ?? 0) || actView.done ? 'done' as const : k === (actView.next ?? 0) ? 'next' as const : 'later' as const }))) || undefined,
    bays: zones.filter((z) => z.role === 'drop' && (!round || z.id === dock)),
    fog: actView?.setup.roomMask && actView.seen ? { mask: actView.setup.roomMask, seen: actView.seen, version: Math.floor((actView.seenCount ?? 0) / 150) } : undefined,
  };

  const best = useMemo(() => (actView?.done && !liveOn ? readActivityBest(p.custom ? null : p.world, actView.id, actView.setup.race?.id) : null), [actView?.id, actView?.done, liveOn]); // eslint-disable-line react-hooks/exhaustive-deps

  // V9: the world is the screen: the map and the instruments, the label with ROS 2 and Pause, the stick, the main button with View and Map, STOP
  const keys = !!desktop, sheet = started && p.paused, watching = liveOn && liveSrc.current?.driving === false;
  /** With real ROS 2: that COCO does not answer. It stands above every other message, for as long as that lasts */
  const unheard = !liveOn ? null : liveSrc.current?.trouble === 'stop' ? 'COCO has not answered STOP. It is sent again when the connection is back. If the connection is gone, COCO’s own software stops it.'
    : liveSrc.current?.trouble === 'line' ? 'COCO does not answer. What you see is its last report. If the connection is gone, its own software stops it.' : null;
  /** ... and what goes on in Gazebo behind an open page, or while a phone is to be turned */
  const goesOn = !liveOn ? null : unheard ?? (latched ? 'COCO is stopped in Gazebo, and stays so until you hold the button.' : `COCO keeps going in Gazebo while this page is open. ${watching ? 'You are watching, so STOP does not work for you.' : 'Press STOP to stop it.'}`);
  return <main className="dr" data-g1="play" data-testid="arena" data-ready="false" data-view={view} data-stopped={latched || undefined} data-wait={turn.wait === 'no' ? undefined : turn.wait} onPointerDown={() => sound.current.unlock()} onPointerUp={lifted}>
    <div ref={holder} className="dr-world" onPointerDown={onCanvasDown} onPointerMove={onCanvasMove} onPointerUp={onCanvasUp} onPointerCancel={onCanvasUp} onContextMenu={(e) => e.preventDefault()}>
      {(place || turn.wait !== 'no') && <Picture of={picture} />}
    </div>
    {turn.wait === 'ask' && <TurnPhone turn={turn} note={started ? goesOn : null} />}
    <div className="dr-hud" inert={sheet || !!mapOpen || turn.wait !== 'no'} data-covered={sheet || !!mapOpen || undefined} data-dock={panels || undefined} data-map={mapOpen || undefined} data-live={liveOn || undefined}>
      <Stick enabled={(!latched || !!liveNow()?.releasing) && !p.paused && !over && !mapOpen} keys={keys} pressed={keysDown} onEngage={() => haptic('tick', hapticsOn)} hint={driven || over ? undefined : keys ? 'Hold W to drive, or drag here' : 'Drag to drive'} onChange={steer} />
      <div className="dr-gauge">
        {world && occ.current ? <MiniPlan world={world} occupancy={occ.current} marks={sensors && !lost ? { ...marks, hits: hits.current } : marks} /> : <div className="dr-map" data-empty="" />}
        {sensors && view === 'game' && <LaserScale />}
        <Instruments v={v} max={(world?.limits as Record<string, number> | undefined)?.teleop_linear ?? 0.5} pose={lost ? null : tick?.pose ?? null} goal={goal} mode={mode}
          live={liveOn ? simSpeedText(clock.current.rtf()) : ''} />
        {p.showPerf && <span className="dr-perf" data-testid="g1-perf">{perfText}</span>}
      </div>
      <Corner evidence={liveOn ? 'LIVE' : 'MODEL'} keys={keys} pad={padOn} onPause={() => openPage('pause')} onData={() => setPanels((x) => !x)} data={panels}>
        {!liveOn && <button type="button" data-testid="r5-live-button" onClick={goLive}>Drive real ROS 2</button>}
      </Corner>
      {!started && !error && <Getting share={modelReady ? 1 : share} slow={slowStart} words={csHandedOff ? 'Your other COCO Lab tab has it now and changes over to real ROS 2 by itself. You can close this tab.'
        : csWait ? `${STAGE_WORDS[csWait.w.stage]}. Until it is there you can drive the model.` : null} testId={csHandedOff ? 'v8-handed' : csWait ? 'v8-wait-title' : undefined} onAgain={startAgain} />}
      <div className="dr-notes">
        <h1 className="dr-obj" data-testid="objective">{!round && !actView && <span className="dr-obj-kind">Free drive</span>}{worldName}</h1>
        {error && <Note testId="dr-error" wide><p role="alert">{started ? 'The model stopped, so COCO cannot move.' : 'It could not start.'} <small>{error}</small></p><nav><button type="button" onClick={startAgain}>Start again</button></nav></Note>}
        {recommend && <Note testId="g2-recommend" wide>
          <p role="status">This phone draws {recommend.fps.toFixed(0)} pictures a second with your settings. Simpler pictures run smoother.</p>
          <nav><button type="button" onClick={() => { const to = recommend.to; setRecommend(null); p.onRecommended?.(to); }}>Use them and start again</button><button type="button" onClick={() => setRecommend(null)}>Keep mine</button></nav></Note>}
        <UpdateNotice drive />
        {/* (until COCO can be driven, the line about what still loads says it) */}
        {csWait && !liveOn && started && <WaitingNote wait={csWait.w} startedAt={csWait.t0} onOpen={() => openPage('waiting')} />}
        {cmp && <CompareNote c={cmp} onClose={endCompare} />}
        {actView && <ChallengeNote a={actView} live={liveOn} best={best} onAgain={again} onEnd={endActivity} onMore={() => openPage('challenges')} />}
        {round && !over && tick && <RoundNote now={roundNow({ game: p.game, tick, objects: world?.game.objects, zones, colour: p.colour, waits: s.current?.waits })} race={!!stackGhost.current} onEnd={leaveRound} />}
        {over && <RoundOver game={p.game} end={over} next={next?.name ?? null} onNext={() => next?.go()} onAgain={startAgain} onMore={() => openPage('challenges')} onEnd={leaveRound} />}
        <SentNote />
        {view === 'sim' && <Note testId="g2-sim-caption"><p>As RViz shows it</p><button type="button" data-testid="g2-view-game" onClick={toggleView}>Normal view</button></Note>}
        <div className="dr-says" role="status" data-testid="play-message">
          {unheard ? <p data-testid="live-unheard">{unheard}</p> : busy ? <p data-testid="g1-busy">COCO is planning its path. The clock waits for it.</p> : !p.paused && !over && (toast ? <p key={toast.key}>{toast.text}</p> : latched ? <p>{stoppedWords}</p> : standing && <p>{standing}</p>)}
        </div>
      </div>
      {!over && <ThumbButton kind="view" keys={keys} pad={padOn} cam={view === 'sim' ? 'sim' : cam} onPress={changeView} />}
      {!over && !racing && <ThumbButton kind="map" keys={keys} onPress={() => { if (started) setMapOpen(true); /* (while COCO is getting ready there is no map yet) */ }} />}
      {!over && !racing && <ActionButton a={action} keys={keys} quiet={p.paused} pad={padOn} onPress={() => { if (action.can) { sound.current.click(); haptic('tick', hapticsOn); } doPrimary(); }} />}
      {panels && <Data tab={panelTab} onTab={setPanelTab} onClose={() => setPanels(false)} displays={displays} onDisplays={changeDisplays}
        info={world?.game.ros ?? null} stats={(liveOn ? liveStats : stats).current} recorder={(liveOn ? liveRecorder : recorder).current} frame={(liveOn ? liveRecorder : recorder).current.frames.at(-1) ?? null}
        map={world ? { width: world.width, height: world.height, resolution: world.resolution, origin: world.origin } : null} occupancy={occ.current} goal={planGoal.current}
        echo={echo} onEcho={(topic) => { setEcho(topic); setPanelTab('echo'); }} live={liveOn ? { graph: liveGraph } : null}
        onPackage={() => void downloadPackage()} lines={log} strip={tick ? strip(tick) : null} gap={liveOn ? truthGap(liveSrc.current?.welcome?.config?.truth_frame, tick?.truth, tick?.pose) : null} />}
    </div>
    {mapOpen && world && occ.current && <FullPlan world={world} occupancy={occ.current} marks={marks} touch={!keys} asks={lost ? 'the place where COCO is now' : mapOpen === 'package' ? 'the goal to put in the package' : 'where COCO should go'} onGoal={setGoalAt} onClose={() => setMapOpen(false)} />}
    {sheet && <div className="dr-scrim" onPointerDown={keys ? closePage : undefined} />}
    {sheet && page === 'pause' && <PauseSheet live={liveOn} note={goesOn} keys={keys} round={round} cam={cam} senses={view === 'sim'} waiting={!!csWait} sensors={sensors} onSensors={setSensors}
      onPage={(to) => (to === 'connect' ? goLive() : setPage(to))} onClose={closePage} onAgain={rows.again} onSenses={rows.senses}
      onCamera={(m) => { if (view === 'sim') setView('game'); r.current?.cam.setMode(m); setCam(m); }} />}
    {sheet && page === 'challenges' && <ChallengeSheet world={p.world} custom={!!p.custom} live={liveOn} planner={p.planner ?? 'astar'} current={actView && !actView.done ? actView.id : null} onBack={() => setPage('pause')} onClose={closePage}
      onStart={(id, level) => { if (round) { open(`game=free&world=depot&activity=${id}`); return; } closePage(); setAskedAct((x) => ({ id, level, k: x ? x.k + 1 : 0 })); }} />}
    {sheet && (page === 'connect' || (page === 'waiting' && !csWait)) && <ConnectSheet on={liveOn} watching={watching} words={liveWords} world={p.world === 'proving' ? 'proving' : 'depot'} docker={!!p.connectFirst}
      onConnect={connectLive} onDisconnect={() => disconnectLive(true)} onCodespace={(l) => { setPage('waiting'); waitCodespace(l); }} onCodespaceOpened={startCodespaceWait}
      hosted={HOSTED_SESSIONS ? { phase: hostedPhase, left: hostedLeft, onTry: () => void tryHosted(), onCancel: endHosted } : undefined}
      spawnWords={spawnWords} onSpawn={spawnUrdf} onBack={() => setPage('pause')} onClose={closePage} />}
    {sheet && page === 'waiting' && csWait && <WaitingSheet wait={csWait.w} startedAt={csWait.t0} onStop={stopWaiting} onBack={() => setPage('pause')} onClose={closePage} />}
    {sheet && page === 'settings' && <SettingsSheet tier={p.tier} onTier={p.onTier} planner={p.race ? null : p.planner ?? 'astar'} onPlanner={p.onPlanner} onSound={(on) => { sound.current.setEnabled(on); sound.current.unlock(); }} onBack={() => setPage('pause')} onClose={closePage} />}
    {sheet && page === 'help' && <HelpSheet keys={keys} objects={!!world?.game.objects?.length} onBack={() => setPage('pause')} onClose={closePage} />}
    {glLost && <section className="dr-lost" data-testid="g1-gl-lost" role="alert">
      <h2>The picture stopped</h2>
      <p>Your browser took the graphics card away from this page. It usually comes back by itself in a moment. If it does not, load the page again: the drive starts from the beginning.</p>
      <nav><button type="button" className="cl-btn" onClick={() => window.location.reload()}>Load it again</button><a className="cl-link" href={`${BASE}?view=play`}>Choose another world</a></nav>
    </section>}
    {(turn.wait === 'no' || started) && <StopButton latched={latched} holding={holdStart !== null} heldLongEnough={holdReady} keys={keys} pad={padOn} onDown={stopDown} onUp={stopUp} onCancel={stopCancel} onPress={() => { if (latched) release(); else stop(); }} />}
  </main>;
}

export type { InputRow };
