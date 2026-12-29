// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * R6.B3: the Fleet page of Research (?view=workbench&tab=fleet; ?view=fleet still opens it) -- 2 to 4 COCOs in the Depot,
 * MODEL only.
 *
 * Compare: two fleet planners on one round of multi-depot-30, replayed side by side; each side is that very experiment run
 * (coco_lab.experiments.run_one in the worker), so its numbers are the ones in Research's results. A row there links to this
 * page (#xexp=..&xrun=i), which then replays that run alone.
 * Drive: you drive robot_1 (teleop); the others follow CBS's plan for them, by its order: they do not know where you will
 * go, and stop when you block them.
 * Every frame is namespaced as ROS does for many robots: map -> robot_<n>/odom -> robot_<n>/base_link -> robot_<n>/laser.
 * No ROS, no Gazebo, no LIVE: a fleet in the model.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { css, DARK, LIVE } from '../design/brush';
import { setLive } from '../design/evidence';
import { BROKEN_LINK, Lost } from '../design/Lost';
import { fragmentSpec } from '../compare/experiment_mode';
import { Scroll } from '../design/Scroll';
import { reducedMotion } from '../prefs';
import { defaultPoolSize, ExperimentPool } from '../workbench/pool';
import type { ExperimentSpec } from '../workbench/spec';
import { onPhone } from '../workbench/useExperiment';
import {
  decodeOccupancy, FLEET_ALGORITHMS, FLEET_LABEL, FLEET_SAYS, FLEET_WORLD, fleetSpec, fmt, frameTime, mapToCanvas, OUTCOME, outcomeText, ROBOT_COLOURS, ROUND_KINDS, runIndex, sideTitles,
  teleopFromKeys, type FleetAlgorithm, type FleetMap, type FleetReplay, type FleetRobot, type FleetState, type Round,
} from './fleet_model';
import { FleetSim3D } from './FleetSim3D';
import '../design/replay.css';

const BASE = import.meta.env.BASE_URL;
const SPEC = JSON.stringify(fleetSpec([...FLEET_ALGORITHMS]));
const wrong = (e: unknown) => String((e as Error).message ?? e);

/** The run a results-table row links to (`?xrun=i#xexp=..`): null when the address carries none, `'broken'` when it carries one
 * that cannot be read (cut, changed, not a fleet experiment, not a run number): the page says so and opens as it does without
 * one (v8.0.1). The spec goes through M5's bounded decoder, as Compare's does. Exported for the tests. */
export function fleetLink(search = window.location.search, hash = window.location.hash): { spec: ExperimentSpec; run: number } | 'broken' | null {
  const q = new URLSearchParams(search), r = q.get('xrun');
  const m = /(?:^|[#&])xexp=([^&]*)/.exec(hash);
  if (!m && r === null) return null;
  if (!m || r === null || !/^\d+$/.test(r) || !Number.isSafeInteger(Number(r))) return 'broken';
  try {
    const spec = fragmentSpec(m[1]);
    return spec.family === 'multirobot' ? { spec, run: Number(r) } : 'broken';
  } catch { return 'broken'; }
}
/** The worker refuses a run the experiment does not have (arena_glue._fleet_op): that too is a link that was changed. */
const NO_SUCH_RUN = /Invalid run index/;

/** The floor, and its picture: one point for each square of the map, drawn once and then only copied (in ordinary memory: see game/world/textures.ts). */
interface Floor { map: FleetMap; occ: Uint8Array; picture: HTMLCanvasElement }
function floorOf(map: FleetMap): Floor {
  const occ = decodeOccupancy(map), picture = document.createElement('canvas');
  picture.width = map.width; picture.height = map.height;
  const g = picture.getContext('2d', { willReadFrequently: true })!, image = g.createImageData(map.width, map.height);
  for (let i = 0; i < occ.length; i++) image.data.set([...(occ[i] ? DARK.wall : DARK.free), 255], 4 * i);
  g.putImageData(image, 0, 0);
  return { map, occ, picture };
}

/** The part of the floor a round is about: where everybody starts, drives and arrives, with some room around it, as wide as 3 to 2. */
type Frame = { x: number; y: number; w: number; h: number };
function frameOf({ map }: Floor, points: [number, number][]): Frame {
  const W = map.width * map.resolution, H = map.height * map.resolution, [ox, oy] = map.origin;
  if (!points.length) return { x: ox, y: oy, w: W, h: H };
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]), x0 = Math.min(...xs) - 3, x1 = Math.max(...xs) + 3, y0 = Math.min(...ys) - 3, y1 = Math.max(...ys) + 3;
  const w = Math.min(W, 1.5 * H, Math.max(15, x1 - x0, 1.5 * (y1 - y0))), h = w / 1.5;
  return { x: Math.min(ox + W - w, Math.max(ox, (x0 + x1 - w) / 2)), y: Math.min(oy + H - h, Math.max(oy, (y0 + y1 - h) / 2)), w, h };
}

interface Shown { x: number; y: number; theta: number; route?: [number, number][]; goal?: [number, number]; name?: string }

function paint(canvas: HTMLCanvasElement | null, floor: Floor | null, robots: Shown[], frame: Frame | null) {
  const g = canvas?.getContext('2d');
  if (!canvas || !floor || !frame || !g) return;
  const dpr = window.devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight, { map } = floor;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  const t = mapToCanvas({ ...map, origin: [frame.x, frame.y], width: frame.w / map.resolution, height: frame.h / map.resolution }, w, h), W = map.width * map.resolution, H = map.height * map.resolution;
  g.imageSmoothingEnabled = false;
  g.drawImage(floor.picture, t.x(map.origin[0]), t.y(map.origin[1] + H), W * t.scale, H * t.scale);
  g.lineJoin = 'round'; g.lineWidth = 2;
  robots.forEach(({ route, goal }, i) => {
    g.strokeStyle = ROBOT_COLOURS[i % 4];
    if (route && route.length > 1) {
      g.globalAlpha = .6; g.beginPath();
      route.forEach(([x, y], k) => (k ? g.lineTo(t.x(x), t.y(y)) : g.moveTo(t.x(x), t.y(y))));
      g.stroke(); g.globalAlpha = 1;
    }
    const to = goal ?? route?.at(-1);
    if (to) { g.beginPath(); g.arc(t.x(to[0]), t.y(to[1]), Math.max(8.5, .4 * t.scale), 0, 2 * Math.PI); g.stroke(); }
  });
  const r = Math.max(5.5, .22 * t.scale), ring = Math.max(8.5, .4 * t.scale) + 1, box = (x: number, y: number, a: number) => ({ x: t.x(x) - a, y: t.y(y) - a, w: 2 * a, h: 2 * a });
  const taken = [...robots.map((p) => box(p.x, p.y, r + 1)), ...robots.flatMap(({ route, goal }) => { const to = goal ?? route?.at(-1); return to ? [box(to[0], to[1], ring)] : []; })];
  robots.forEach((p, i) => {
    const x = t.x(p.x), y = t.y(p.y);
    g.fillStyle = ROBOT_COLOURS[i % 4]; g.strokeStyle = LIVE; g.lineWidth = 1.5;
    g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI); g.fill(); g.stroke();
    g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + r * Math.cos(p.theta), y - r * Math.sin(p.theta)); g.stroke();   // which way it faces
  });
  // its number, in the nearest place beside it that is free, and on the floor rather than on a shelf
  const shelf = (px: number, py: number) => { const c = Math.floor((px - t.x(map.origin[0])) / t.scale / map.resolution), r0 = Math.floor((py - t.y(map.origin[1] + H)) / t.scale / map.resolution); return c < 0 || r0 < 0 || c >= map.width || r0 >= map.height || floor.occ[r0 * map.width + c] > 0; };
  g.font = '600 15px Barlow, Arial, sans-serif'; g.textBaseline = 'middle';
  robots.forEach((p, i) => {
    const text = p.name ?? String(i + 1), tw = g.measureText(text).width + 4, th = 16, x = t.x(p.x), y = t.y(p.y), free = (b: { x: number; y: number }) => !taken.some((o) => b.x < o.x + o.w && o.x < b.x + tw && b.y < o.y + o.h && o.y < b.y + th);
    const places = [r + 2, ring + 2, r + 18, r + 34].flatMap((d) => [[d, -th / 2 - r], [-d - tw, -th / 2 - r], [d, r - th / 2], [-d - tw, r - th / 2], [-tw / 2, -d - th], [-tw / 2, d]]).map(([dx, dy]) => ({ x: x + dx, y: y + dy }));
    const onShelf = (b: { x: number; y: number }) => [0, .5, 1].some((u) => [.1, .5, .9].some((v) => shelf(b.x + u * tw, b.y + v * th)));
    const at = places.find((b) => free(b) && !onShelf(b)) ?? places.find(free) ?? places[0];
    taken.push({ ...at, w: tw, h: th });
    g.lineWidth = 4; g.strokeStyle = css(DARK.free, .85); g.strokeText(text, at.x + 2, at.y + th / 2);
    g.fillStyle = DARK.ink; g.fillText(text, at.x + 2, at.y + th / 2);
  });
}

