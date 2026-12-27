// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * R2.3: one run, or two on one timeline, drawn as they stream in: the floor, COCO (where it is and where it thinks
 * it is), and the algorithm's own thinking from ctx.emit (squares checked, moves considered, the point it chases,
 * its guesses), in COCO Lab's colours or in RViz's. Drawing never changes the run (README §3): every number here
 * came from the sandboxed model.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ALARM, css, DARK, faint, LIVE, type RGB, OVER, PATH_OVER } from '../design/brush';
import type { Frame } from './sandbox';
import '../design/replay.css';
import { Scale } from '../design/Scale';
import { heatRgb } from '../design/turbo';

export interface MapInfo {
  width: number; height: number; resolution: number; origin: [number, number]; occupancy: string; radius: number;
  lidar: { angle_min: number; angle_inc: number; mount: [number, number]; every: number };
}
export interface RunDraw {
  family: 'planning' | 'control' | 'localisation';
  frames: Frame[]; expand: number[]; push: number[]; pathCells: number[][];
  start: number[]; goal: number[]; done: boolean; label: string; /** one of COCO's own that grows a tree: its points wait for nothing */ tree?: boolean;
}
export type Look = 'game' | 'sim';
/** A floor without a run yet: its boxes in centimetres (generated/r1/sets.json). */
export interface Floor { size: [number, number]; origin: [number, number]; boxes: number[][] }

const hex = (c: RGB) => `#${c.map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')}`, between = (a: RGB, b: RGB, k: number) => a.map((n, i) => n * k + b[i] * (1 - k)) as unknown as RGB;
/** The site's own: orange is where COCO goes, blue what it knows and may do (src/design/brush.ts). */
const LAB = { free: hex(DARK.free), wall: hex(DARK.wall), unknown: hex(DARK.blocked), checked: hex(between(DARK.checked, DARK.free, .62)), listed: DARK.quiet as string, path: DARK.path as string, trail: DARK.ink as string, robot: DARK.ink as string, ink: LIVE as string,
  belief: DARK.known as string, aim: css(DARK.now), cand: faint(DARK.known, .5), bad: faint(DARK.quiet, .3), part: faint(DARK.known, .55), scan: DARK.known as string, ends: DARK.ink as string };
/** RViz's own colours, as its default display config has them. */
const RVIZ: typeof LAB = { free: '#CDCDCD', wall: '#000000', unknown: '#707F84', checked: '#4F8FE0', listed: '#A9C4E6', path: '#19FF00', trail: '#FF00FF', robot: '#19FF00', ink: '#303030',
  belief: '#C9A400', aim: '#C9A400', cand: 'rgb(0 120 255 / .5)', bad: 'rgb(255 0 0 / .35)', part: '#FF0000', scan: '#FF0000', ends: '#303030' };

const RVIZ_GRID = 'rgb(160 160 164 / .35)', RVIZ_AXES = ['#FF0000', '#00AA00'];
const rgb = (colour: string) => [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16));

/** The floor's boxes as a map, for the time before the first run. */
export function floorMap(f: Floor): MapInfo {
  const res = .1, width = Math.round(f.size[0] / 10), height = Math.round(f.size[1] / 10), cells = new Uint8Array(width * height).fill(48);
  for (const [x, y, w, h] of f.boxes) {
    const c0 = Math.max(0, Math.floor((x - f.origin[0]) / 10)), c1 = Math.min(width, Math.ceil((x + w - f.origin[0]) / 10)), r0 = Math.max(0, Math.floor((y - f.origin[1]) / 10)), r1 = Math.min(height, Math.ceil((y + h - f.origin[1]) / 10));
    for (let r = r0; r < r1; r++) cells.fill(49, (height - 1 - r) * width + c0, (height - 1 - r) * width + c1);
  }
  return { width, height, resolution: res, origin: [f.origin[0] / 100, f.origin[1] / 100], occupancy: new TextDecoder().decode(cells), radius: .22, lidar: { angle_min: 0, angle_inc: 0, mount: [0, 0], every: 1 } };
}

