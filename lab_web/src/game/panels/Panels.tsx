// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * G2.4: the ROS 2 data in Drive, one part each (src/drive/Data.tsx shows them, and says whose data it is):
 * - Displays: RViz's display tree for SIM view, with each display's options (saved in prefs);
 * - ROS 2 graph (model of COCO's stack): nodes and topics, live rates and last message times; tap a topic to echo it;
 * - Topic echo: the chosen topic's latest message, as `ros2 topic echo` prints it;
 * - Plot: v and ω as COCO moved (/odom's twist), distance to the goal and the nearest LiDAR return over sim time.
 */

import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { DISPLAYS, type DisplayId, type Displays } from '../../ros/displays';
import type { Frame, Recorder, TopicStats } from '../../ros/recorder';
import { laserScan, occupancyGrid, odometry, path, twistStamped, type RosGraph, type RosInfo } from '../../ros/shapes';
import { STACK_NODES, STACK_TOPICS } from '../../ros/stack';
import { toYaml } from '../../ros/yaml';
import { arrow, boxSize, PLACE, SHEET, strokes, wire } from './graph_plan';
import type { PanelId } from './learn';
import type { LiveGraph } from '../../ros/foxglove';

export interface MapMeta { width: number; height: number; resolution: number; origin: [number, number] }

export interface PanelsProps {
  tab: PanelId; onTab: (t: PanelId) => void; onClose: () => void;
  displays: Displays; onDisplays: (d: Displays) => void;
  info: RosInfo | null; stats: TopicStats; recorder: Recorder; frame: Frame | null;
  map: MapMeta | null; occupancy: Uint8Array | null; goal: [number, number] | null;
  echo: string; onEcho: (topic: string) => void;
  /** R5.2: while LIVE (COCO's ROS 2 stack running now), the real graph from foxglove_bridge */
  live?: { graph: LiveGraph | null } | null;
}

export function DisplaysPanel({ displays, onDisplays }: { displays: Displays; onDisplays: (d: Displays) => void }) {
  const [open, setOpen] = useState<DisplayId | null>(null);
  const set = (id: DisplayId, patch: Partial<Displays[DisplayId]>) => onDisplays({ ...displays, [id]: { ...displays[id], ...patch } });
  return <ul className="g2-displays" data-testid="g2-displays">
    {DISPLAYS.map((d) => <li key={d.id}>
      <div className="row">
        <button className="tw" aria-expanded={open === d.id} aria-label={`${d.rviz} options`} onClick={() => setOpen(open === d.id ? null : d.id)}>{open === d.id ? '▾' : '▸'}</button>
        <label><input type="checkbox" checked={displays[d.id].on} data-testid={`g2-display-${d.id}`} onChange={(e) => set(d.id, { on: e.target.checked })} /> {d.rviz}</label>
        <span className="src">{d.source}</span>
      </div>
      {open === d.id && <div className="opts">
        <p>{d.what}</p>
        {d.options.includes('color') && <label>Color <input type="color" value={displays[d.id].color} onChange={(e) => set(d.id, { color: e.target.value })} /></label>}
        {d.options.includes('size') && <label>Size (m) <input type="range" min={0.01} max={d.id === 'tf' ? 1 : 0.2} step={0.01} value={displays[d.id].size} onChange={(e) => set(d.id, { size: Number(e.target.value) })} /> {displays[d.id].size?.toFixed(2)}</label>}
        {d.options.includes('alpha') && <label>Alpha <input type="range" min={0} max={1} step={0.05} value={displays[d.id].alpha} onChange={(e) => set(d.id, { alpha: Number(e.target.value) })} /> {displays[d.id].alpha?.toFixed(2)}</label>}
      </div>}
    </li>)}
  </ul>;
}

/** long ROS names break after "_" or "/", never inside a word */
const Name = ({ children }: { children: string }) => <>{children.split(/(?<=[_/])/).map((part, i) => <Fragment key={i}>{i > 0 && <wbr />}{part}</Fragment>)}</>;

/** R5.2: the real ROS 2 graph, as foxglove_bridge's connection graph reports it (node names per topic) */
export function LiveGraphPanel({ graph }: { graph: LiveGraph | null }) {
  if (!graph) return <p className="g2-learn" data-testid="r5-live-graph">Waiting for the bridge's connection graph…</p>;
  const topics = [...new Set([...graph.publishers.keys(), ...graph.subscribers.keys()])].sort();
  const nodes = new Set<string>();
  for (const m of [graph.publishers, graph.subscribers]) for (const ns of m.values()) for (const n of ns) nodes.add(n);
  return <div className="g2-graph" data-testid="r5-live-graph">
    <p className="g2-learn">{nodes.size} nodes, {topics.length} topics in the running stack.</p>
    <table className="g2-rates">
      <thead><tr><th>topic</th><th>published by</th><th>subscribed by</th></tr></thead>
      <tbody>{topics.map((t) => <tr key={t} data-testid={`r5-live-topic-${t}`}>
        <td><code><Name>{t}</Name></code></td>
        <td><Name>{(graph.publishers.get(t) ?? []).join(', ') || '—'}</Name></td>
        <td><Name>{(graph.subscribers.get(t) ?? []).join(', ') || '—'}</Name></td>
      </tr>)}</tbody>
    </table>
  </div>;
}

/** Enter and Space press a part of the drawing, as they press a button */
const press = (go: () => void) => ({ role: 'button', tabIndex: 0, onClick: go, onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } } });

function Box({ name, className, ...b }: { name: string; className: string } & React.SVGProps<SVGGElement>) {
  const [x, y] = PLACE[name], [w, h] = boxSize(name);
  return <g className={className} {...b}><rect x={x - w / 2} y={y - h / 2} width={w} height={h} rx={4} /><text x={x} y={y + 5}>{name}</text></g>;
}

export function GraphPanel({ graph, stats, onEcho }: { graph: RosGraph; stats: TopicStats; onEcho: (t: string) => void }) {
  const now = performance.now();
  const [sel, setSel] = useState<string | null>(null);
  const topics = graph.topics.filter((t) => PLACE[t.name]).map((t) => { const last = stats.last(t.name, now); return { ...t, hot: !!last && last.agoMs < 350 }; });
  return <div className="g2-graph" data-testid="g2-graph">
    <svg viewBox={`0 0 ${SHEET.w} ${SHEET.h}`} role="group" aria-label="The model's ROS 2 graph: its programs (nodes) and the topics between them">
      {/* lines first, the ones carrying messages on top, so no line crosses a name */}
      {[...topics].sort((a, b) => Number(a.hot) - Number(b.hot)).map((t) => <g key={t.name} className={`edge ${t.hot ? 'hot' : ''}`} aria-hidden="true">
        <path className="line" d={strokes(wire(t.publisher, t.name))} />
        {t.subscribers.map((s) => <Fragment key={s}><path className="line" d={strokes(wire(t.name, s))} /><path className="head" d={arrow(wire(t.name, s))} /></Fragment>)}
      </g>)}
      {topics.map((t) => <Box key={t.name} name={t.name} className={`topic ${t.hot ? 'hot' : ''}`} data-testid={`g2-topic-${t.name}`} {...press(() => onEcho(t.name))} />)}
      {graph.nodes.filter((n) => PLACE[n]).map((n) => <Box key={n} name={n} className={`node ${sel === n ? 'sel' : ''}`} aria-pressed={sel === n} {...press(() => setSel(sel === n ? null : n))} />)}
    </svg>
    <p className="g2-stack" data-testid="g2-stack">{sel ? <><b>{sel}</b> In COCO's own ROS 2 software this is {STACK_NODES[sel]?.stack ?? 'not there'}. <small>{STACK_NODES[sel]?.source}</small></>
      : 'Press a program to see what it is in COCO\'s own ROS 2 software, or a topic to read its messages.'}</p>
    <table className="g2-rates" data-testid="g2-rates">
      <thead><tr><th>Topic and its type</th><th>Rate</th><th>Last at</th></tr></thead>
      <tbody>{graph.topics.map((t) => {
        const r = stats.rate(t.name, now), last = stats.last(t.name, now);
        return <tr key={t.name} onClick={() => onEcho(t.name)}>
          <td><button className="link">{t.name}</button> <small>{t.type.replace('/msg/', '/')}</small>{STACK_TOPICS[t.name] && <small>In Gazebo: {STACK_TOPICS[t.name]}</small>}</td>
          <td>{t.when === 'latched' ? 'once' : r === null ? '—' : `${r.toFixed(1)} Hz`}</td>
          <td>{last ? `${last.sim.toFixed(1)} s` : '—'}</td>
        </tr>;
      })}</tbody>
    </table>
  </div>;
}