/** Between two of the run's frames (0.2 s apart; frame k is (2k + 1) · 0.1 s into the drive, frameTime) a robot is drawn on the straight line between them. */
function at(replay: FleetReplay, turn: number): Shown[] {
  const last = replay.frames.length - 1, k = Math.min(Math.floor(turn), last), f = k < last ? turn - k : 0, a = replay.frames[k] ?? [], b = replay.frames[Math.min(k + 1, last)] ?? a;
  return a.map(([x, y, theta], i) => {
    const [x2, y2, theta2] = b[i], d = Math.atan2(Math.sin(theta2 - theta), Math.cos(theta2 - theta));
    return { x: x + f * (x2 - x), y: y + f * (y2 - y), theta: theta + f * d, route: replay.routes[`robot_${i + 1}`] };
  });
}

const RATE = 4;   // four times as fast as the drive itself

/** One or two maps on one timeline. */
function Maps({ floor, sides, waiting, says }: { floor: Floor | null; sides: { title: string; replay: FleetReplay | null }[]; waiting: Shown[]; says: string }) {
  const canvases = useRef<(HTMLCanvasElement | null)[]>([]), slider = useRef<HTMLInputElement>(null), clock = useRef<HTMLParagraphElement>(null), turn = useRef(0);
  const [playing, setPlaying] = useState(false), [ended, setEnded] = useState(false);
  const replays = sides.map((s) => s.replay), last = Math.max(0, ...replays.map((r) => (r ? r.frames.length - 1 : 0))), dt = replays.find(Boolean)?.frame_dt ?? .2;
  const frame = useMemo(() => floor && frameOf(floor, [...waiting.flatMap((p): [number, number][] => [[p.x, p.y], ...(p.goal ? [p.goal] : [])]), ...replays.flatMap((r) => (r ? Object.values(r.routes).flat() : []))]), [floor, waiting, ...replays]);   // eslint-disable-line react-hooks/exhaustive-deps
  const show = useCallback((k: number) => {
    turn.current = Math.max(0, Math.min(last, k));
    canvases.current.forEach((c, i) => paint(c, floor, replays[i] ? at(replays[i], turn.current) : waiting, frame));
    if (slider.current) { slider.current.value = String(Math.round(turn.current)); slider.current.style.setProperty('--done', `${last ? 100 * turn.current / last : 0}%`); }
    if (clock.current) clock.current.textContent = replays.some(Boolean) ? `${frameTime(turn.current, dt).toFixed(1)} s` : '0 s';   // the worker keeps the poses after ticks 1, 3, 5 …
    setEnded(last > 0 && turn.current >= last);
  }, [floor, frame, waiting, last, dt, ...replays]);   // eslint-disable-line react-hooks/exhaustive-deps
  const latest = useRef(show);
  latest.current = show;
  // COCO drives here from the first moment, in the browser model
  useEffect(() => { setLive('MODEL'); return () => setLive(null); }, []);
  useEffect(() => { show(turn.current); }, [show]);
  useEffect(() => {
    const size = new ResizeObserver(() => latest.current(turn.current));
    if (canvases.current[0]) size.observe(canvases.current[0]);
    void document.fonts?.load('600 15px Barlow').then(() => latest.current(turn.current));
    return () => size.disconnect();
  }, []);
  // each new run starts from the beginning, on both sides; with reduced motion it shows how it ended
  useEffect(() => { const quiet = reducedMotion(); latest.current(quiet ? last : 0); setPlaying(last > 0 && !quiet); }, [last, ...replays]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!playing) return;
    let raf = 0, before = 0;
    const step = (now: number) => {
      if (before) latest.current(turn.current + Math.min(100, now - before) / 1000 * RATE / dt);
      before = now;
      if (turn.current >= last) { setPlaying(false); return; }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, last, dt]);
  return <div className="fl cl-live">
    <div className="race-bar fleet-scrub">
      <button type="button" className="cl-btn cl-btn--line" disabled={!last} onClick={() => { if (!playing && ended) turn.current = 0; setPlaying(!playing); }}>{playing ? 'Pause' : ended ? 'Play again' : 'Play'}</button>
      <input ref={slider} type="range" min={0} max={Math.max(1, last)} step={1} defaultValue={0} disabled={!last} aria-label="Time in the drive" onChange={(e) => { setPlaying(false); show(Number(e.target.value)); }} />
      <p ref={clock} className="fl-clock">0 s</p>
    </div>
    <div className="fl-maps">{sides.map((s, i) => <section key={i} className="fleet-pane" aria-label={s.title}>
      <h2>{s.title}</h2>
      <p>{s.replay ? outcomeText(s.replay.record.status, s.replay.record.metrics) : ' '}</p>
      <canvas ref={(el) => { canvases.current[i] = el; }} role="img" aria-label={`${s.title}: the Depot from above, with every COCO and its route`} />
    </section>)}</div>
    <p className="fl-says" role="status">{says}</p>
  </div>;
}