/** One floor in squares. Checked and listed squares are coloured once each, so a search of 75,000 squares costs no more to replay than a short one. */
class Ink {
  readonly canvas = document.createElement('canvas');
  private readonly g: CanvasRenderingContext2D;
  private readonly img: ImageData;
  private readonly base: Uint8ClampedArray;
  private checked = 0;
  private listed = 0;
  private readonly checkedRgb: number[];
  private readonly listedRgb: number[];
  constructor(private readonly m: MapInfo, pal: typeof LAB) {
    this.canvas.width = m.width; this.canvas.height = m.height;
    this.g = this.canvas.getContext('2d')!;
    this.img = this.g.createImageData(m.width, m.height);
    const cols = [rgb(pal.free), rgb(pal.wall), rgb(pal.unknown)], d = this.img.data;
    for (let i = 0; i < m.occupancy.length; i++) { const v = cols[m.occupancy.charCodeAt(i) - 48] ?? cols[2]; d[i * 4] = v[0]; d[i * 4 + 1] = v[1]; d[i * 4 + 2] = v[2]; d[i * 4 + 3] = 255; }
    this.base = d.slice();
    this.checkedRgb = rgb(pal.checked); this.listedRgb = rgb(pal.listed);
    this.g.putImageData(this.img, 0, 0);   // lab maps are stored top row first: row 0 is the image's top
  }
  private put(list: number[], from: number, to: number, of: number[] | ((i: number) => readonly number[])) {
    const { m } = this, d = this.img.data;
    for (let i = from; i < to; i++) {
      const col = Math.floor((list[2 * i] - m.origin[0]) / m.resolution), row = m.height - 1 - Math.floor((list[2 * i + 1] - m.origin[1]) / m.resolution);
      if (col < 0 || row < 0 || col >= m.width || row >= m.height) continue;
      const k = (row * m.width + col) * 4, c = typeof of === 'function' ? of(i) : of;
      d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2];
    }
  }
  private scale: number | null = null;
  /** The floor alone, once there is no run to show: the squares of the last one are gone with it. */
  blank() { if (this.checked || this.listed) { this.img.data.set(this.base); this.checked = this.listed = 0; this.g.putImageData(this.img, 0, 0); } }
  /** `last`: the turn at the red end of the scale of colours; none for RViz's own colours, where every checked square is the same. */
  to(run: RunDraw, checked: number, listed: number, last: number | null) {
    const seen = last ? (i: number) => heatRgb(i / last) : this.checkedRgb;
    if (checked < this.checked || listed < this.listed) { this.img.data.set(this.base); this.checked = this.listed = 0; }
    const rescaled = last !== this.scale;   // (it grows while a run comes in, and with the second method's run: the squares that are there already take the new colours, as the legend does)
    this.scale = last;
    if (checked === this.checked && listed === this.listed && !rescaled) return;
    if (listed > this.listed) this.put(run.push, this.listed, listed, this.listedRgb);
    if (listed > this.listed || rescaled) this.put(run.expand, 0, this.checked, seen);
    this.put(run.expand, this.checked, checked, seen);
    this.checked = checked; this.listed = listed;
    this.g.putImageData(this.img, 0, 0);
  }
}

/** The part of the floor to show, in metres: all of it, or what a drive uses. */
function boxOf(m: MapInfo, points: number[][] | null): [number, number, number, number] {
  const [ox, oy] = m.origin, W = m.width * m.resolution, H = m.height * m.resolution;
  if (!points?.length) return [ox, oy, ox + W, oy + H];
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]), room = 2;
  return [Math.max(ox, Math.min(...xs) - room), Math.max(oy, Math.min(...ys) - room), Math.min(ox + W, Math.max(...xs) + room), Math.min(oy + H, Math.max(...ys) + room)];
}

