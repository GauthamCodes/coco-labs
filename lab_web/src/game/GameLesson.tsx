// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

import { HelpButton } from '../shell/help';
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import type { World } from '../arena/protocol';
import { GameSession } from './session';
import './game-lesson.css';

type LessonKind = 'fog_scout' | 'lost_found';
type Kind = LessonKind | 'rush_hour';
type Point = [number, number];
type Pose = [number, number, number];
type Scenario = { id: string; start: Pose; goal: Point };

const base = import.meta.env.BASE_URL;
const lessons = {
  rush_hour: {
    name: 'Rush Hour', lesson: 'replan-or-repair', experiment: '?view=workbench&intent=research&question=forklift-contacts',
    finding: 'A route can be clear when you plan it and blocked when you get there. The moving forklifts change when it is safe to cross.',
  },
  fog_scout: {
    name: 'Fog Scout', lesson: 'chicken-and-egg', experiment: '?view=arena&lens=map&level=inspect&camera=topdown',
    finding: 'Each laser sweep reveals the space its beams can reach. To see what is behind a wall, you have to drive to a new spot.',
  },
  lost_found: {
    name: 'Lost & Found', lesson: 'drift-and-kidnap', experiment: '?view=workbench&intent=research&question=position-error',
    finding: 'A scan only shows the space around the robot. Matching those shapes to a map gives a position estimate. Similar rooms can make two places look alike.',
  },
} as const;

export function GameDebrief({ kind, onAgain, stats, children }: {
  kind: Kind; onAgain: () => void; stats: Record<string, unknown> | null; children?: ReactNode;
}) {
  const { name, lesson, experiment, finding } = lessons[kind];
  return <section className="game-lesson game-debrief" aria-labelledby="game-debrief-title">
    <p>{name} · MODEL</p>
    <HelpButton area="play" />
    <h1 id="game-debrief-title">What you just saw</h1>
    {kind === 'rush_hour' && typeof stats?.contacts === 'number' && <p>
      You delivered the cargo with {stats.contacts} recorded {stats.contacts === 1 ? 'contact' : 'contacts'}.
      {typeof stats.time === 'number' && <> Delivery took {stats.time.toFixed(1)} simulated seconds.</>}
    </p>}
    {kind === 'lost_found' && typeof stats?.error === 'number' && <p>Your guess was {stats.error.toFixed(2)} metres from the robot.</p>}
    {kind === 'fog_scout' && typeof stats?.seen === 'number' && <p>You found the marker and scanned {stats.seen.toFixed(1)} square metres along the way.</p>}
    <p>{finding}</p>
    {children}
    <nav aria-label="Next steps">
      <a href={`${base}?view=learn&lesson=${lesson}`}>Open the lesson</a>
      <a href={base + experiment}>Try the experiment</a>
      <button onClick={onAgain}>Play again</button>
      <a href={`${base}?view=play`}>All games</a>
    </nav>
  </section>;
}

function cell(world: World, x: number, y: number) {
  const col = Math.floor((x - world.origin[0]) / world.resolution);
  const row = Math.floor((y - world.origin[1]) / world.resolution);
  return col < 0 || row < 0 || col >= world.width || row >= world.height ? -1 : row * world.width + col;
}

function drawMap(canvas: HTMLCanvasElement, world: World, occupancy: Uint8Array, seen: Uint8Array | null,
  pose: Pose | null, goal: Point | null, guess: Point | null) {
  if (canvas.width !== world.width || canvas.height !== world.height) {
    canvas.width = world.width;
    canvas.height = world.height;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const img = ctx.createImageData(world.width, world.height);
  for (let y = 0; y < world.height; y += 1) {
    for (let x = 0; x < world.width; x += 1) {
      const i = y * world.width + x;
      const k = ((world.height - 1 - y) * world.width + x) * 4;
      const shade = seen && !seen[i] ? 23 : occupancy[i] ? 100 : 220;
      img.data.set([shade, shade, shade, 255], k);
    }
  }
  ctx.putImageData(img, 0, 0);
  const mark = ([x, y]: Point | Pose, colour: string, direction?: number) => {
    const u = (x - world.origin[0]) / world.resolution;
    const v = world.height - (y - world.origin[1]) / world.resolution;
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(u, v, 4, 0, Math.PI * 2);
    ctx.fill();
    if (direction === undefined) return;
    ctx.beginPath();
    ctx.moveTo(u, v);
    ctx.lineTo(u + Math.cos(direction) * 8, v - Math.sin(direction) * 8);
    ctx.strokeStyle = colour;
    ctx.lineWidth = 2;
    ctx.stroke();
  };
  if (goal && seen?.[cell(world, ...goal)]) mark(goal, '#1d8730');
  if (guess) mark(guess, '#ea6c13');
  if (pose) mark(pose, '#0075b5', pose[2]);
}

function drawScan(canvas: HTMLCanvasElement, world: World, ranges: Float32Array) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const centre = canvas.width / 2;
  const { angle_min, angle_max, range_max } = world.lidar;
  ctx.fillStyle = '#171717';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#74d1ff';
  for (let i = 0; i < ranges.length; i += 1) {
    const r = ranges[i];
    if (!Number.isFinite(r) || r >= range_max) continue;
    const angle = angle_min + (angle_max - angle_min) * i / Math.max(1, ranges.length - 1);
    const d = r / range_max * (centre - 5);
    ctx.fillRect(centre - Math.sin(angle) * d, centre - Math.cos(angle) * d, 2, 2);
  }
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.moveTo(centre, centre - 6);
  ctx.lineTo(centre - 4, centre + 5);
  ctx.lineTo(centre + 4, centre + 5);
  ctx.fill();
}