/**
 * v8.0.1 fourth look P1: the model's frames keep the speed the wheels reached, not the command, so /cmd_vel and
 * /cmd_vel_nav here read as /odom's twist does (blocked by a wall with the stick pushed, 0).
 */
export const WHEELS_NOTE = 'The browser model keeps the speed its wheels reached, after its acceleration limit and 0 when something stops COCO, not the command itself: so this reads as /odom\'s twist does. What the stick asks is /cmd_vel_teleop.';
/** In LIVE the page's frames hold the twist of the real /odom (ros/live_read.ts), so that is what stands under these two topics. */
export const WHEELS_NOTE_LIVE = 'This is the speed COCO moves at, from /odom, and not the command itself.';

export function EchoPanel(p: PanelsProps) {
  const f = p.frame, info = p.info;
  const grid = useMemo(() => (p.map && p.occupancy ? occupancyGrid(p.map, p.occupancy, 0) : null), [p.map, p.occupancy]);
  const lastPlan = useRef<{ pts: [number, number][]; t: number } | null>(null);
  const lastNav = useRef<Frame | null>(null);
  const lastTeleop = useRef<Frame | null>(null);
  if (f?.plan) lastPlan.current = { pts: f.plan, t: f.t };
  if (f && (f.source === 'planner' || f.source === 'mission')) lastNav.current = f;
  if (f?.teleop) lastTeleop.current = f;
  const topics = info ? info.graph.topics.map((t) => t.name) : [];
  let msg: unknown = null;
  if (f && info) {
    switch (p.echo) {
      case '/scan': msg = laserScan(info.scan, f.ranges, f.t); break;
      case '/odom': msg = f.tf ? odometry(f.tf, f.v, f.w) : null; break;
      case '/cmd_vel': msg = twistStamped(f.v, f.w, f.t); break;
      case '/cmd_vel_nav': msg = lastNav.current ? twistStamped(lastNav.current.v, lastNav.current.w, lastNav.current.t) : null; break;
      case '/cmd_vel_teleop': msg = lastTeleop.current?.teleop ? twistStamped(lastTeleop.current.teleop[0], lastTeleop.current.teleop[1], lastTeleop.current.t) : null; break;
      case '/plan': msg = lastPlan.current ? path(lastPlan.current.pts, lastPlan.current.t) : null; break;
      case '/map': msg = grid; break;
      case '/tf': msg = f.tf; break;
      case '/tf_static': msg = info.tf_static; break;
    }
  }
  const type = info?.graph.topics.find((t) => t.name === p.echo)?.type ?? '';
  return <div className="g2-echo" data-testid="g2-echo">
    <label>Topic <select value={p.echo} onChange={(e) => p.onEcho(e.target.value)} data-testid="g2-echo-topic">{topics.map((t) => <option key={t}>{t}</option>)}</select> <small>{type}</small></label>
    <pre data-testid="g2-echo-yaml">{msg ? toYaml(msg) + '\n---' : `${p.echo}: no message yet (the model has not produced one)`}</pre>
    {msg !== null && (p.echo === '/cmd_vel' || p.echo === '/cmd_vel_nav') && <p className="g2-learn" data-testid="g2-echo-wheels">{p.live ? WHEELS_NOTE_LIVE : WHEELS_NOTE}</p>}
  </div>;
}

