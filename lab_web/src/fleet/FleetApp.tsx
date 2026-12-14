// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * R6.B3: the Fleet view (?view=fleet) -- 2 to 4 COCOs in the Depot, MODEL only.
 *
 * Compare: two fleet planners on one multi-depot-30 scenario, replayed side by side; each pane
 * is that very experiment run (coco_lab.experiments.run_one in the worker), so its numbers are
 * the Workbench table's. A Workbench row's link (#xexp=..&xrun=i) opens that run.
 * Free Drive: you drive robot_1 (teleop); the others follow CBS's plan for them, by its order:
 * they do not know where you will go, and stop when you block them.
 * Every frame is namespaced as ROS does for many robots: map -> robot_<n>/odom ->
 * robot_<n>/base_link -> robot_<n>/laser. No ROS, no Gazebo, no LIVE: a fleet in the model.
 */
import { ModelLine } from '../shell/ModelLine';
import { useEffect, useMemo, useRef, useState } from 'react';
import { defaultPoolSize, ExperimentPool, type PlanInfo } from '../workbench/pool';
import type { ExperimentSpec } from '../workbench/spec';
import {
  decodeOccupancy, FLEET_ALGORITHMS, FLEET_LABEL, FLEET_WORLD, fleetSpec, fmt, mapToCanvas, outcomeText, ROBOT_COLOURS, runIndex,
  teleopFromKeys, type FleetAlgorithm, type FleetMap, type FleetReplay, type FleetRobot, type FleetState,
} from './fleet_model';
import { FleetSim3D } from './FleetSim3D';
import './fleet.css';

const BASE = import.meta.env.BASE_URL;

function linkSpec(): { spec: ExperimentSpec; run: number } | null {
  const q = new URLSearchParams(window.location.search);
  const m = /(?:^|[#&])xexp=([^&]+)/.exec(window.location.hash);
  if (!m || !q.has('xrun')) return null;
  try {
    const raw = m[1].replace(/-/g, '+').replace(/_/g, '/');
    const text = new TextDecoder().decode(Uint8Array.from(atob(raw + '='.repeat((4 - raw.length % 4) % 4)), (c) => c.charCodeAt(0)));
    const spec = JSON.parse(text) as ExperimentSpec;
    if (spec.family !== 'multirobot') return null;
    return { spec, run: Number(q.get('xrun')) };
  } catch { return null; }
}

function draw(canvas: HTMLCanvasElement | null, map: FleetMap | null, occ: Uint8Array | null, robots: { x: number; y: number; theta: number; name: string; free?: boolean; waiting?: boolean }[],
  routes: Record<string, [number, number][]>, frames = true) {
  if (!canvas || !map || !occ) return;
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
  const g = canvas.getContext('2d');
  if (!g) return;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = '#10151c'; g.fillRect(0, 0, w, h);
  const t = mapToCanvas(map, w, h);
  const cell = Math.max(1, t.scale * map.resolution);
  g.fillStyle = '#5c6b7a';
  for (let row = 0; row < map.height; row++) {
    const y = map.origin[1] + (map.height - 1 - row) * map.resolution;
    for (let col = 0; col < map.width; col++) {
      if (occ[row * map.width + col]) g.fillRect(t.x(map.origin[0] + col * map.resolution), t.y(y + map.resolution), cell + 0.5, cell + 0.5);
    }
  }
  robots.forEach((r, i) => {
    const route = routes[r.name];
    if (route?.length) {
      g.strokeStyle = ROBOT_COLOURS[i % 4]; g.globalAlpha = 0.45; g.lineWidth = 2; g.beginPath();
      route.forEach(([x, y], k) => (k ? g.lineTo(t.x(x), t.y(y)) : g.moveTo(t.x(x), t.y(y)))); g.stroke(); g.globalAlpha = 1;
    }
  });
  const placed: { x: number; y: number; w: number }[] = [];
  g.font = '11px system-ui, sans-serif';
  robots.forEach((r, i) => {
    const x = t.x(r.x), y = t.y(r.y), rad = Math.max(3, 0.22 * t.scale);
    g.fillStyle = ROBOT_COLOURS[i % 4]; g.beginPath(); g.arc(x, y, rad, 0, 2 * Math.PI); g.fill();
    if (r.free) { g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.stroke(); }
    if (frames) {   // the TF display: base_link's x (red) and y (green) axes, and its namespaced name
      const ax = Math.max(10, 0.6 * t.scale);
      g.lineWidth = 2;
      g.strokeStyle = '#ff5252'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + ax * Math.cos(r.theta), y - ax * Math.sin(r.theta)); g.stroke();
      g.strokeStyle = '#69f0ae'; g.beginPath(); g.moveTo(x, y); g.lineTo(x - ax * Math.sin(r.theta), y - ax * Math.cos(r.theta)); g.stroke();
      g.fillStyle = '#e8eef5'; g.font = '11px system-ui, sans-serif';
      // laid out on screen: each name takes the nearest free line above its robot (no two overlap),
      // with a leader line back to the robot
      const text = `${r.name}/base_link${r.waiting ? ' · waiting' : ''}`;
      const tw = g.measureText(text).width, lx = x + rad + 3;
      let ly = y - rad - 4;
      for (let k = 0; k < 12 && placed.some((p) => lx < p.x + p.w && p.x < lx + tw && Math.abs(p.y - ly) < 12); k++) ly -= 12;
      placed.push({ x: lx, y: ly, w: tw });
      g.strokeStyle = '#e8eef5'; g.lineWidth = 1; g.globalAlpha = 0.6;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + rad + 2, ly + 2); g.stroke(); g.globalAlpha = 1;
      g.fillText(text, lx, ly);
    }
  });
}

function useMapCanvas(map: FleetMap | null) {
  return useMemo(() => (map ? decodeOccupancy(map) : null), [map]);
}

function Metrics({ rec }: { rec: FleetReplay['record'] }) {
  const m = rec.metrics;
  return <table className="fleet-metrics"><tbody>
    <tr><th scope="row">Outcome</th><td data-testid="fleet-status">{rec.status}</td></tr>
    <tr><th scope="row">Makespan (driven)</th><td>{fmt(m.makespan_s)} s</td></tr>
    <tr><th scope="row">Sum of arrival times</th><td>{fmt(m.sum_of_times_s)} s</td></tr>
    <tr><th scope="row">Plan: makespan / sum of costs</th><td>{fmt(m.makespan_steps)} / {fmt(m.soc_steps)} steps</td></tr>
    <tr><th scope="row">Conflicts in the plan</th><td>{fmt(m.plan_conflicts)}</td></tr>
    <tr><th scope="row">Robot-robot contacts</th><td>{fmt(m.contacts)}</td></tr>
    <tr><th scope="row">Robots deadlocked</th><td>{fmt(m.deadlocked_robots)}</td></tr>
    <tr><th scope="row">Run chain</th><td><code>{rec.chain.slice(0, 12)}</code></td></tr>
  </tbody></table>;
}

function ComparePane({ title, replay, map, occ, frame }: { title: string; replay: FleetReplay | null; map: FleetMap | null; occ: Uint8Array | null; frame: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!replay) { draw(ref.current, map, occ, [], {}); return; }
    const k = Math.min(frame, replay.frames.length - 1);
    const poses = replay.frames[k] ?? [];
    draw(ref.current, map, occ, poses.map(([x, y, theta], i) => ({ x, y, theta, name: `robot_${i + 1}` })), replay.routes);
  });
  return <section className="fleet-pane" aria-label={title}>
    <h2>{title}</h2>
    <canvas ref={ref} className="fleet-canvas" role="img" aria-label={`${title}: the fleet, top down`} />
    {replay ? <><p className="fleet-outcome">{outcomeText(replay.record.status, replay.record.metrics)}</p><Metrics rec={replay.record} /></> : <p className="fleet-muted">Not run yet.</p>}
  </section>;
}