/** What the run measured, one column for each side. */
const ROWS: [string, (r: FleetReplay['record']) => string][] = [
  ['The last one arrived after', (r) => (r.metrics.makespan_s === null ? '-' : `${fmt(r.metrics.makespan_s)} s`)],
  ['Everybody’s driving time together', (r) => (r.metrics.sum_of_times_s === null ? '-' : `${fmt(r.metrics.sum_of_times_s)} s`)],
  ['Stuck', (r) => fmt(r.metrics.deadlocked_robots)],
  ['Touched each other', (r) => fmt(r.metrics.contacts)],
  ['Clashes in the plan', (r) => fmt(r.metrics.plan_conflicts)],
  ['Steps in the plan, until the last one is there', (r) => fmt(r.metrics.makespan_steps)],
  ['Steps in the plan, everybody’s together', (r) => fmt(r.metrics.soc_steps)],
];
function Numbers({ sides }: { sides: { title: string; replay: FleetReplay | null }[] }) {
  const done = sides.flatMap((s) => (s.replay ? [{ title: s.title, r: s.replay.record }] : []));
  if (!done.length) return null;
  return <Scroll label="What the drive measured" className="fl-numbers"><table className="rs-table">
    <thead><tr><td />{done.map((d, k) => <th key={k} scope="col">{d.title}</th>)}</tr></thead>
    <tbody>
      <tr><th scope="row">What happened</th>{done.map((d, k) => <td key={k} data-testid="fleet-status" data-status={d.r.status} data-chain={d.r.chain}><b>{OUTCOME[d.r.status] ?? d.r.status}</b></td>)}</tr>
      {ROWS.map(([name, of]) => <tr key={name}><th scope="row">{name}</th>{done.map((d, k) => <td key={k}>{of(d.r)}</td>)}</tr>)}
      <tr><th scope="row">Check code of the run</th>{done.map((d, k) => <td key={k}><code>{d.r.chain.slice(0, 12)}</code></td>)}</tr>
    </tbody></table></Scroll>;
}

