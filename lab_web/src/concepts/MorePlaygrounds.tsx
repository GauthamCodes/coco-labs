// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { useRef, useState, type Dispatch, type PointerEvent, type SetStateAction } from 'react';
import { Playground, Robot, Room, Slider, Trace, Walls } from './Playground';
import { GRID, type Frames, type Inputs, type Point, type Rect } from './model';

type Set<T> = Dispatch<SetStateAction<T>>;
const CELL = 0.5;
const ROOM_HEIGHT = GRID.height * CELL;
const asWalls = (points: Point[]): Rect[] => points.map(([x, y]) => [x * CELL, y * CELL, CELL, CELL]);

type Layer = keyof Frames['maps']['layers'];
function MapDemo({ options, set, data, ready }: {
  options: Inputs<'maps'>; set: Set<Inputs<'maps'>>; data?: Frames['maps']; ready: boolean;
}) {
  const [step, setStep] = useState(0);
  const [layer, setLayer] = useState<'scan' | Layer>('scan');
  const pointer = useRef<number | null>(null);
  const grid = layer === 'scan' ? data?.scans[step] : data?.layers[layer];
  const showMap = layer === 'scan';
  const moveObstacle = (event: PointerEvent<HTMLDivElement>) => {
    const svg = event.currentTarget.querySelector('svg');
    const box = svg?.getScreenCTM();
    if (!box) return;
    const pt = new DOMPoint(event.clientX, event.clientY).matrixTransform(box.inverse());
    const x = Math.floor(pt.x / CELL), y = Math.floor((ROOM_HEIGHT - pt.y) / CELL);
    if (x >= 0 && x < GRID.width && y >= 0 && y < GRID.height) {
      set(current => current.obstacle[0] === x && current.obstacle[1] === y
        ? current : { ...current, obstacle: [x, y] });
    }
  };
  return <>
    <div className="concept-visual" data-model-ready={ready}>
      <div className={showMap ? undefined : 'concept-draggable'} onPointerDown={event => {
        if (showMap || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        pointer.current = event.pointerId;
        moveObstacle(event);
      }} onPointerMove={event => { if (pointer.current === event.pointerId) moveObstacle(event); }}
        onLostPointerCapture={() => { pointer.current = null; }}>
        <Room label={showMap ? 'Occupancy map built from scans' : 'Costmap with a buffer around obstacles'}>
          {grid?.map((value, i) => {
            const col = i % GRID.width;
            const row = showMap ? GRID.height - 1 - Math.floor(i / GRID.width) : Math.floor(i / GRID.width);
            const fill = showMap ? value === 255 ? '#192b3f' : value >= 65 ? '#90a3ba' : '#455f71'
              : value === 254 ? '#edb582' : value >= 253 ? '#eb9e6a' : value > 0 ? '#c7824b' : '#192b3f';
            return <rect key={i} x={col * CELL} y={row * CELL} width={CELL} height={CELL}
              className="concept-cell-fill" style={{ fill, opacity: showMap || !value ? 1 : 0.36 + 0.64 * value / 254 }} />;
          })}
          {showMap && step > 0 && data && <Robot pose={data.viewpoints[step - 1]} color="truth" />}
          {!showMap && <circle cx={(options.obstacle[0] + 0.5) * CELL} cy={(options.obstacle[1] + 0.5) * CELL}
            r=".14" className="concept-obstacle-marker" />}
        </Room>
      </div>
      <p className="concept-key">{showMap ? 'Dark squares are unknown. The brighter squares are likely walls.'
        : 'Drag the marked obstacle. Orange cells add a cost for getting close.'}</p>
    </div>
    <div className="concept-controls">
      {showMap ? <button className="wb-primary" type="button" disabled={!ready || !data} onClick={() => setStep(n => (n + 1) % (data?.scans.length ?? 1))}>
        {step === (data?.scans.length ?? 0) - 1 ? 'Clear the scans' : 'Add a scan'}
      </button> : <Slider label="Buffer around obstacles" value={options.inflation} min={.25} max={2} step={.25}
        display={`${options.inflation} m`} set={inflation => set({ ...options, inflation })} />}
      <p data-testid="concept-caption">{grid && (showMap
        ? `After ${step} scans, the robot has seen ${grid.filter(v => v !== 255).length} of ${grid.length} squares.`
        : `${grid.filter(v => v > 0).length} squares add a cost in this view. Each square is half a metre wide.`)}</p>
      <details><summary>Advanced</summary>
        <label>Map view<select value={layer} onChange={event => setLayer(event.target.value as typeof layer)}>
          <option value="scan">From scans</option><option value="combined">Full costmap</option><option value="static">Walls</option>
          <option value="obstacle">Obstacle layer</option><option value="inflation">Buffer layer</option>
        </select></label>
        {!showMap && <>
          <Slider label="Obstacle column" value={options.obstacle[0] + 1} min={1} max={GRID.width} step={1}
            display={String(options.obstacle[0] + 1)} set={x => set({ ...options, obstacle: [x - 1, options.obstacle[1]] })} />
          <Slider label="Obstacle row from the bottom" value={options.obstacle[1] + 1} min={1} max={GRID.height} step={1}
            display={String(options.obstacle[1] + 1)} set={y => set({ ...options, obstacle: [options.obstacle[0], y - 1] })} />
        </>}
      </details>
    </div>
  </>;
}

export function MapsPlayground() {
  return <Playground kind="maps">{(options, set, data, ready) => <MapDemo options={options} set={set} data={data} ready={ready} />}</Playground>;
}

function ControlDemo({ o, set, data, ready }: {
  o: Inputs<'control'>; set: Set<Inputs<'control'>>; data?: Frames['control']; ready: boolean;
}) {
  const response = data?.mode === 'pid' ? data : undefined;
  const bounds = response ? Math.max(1.2, ...response.samples.map(p => p[1])) : 1.2;
  const min = response ? Math.min(0, ...response.samples.map(p => p[1])) : 0;
  return <>
    <div className="concept-visual" data-model-ready={ready}>
      {response ? <svg className="concept-room" role="img" aria-label="Simulated position in metres over six seconds" viewBox={`-.2 ${-bounds - .1} 6.4 ${bounds - min + .2}`} preserveAspectRatio="none">
        <g transform="scale(1 -1)"><path className="concept-axis" d="M0 0 H6 M0 0 V2" /><path className="concept-trace estimate" d="M0 1 H6" />
          <Trace points={response.samples} color="truth" /></g>
      </svg> : <Room label="Planned route and the controller’s sampled moves" viewBox="0.9 0.75 2.8 1.75">
        {data && data.mode !== 'pid' && <>
          <Walls walls={asWalls(data.walls)} /><Trace points={data.path} color="estimate" />
          {data.mode === 'dwa' && <g className="concept-candidates">
            {data.rejected.map((p, i) => <Trace key={i} points={p} color="rejected" />)}
            {data.all.map((p, i) => <Trace key={i} points={p} color="candidate" />)}
          </g>}
          {data.target && <circle className="estimate" cx={data.target[0]} cy={data.target[1]} r=".095" />}
          <Trace points={data.chosen} color="truth" />
          <Robot pose={data.pose} color="truth" />
        </>}
      </Room>}
      <p className="concept-key"><span className="estimate">{response ? 'Target position' : 'Planned path'}</span>
        <span className="truth">{response ? 'Simulated position' : 'Chosen move'}</span></p>
    </div>
    <div className="concept-controls">
      <label>Steering method<select value={o.mode} onChange={event => set({ ...o, mode: event.target.value as typeof o.mode })}>
        <option value="rpp">Pure Pursuit</option><option value="dwa">Dynamic Window (DWA)</option><option value="pid">Position control (PID)</option>
      </select></label>
      <p data-testid="concept-caption">{data && ready && (data.mode === 'pid'
        ? `This test mass overshot the one-metre target by ${data.overshoot.toFixed(2)} m.`
        : data.mode === 'dwa'
          ? `The robot tried ${data.total} moves. ${data.total - data.valid} were unsafe in this model.`
          : data.target ? `The robot aims ${Math.hypot(data.target[0] - data.pose[0], data.target[1] - data.pose[1]).toFixed(2)} m ahead. ${data.valid ? 'It follows the green arc.' : 'It stops because the arc is blocked.'}`
            : 'The robot has no point to aim at.')}</p>
      <details key={o.mode} open={o.mode === 'rpp' || o.mode === 'pid'}><summary>Advanced</summary>
        {o.mode === 'rpp' && <Slider label="Look ahead" value={o.lookahead} min={.25} max={1.5} step={.05}
          display={`${o.lookahead} m`} set={lookahead => set({ ...o, lookahead })} />}
        {o.mode === 'pid' ? <>
          {([['kp', 'Proportional gain', .2, 8], ['ki', 'Integral gain', 0, 2], ['kd', 'Derivative gain', 0, 5]] as const)
            .map(([key, label, min, max]) => <Slider key={key} label={label} value={o[key]} min={min} max={max} step={.1}
              display={String(o[key])} set={value => set({ ...o, [key]: value })} />)}
          <p>The controller moves a one-kilogram test mass with drag. The chart shows a measured step response of this teaching model.</p>
        </> : <label className="concept-check"><input type="checkbox" checked={o.obstacle}
          onChange={event => set({ ...o, obstacle: event.target.checked })} /> Put a crate on the route</label>}
      </details>
    </div>
  </>;
}

export function ControlPlayground() {
  return <Playground kind="control">{(o, set, data, ready) => <ControlDemo o={o} set={set} data={data} ready={ready} />}</Playground>;
}