/** The last PLOT_S seconds of sim time. */
const PLOT_S = 30;

/** V9: one row per value: its name and latest number above its line, the scale at the left edge. */
function drawPlot(g: CanvasRenderingContext2D, rows: { name: string; unit: string; points: [number, number | null][] }[], now: number, W: number, H: number, text: number, ink: string) {
  const each = (H - text - 4) / rows.length;
  rows.forEach((r, k) => {
    const top = k * each + text + 6, h = each - text - 18, vals = r.points.map((p) => p[1]).filter((v): v is number => v !== null);
    const lo = Math.min(0, ...vals), hi = Math.max(0.05, ...vals);
    g.fillStyle = ink; g.textAlign = 'left'; g.fillText(r.name, 0, top - 6);
    g.textAlign = 'right'; g.fillText(vals.length ? `${vals[vals.length - 1].toFixed(2)} ${r.unit}` : 'none', W, top - 6);
    g.strokeStyle = ink; g.globalAlpha = 0.25; g.lineWidth = 1; g.beginPath(); g.moveTo(0, top + h + 0.5); g.lineTo(W, top + h + 0.5); g.stroke(); g.globalAlpha = 1;
    g.lineWidth = 1.5; g.beginPath();
    let on = false;
    for (const [t, v] of r.points) {
      if (v === null) { on = false; continue; }
      const x = ((t - (now - PLOT_S)) / PLOT_S) * W, y = top + (1 - (v - lo) / (hi - lo)) * h;
      if (on) g.lineTo(x, y); else { g.moveTo(x, y); on = true; }
    }
    g.stroke();
  });
  g.fillStyle = ink; g.textAlign = 'right'; g.fillText(`the last ${PLOT_S} s`, W, H - 3);
}

/**
 * The Plot's rows. v and ω are the speed COCO moved at, /odom's twist: what the wheels reached after the model's
 * acceleration limit, 0 when a wall stops it (coco_lab.arena finish_step); the page's frames keep no command (v8.0.1
 * fourth look P1). The distance is to each frame's own goal, so arriving or a new goal never redraws the past (P2).
 */
export function plotRows(info: RosInfo | null): { name: string; unit: string; value: (x: Frame) => number | null }[] {
  const nearest = (x: Frame) => { let m = Infinity; const lo = info?.scan.range_min ?? 0, hi = info?.scan.range_max ?? Infinity; for (const r of x.ranges) if (r >= lo && r <= hi && r < m) m = r; return Number.isFinite(m) ? m : null; };
  return [
    { name: 'v (/odom twist)', unit: 'm/s', value: (x) => x.v },
    { name: 'ω (/odom twist)', unit: 'rad/s', value: (x) => x.w },
    { name: 'distance to goal', unit: 'm', value: (x) => (x.goal ? Math.hypot(x.goal[0] - x.pose[0], x.goal[1] - x.pose[1]) : null) },
    { name: 'nearest return (/scan)', unit: 'm', value: nearest },
  ];
}

/** Every line in the canvas's own text colour and font: each has its own row and name. */
export function PlotPanel({ recorder, frame, info }: { recorder: Recorder; frame: Frame | null; info: RosInfo | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c || !frame) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = c.clientWidth, H = c.clientHeight;
    if (c.width !== Math.round(W * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    const g = c.getContext('2d')!, own = getComputedStyle(c);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    g.font = own.font;
    const shown = recorder.frames.filter((x) => frame.t - x.t <= PLOT_S);
    drawPlot(g, plotRows(info).map((s) => ({ name: s.name, unit: s.unit, points: shown.map((x) => [x.t, s.value(x)] as [number, number | null]) })), frame.t, W, H, parseFloat(own.fontSize), own.color);
  }, [frame, recorder, info]);
  return <canvas ref={ref} className="g2-plot" data-testid="g2-plot" aria-label="Plot: the speed v and turn rate ω COCO moved at (/odom), distance to goal and nearest LiDAR return over sim time (model)" />;
}