export function FleetApp({ embedded = false }: { embedded?: boolean }) {
  const link = useMemo(linkSpec, []);
  const pool = useRef<ExperimentPool | null>(null);
  const getPool = () => (pool.current ??= new ExperimentPool(Math.min(1, defaultPoolSize())));
  const [tab, setTab] = useState<'compare' | 'free'>('compare');
  const [map, setMap] = useState<FleetMap | null>(null);
  const occ = useMapCanvas(map);
  const [plan, setPlan] = useState<PlanInfo | null>(null);
  const [error, setError] = useState('');
  const [scenario, setScenario] = useState(2);
  const [algos, setAlgos] = useState<[FleetAlgorithm, FleetAlgorithm]>(['independent', 'cbs']);
  const [replays, setReplays] = useState<(FleetReplay | null)[]>([null, null]);
  const [busy, setBusy] = useState('');
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  const suiteSpec = useMemo(() => JSON.stringify(fleetSpec([...FLEET_ALGORITHMS])), []);

  useEffect(() => {
    let live = true;
    const p = getPool();
    (async () => {
      try {
        const m = await p.fleet<FleetMap>('fleet_map', suiteSpec, FLEET_WORLD);
        const info = await p.plan(suiteSpec, FLEET_WORLD);
        if (!live) return;
        setMap(m); setPlan(info);
        if (link) {   // a Workbench row: replay that very run
          setBusy('Replaying the linked run…');
          const s = JSON.stringify(link.spec);
          const r = await p.fleet<FleetReplay>('fleet_replay', s, link.spec.world ?? FLEET_WORLD, { index: link.run });
          if (live) { setReplays([r, null]); setFrame(0); setBusy(''); }
        }
      } catch (e) { if (live) { setError(String((e as Error).message ?? e)); setBusy(''); } }
    })();
    return () => { live = false; };
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => setFrame((f) => {
      const n = Math.max(...replays.map((r) => r?.frames.length ?? 0));
      if (f + 1 >= n) { setPlaying(false); return f; }
      return f + 1;
    }), 50);
    return () => window.clearInterval(id);
  }, [playing, replays]);

  const runBoth = async () => {
    if (!plan) return;
    setError(''); setReplays([null, null]); setFrame(0);
    const n = plan.scenarios.length;
    const out: (FleetReplay | null)[] = [null, null];
    try {
      for (let k = 0; k < 2; k++) {
        setBusy(`Running ${'AB'[k]} · ${FLEET_LABEL[algos[k]]} in this browser (MODEL)…`);
        const idx = runIndex(FLEET_ALGORITHMS.indexOf(algos[k]), scenario, n, 0, FLEET_ALGORITHMS.length);
        out[k] = await getPool().fleet<FleetReplay>('fleet_replay', suiteSpec, FLEET_WORLD, { index: idx });
        setReplays([...out]);
      }
    } catch (e) { setError(String((e as Error).message ?? e)); }
    setBusy('');
  };

  const frames = Math.max(0, ...replays.map((r) => r?.frames.length ?? 0));
  const dt = replays.find(Boolean)?.frame_dt ?? 0.2;
  const sc = plan?.scenarios[scenario] as { id: string; robots: unknown[]; features?: { mode?: string }; tier?: string } | undefined;

  const modes = <nav aria-label="Fleet modes" className="fleet-modes">
    <button aria-pressed={tab === 'compare'} onClick={() => setTab('compare')}>Compare planners</button>
    <button aria-pressed={tab === 'free'} onClick={() => setTab('free')}>Free Drive</button>
  </nav>;
  // V3 (audit A-P1-9): inside the Workbench (its Fleet tab) it takes the Workbench's look and top bar
  return <section className={embedded ? 'fleet-app fleet-embedded wb-section' : 'fleet-app'} aria-label="Fleet">
    {embedded ? <header className="fleet-head"><h2>Fleet · many COCOs</h2>{modes}</header>
      : <header className="fleet-head">
        <h1>Fleet · many COCOs</h1>
        <span className="badge model" title="Everything here is computed by the browser model: kinematic, no physics">MODEL · kinematic</span>
        <ModelLine where="fleet" />
        {modes}
        <a href={`${BASE}?view=workbench`}>Workbench</a>
      </header>}
    <p className="fleet-muted">Two to four COCOs share the Depot. A fleet planner plans every robot together on a 0.6 m roadmap; each robot then drives its route
      with the same kinematic model as one COCO, entering a cell only after every robot the plan puts there first has left it. Multi-robot is MODEL only here:
      LIVE multi-robot over ROS 2 is future work.</p>
    {error && <p role="alert">{error}</p>}
    {tab === 'compare' ? <section aria-label="Compare fleet planners">
      {link ? <p data-testid="fleet-linked">Showing run {link.run} of the Workbench experiment you opened (its record is the table's).</p> : <div className="fleet-controls">
        <label>Scenario<select value={scenario} onChange={(e) => setScenario(Number(e.target.value))} disabled={!plan || !!busy}>
          {(plan?.scenarios ?? []).map((s, i) => { const x = s as { id: string; robots: unknown[]; features?: { mode?: string }; tier?: string };
            return <option key={x.id} value={i}>{x.id} · {x.robots.length} robots · {x.features?.mode} · {x.tier}</option>; })}
        </select></label>
        {[0, 1].map((k) => <label key={k}>{'AB'[k]}<select value={algos[k]} disabled={!!busy}
          onChange={(e) => setAlgos((a) => (k === 0 ? [e.target.value as FleetAlgorithm, a[1]] : [a[0], e.target.value as FleetAlgorithm]))}>
          {FLEET_ALGORITHMS.map((a) => <option key={a} value={a}>{FLEET_LABEL[a]}</option>)}</select></label>)}
        <button data-testid="fleet-run" onClick={() => void runBoth()} disabled={!plan || !!busy}>Run both</button>
      </div>}
      {sc && !link && <p className="fleet-muted">multi-depot-30 {sc.id}: {sc.robots.length} robots, {sc.features?.mode}{sc.features?.mode === 'aisle' ? ' (they start at alternate ends of one rack aisle)' : ''}, tier {sc.tier}.</p>}
      <p role="status" className="fleet-muted">{busy}</p>
      <div className="fleet-panes">
        <ComparePane title={link ? 'The linked run' : `A · ${FLEET_LABEL[algos[0]]}`} replay={replays[0]} map={map} occ={occ} frame={frame} />
        {!link && <ComparePane title={`B · ${FLEET_LABEL[algos[1]]}`} replay={replays[1]} map={map} occ={occ} frame={frame} />}
      </div>
      {frames > 0 && <div className="fleet-scrub">
        <button onClick={() => setPlaying((p) => !p)}>{playing ? 'Pause' : 'Play'}</button>
        <input type="range" min={0} max={frames - 1} value={Math.min(frame, frames - 1)} aria-label="Replay time" onChange={(e) => setFrame(Number(e.target.value))} />
        <span>{(frame * dt).toFixed(1)} s</span>
      </div>}
      <Frames n={sc?.robots.length ?? 2} />
    </section> : <FreeDrive pool={getPool} spec={suiteSpec} plan={plan} map={map} occ={occ} />}
  </section>;
}

