// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { Children, createContext, useContext, useEffect, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { conceptPath } from '../publicPages';
import { GlossaryText } from '../shell/GlossaryText';
import { CONCEPTS } from './content';
import { ALGOS, DEFAULTS, GRID, type Concept, type Frames, type Inputs, type Point, type Pose, type Rect } from './model';
import { readSetup } from './setup';
import { useConcept } from './useConcept';

const BASE = import.meta.env.BASE_URL;
const two = (n: number) => n.toFixed(2);
const same = (a: Point, b: Point) => a[0] === b[0] && a[1] === b[1];

export function Playground<K extends Concept>({ kind, children }: { kind: K; children: (
  options: Inputs<K>, set: Dispatch<SetStateAction<Inputs<K>>>, data: Frames[K] | undefined, ready: boolean
) => ReactNode }) {
  const [options, setOptions] = useState(() => readSetup(kind) as Inputs<K>);
  const [reset, setReset] = useState(0);
  const [share, setShare] = useState(false);
  const { data, ready, error, retry } = useConcept(kind, options);
  const topic = CONCEPTS[kind];
  const link = new URL(conceptPath(kind), window.location.href);
  link.search = new URLSearchParams({ view: 'concepts', topic: kind, setup: JSON.stringify(options) }).toString();
  return <>
    <header className="concepts-lead">
      <a href={`${BASE}?view=concepts`}>← All concepts</a>
      <h1>{topic.title}</h1>
      <p><GlossaryText text={topic.intro} /></p>
    </header>
    <div className="concept-exhibit" key={reset}>
      <ModelState.Provider value={{ started: data !== undefined, ready }}>{children(options, setOptions, data, ready)}</ModelState.Provider>
    </div>
    {!ready && !error && <p role="status">Working out what happens…</p>}
    {error && <p className="wb-error"><span role="alert">{error}</span>{' '}<button type="button" onClick={retry}>Try again</button></p>}
    <div className="concept-actions">
      <button type="button" onClick={() => {
        setOptions(DEFAULTS[kind]); setReset(n => n + 1); setShare(false);
      }}>Reset</button>
      <button type="button" aria-expanded={share} onClick={() => setShare(open => !open)}>Share this setup</button>
    </div>
    {share && <label className="concept-share">Copy this link<input value={link.href} readOnly onFocus={e => e.currentTarget.select()} /></label>}
    <footer className="concept-more">
      <section>
        <h2>Try it next</h2>
        <ul>
          <li><a href={`${BASE}${topic.gamePath ?? `?view=play&game=${topic.game}`}`}>Play {topic.gameName}</a></li>
          <li><a href={`${BASE}?view=learn&lesson=${topic.lesson}`}>Open the lesson</a></li>
          <li><a href={`${BASE}${topic.experiment ?? `?view=workbench&intent=research&question=${topic.question}`}`}>Run a related experiment</a></li>
        </ul>
      </section>
      <section>
        <h2>How ROS 2 does this</h2>
        <p><GlossaryText text={topic.ros} /></p>
        {topic.evidence && <a href={BASE + topic.evidence.url}><span className="concept-label">STACK</span> {topic.evidence.label}</a>}
      </section>
    </footer>
  </>;
}

export function Slider({ label, value, min, max, step, display, set }: {
  label: string; value: number; min: number; max: number; step: number; display: string; set: (n: number) => void;
}) {
  return <label className="concept-slider">
    <span>{label} <span aria-hidden="true">{display}</span></span>
    <input type="range" aria-label={label} min={min} max={max} step={step} value={value} aria-valuetext={display}
      onChange={e => set(e.currentTarget.valueAsNumber)} />
  </label>;
}

export function Room({ label, children, viewBox = '0 0 8 5' }: { label: string; children: ReactNode; viewBox?: string }) {
  return <svg role="img" aria-label={label} viewBox={viewBox} className="concept-room">
    <g transform="translate(0 5) scale(1 -1)">{children}</g>
  </svg>;
}

export function Walls({ walls }: { walls: Rect[] }) {
  return <g className="concept-walls">{walls.map(([x, y, w, h]) =>
    <rect key={`${x},${y}`} x={x} y={y} width={w} height={h} />
  )}</g>;
}

export function Robot({ pose: [x, y, heading], color }: { pose: Pose; color: string }) {
  return <g transform={`translate(${x} ${y}) rotate(${heading * 180 / Math.PI})`} className={color}>
    <circle r=".115" /><path d="M 0 0 L .29 0" />
  </g>;
}