/** The last frame at or before a moment (ticks may be thinned out). */
function frameAt(frames: Frame[], tick: number): number {
  let lo = 0, hi = frames.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (frames[mid].tick <= tick) lo = mid; else hi = mid - 1; }
  return lo;
}

function paint(cv: HTMLCanvasElement, m: MapInfo, ink: Ink, box: [number, number, number, number], look: Look, run: RunDraw | null, ends: { start: number[]; goal: number[] } | null, at: number, last: number, zone?: number[]) {
  const pal = look === 'game' ? LAB : RVIZ, dpr = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight, g = cv.getContext('2d')!;
  if (!W || !H) return;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const [x0, y0, x1, y1] = box, k = Math.min(W / (x1 - x0), H / (y1 - y0)), left = (W - (x1 - x0) * k) / 2, top = (H - (y1 - y0) * k) / 2, res = m.resolution, [ox, oy] = m.origin;
  const X = (x: number) => left + (x - x0) * k, Y = (y: number) => top + (y1 - y) * k;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = look === 'game' ? LAB.unknown : RVIZ.ink; g.fillRect(0, 0, W, H);
  const planning = run?.family === 'planning', checked = planning ? Math.min(at, run.expand.length / 2) : 0, over = !!planning && run.done && at >= run.expand.length / 2;
  if (run && planning) ink.to(run, checked, over ? run.push.length / 2 : Math.floor((run.push.length / 2) * (checked / Math.max(1, run.expand.length / 2))), look === 'game' ? last : null);
  else ink.blank();
  g.imageSmoothingEnabled = false;
  g.drawImage(ink.canvas, X(ox), Y(oy + m.height * res), m.width * res * k, m.height * res * k);
  const line = (pts: number[][], colour: string, width: number) => { if (pts.length < 2) return; g.strokeStyle = colour; g.lineWidth = width; g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.stroke(); };
  const dot = (x: number, y: number, r: number, colour: string) => { g.fillStyle = colour; g.fillRect(X(x) - r / 2, Y(y) - r / 2, r, r); };
  const ring = (x: number, y: number, r: number, colour: string, width: number, dash: number[] = []) => { g.strokeStyle = colour; g.lineWidth = width; g.setLineDash(dash); g.beginPath(); g.arc(X(x), Y(y), r, 0, 2 * Math.PI); g.stroke(); g.setLineDash([]); };
  if (look === 'sim') {   // RViz's grid: 1 m squares
    g.strokeStyle = RVIZ_GRID; g.lineWidth = 1; g.beginPath();
    for (let x = Math.ceil(x0); x < x1; x++) { g.moveTo(X(x), Y(y0)); g.lineTo(X(x), Y(y1)); }
    for (let y = Math.ceil(y0); y < y1; y++) { g.moveTo(X(x0), Y(y)); g.lineTo(X(x1), Y(y)); }
    g.stroke();
  }
  if (zone) {   // closed floor: left, bottom, right, top
    const [l, b, r, t] = zone, w = (r - l) * k, h = (t - b) * k;
    g.fillStyle = faint(ALARM, .38); g.fillRect(X(l), Y(t), w, h); g.strokeStyle = ALARM; g.lineWidth = 2; g.strokeRect(X(l), Y(t), w, h);
  }
  // the path a search found lies on squares that have colours of their own
  if (run && over) for (const [width, colour] of look === 'game' ? PATH_OVER : [[3, pal.path]] as const) line(run.pathCells.map(([r, c]) => [ox + (c + .5) * res, oy + (m.height - 1 - r + .5) * res]), colour, width);
  const e = run ?? ends;
  // a dot is where COCO starts, a ring where it has to go; their names stand beside them, where the floor is free
  const named = (x: number, y: number, text: string) => { g.font = '600 14px Barlow, Arial, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineWidth = 4; g.strokeStyle = pal.free; g.fillStyle = pal.ends; g.lineJoin = 'round';
    const w = g.measureText(text).width, px = X(x), py = Y(y), filled = (u: number, v: number) => { const c = Math.floor((u - X(ox)) / k / res), r = Math.floor((v - Y(oy + m.height * res)) / k / res); return c < 0 || r < 0 || c >= m.width || r >= m.height || m.occupancy.charCodeAt(r * m.width + c) !== 48; };
    const beside = [[px + 12, py], [px - 12 - w, py], [px - w / 2, py - 18], [px - w / 2, py + 18]] as const;
    const clear = ([u, v]: readonly [number, number]) => u > 2 && u + w < W - 2 && v > 9 && v < H - 9 && [0, .25, .5, .75, 1].every((s) => [-6, 0, 6].every((d) => !filled(u + s * w, v + d)));
    const [u, v] = beside.find(clear) ?? beside[px > W * .7 ? 1 : 0]; g.strokeText(text, u, v); g.fillText(text, u, v); };
  if (e?.goal?.length) { ring(e.goal[0], e.goal[1], 6, pal.ends, 2.5); named(e.goal[0], e.goal[1], 'Goal'); }
  if (e?.start?.length) { g.fillStyle = pal.ends; g.beginPath(); g.arc(X(e.start[0]), Y(e.start[1]), 5, 0, 2 * Math.PI); g.fill(); named(e.start[0], e.start[1], 'Start'); }
  if (!run || planning || !run.frames.length) return;
  const i = frameAt(run.frames, at), f = run.frames[i];
  let way: number[][] | null = null;
  for (let j = i; j >= 0 && !way; j--) way = run.frames[j].waypoints;
  if (way) line(way, pal.path, 3);
  line(run.frames.slice(0, i + 1).map((fr) => fr.truth), pal.trail, 2);
  for (const c of f.candidates) line(c.points, c.valid ? pal.cand : pal.bad, 1);
  if (f.particles) for (let j = 0; j < f.particles.x.length; j++) dot(f.particles.x[j], f.particles.y[j], 3, pal.part);
  if (f.lookahead) ring(f.lookahead[0], f.lookahead[1], 5, pal.aim, 2);
  const [bx, by, bt] = f.belief, [tx, ty, tt] = f.truth, R = Math.max(6, m.radius * k);
  if (look === 'sim' && f.scan) {
    const L = m.lidar, c = Math.cos(bt), s = Math.sin(bt), sx = bx + c * L.mount[0] - s * L.mount[1], sy = by + s * L.mount[0] + c * L.mount[1];
    f.scan.forEach((r, j) => { if (r > 0 && r < 11.9) { const a = bt + L.angle_min + j * L.every * L.angle_inc; dot(sx + r * Math.cos(a), sy + r * Math.sin(a), 2.5, pal.scan); } });
  }
  if (Math.hypot(bx - tx, by - ty) * k > 1.5) ring(bx, by, R, pal.belief, 2, [4, 3]);   // where it thinks it is, once that is another place
  if (look === 'game') { g.fillStyle = f.contact ? ALARM : pal.robot; g.beginPath(); g.arc(X(tx), Y(ty), R, 0, 2 * Math.PI); g.fill(); }
  else ring(tx, ty, R, pal.robot, 2);
  const nose = (a: number, colour: string, l: number) => { g.strokeStyle = colour; g.lineWidth = 2; g.beginPath(); g.moveTo(X(tx), Y(ty)); g.lineTo(X(tx) + l * Math.cos(a), Y(ty) - l * Math.sin(a)); g.stroke(); };
  if (look === 'sim') { nose(tt, RVIZ_AXES[0], R * 1.8); nose(tt + Math.PI / 2, RVIZ_AXES[1], R * 1.8); }   // base_footprint's axes: x red, y green
  else nose(tt, pal.ink, R);
}

