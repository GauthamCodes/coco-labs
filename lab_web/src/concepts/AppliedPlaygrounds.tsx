// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { useEffect, useRef, useState, type Dispatch, type CSSProperties, type ReactNode, type SetStateAction } from 'react';
import { Playground, Robot, Room, Slider, Trace, Walls } from './Playground';
import { GRID, type Frames, type Inputs, type Pose } from './model';

type Set<T> = Dispatch<SetStateAction<T>>;

function ExploreDemo({ options, set, data, ready }: {
  options: Inputs<'exploration'>; set: Set<Inputs<'exploration'>>; data?: Frames['exploration']; ready: boolean;
}) {
  const [step, setStep] = useState(0);
  const frame = data?.frames[step];
  const final = !frame?.path.length || frame.blocked || step === (data?.frames.length ?? 0) - 1;
  return <>
    <div className="concept-visual" data-model-ready={ready}>
      <Room label="Exploration map showing scanned and unknown places">
        {frame?.cells.map((value, i) => <rect key={i} x={i % GRID.width * .5}
          y={(GRID.height - 1 - Math.floor(i / GRID.width)) * .5} width=".5" height=".5"
          className="concept-cell-fill" style={{ fill: value === 255 ? '#172437' : value >= 65 ? '#a0b5c6' : '#4e6c81' }} />)}
        {frame && <><Trace points={frame.path} color="estimate" /><Robot pose={frame.pose} color="truth" /></>}
      </Room>
      <p className="concept-key"><span className="estimate">Next route</span><span className="truth">Robot</span></p>
    </div>
    <div className="concept-controls">
      <button className="wb-primary" type="button" disabled={!ready || !data} onClick={() => setStep(n => final ? 0 : n + 1)}>
        {final && data ? 'Start exploring again' : 'Explore the next spot'}
      </button>
      <p data-testid="concept-caption">{frame && <>{frame.cells.filter(v => v !== 255).length} of {frame.cells.length} squares scanned.
        {frame.blocked ? ' The route is blocked in the room.' : !frame.path.length ? ' The robot found no reachable edge to explore.'
          : final ? ' This run reached its scan limit.' : ' The next route ends beside unknown space.'}</>}</p>
      <details><summary>Advanced</summary>
        <Slider label="Laser range" value={options.range} min={1.25} max={3.5} step={.25}
          display={`${options.range} m`} set={range => { setStep(0); set({ ...options, range }); }} />
        <p>One move takes the robot to the nearest reachable edge of its map. It then scans again.</p>
      </details>
    </div>
  </>;
}

export function ExplorationPlayground() {
  return <Playground kind="exploration">{(options, set, data, ready) => <ExploreDemo options={options} set={set} data={data} ready={ready} />}</Playground>;
}

const ITEM_NAMES = { canister: 'Magnetic canister', paint_tin: 'Wide paint tin', low_tin: 'Low tin', plastic_bottle: 'Plastic bottle' };
const REASONS: Record<string, string> = {
  too_wide: 'The fingers cannot open wide enough.', out_of_reach: 'The object is out of reach of the arm.',
  not_magnetic: 'The magnet cannot hold this object.', outside_window: 'The object sits outside the gripper window.',
};