/**
 * V5.5: the caption paints with the page. Before the model's first result it says the model is
 * starting; the result then changes its words in place. Painting it only after Pyodide made the
 * caption the page's largest late element (7.4 s LCP on the emulated phone).
 */
const ModelState = createContext({ started: false, ready: false });
export function Caption({ children }: { children?: ReactNode }) {
  // V5.5 audit D14: while the model works on a change, the previous run's sentence describes the wrong run
  const { started, ready } = useContext(ModelState);
  if (!started) return <p data-testid="concept-caption">The model is starting. This sentence will describe what it shows.</p>;
  if (!ready) return <p data-testid="concept-caption">Working out what your change does…</p>;
  return <p data-testid="concept-caption">{Children.toArray(children).length > 0 ? children : null}</p>;
}

export function Trace({ points, color }: { points: (Pose | Point)[]; color: string }) {
  return <polyline points={points.map(([x, y]) => `${x},${y}`).join(' ')} className={`concept-trace ${color}`} />;
}

export function MotionPlayground() {
  return <Playground kind="motion">{(o, set, d, ready) => <>
    <div className="concept-visual" data-model-ready={ready}>
      <svg viewBox="-2.5 -1.5 5 3" role="img" aria-label="The robot's path and path estimated by its wheels" className="concept-room">
        <g transform="scale(1 -1)">
          <path d="M -2.5 0 H 2.5 M 0 -1.5 V 1.5" className="concept-axis" />
          {d && <>
            <Trace points={d.estimate} color="estimate" /><Trace points={d.truth} color="truth" />
            <Robot pose={d.truth[d.truth.length - 1]} color="truth" />
          </>}
        </g>
      </svg>
      <p className="concept-key"><span className="truth">Robot’s path</span><span className="estimate">Wheel estimate</span></p>
    </div>
    <div className="concept-controls">
      <Slider label="Right wheel speed" value={o.right} min={-6} max={6} step={0.25} display={`${o.right} rad/s`} set={right => set({ ...o, right })} />
      <Caption>{d && (Math.abs(d.turn) < 0.001
        ? `Both wheels match, so the robot ${d.speed === 0 ? 'stays still' : 'goes straight'}.`
        : `The wheel speeds differ, so the robot turns ${d.turn > 0 ? 'left' : 'right'}.`)}
        {d && ` After six seconds, the wheel estimate is ${two(d.error)} m from the robot.`}</Caption>
      <details><summary>Advanced</summary>
        <Slider label="Left wheel speed" value={o.left} min={-6} max={6} step={0.25} display={`${o.left} rad/s`} set={left => set({ ...o, left })} />
        <Slider label="Noise in wheel readings" value={o.drift} min={0} max={0.1} step={0.005} display={String(o.drift)} set={drift => set({ ...o, drift })} />
        <p>Wheel speeds are in radians per second. Noise changes the wheel estimate each time the robot moves.</p>
      </details>
    </div>
  </>}</Playground>;
}

export function SensingPlayground() {
  return <Playground kind="sensing">{(o, set, d, ready) => {
    const rays = (ranges: (number | null)[], color: string) => d && <g className={`concept-rays ${color}`}>
      {ranges.map((range, i) => range !== null && <line key={i} x1={d.origin[0]} y1={d.origin[1]}
        x2={d.origin[0] + range * Math.cos(d.angles[i])} y2={d.origin[1] + range * Math.sin(d.angles[i])} />)}
    </g>;
    const hits = d?.measured.filter(range => range !== null).length;
    return <>
      <div className="concept-visual" data-model-ready={ready}>
        <Room label="Laser beams in a room, showing true and observed distances">
          {d && <><Walls walls={d.walls} />{rays(d.ideal, 'estimate')}{rays(d.measured, 'truth')}<Robot pose={d.pose} color="truth" /></>}
        </Room>
        <p className="concept-key"><span className="estimate">Ideal hits</span><span className="truth">Reported hits</span></p>
      </div>
      <div className="concept-controls">
        <Slider label="Turn the laser" value={o.heading} min={-180} max={180} step={5} display={`${o.heading}°`} set={heading => set({ ...o, heading })} />
        <Caption>{d && `${hits} of ${d.angles.length} beams report a hit. A beam can miss when its target is out of range or its reading gets dropped.`}</Caption>
        <details><summary>Advanced</summary>
          <Slider label="Maximum range" value={o.range} min={1} max={10} step={0.25} display={`${o.range} m`} set={range => set({ ...o, range })} />
          <Slider label="Distance noise" value={o.noise} min={0} max={0.5} step={0.025} display={`${o.noise} m`} set={noise => set({ ...o, noise })} />
          <Slider label="Chance of dropping a reading" value={o.dropout} min={0} max={0.75} step={0.05} display={`${Math.round(o.dropout * 100)}%`} set={dropout => set({ ...o, dropout })} />
        </details>
      </div>
    </>;
  }}</Playground>;
}