export interface Pane { title: string; says: string; run: RunDraw | null }
const FAST = [1, 4, 16];
const still = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** What the colours mean, for what is on the map. */
function key(panes: Pane[], pal: typeof LAB): [string, string, string][] {
  const runs = panes.map((p) => p.run).filter((r): r is RunDraw => !!r), any = (f: (x: Frame) => unknown) => runs.some((r) => r.frames.some(f));
  if (!runs.length) return [];
  if (runs[0].family === 'planning') return [...(pal === RVIZ ? [['box', pal.checked, 'checked'] as [string, string, string]] : []), ...(runs.some((r) => r.push.length && !r.tree) ? [['box', pal.listed, 'next to check'] as [string, string, string]] : []), ...(runs.some((r) => r.push.length && r.tree) ? [['box', pal.listed, 'points of its tree'] as [string, string, string]] : []), ['line', pal === RVIZ ? pal.path : OVER, 'its path']];
  return [['line', pal.path, 'path'], ['line', pal.trail, 'driven'],
    ...(any((x) => x.candidates.length) ? [['line', pal.cand, 'moves it weighs up'], ['line', pal.bad, 'would hit something']] as [string, string, string][] : []),
    ...(any((x) => x.lookahead) ? [['ring', pal.aim, 'steers for this point']] as [string, string, string][] : []), ...(any((x) => x.particles) ? [['box', pal.part, 'its guesses']] as [string, string, string][] : []),
    ...(any((x) => Math.hypot(x.belief[0] - x.truth[0], x.belief[1] - x.truth[1]) > .1) ? [['ring', pal.belief, 'where it thinks COCO is']] as [string, string, string][] : [])];
}