export function GraspingPlayground() {
  return <Playground kind="grasping">{(o, set, d, ready) => <>
    <div className="concept-visual" data-model-ready={ready}>
      <svg className="concept-room" role="img" aria-label="Side view of the arm’s gripper window, object and pick path" viewBox="-.08 -.48 .43 .51">
        <g transform="scale(1 -1)">
          <path className="concept-axis" d="M-.08 0 H.35 M0 0 V.42" />
          {d && <>
            <rect className="concept-grip-window" x={d.near} y="0" width={d.far - d.near} height=".44" />
            <path className="concept-item-base" d={`M ${d.ahead - .03} ${o.height} h .06`} />
            <rect className="concept-grip-item" x={d.ahead - d.width / 2} y={o.height} width={d.width} height={d.band - o.height + .03} />
            <polyline className="concept-grip-path" points={d.path.map(p => p.join(',')).join(' ')} />
          </>}
        </g>
      </svg>
      <p className="concept-key"><span className="estimate">Gripper window</span><span className="truth">Pick path</span></p>
    </div>
    <div className="concept-controls">
      <label>Object<select aria-label="Object" value={o.item} onChange={e => set({ ...o, item: e.target.value as typeof o.item })}>
        {Object.entries(ITEM_NAMES).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select></label>
      <p data-testid="concept-caption">{ready && d && (d.reasons.length ? d.reasons.map(reason => REASONS[reason]).join(' ')
        : 'The object fits in the window, the arm can reach it, and the magnet can hold it.')}</p>
      <details><summary>Advanced</summary>
        <Slider label="Move the object forward or back" value={o.offset} min={-20} max={20} step={1}
          display={`${o.offset} mm from the window centre`} set={offset => set({ ...o, offset })} />
        <Slider label="Raise the object" value={o.height} min={0} max={.3} step={.025}
          display={`${Math.round(o.height * 1000)} mm`} set={height => set({ ...o, height })} />
      </details>
    </div>
  </>}</Playground>;
}

function usePlayback(length: number) {
  const [cursor, setCursor] = useState(0);
  const [playing, play] = useState(false);
  const position = useRef(0);
  const seek = (index: number) => { position.current = index; setCursor(index); };
  useEffect(() => { seek(0); play(false); }, [length]);
  useEffect(() => {
    if (!playing || length < 2) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const initial = position.current;
    let start: number | undefined;
    let request: number;
    const frame = (time: number) => {
      start ??= time;
      const positionAtTime = Math.min(length - 1, initial + (time - start) / 70);
      seek(reduce ? Math.floor(positionAtTime) : positionAtTime);
      if (positionAtTime < length - 1) request = requestAnimationFrame(frame);
      else play(false);
    };
    request = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(request);
  }, [playing, length]);
  const last = cursor >= length - 1;
  const start = () => {
    if (last) seek(0);
    play(last || !playing);
  };
  return { index: Math.floor(cursor), fraction: cursor % 1, setIndex: seek,
    pause: () => play(false), start, active: playing && !last };
}

function blendPose(a: Pose, b: Pose | undefined, amount: number): Pose {
  if (!b || !amount) return a;
  const yaw = b[2] - a[2];
  return [a[0] + (b[0] - a[0]) * amount, a[1] + (b[1] - a[1]) * amount,
    a[2] + Math.atan2(Math.sin(yaw), Math.cos(yaw)) * amount];
}

function Depot({ minX, maxY, width, height, label, children }: {
  minX: number; maxY: number; width: number; height: number; label: string; children: ReactNode;
}) {
  return <svg role="img" aria-label={label} viewBox={`${minX} 0 ${width} ${height}`} className="concept-room">
    <g transform={`translate(0 ${maxY}) scale(1 -1)`}>{children}</g>
  </svg>;
}

function DynamicDemo({ options, set, data, ready }: {
  options: Inputs<'dynamic'>; set: Set<Inputs<'dynamic'>>; data?: Frames['dynamic']; ready: boolean;
}) {
  const timeline = usePlayback(ready ? data?.frames.length ?? 0 : 0);
  const frame = data?.frames[timeline.index];
  const next = data?.frames[timeline.index + 1];
  const latest = data?.frames.at(-1);
  return <>
    <div className="concept-visual" data-model-ready={ready}>
      <Depot label="The robot and forklift driving through the Depot" minX={16} maxY={16} width={14} height={9}>
        {data && <Walls walls={data.walls} />}
        {data && <circle cx={data.goal[0]} cy={data.goal[1]} r=".2" className="estimate concept-outline" />}
        {frame && <>
          <Trace points={[frame.pose, ...frame.route]} color="estimate" />
          {frame.forklifts.map(({ pose, size, held }, i) => {
            const [x, y, angle] = blendPose(pose, next?.forklifts[i]?.pose, timeline.fraction);
            return <g key={i} className={held ? 'concept-forklift held' : 'concept-forklift'}
              transform={`translate(${x} ${y}) rotate(${angle * 180 / Math.PI})`}>
              <rect x={-size[0] / 2} y={-size[1] / 2} width={size[0]} height={size[1]} rx=".15" />
            </g>;
          })}
          <Robot pose={blendPose(frame.pose, next?.pose, timeline.fraction)} color="truth" />
        </>}
      </Depot>
      <p className="concept-key"><span className="truth">Robot</span><span className="estimate">Route and goal</span> Yellow forklift means stopped.</p>
    </div>
    <div className="concept-controls">
      <label>Safety rule<select value={options.rule} onChange={e => set({ ...options, rule: e.target.value as typeof options.rule })}>
        <option value="both">Forklift stops and robot can replan</option>
        <option value="stop">Only the forklift stops</option>
        <option value="none">Keep to the original route</option>
      </select></label>
      <button className="wb-primary" type="button" disabled={!ready || !data} onClick={timeline.start}>{timeline.active ? 'Pause the run' : 'Watch the run'}</button>
      <p data-testid="concept-caption">{ready && latest && `The full run had ${latest.contacts} ticks with contact, ${latest.holds} ticks with a forklift stopped and ${latest.replans} ${latest.replans === 1 ? 'new route' : 'new routes'}.`}
        {timeline.active && frame && (frame.waiting ? ' The robot is waiting.' : frame.forklifts.some(f => f.held) ? ' A forklift is holding for the robot.' : ' The robot is clear to move.')}</p>
      <details><summary>Advanced</summary>
        <label>Starting route<select value={options.scene} onChange={e => set({ ...options, scene: e.target.value as typeof options.scene })}>
          <option value="lane">Along the lane</option><option value="crossing">Across the lane</option>
        </select></label>
        <Slider label="Delay the start" value={options.delay} min={0} max={100} step={5}
          display={`${options.delay / 10} s`} set={delay => set({ ...options, delay })} />
        <Slider label="Go to a moment in the run" value={Math.min(timeline.index, (data?.frames.length ?? 1) - 1)}
          min={0} max={Math.max(1, (data?.frames.length ?? 1) - 1)} step={1}
          display={`${frame?.time.toFixed(1) ?? '0'} simulated s`}
          set={index => { timeline.pause(); timeline.setIndex(index); }} />
      </details>
    </div>
  </>;
}

export function DynamicPlayground() {
  return <Playground kind="dynamic">{(options, set, data, ready) => <DynamicDemo options={options} set={set} data={data} ready={ready} />}</Playground>;
}

const FLEET_COLORS = ['#6ce2aa', '#fcb971', '#bba6ec', '#7dd8f4'];
function FleetDemo({ options, set, data, ready }: {
  options: Inputs<'multirobot'>; set: Set<Inputs<'multirobot'>>; data?: Frames['multirobot']; ready: boolean;
}) {
  const timeline = usePlayback(ready ? data?.frames.length ?? 0 : 0);
  return <>
    <div className="concept-visual" data-model-ready={ready}>
      <Depot label="Robots leaving and passing each other in the Depot aisles" minX={14} maxY={22} width={17} height={10}>
        {data && <Walls walls={data.walls} />}
        {data?.goals.map(([x, y], i) => <circle key={i} cx={x} cy={y} r=".22" style={{ stroke: FLEET_COLORS[i] }} className="concept-outline" />)}
        {data?.frames[timeline.index]?.map((pose, i) =>
          <g key={i} style={{ '--concept-truth': FLEET_COLORS[i] } as CSSProperties}>
            <Robot pose={blendPose(pose, data.frames[timeline.index + 1]?.[i], timeline.fraction)} color="truth" />
          </g>)}
      </Depot>
      <p className="concept-key">Each ring marks a robot’s goal. The same colour marks that robot.</p>
    </div>
    <div className="concept-controls">
      <label>How should the robots plan?<select value={options.algorithm} onChange={e => set({ ...options, algorithm: e.target.value as typeof options.algorithm })}>
        <option value="independent">Plan alone</option><option value="prioritised">Plan in order</option><option value="cbs">Plan around conflicts (CBS)</option>
      </select></label>
      <button className="wb-primary" type="button" disabled={!ready || !data} onClick={timeline.start}>{timeline.active ? 'Pause the robots' : 'Watch the robots'}</button>
      <p data-testid="concept-caption">{ready && data && (data.status === 'deadlock'
        ? `${data.deadlocked} robots got stuck waiting for one another. Try planning around conflicts.`
        : data.status === 'succeeded' ? 'Every robot reached its goal.' : `The robots did not all reach their goals. Model result: ${data.status}.`)}</p>
      <details><summary>Advanced</summary>
        <Slider label="Number of robots" value={options.count} min={2} max={4} step={1}
          display={String(options.count)} set={count => set({ ...options, count })} />
        <label className="concept-check"><input type="checkbox" checked={options.swap}
          onChange={e => set({ ...options, swap: e.target.checked })} /> Send two robots through the aisle in opposite directions</label>
      </details>
    </div>
  </>;
}

export function MultirobotPlayground() {
  return <Playground kind="multirobot">{(options, set, data, ready) => <FleetDemo options={options} set={set} data={data} ready={ready} />}</Playground>;
}