const CELLS = Array.from({ length: GRID.width * GRID.height }, (_, i): Point => [i % GRID.width, Math.floor(i / GRID.width)]);
type Edit = 'draw' | 'erase' | 'goal';
function PlanBoard({ options, set, data, ready, edit }: {
  options: Inputs<'planning'>; set: Dispatch<SetStateAction<Inputs<'planning'>>>;
  data?: Frames['planning']; ready: boolean; edit: Edit;
}) {
  const [focus, setFocus] = useState(0);
  const [visible, setVisible] = useState(0);
  const board = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const walls = new Set(options.walls.map(point => point.join(',')));
  const total = data?.visited.length ?? 0;
  const revealed = new Set(data?.visited.slice(0, visible).map(([x, y]) => `${Math.floor(x)},${Math.floor(y)}`));
  useEffect(() => {
    setVisible(0);
    if (!data) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setVisible(total);
      return;
    }
    let id: number;
    const start = performance.now();
    const frame = (time: number) => {
      const count = Math.min(total, Math.floor((time - start) * Math.max(total / 850, 0.05)));
      setVisible(count);
      if (count < total) id = requestAnimationFrame(frame);
    };
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, [data, total]);
  const modify = (i: number) => {
    const pos = CELLS[i];
    if (!pos || same(pos, GRID.start)) return;
    set(current => {
      if (same(pos, current.goal)) return current;
      const without = () => current.walls.filter(c => !same(c, pos));
      if (edit === 'goal') return { ...current, goal: pos, walls: without() };
      const isWall = current.walls.some(c => same(c, pos));
      if (isWall === (edit === 'draw')) return current;
      return { ...current, walls: edit === 'draw' ? [...current.walls, pos] : without() };
    });
  };
  const target = (el: Element | null) => Number(el?.closest<HTMLElement>('[data-cell]')?.dataset.cell ?? -1);
  return <div className="concept-visual" data-model-ready={ready}>
    <p id="planning-help">Tap a square or drag across the map. With a keyboard, use arrow keys and Space.</p>
    <div className="concept-board" ref={board} aria-label="Editable planning map" role="group" aria-describedby="planning-help"
      onPointerDown={e => {
        if (e.button !== 0) return;
        const i = target(e.target as Element);
        if (i === -1) return;
        modify(i);
        if (edit !== 'goal') {
          e.currentTarget.setPointerCapture(e.pointerId);
          dragging.current = true;
        }
      }}
      onPointerMove={e => { if (dragging.current) modify(target(document.elementFromPoint(e.clientX, e.clientY))); }}
      onLostPointerCapture={() => { dragging.current = false; }}>
      {CELLS.map(([x, y], i) => {
        const pos: Point = [x, y];
        const type = same(pos, GRID.start) ? 'start' : same(pos, options.goal) ? 'goal' : walls.has(pos.join(',')) ? 'wall' : 'open';
        return <button type="button" key={i} data-cell={i} tabIndex={focus === i ? 0 : -1}
          className={`${type}${ready && revealed.has(pos.join(',')) ? ' visited' : ''}`}
          aria-label={`Row ${y + 1}, column ${x + 1}, ${type}`} onFocus={() => setFocus(i)}
          onClick={e => { if (e.detail === 0) modify(i); }} onKeyDown={e => {
            const advance = { ArrowUp: y > 0 ? -GRID.width : 0, ArrowDown: y < GRID.height - 1 ? GRID.width : 0,
              ArrowLeft: x > 0 ? -1 : 0, ArrowRight: x < GRID.width - 1 ? 1 : 0 }[e.key];
            if (advance === undefined) return;
            e.preventDefault();
            board.current?.querySelector<HTMLButtonElement>(`[data-cell="${i + advance}"]`)?.focus();
          }}>{type === 'start' ? 'S' : type === 'goal' ? 'G' : ''}</button>;
      })}
      <svg aria-hidden="true" viewBox={`0 0 ${GRID.width} ${GRID.height}`} preserveAspectRatio="none">
        {data && ready && visible === total && <Trace points={data.path} color="truth" />}
      </svg>
    </div>
    <p className="concept-key"><span>S Start</span><span>G Goal</span><span>Blue squares searched</span></p>
  </div>;
}