type Ask = () => ExperimentPool;

function Compare({ pool, floor, rounds, round, pick, start, onBusy }: { pool: Ask; floor: Floor | null; rounds: Round[]; round: number; pick: (i: number) => void; start: Shown[]; onBusy: (b: boolean) => void }) {
  const [algos, setAlgos] = useState<[FleetAlgorithm, FleetAlgorithm]>(['independent', 'cbs']), [replays, setReplays] = useState<(FleetReplay | null)[]>([null, null]);
  const [busy, setBusy] = useState(''), [error, setError] = useState('');
  const titles = sideTitles(algos), sides = [0, 1].map((k) => ({ title: titles[k], replay: replays[k] }));
  const clear = () => { setReplays([null, null]); setError(''); };
  const runBoth = async () => {
    const out: (FleetReplay | null)[] = [null, null];
    clear(); onBusy(true);
    try {
      for (const k of [0, 1]) {
        setBusy(k ? 'That is the first one. Working out the second…' : 'Working out the first one. Both together take about a minute.');
        out[k] = await pool().fleet<FleetReplay>('fleet_replay', SPEC, FLEET_WORLD, { index: runIndex(FLEET_ALGORITHMS.indexOf(algos[k]), round, rounds.length, 0, FLEET_ALGORITHMS.length) });
        setReplays([...out]);
      }
    } catch (e) { setError(wrong(e)); }
    setBusy(''); onBusy(false);
  };
  return <section aria-label="Compare two ways to plan">
    <form className="fl-form" onSubmit={(e) => { e.preventDefault(); void runBoth(); }}>
      <label className="cl-field">Situation<select value={round} disabled={!rounds.length || !!busy} onChange={(e) => { clear(); pick(Number(e.target.value)); }}>
        {ROUND_KINDS.map(([mode, name]) => <optgroup key={mode} label={name}>{rounds.map((r, i) => (r.features?.mode === mode ? <option key={r.id} value={i}>{r.robots.length} COCOs, round {i + 1}</option> : null))}</optgroup>)}</select>
        <small>{ROUND_KINDS.find(([m]) => m === rounds[round]?.features?.mode)?.[1] ?? ' '}</small></label>
      {[0, 1].map((k) => <label key={k} className="cl-field">{k ? 'Another way' : 'One way to plan'}<select value={algos[k]} disabled={!!busy} onChange={(e) => { clear(); setAlgos((a) => (k ? [a[0], e.target.value as FleetAlgorithm] : [e.target.value as FleetAlgorithm, a[1]])); }}>
        {FLEET_ALGORITHMS.map((a) => <option key={a} value={a}>{FLEET_LABEL[a]}</option>)}</select><small>{FLEET_SAYS[algos[k]]}</small></label>)}
      <button className="cl-btn" data-testid="fleet-run" disabled={!floor || !rounds.length || !!busy}>{busy ? 'Running…' : 'Run both'}</button>
    </form>
    {error && <Lost error={error}>That did not work.</Lost>}
    <Maps floor={floor} sides={sides} waiting={start} says={busy || (replays[1] ? `${RATE} times as fast as the drive itself.` : floor ? 'Every COCO is at its start. The ring in its colour is where it wants to go.' : 'Getting the Depot ready…')} />
    <Numbers sides={sides} />
  </section>;
}