/** `turn` counts the presses of Run: every new one is shown from its start. */
export function StudioView({ map, ends, panes, turn, look, onLook, says, zone }: { map: MapInfo | null; ends: { start: number[]; goal: number[] } | null; panes: Pane[]; turn: number; look: Look; onLook: (l: Look) => void; says: string; /** a part of the floor that is closed */ zone?: number[] }) {
  const canvases = useRef<(HTMLCanvasElement | null)[]>([]), slider = useRef<HTMLInputElement>(null), clock = useRef<HTMLParagraphElement>(null), at = useRef(0);
  const [playing, setPlaying] = useState(false), [over, setOver] = useState(false), [fast, setFast] = useState(4);
  const runs = panes.map((p) => p.run), planning = runs[0]?.family === 'planning', pal = look === 'game' ? LAB : RVIZ;
  const last = Math.max(0, ...runs.map((r) => (!r ? 0 : planning ? r.expand.length / 2 : r.frames.length ? r.frames[r.frames.length - 1].tick : 0))), done = !!runs[0] && runs.every((r) => r?.done);
  const inks = useMemo(() => (map ? panes.map(() => new Ink(map, pal)) : []), [map, pal, panes.length, turn]);   // eslint-disable-line react-hooks/exhaustive-deps
  const start = (runs[0] ?? ends)?.start.join(), goal = (runs[0] ?? ends)?.goal.join();
  const box = useMemo(() => map && boxOf(map, runs[0]?.family === 'control' ? [runs[0].start, runs[0].goal, ...(runs.flatMap((r) => r?.frames.flatMap((f) => [f.truth, ...(f.waypoints ?? [])]) ?? []))] : null), [map, start, goal, planning, done, runs[0]?.family, runs[0]?.frames.length === 0]);   // eslint-disable-line react-hooks/exhaustive-deps
  const show = useCallback((to: number) => {
    at.current = Math.max(0, Math.min(last, to));
    if (map && box) canvases.current.slice(0, panes.length).forEach((c, i) => { if (c && inks[i]) paint(c, map, inks[i], box, look, runs[i], ends, Math.round(at.current), Math.max(1, last), zone); });
    if (slider.current) { slider.current.value = String(Math.round(at.current)); slider.current.style.setProperty('--done', `${last ? 100 * at.current / last : 0}%`); }
    if (clock.current) clock.current.textContent = !runs[0] ? '' : planning ? `${Math.round(at.current).toLocaleString('en-US')} squares` : `${(at.current * .1).toFixed(1)} s`;
    setOver(done && at.current >= last);
  }, [map, box, inks, look, last, done, planning, start, goal, panes, zone]);   // eslint-disable-line react-hooks/exhaustive-deps
  const latest = useRef(show);
  latest.current = show;
  useEffect(() => { show(still() && last ? last : at.current); }, [show]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const size = new ResizeObserver(() => latest.current(at.current));
    if (canvases.current[0]) size.observe(canvases.current[0]);
    return () => size.disconnect();
  }, []);
  // a new run from its start, as soon as there is one to show; two of them once more together, when both are there.
  // (With reduced motion nothing plays by itself: the effect above has shown how it ended.)
  useEffect(() => { if (!still()) at.current = 0; setPlaying(!!runs[0] && !still()); }, [turn, !!runs[0], panes.length > 1 && done]);   // eslint-disable-line react-hooks/exhaustive-deps
  const end = useRef({ last, done });
  end.current = { last, done };
  useEffect(() => {
    if (!playing) return;
    let raf = 0, before = 0;
    const step = (now: number) => {
      const s = before ? Math.min(.1, (now - before) / 1000) : 0, e = end.current;
      before = now;
      latest.current(at.current + s * (planning ? Math.max(200, e.last / 5) : 10 * fast));
      if (e.done && at.current >= e.last) { setPlaying(false); return; }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, planning, fast]);
  return <div className="fl st-view cl-live" data-look={look}>
    <div className="race-bar">
      <button type="button" className="cl-btn cl-btn--line" disabled={!last} onClick={() => { if (!playing && over) show(0); setPlaying(!playing); }}>{playing ? 'Pause' : over ? 'Play again' : 'Play'}</button>
      <input ref={slider} type="range" min={0} max={Math.max(1, last)} step={1} defaultValue={0} disabled={!last} aria-label={planning ? 'How far the search is' : 'Time in the drive'} onChange={(e) => { setPlaying(false); show(Number(e.target.value)); }} />
      <p ref={clock} className="fl-clock" />
    </div>
    <div className="fl-maps">{panes.map((p, i) => <section key={i} aria-label={p.title}>
      <h2>{p.title}</h2>
      <p data-testid={`studio-says-${i}`}>{p.says}</p>
      <canvas ref={(el) => { canvases.current[i] = el; }} role="img" aria-label={p.run ? `${p.run.label}: the run on the floor` : 'The floor from above, with the start as a dot and the goal as a ring'} />
    </section>)}</div>
    <div className="st-under">
      {planning && runs[0] && look === 'game' && last > 0 && <Scale title="When a square was checked" says="The colours of the squares: blue was checked first, red last." ticks={[{ name: 'first', at: 0 }, { name: last.toLocaleString('en-US'), at: 1 }]} />}
      <ul className="race-key">{key(panes, pal).map(([shape, colour, words]) => <li key={words}><i data-shape={shape} style={{ color: colour }} />{words}</li>)}</ul>
      <p className="st-toggles">
        {!planning && runs[0] && <button type="button" className="tl-plain" aria-label={`Speed: ${fast} times the real one. Change it`} onClick={() => setFast(FAST[(FAST.indexOf(fast) + 1) % FAST.length])}>{fast === 1 ? 'Real speed' : `${fast} times as fast`}</button>}
        <button type="button" className="tl-plain" aria-pressed={look === 'sim'} onClick={() => onLook(look === 'sim' ? 'game' : 'sim')}>{look === 'sim' ? 'COCO Lab’s colours' : 'RViz’s colours'}</button>
      </p>
    </div>
    <p className="fl-says" role="status" data-testid="studio-busy">{says}</p>
  </div>;
}