function Frames({ n, list }: { n: number; list?: string[] }) {
  const frames = list ?? ['map', ...Array.from({ length: n }, (_, i) => [`robot_${i + 1}/odom`, `robot_${i + 1}/base_link`, `robot_${i + 1}/laser`]).flat()];
  return <details className="fleet-frames" open><summary>TF frames (namespaced, one tree per robot under one map)</summary>
    <ul data-testid="fleet-frames">{frames.map((f) => <li key={f}><code>{f}</code></li>)}</ul></details>;
}

function FreeDrive({ pool, spec, plan, map, occ }: { pool: () => ExperimentPool; spec: string; plan: PlanInfo | null; map: FleetMap | null; occ: Uint8Array | null }) {
  const [scenario, setScenario] = useState(2);
  const [state, setState] = useState<FleetState | null>(null);
  const [running, setRunning] = useState(false);
  const [rate, setRate] = useState<number | null>(null);
  const [error, setError] = useState('');
  const keys = useRef(new Set<string>());
  const ref = useRef<HTMLCanvasElement>(null);
  // V3 (Part B): the fleet in the 3D SIM view (RViz-style: every robot, its frames, plan and footprint)
  const [view3d, setView3d] = useState(true);
  const ref3d = useRef<HTMLCanvasElement>(null);
  const sim = useRef<FleetSim3D | null>(null);
  const starts = useRef(new Map<string, [number, number, number]>());
  useEffect(() => {
    if (!view3d || !map || !occ || !ref3d.current) return;
    const s = new FleetSim3D(ref3d.current, map.lidar_mount ? [map.lidar_mount[0], map.lidar_mount[1]] : undefined);
    s.setMap(map, occ);
    void s.loadModel();
    sim.current = s;
    (window as unknown as { __fleetSim?: FleetSim3D }).__fleetSim = s;
    return () => { s.dispose(); sim.current = null; };
  }, [view3d, map, occ]);
  const runningRef = useRef(false);

  useEffect(() => {
    const down = (e: KeyboardEvent) => { if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'a', 's', 'd'].includes(e.key)) { keys.current.add(e.key); e.preventDefault(); } };
    const up = (e: KeyboardEvent) => keys.current.delete(e.key);
    window.addEventListener('keydown', down); window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); runningRef.current = false; };
  }, []);

  useEffect(() => {
    if (state && sim.current) {
      for (const r of state.robots) if (!starts.current.has(r.name)) starts.current.set(r.name, [r.x, r.y, r.theta]);
      sim.current.update(state.robots, starts.current);
      sim.current.follow(state.robots[0]);
    }
    if (view3d) return;
    if (!state) { draw(ref.current, map, occ, [], {}); return; }
    draw(ref.current, map, occ, state.robots, Object.fromEntries(state.robots.filter((r) => r.route).map((r) => [r.name, r.route!])));
  });

  const start = async () => {
    setError('');
    try {
      const s = await pool().fleet<FleetState>('fleet_free_init', spec, FLEET_WORLD, { scenario });
      starts.current = new Map(s.robots.map((r) => [r.name, [r.x, r.y, r.theta] as [number, number, number]]));
      setState(s); setRunning(true); runningRef.current = true;
      let ticks = 0; const t0 = performance.now();
      while (runningRef.current) {
        const cmd = teleopFromKeys(keys.current);
        const next = await pool().fleet<FleetState>('fleet_free_step', spec, FLEET_WORLD, { ...cmd, n: 1 });
        ticks += 1;
        setState(next);
        // paced to real time: never ahead of the clock (a slow device falls behind, and says so)
        const ahead = ticks * 100 - (performance.now() - t0);
        if (ahead > 0) await new Promise((resolve) => setTimeout(resolve, ahead));
        setRate((ticks * 0.1) / ((performance.now() - t0) / 1000));
        if (next.finished) { runningRef.current = false; }
      }
    } catch (e) { setError(String((e as Error).message ?? e)); }
    setRunning(false);
  };
  const hold = (key: string) => ({
    onPointerDown: () => keys.current.add(key), onPointerUp: () => keys.current.delete(key), onPointerLeave: () => keys.current.delete(key),
  });
  const me = state?.robots[0];
  const others = (state?.robots ?? []).slice(1) as FleetRobot[];
  return <section aria-label="Free Drive">
    <p className="fleet-muted">You drive <b>robot_1</b> (white ring): arrow keys or WASD, or hold the buttons. The others follow CBS's plan for them, on AUTO.
      They were planned without you and do not know where you will go: when you block one, it stops. Nothing here is scored.</p>
    <div className="fleet-controls">
      <label>Scenario<select value={scenario} onChange={(e) => setScenario(Number(e.target.value))} disabled={running || !plan}>
        {(plan?.scenarios ?? []).map((s, i) => { const x = s as { id: string; robots: unknown[]; features?: { mode?: string } };
          return <option key={x.id} value={i}>{x.id} · {x.robots.length} robots · {x.features?.mode}</option>; })}
      </select></label>
      {running ? <button onClick={() => { runningRef.current = false; }}>Stop</button>
        : <button data-testid="fleet-free-start" onClick={() => void start()} disabled={!plan}>Start</button>}
    </div>
    {error && <p role="alert">{error}</p>}
    <div className="fleet-controls" role="group" aria-label="View">
      <button aria-pressed={view3d} data-testid="fleet-view-3d" onClick={() => setView3d(true)}>3D SIM</button>
      <button aria-pressed={!view3d} data-testid="fleet-view-2d" onClick={() => setView3d(false)}>Top down</button>
      <span className="fleet-muted">SIM · RViz-style: every robot in its colour, with its footprint, plan and frames (MODEL)</span>
    </div>
    {view3d
      ? <canvas ref={ref3d} className="fleet-canvas fleet-canvas-big" data-testid="fleet-sim3d" role="img" aria-label="Free Drive: the fleet in the 3D SIM view" />
      : <canvas ref={ref} className="fleet-canvas fleet-canvas-big" role="img" aria-label="Free Drive: the fleet, top down" />}
    <div className="fleet-pad" aria-label="Drive robot_1">
      <button {...hold('ArrowUp')} aria-label="Forward">▲</button>
      <button {...hold('ArrowLeft')} aria-label="Turn left">◀</button>
      <button {...hold('ArrowDown')} aria-label="Back">▼</button>
      <button {...hold('ArrowRight')} aria-label="Turn right">▶</button>
    </div>
    {state && <p role="status" data-testid="fleet-free-status">t = {state.t.toFixed(1)} s (MODEL time{rate !== null ? `, running at ${rate.toFixed(2)}× real time on this device` : ''}) ·
      robot_1 at ({me?.x.toFixed(2)}, {me?.y.toFixed(2)}) · {others.map((r) => `${r.name} ${r.done ? 'arrived' : r.waiting ? 'waiting its turn' : r.contact ? 'blocked' : 'driving'}`).join(' · ')}
      {state.finished ? ' · every planned robot arrived' : ''}{state.deadlock ? ' · the planned robots are deadlocked' : ''} · contacts {state.contacts}</p>}
    <Frames n={state?.robots.length ?? 2} list={state?.frames} />
  </section>;
}