function Linked({ pool, floor, link, onBusy }: { pool: Ask; floor: Floor | null; link: { spec: ExperimentSpec; run: number }; onBusy: (b: boolean) => void }) {
  const [replay, setReplay] = useState<FleetReplay | null>(null), [error, setError] = useState('');
  useEffect(() => {
    let on = true;
    onBusy(true);
    pool().fleet<FleetReplay>('fleet_replay', JSON.stringify(link.spec), link.spec.world ?? FLEET_WORLD, { index: link.run })
      .then((r) => { if (on) setReplay(r); }, (e) => { if (on) setError(NO_SUCH_RUN.test(wrong(e)) ? BROKEN_LINK : wrong(e)); }).finally(() => { if (on) onBusy(false); });
    return () => { on = false; };
  }, [pool, link, onBusy]);
  const none = useMemo(() => [], []), sides = [{ title: `Run ${link.run}`, replay }];
  return <section aria-label="One run of an experiment" className="fl-one">
    <p className="tl-note" data-testid="fleet-linked">This is run {link.run} of the experiment you came from, driven once more. Its numbers are the ones in that table. <a href={`${BASE}?view=workbench&tab=fleet`}>Compare two ways to plan instead</a></p>
    {error && <Lost error={error}>That did not work.</Lost>}
    <Maps floor={floor} sides={sides} waiting={none} says={replay ? `${RATE} times as fast as the drive itself.` : error ? '' : 'Working it out…'} />
    <Numbers sides={sides} />
  </section>;
}