function PlanDemo({ o, set, d, ready }: {
  o: Inputs<'planning'>; set: Dispatch<SetStateAction<Inputs<'planning'>>>; d?: Frames['planning']; ready: boolean;
}) {
  const [edit, setEdit] = useState<Edit>('draw');
  return <>
    <PlanBoard options={o} set={set} data={d} ready={ready} edit={edit} />
    <div className="concept-controls">
      <label>Search method<select value={o.algorithm} onChange={e => set({ ...o, algorithm: e.target.value as typeof o.algorithm })}>
        {Object.entries(ALGOS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select></label>
      <Caption>{d && ready && (d.length !== null
        ? `${ALGOS[o.algorithm]} ${o.algorithm === 'rrt' ? 'added' : 'checked'} ${d.visited.length} places. Route cost: ${two(d.length)} grid units.`
        : d.limited ? 'RRT reached its sampling limit without finding a route.' : 'This search found no route.')}</Caption>
      <details><summary>Advanced</summary>
        <label>Map tool<select value={edit} onChange={e => setEdit(e.target.value as Edit)}>
          <option value="draw">Draw walls</option><option value="erase">Erase walls</option><option value="goal">Move the goal</option>
        </select></label>
        <p>The grid methods step between neighbouring squares. Theta* and RRT can cross open space in straight lines. The cost here is route length.</p>
      </details>
    </div>
  </>;
}

export function PlanningPlayground() {
  return <Playground kind="planning">{(o, set, d, ready) => <PlanDemo o={o} set={set} d={d} ready={ready} />}</Playground>;
}

function LocDemo({ o, set, d, ready }: {
  o: Inputs<'localisation'>; set: (o: Inputs<'localisation'>) => void; d?: Frames['localisation']; ready: boolean;
}) {
  const [index, setIndex] = useState(0);
  const frame = d?.frames[index];
  const walls = d?.walls.map(([col, row]): Rect => [col * 0.5, row * 0.5, 0.5, 0.5]) ?? [];
  const room = (kind: 'mcl' | 'ekf') => <Room label={kind === 'mcl' ? 'Particle filter estimates' : 'Kalman filter estimate'}>
    <Walls walls={walls} />
    {frame && <>
      {kind === 'mcl' && <g className="concept-particles">{frame.particles.map(([x, y], i) => <circle key={i} cx={x} cy={y} r=".038" />)}</g>}
      {frame[kind] && <Robot pose={frame[kind]} color="estimate" />}
      <Robot pose={frame.truth} color="truth" />
    </>}
  </Room>;
  return <>
    <div className="concept-visual" data-model-ready={ready}>
      <div className="concept-compare">
        <div><h2>Particle filter (MCL)</h2>{room('mcl')}</div>
        <div><h2>Kalman filter (EKF)</h2>{room('ekf')}</div>
      </div>
      <p className="concept-key"><span className="truth">Actual position</span><span className="estimate">Estimated position</span></p>
    </div>
    <div className="concept-controls">
      <button className="wb-primary" type="button" disabled={!ready || !d} onClick={() => setIndex(i => (i + 1) % (d?.frames.length ?? 1))}>
        {index === (d?.frames.length ?? 0) - 1 ? 'Start the scans again' : 'Take the next scan'}
      </button>
      <Caption>{frame && (
        index === 0 ? 'Before the first scan, the particle filter has a set of possible starting positions.'
          : `${d?.jump === index ? 'The robot was moved. Its wheels did not turn. ' : ''}Scan ${index}. Position error: particle filter ${two(frame.mclError!)} m, Kalman filter ${two(frame.ekfError)} m.`
      )}</Caption>
      <details><summary>Advanced</summary>
        <label>Starting guesses<select value={o.start} onChange={e => { setIndex(0); set({ ...o, start: e.target.value as typeof o.start }); }}>
          <option value="spread">Across the room</option><option value="nearby">Near the start</option>
        </select></label>
        <label className="concept-check"><input type="checkbox" checked={o.kidnap} onChange={e => { setIndex(0); set({ ...o, kidnap: e.target.checked }); }} /> Move the robot before scan 6</label>
        <p>This room uses a fixed starting seed. The particle filter can add new guesses after a scan, so watch whether it finds the robot again.</p>
      </details>
    </div>
  </>;
}

export function LocalisationPlayground() {
  return <Playground kind="localisation">{(o, set, d, ready) => <LocDemo o={o} set={set} d={d} ready={ready} />}</Playground>;
}
