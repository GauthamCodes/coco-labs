// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * What can be changed while looking inside COCO (M2.3+): each control sends a `config` input to the model
 * (coco_lab.arena: `key=value`), so every setting is in the run's input log -- a shared link replays it, and the
 * per-tick hashes see it. The page never changes a filter itself.
 */

import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { LensId } from './registry';

export type Send = (choice: string) => void;
/** Settings the page was opened with (an old address's cfg lines, M2.8): key -> value. The controls start there. */
export type Initial = Record<string, string>;
const str = (i: Initial | undefined, k: string, d: string) => i?.[k] ?? d;
const num = (i: Initial | undefined, k: string, d: number) => (i?.[k] !== undefined && Number.isFinite(Number(i[k])) ? Number(i[k]) : d);

function Choice({ name, value, of, testId, onChange }: { name: string; value: string; of: readonly (readonly [value: string, name: string])[]; testId: string; onChange(v: string): void }) {
  return <label className="cl-field">{name}<select value={value} data-testid={testId} onChange={(e) => onChange(e.target.value)}>{of.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>;
}
/** A slider that is sent when it is let go (or with every step of the keyboard). */
function Slide({ name, value, min, max, step, says, testId, onChange, onSend }: { name: string; value: number; min: number; max: number; step: number; says: string; testId: string; onChange(v: number): void; onSend(): void }) {
  const sent = useRef(value), send = () => { if (sent.current !== value) { sent.current = value; onSend(); } };
  return <label className="cl-field">{name}: {says}<input type="range" min={min} max={max} step={step} value={value} style={{ '--done': `${(100 * (value - min)) / (max - min)}%` } as CSSProperties} data-testid={testId} onChange={(e) => onChange(Number(e.target.value))} onPointerUp={send} onKeyUp={send} onBlur={send} /></label>;
}
/**
 * What some choices send (v8.0.1). A false belief needs localisation off: a running filter's estimate is the belief, so
 * coco_lab.move_arena's offset would do nothing (and the Localise lens switches a filter on). "The bay of its colour" is
 * sent too, so it can be chosen again after a bay was (coco_lab.mission_arena: mission.truth=layout).
 */
export const SENDS = {
  mislocalise: () => ['localise.filter=off', 'move.belief_offset=0.0,-4.0,0.0'],
  scenario: (v: string) => (v === 'mislocalised' ? ['localise.filter=off', `move.scenario=${v}`] : [`move.scenario=${v}`]),
  truth: (v: string) => [`mission.truth=${v}`],
};
const all = (send: Send, choices: string[]) => { for (const c of choices) send(c); };

const Box = ({ testId, children, hint }: { testId: string; children: ReactNode; hint: string }) => <div data-testid={testId}><div className="tl-fields">{children}</div><p className="in-hint">{hint}</p></div>;

function LocaliseControls({ send, initial }: { send: Send; initial?: Initial }) {
  const [filter, setFilter] = useState(str(initial, 'localise.filter', 'both')), [particles, setParticles] = useState(num(initial, 'localise.mcl.particles', 300)), [injection, setInjection] = useState(str(initial, 'localise.mcl.injection', 'none'));
  const [motion, setMotion] = useState(0.02), [sensor, setSensor] = useState(num(initial, 'arena.range_sigma', 0.02)), [slip, setSlip] = useState(str(initial, 'arena.slip', 'off') === 'on');
  return <Box testId="localise-controls" hint="Drag COCO somewhere else on the map. Nobody tells it.">
    <Choice name="How it finds out" value={filter} testId="loc-filter" of={[['both', 'Both ways, side by side'], ['mcl', 'Many guesses (particle filter)'], ['ekf', 'One guess, corrected (Kalman filter)'], ['off', 'Not at all']]} onChange={(v) => { setFilter(v); send(`localise.filter=${v}`); }} />
    <label className="cl-field">Number of guesses<input type="number" min={10} max={2000} step={10} value={particles} data-testid="loc-particles" onChange={(e) => setParticles(Number(e.target.value))} onBlur={() => send(`localise.mcl.particles=${Math.max(10, Math.min(2000, Math.round(particles)))}`)} /></label>
    <Choice name="When it seems lost" value={injection} testId="loc-injection" of={[['none', 'Nothing, as COCO is set up'], ['augmented', 'Add random guesses then'], ['fixed', 'Always add 5 % random guesses']]} onChange={(v) => { setInjection(v); send(`localise.mcl.injection=${v}`); }} />
    <Slide name="Error of the wheels" value={motion} min={0} max={0.2} step={0.01} says={motion.toFixed(2)} testId="loc-motion" onChange={setMotion} onSend={() => { const a = [motion, motion, motion, motion].join(','); send(`arena.odom_alphas=${a}`); send(`localise.mcl.alphas=${a}`); send(`localise.ekf.alphas=${a}`); }} />
    <Slide name="Error of the laser" value={sensor} min={0} max={0.1} step={0.005} says={`${(100 * sensor).toFixed(1)} cm`} testId="loc-sensor" onChange={setSensor} onSend={() => send(`arena.range_sigma=${sensor}`)} />
    <label className="tl-check"><input type="checkbox" checked={slip} data-testid="loc-slip" onChange={(e) => { setSlip(e.target.checked); send(`arena.slip=${e.target.checked ? 'on' : 'off'}`); }} />The wheels slip in turns, as we measured in Gazebo</label>
  </Box>;
}

function MapControls({ send, initial }: { send: Send; initial?: Initial }) {
  const [algorithm, setAlgorithm] = useState(str(initial, 'map.algorithm', 'occupancy')), [poses, setPoses] = useState(str(initial, 'map.poses', 'truth')), [particles, setParticles] = useState(num(initial, 'map.fastslam.particles', 20)), [loops, setLoops] = useState(str(initial, 'map.pose_graph.loop_closure', 'on') !== 'off');
  return <Box testId="map-controls" hint="Send COCO somewhere: the map grows as it drives. A change here starts the map again.">
    <Choice name="How it draws" value={algorithm} testId="map-algorithm" of={[['occupancy', 'Square by square, its place given'], ['ekf_slam', 'By corners (EKF-SLAM)'], ['fastslam', 'With many guesses (FastSLAM)'], ['pose_graph', 'By places it remembers (pose graph)'], ['off', 'Not at all']]} onChange={(v) => { setAlgorithm(v); send(`map.algorithm=${v}`); }} />
    {algorithm === 'occupancy' && <Choice name="Where it takes its place from" value={poses} testId="map-poses" of={[['truth', 'The truth'], ['odometry', 'Its wheels alone'], ['belief', 'What it believes']]} onChange={(v) => { setPoses(v); send(`map.poses=${v}`); }} />}
    {algorithm === 'fastslam' && <label className="cl-field">Number of guesses<input type="number" min={1} max={200} value={particles} data-testid="map-particles" onChange={(e) => setParticles(Number(e.target.value))} onBlur={() => send(`map.fastslam.particles=${Math.max(1, Math.min(200, Math.round(particles)))}`)} /></label>}
    {algorithm === 'pose_graph' && <label className="tl-check"><input type="checkbox" checked={loops} data-testid="map-loops" onChange={(e) => { setLoops(e.target.checked); send(`map.pose_graph.loop_closure=${e.target.checked ? 'on' : 'off'}`); }} />It may recognise a place it has seen</label>}
  </Box>;
}

function MoveControls({ send, initial }: { send: Send; initial?: Initial }) {
  const [controller, setController] = useState(str(initial, 'move.controller', 'dwa')), [scenario, setScenario] = useState(str(initial, 'move.scenario', 'none'));
  return <Box testId="move-controls" hint="These are our own controllers, written after Nav2’s. People have a body here; in the Gazebo recordings they had none. Where it thinks it is elsewhere, its localisation is switched off, so nothing puts it right.">
    <Choice name="How it steers" value={controller} testId="move-controller" of={[['dwa', 'It tries many moves (DWA)'], ['rpp', 'It aims at a point (Regulated Pure Pursuit)'], ['mppi', 'It tries many whole drives (MPPI)'], ['builtin', 'From corner to corner']]} onChange={(v) => { setController(v); send(`move.controller=${v}`); }} />
    <Choice name="Where" value={scenario} testId="move-scenario" of={[['none', 'Where you send it'], ['static_room', 'Round the end of a wall, into a room'], ['crossing', 'A person crosses'], ['oncoming', 'A person walks towards it'], ['mislocalised', 'It thinks it is 3.4 metres from where it is']]} onChange={(v) => { setScenario(v); all(send, SENDS.scenario(v)); }} />
  </Box>;
}

function DecideControls({ send, initial }: { send: Send; initial?: Initial }) {
  const [colour, setColour] = useState(str(initial, 'mission.start', 'red')), [truth, setTruth] = useState(str(initial, 'mission.truth', 'layout')), [detect, setDetect] = useState(num(initial, 'mission.detect', 0.9));
  return <><Box testId="decide-controls" hint="COCO is told the colour, never where the rod stands. It assumes that its camera sees the rod 9 times in 10. Making it believe it is elsewhere switches its localisation off. Switched on again, that begins where COCO really is.">
    <Choice name="Fetch the rod that is" value={colour} testId="decide-colour" of={['red', 'green', 'blue', 'yellow'].map((c) => [c, c] as const)} onChange={setColour} />
    <Choice name="It really stands in" value={truth} testId="decide-truth" of={[['layout', 'the bay of its colour'], ...['1', '2', '3', '4'].map((b) => [`bay_${b}`, `bay ${b}`] as const)]} onChange={(v) => { setTruth(v); all(send, SENDS.truth(v)); }} />
    <Slide name="The camera really sees it" value={detect} min={0.3} max={1} step={0.05} says={`${Math.round(100 * detect)} times in 100`} testId="decide-detect" onChange={setDetect} onSend={() => send(`mission.detect=${detect}`)} />
  </Box><p className="rs-buttons">
    <button type="button" className="cl-btn" data-testid="decide-start" onClick={() => send(`mission.start=${colour}`)}>Fetch it</button>
    <button type="button" className="cl-btn cl-btn--line" data-testid="decide-mcl" onClick={() => { send('arena.range_sigma=0.02'); send('localise.filter=mcl'); }}>Let it keep track with the laser</button>
    <button type="button" className="cl-btn cl-btn--line" data-testid="decide-mislocalise" onClick={() => all(send, SENDS.mislocalise())}>Make it believe it is 4 metres south</button>
    <button type="button" className="tl-plain" data-testid="decide-abort" onClick={() => send('mission.abort=1')}>Give up</button></p></>;
}

/** What can be changed in a lens. Finding a path has its own, the choice of the search (InspectPage). */
export function LensControls({ lens, ...p }: { lens: LensId; send: Send; initial?: Initial }) {
  switch (lens) {
    case 'localise': return <LocaliseControls {...p} />;
    case 'map': return <MapControls {...p} />;
    case 'move': return <MoveControls {...p} />;
    case 'decide': return <DecideControls {...p} />;
    default: return null;
  }
}