const IS = { arrived: 'has arrived', waiting: 'waits its turn', blocked: 'is blocked', driving: 'is driving' };

function Drive({ pool, floor, round, start, blocked }: { pool: Ask; floor: Floor | null; round: number; start: Shown[]; blocked: boolean }) {
  const [state, setState] = useState<FleetState | null>(null), [running, setRunning] = useState(false), [getting, setGetting] = useState(false), [rate, setRate] = useState<number | null>(null), [error, setError] = useState(''), [flat, setFlat] = useState(false);
  const keys = useRef(new Set<string>()), going = useRef(false), ref = useRef<HTMLCanvasElement>(null), ref3d = useRef<HTMLCanvasElement>(null), sim = useRef<FleetSim3D | null>(null), starts = useRef(new Map<string, [number, number, number]>());
  // before you start, everybody stands where the round begins
  const robots = useMemo<FleetRobot[]>(() => state?.robots ?? start.map((s, i) => ({ ...s, name: `robot_${i + 1}`, free: i === 0, contact: false })), [state, start]);
  const latest = useRef(robots);
  latest.current = robots;
  // from above, the part of the floor the round is about, and wherever you drive to
  const frame = useRef<Frame | null>(null);
  if (floor && !frame.current && start.length) frame.current = frameOf(floor, start.flatMap((p): [number, number][] => [[p.x, p.y], p.goal!]));
  const redraw = useCallback(() => {
    const now = latest.current;
    if (sim.current && now.length) {
      sim.current.keep(now.length);
      sim.current.update(now, starts.current);
      sim.current.follow(now[0].name);
    }
    const f = frame.current;
    if (f && floor && now.some((r) => r.x < f.x + .5 || r.y < f.y + .5 || r.x > f.x + f.w - .5 || r.y > f.y + f.h - .5)) frame.current = frameOf(floor, [[f.x + 3, f.y + 3], [f.x + f.w - 3, f.y + f.h - 3], ...now.map((r): [number, number] => [r.x, r.y])]);
    paint(ref.current, floor, now.map((r, i) => ({ ...r, name: i ? undefined : 'You' })), frame.current);
  }, [floor]);

  useEffect(() => { going.current = false; frame.current = null; setState(null); setRate(null); }, [round]);
  // V3 (Part B): the fleet in 3D, as RViz names it: every robot, its frames, its plan and its footprint
  useEffect(() => {
    if (flat || !floor || !ref3d.current) return;
    const { map } = floor, s = new FleetSim3D(ref3d.current, map.lidar_mount ? [map.lidar_mount[0], map.lidar_mount[1]] : undefined);
    s.setMap(floor.picture, map);
    void s.loadModel();
    sim.current = s;
    (window as unknown as { __fleetSim?: FleetSim3D }).__fleetSim = s;
    redraw();
    return () => { s.dispose(); sim.current = null; };
  }, [flat, floor, redraw]);
  useEffect(() => {
    if (!state) starts.current = new Map(robots.map((r) => [r.name, [r.x, r.y, r.theta]]));
    redraw();
  }, [robots, state, redraw]);
  useEffect(() => { if (sim.current) sim.current.active = running; }, [running, flat, floor]);
  useEffect(() => {
    if (!flat || !ref.current) return;
    const size = new ResizeObserver(redraw);
    size.observe(ref.current);
    return () => size.disconnect();
  }, [flat, redraw]);
  // the arrow keys drive only while you drive: before and after, they scroll the page
  useEffect(() => {
    if (!running) return;
    const held = keys.current;
    const down = (e: KeyboardEvent) => { if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'a', 's', 'd'].includes(e.key) && !(e.target as Element).closest?.('input, select, textarea')) { held.add(e.key); e.preventDefault(); } };
    const up = (e: KeyboardEvent) => held.delete(e.key), let_go = () => held.clear();
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', let_go);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', let_go); held.clear(); };
  }, [running]);
  useEffect(() => () => { going.current = false; }, []);

  const drive = async () => {
    setError(''); setGetting(true);
    try {
      const s = await pool().fleet<FleetState>('fleet_free_init', SPEC, FLEET_WORLD, { scenario: round });
      starts.current = new Map(s.robots.map((r) => [r.name, [r.x, r.y, r.theta]]));
      setState(s); setRunning(true); setGetting(false); going.current = true;
      let ticks = 0; const t0 = performance.now();
      while (going.current) {
        const next = await pool().fleet<FleetState>('fleet_free_step', SPEC, FLEET_WORLD, { ...teleopFromKeys(keys.current), n: 1 });
        ticks += 1;
        if (!going.current) break;
        setState(next);
        // paced to real time: never ahead of the clock (a slow device falls behind, and says so)
        const ahead = ticks * 100 - (performance.now() - t0);
        if (ahead > 0) await new Promise((resolve) => setTimeout(resolve, ahead));
        setRate((ticks * .1) / ((performance.now() - t0) / 1000));
        if (next.finished) going.current = false;
      }
    } catch (e) { setError(wrong(e)); }
    setRunning(false); setGetting(false);
  };
  const hold = (key: string) => ({ onPointerDown: () => keys.current.add(key), onPointerUp: () => keys.current.delete(key), onPointerLeave: () => keys.current.delete(key), onPointerCancel: () => keys.current.delete(key) });
  const slow = rate !== null && state && state.t > 2 && rate < .9;
  return <section className="tl-results fl-drive" aria-labelledby="fl-drive">
    <h2 id="fl-drive">Drive one of them yourself</h2>
    <p>You drive COCO 1 in the round chosen above, {onPhone() ? 'with the arrows beside the picture' : 'with the arrow keys or W, A, S and D'}. The others follow their plan and don’t know where you are going. If you stand in their way, they stop.</p>
    {error && <Lost error={error}>That did not work.</Lost>}
    <div className="fl cl-live">
      <div className="fl-bar">
        {running ? <button type="button" className="cl-btn cl-btn--line" onClick={() => { going.current = false; }}>Stop</button>
          : <button type="button" className="cl-btn cl-btn--line" data-testid="fleet-free-start" disabled={!floor || !start.length || blocked || getting} onClick={() => void drive()}>{getting ? 'Making their plan…' : state ? 'Start again' : 'Start driving'}</button>}
        <button type="button" className="cl-btn cl-btn--line" aria-pressed={flat} onClick={() => setFlat(!flat)}>From above</button>
      </div>
      {flat ? <canvas key="above" ref={ref} className="fl-big" role="img" aria-label="The Depot from above, with every COCO" />
        : <canvas key="3d" ref={ref3d} className="fl-big" data-active={running || undefined} data-testid="fleet-sim3d" role="img" aria-label="The Depot in 3D, with every COCO and its frames" />}
      {running && <div className="fl-pad" role="group" aria-label="Drive COCO 1">
        <button type="button" {...hold('ArrowUp')} aria-label="Forward">↑</button><button type="button" {...hold('ArrowLeft')} aria-label="Turn left">←</button>
        <button type="button" {...hold('ArrowDown')} aria-label="Back">↓</button><button type="button" {...hold('ArrowRight')} aria-label="Turn right">→</button></div>}
      <ul className="fl-who">{robots.map((r, i) => <li key={r.name}><i style={{ background: ROBOT_COLOURS[i % 4] }} />{i + 1} {i === 0 ? 'is you' : !state ? 'is at its start' : IS[r.done ? 'arrived' : r.waiting ? 'waiting' : r.contact ? 'blocked' : 'driving']}</li>)}</ul>
      {state && <p className="fl-says" role="status" data-testid="fleet-free-status" data-x={state.robots[0].x} data-y={state.robots[0].y} data-t={state.t} data-rate={rate ?? undefined} data-robots={state.robots.length}>
        {state.finished ? 'All the others have arrived. ' : state.deadlock ? 'The others are stuck: each waits for another. ' : ''}{state.contacts > 0 && `Touched ${state.contacts} ${state.contacts === 1 ? 'time' : 'times'}. `}{slow && `Your device runs this at ${Math.round(rate * 100)}% of real speed.`}</p>}
    </div>
  </section>;
}