function reveal(world: World, seen: Uint8Array, pose: Pose, ranges: Float32Array) {
  const { angle_min, angle_max, mount, range_max } = world.lidar;
  const c = Math.cos(pose[2]);
  const s = Math.sin(pose[2]);
  const sx = pose[0] + c * mount[0] - s * mount[1];
  const sy = pose[1] + s * mount[0] + c * mount[1];
  const rayStep = world.resolution / 2;
  let added = 0;
  const touch = (i: number) => {
    if (i < 0 || seen[i]) return;
    seen[i] = 1;
    added += 1;
  };
  for (let i = 0; i < ranges.length; i += 1) {
    if (!Number.isFinite(ranges[i])) continue;
    const r = Math.min(ranges[i], range_max);
    const a = pose[2] + mount[2] + angle_min + (angle_max - angle_min) * i / Math.max(1, ranges.length - 1);
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    for (let d = 0; d < r; d += rayStep) touch(cell(world, sx + d * dx, sy + d * dy));
    touch(cell(world, sx + r * dx, sy + r * dy));
  }
  return added;
}

const controls: Record<string, [number, number]> = {
  w: [1, 0], a: [0, 1], s: [-1, 0], d: [0, -1],
};

export function GameLesson({ kind }: { kind: LessonKind }) {
  const fog = kind === 'fog_scout';
  const [round, setRound] = useState(0);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [guess, setGuess] = useState<Point | null>(null);
  const [scenario, setScenario] = useState<Scenario | null>(null);
  const map = useRef<HTMLCanvasElement>(null);
  const scan = useRef<HTMLCanvasElement>(null);
  const session = useRef<GameSession | null>(null);
  const data = useRef<{ world: World; occupancy: Uint8Array; seen: Uint8Array; pose: Pose } | null>(null);

  useEffect(() => {
    const abort = new AbortController();
    fetch(`${base}generated/r1/benchmarks/arena-nav-50.v0.json`, { signal: abort.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error('Could not load the game map.');
        const suite = await r.json() as { scenarios: Scenario[] };
        const route = fog ? suite.scenarios.find(s => s.id === 's029') : suite.scenarios[round % suite.scenarios.length];
        if (!route) throw new Error('Could not find the game route.');
        setScenario(route);
      }).catch((e: unknown) => { if (!abort.signal.aborted) setError(String(e)); });
    return () => abort.abort();
  }, [fog, round]);

  useEffect(() => {
    if (!scenario) return;
    let seen: Uint8Array;
    let occupancy: Uint8Array;
    let count = 0;
    let complete = false;
    const game = new GameSession('proving', 'free', 1, {
      onWorld(world, grid) {
        occupancy = grid;
        seen = new Uint8Array(world.width * world.height);
        game.start();
        const [x, y, theta] = scenario.start;
        game.send([{ kind: 'kidnap', x, y, theta, has_theta: true }]);
      },
      onTick(tick, ranges) {
        const world = game.world;
        if (!world || !map.current || complete) return;
        const pose = tick.truth ?? tick.pose;
        data.current = { world, occupancy, seen, pose };
        if (fog) {
          count += reveal(world, seen, pose, ranges);
          drawMap(map.current, world, occupancy, seen, pose, scenario.goal, null);
          if (Math.hypot(pose[0] - scenario.goal[0], pose[1] - scenario.goal[1]) <= world.radius) {
            complete = true;
            game.pause();
            setResult({ seen: count * world.resolution ** 2 });
          }
        } else {
          drawMap(map.current, world, occupancy, null, null, null, null);
          if (scan.current) drawScan(scan.current, world, ranges);
          game.pause();
        }
        setReady(true);
      },
      onError(_stage, message) { setError(message); },
    });
    session.current = game;
    return () => { game.close(); session.current = null; data.current = null; };
  }, [fog, scenario]);

  useEffect(() => {
    if (!fog || !ready || result) return;
    const stop = () => session.current?.drive(0, 0);
    const keyFor = (e: KeyboardEvent) => e.key.toLowerCase();
    const keydown = (e: KeyboardEvent) => {
      const v = controls[keyFor(e)];
      if (v && !e.altKey && !e.ctrlKey && !e.metaKey) { e.preventDefault(); session.current?.drive(...v); }
    };
    const keyup = (e: KeyboardEvent) => { if (controls[keyFor(e)]) stop(); };
    window.addEventListener('keydown', keydown);
    window.addEventListener('keyup', keyup);
    window.addEventListener('blur', stop);
    return () => {
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('keyup', keyup);
      window.removeEventListener('blur', stop);
    };
  }, [fog, ready, result]);

  const restart = () => { setReady(false); setScenario(null); setError(''); setResult(null); setGuess(null); setRound(n => n + 1); };
  const pick = (e: PointerEvent<HTMLCanvasElement>) => {
    const d = data.current;
    if (!d) return;
    const { world, occupancy } = d;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = world.origin[0] + (e.clientX - rect.left) / rect.width * world.width * world.resolution;
    const y = world.origin[1] + (rect.bottom - e.clientY) / rect.height * world.height * world.resolution;
    if (fog) {
      const i = cell(world, x, y);
      if (d.seen[i] && !occupancy[i]) session.current?.goal(x, y);
      return;
    }
    setGuess([x, y]);
    drawMap(e.currentTarget, world, occupancy, null, null, null, [x, y]);
  };
  const score = () => {
    const d = data.current;
    if (d && guess) setResult({ error: Math.hypot(d.pose[0] - guess[0], d.pose[1] - guess[1]) });
  };

  if (result) return <GameDebrief kind={kind} stats={result} onAgain={restart}>
    {!fog && data.current && <figure className="lesson-game-boards">
      <canvas ref={canvas => {
        const d = data.current;
        if (canvas && d) drawMap(canvas, d.world, d.occupancy, null, d.pose, null, guess);
      }} aria-label="Actual robot position in blue and your guess in orange" />
      <figcaption>Blue shows the robot. Orange shows your guess.</figcaption>
    </figure>}
  </GameDebrief>;
  return <main className="game-lesson">
    <HelpButton area="play" />
    <a href={`${base}?view=play`}>All games</a>
    <p>MODEL</p>
    <h1>{lessons[kind].name}</h1>
    <p>{fog ? 'Explore the dark map and reach the green marker. Use the driving buttons or tap a clear spot on the map.' :
      'The robot woke up somewhere on this map. Its laser scan shows the walls it can see. Pick where you think it is. You can tap the map or use the arrow keys when the map is in focus.'}</p>
    {!ready && !error && <p role="status">Loading the robot…</p>}
    {error && <p role="alert">{error} <button onClick={restart}>Try again</button></p>}
    <div className="lesson-game-boards" hidden={!ready}>
      <canvas ref={map} onPointerDown={pick} tabIndex={fog ? undefined : 0} onKeyDown={e => {
        const d = data.current;
        if (!d || fog) return;
        const [dx, dy] = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] } as Record<string, Point>)[e.key] ?? [0, 0];
        if (!dx && !dy) return;
        e.preventDefault();
        const w = d.world;
        const candidate = guess ?? [w.origin[0] + w.width * w.resolution / 2, w.origin[1] + w.height * w.resolution / 2];
        const next: Point = [candidate[0] + dx * w.resolution * 5, candidate[1] + dy * w.resolution * 5];
        if (cell(w, ...next) < 0) return;
        setGuess(next);
        drawMap(e.currentTarget, w, d.occupancy, null, null, null, next);
      }} aria-label={fog ? 'Map uncovered by the laser' : 'Known map. Tap to guess the robot’s location.'} />
      {!fog && <canvas ref={scan} width={260} height={260} aria-label="Laser returns around the robot" />}
    </div>
    {ready && (fog ? <div className="lesson-game-drive" aria-label="Driving controls">
      {(['w', 'a', 's', 'd'] as const).map((key, i) => <button key={key}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); session.current?.drive(...controls[key]); }}
        onPointerUp={() => session.current?.drive(0, 0)}
        onLostPointerCapture={() => session.current?.drive(0, 0)}>
        {['Forward', 'Turn left', 'Back', 'Turn right'][i]} ({key.toUpperCase()})
      </button>)}
    </div> : <button disabled={!guess} onClick={score}>Check my guess</button>)}
  </main>;
}