export function FleetApp() {
  const [asked] = useState(fleetLink), link = asked === 'broken' ? null : asked, workers = useRef<ExperimentPool | null>(null);
  const pool = useCallback(() => (workers.current ??= new ExperimentPool(Math.min(1, defaultPoolSize()))), []);
  const [floor, setFloor] = useState<Floor | null>(null), [rounds, setRounds] = useState<Round[]>([]), [round, setRound] = useState(2), [busy, setBusy] = useState(false), [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const m = await pool().fleet<FleetMap>('fleet_map', SPEC, link?.spec.world ?? FLEET_WORLD), info = link ? null : await pool().plan(SPEC, FLEET_WORLD);
        if (!live) return;
        setFloor(floorOf(m)); if (info) setRounds(info.scenarios as unknown as Round[]);
      } catch (e) { if (live) setError(wrong(e)); }
    })();
    return () => { live = false; };
  }, [link, pool]);
  const start = useMemo<Shown[]>(() => (rounds[round]?.robots ?? []).map(({ start: [x, y, theta], goal }) => ({ x, y, theta, goal })), [rounds, round]);
  const n = start.length || 4, frames = ['map', ...Array.from({ length: n }, (_, i) => ['odom', 'base_link', 'laser'].map((f) => `robot_${i + 1}/${f}`)).flat()];
  return <>
    {asked === 'broken' && <Lost error={BROKEN_LINK} />}
    {error ? <Lost error={error}>The Depot did not load.</Lost> : link ? <Linked pool={pool} floor={floor} link={link} onBusy={setBusy} />
      : <><Compare pool={pool} floor={floor} rounds={rounds} round={round} pick={setRound} start={start} onBusy={setBusy} />
        <Drive pool={pool} floor={floor} round={round} start={start} blocked={busy} /></>}
    <section className="fl-more" aria-label="More about it">
      <details className="rs-fold"><summary>How it works</summary><div className="tl-in">
        <p>The floor is divided into squares of 0.6 m. A plan says which COCO is in which square, and in what order.</p>
        <p>Each COCO then drives its route the way a single COCO does. It enters a square only when everybody the plan puts there first has left it.</p>
        <p>All of this is the browser model. There is no version with several robots in ROS 2 yet.</p>
      </div></details>
      <details className="rs-fold"><summary>What ROS 2 would call their frames</summary><div className="tl-in">
        <p>With several robots, each one’s frames start with its name, and all of them hang under one map.</p>
        <ul className="fl-frames" data-testid="fleet-frames">{frames.map((f) => <li key={f}><code>{f}</code></li>)}</ul></div></details>
    </section>
  </>;
}

