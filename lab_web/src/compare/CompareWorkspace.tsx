// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: Compare (?view=compare): the same floor, start and goal for two to four methods, side by side, on one timeline.
 * `&world=`, `&goal=x,y`, and `#xexp=…&xrun=i` for a run of an experiment (its row in the results leads here).
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { CompareSide } from '../arena/protocol';
import { alongTabs, tab } from '../design/tabs';
import { Scale } from '../design/Scale';
import { Swatch, type Shape } from '../design/Swatch';
import { roomNear } from '../game/activities';
import { fidelityText } from '../workbench/Fidelity';
import { experimentLink } from '../workbench/links';
import { canMiss, META, STOPS } from '../workbench/spec';
import { differing, experimentFromCompare, paneLabels, WORLD_NAME, type CompareFamily, type Source } from './experiment_mode';
import { closeUp, floorPixels, PlanPane, wholeFloor, type CostLayer, type Shown, type View } from './pane';
import { KEYS, METHODS, useCompare, type CompareModel } from './useCompare';
import '../workbench/tools.css';
import '../design/replay.css';
import { Lost } from '../design/Lost';
import './compare.css';
import { Runs } from '../design/EvidenceLabel';
import { NEXT, OVER } from '../design/brush';

const BASE = import.meta.env.BASE_URL;
const FAMILY: Record<CompareFamily, string> = { global: 'Finding a path', control: 'Following the path', localise: 'Knowing where it is' };
export const METHOD: Record<string, string> = {
  astar: 'A*', dijkstra: 'Dijkstra', greedy: 'Greedy best-first', weighted_astar: 'Weighted A*', bfs: 'Breadth-first', dstar_lite: 'D* Lite',
  dwa: 'DWA', rpp: 'Regulated Pure Pursuit', mppi: 'MPPI', mcl: 'Particle filter', mcl_augmented: 'Particle filter, random guesses', ekf: 'Kalman filter',
};
const named = (id: string) => METHOD[id] ?? META.labels[id as keyof typeof META.labels] ?? id;
/** How a search, a drive or a filter ended (coco_lab's own words for it on the left). */
const ENDED: Record<string, string> = {
  found: 'It found a path', no_path: 'There is no path', start_blocked: 'COCO stands too close to something', goal_blocked: 'The goal is too close to something', budget_exceeded: 'It gave up: too many squares',
  succeeded: 'It arrived', invalid_path: 'There was no path to follow', no_valid_control: 'It saw no safe move', failed_to_make_progress: 'It got stuck', timeout: 'It ran out of time', stopped: 'It was stopped', window_incomplete: 'It was still driving', running: 'It was still driving',
  localized: 'Right to half a metre', localised: 'Right to half a metre', not_localized: 'Wrong about where it is', not_localised: 'Wrong about where it is',
};
/** `name`: the method; some can miss a way that is there. */
export const ended = (status: string, name = '') => (status === 'no_path' && canMiss(name) ? 'It found none, but it can miss one' : ENDED[status] ?? status.replace(/_/g, ' '));
const LAYERS: readonly (readonly [CostLayer, string])[] = [['combined', 'All together'], ['static', 'The walls'], ['inflation', 'The floor near them'], ['obstacle', 'What its laser sees']];
const NTH = ['First', 'Second', 'Third', 'Fourth'];
const N = (n: number) => n.toLocaleString('en');
const num = (v: unknown, digits: number, unit = '') => (typeof v === 'number' && Number.isFinite(v) ? `${v.toFixed(digits)}${unit}` : '–');
/** What the panes share of chance: Compare's own drives use seed 1, a route replays with its own seed (coco_lab.exp_families). */
export const sharedSeed = (live: boolean) => (live ? 'the random numbers (seed 1)' : 'the random numbers: they share the route’s own seed');
/** The panes' names: a run from the results table tells two set-ups of one method apart by their ids. */
const labelsOf = (m: CompareModel) => paneLabels(m.names, m.table, named);
const metres = (s: CompareSide) => (s.summary.path_length_m != null ? Number(s.summary.path_length_m) : s.summary.path_length != null ? Number(s.summary.path_length) * s.resolution : null);

/** Said when the paths, or the drives, cannot end where one asked: `by` metres lie between the two. */
export const noRoom = (by: number | null, family: CompareFamily = 'global') => (by === null || by <= .25 ? '' : `COCO has no room at that goal. ${family === 'global' ? 'The paths end at the nearest place that has,' : 'The nearest place that has is'} ${by.toFixed(1)} metres away.`);

/** What each plan's marks mean. `lite`: D* Lite is one of them. */
export function Key({ family, alone, costs, lite }: { family: CompareFamily; alone: boolean; costs: boolean; lite: boolean }) {
  const floor: [Shape, string, string][] = [...(costs ? [['square', 'var(--near)', 'Costs more, near a wall'], ['square', 'var(--taken)', 'Too close to a wall']] as [Shape, string, string][] : []), ['square', 'var(--wall)', 'Wall']];
  const marks: [Shape, string, string][] = family === 'global' ? [...(alone ? [['square', 'var(--known)', 'Only this one checked it'], ['square', 'var(--checked)', 'Another did too']] as [Shape, string, string][] : [['square', NEXT, 'Next to check'], ...(lite ? [['square', 'var(--checked)', 'D* Lite checked it. It counts from the goal, so what it cost from COCO is not known']] : [])] as [Shape, string, string][]), ['line', OVER, 'Its path'], ...floor]
    : family === 'control' ? [['line', 'var(--orange)', 'Where it drove'], ['line', 'var(--live-ink)', 'The move it chose'], ...floor]
      : [['square', 'var(--live-ink)', 'Where COCO is'], ['outline', 'var(--known)', 'Where it believes it is'], ['dots', 'var(--known)', 'Its guesses'], ['line', 'var(--live-quiet)', 'Where it really drove']];
  return <ul className="race-key cmp-key">{marks.map(([shape, colour, says]) => <li key={says}><Swatch shape={shape} colour={colour} />{says}</li>)}</ul>;
}

/** What the colours of the squares mean: one scale for every method, so that they can be compared. */
function CostScale({ most }: { most: number }) {
  const n = (v: number) => (most < 20 ? v.toFixed(1) : `${Math.round(v)}`);
  return <Scale title="What it cost to get to a square, in steps" says={`The colours of the squares: blue cost little to get to, green about ${n(most / 2)} steps, red ${n(most)}.`} ticks={[0, 0.25, 0.5, 0.75, 1].map((at) => ({ name: n(at * most), at }))} />;
}

/** Where the route begins and ends. */
const ends = ({ data, route, goal }: CompareModel) => (data ? { start: route ? [route.start[0], route.start[1], route.start[2] ?? 0] as const : data.world.start, goal: route ? [route.goal[0], route.goal[1]] as const : goal } : null);
/** The stretch of floor that the drives are about, the same in every pane. */
function around(m: CompareModel): View | null {
  const e = ends(m);
  return e ? closeUp(m.data!.world, [[e.start[0], e.start[1]], e.goal, ...m.history.flatMap((f, i) => (i % 5 ? [] : f.flatMap((x) => [[x.truth[0], x.truth[1]], [x.pose[0], x.pose[1]]] as const)))]) : null;
}

/** One method on its floor: its name, which can be changed, the number that tells how it goes, and the plan. */
function Pane({ m, k, layer, alone, view, onUnder }: { m: CompareModel; k: number; layer: CostLayer; alone: boolean; view: View | null; onUnder: (cell: number | null) => void }) {
  const { data, family, cursor, names } = m, canvas = useRef<HTMLCanvasElement>(null), pane = useRef<PlanPane | null>(null), [size, setSize] = useState(0);
  const store = data?.stores[k], frames = m.history, frame = frames[Math.max(0, cursor - 1)]?.[k], side = m.result?.[KEYS[k]] ?? null, over = cursor === m.end && !m.busy;
  useEffect(() => { const o = new ResizeObserver(() => setSize((n) => n + 1)); if (canvas.current) o.observe(canvas.current); return () => o.disconnect(); }, [!data]);
  const floor = useRef<{ of: string; pixels: Uint8ClampedArray } | null>(null);
  useEffect(() => {
    const c = canvas.current; if (!c || !data) return;
    if (pane.current?.canvas !== c || pane.current.world !== data.world) { pane.current = new PlanPane(c, data.world); floor.current = null; }
    const of = `${layer} ${data.costRevision}`;
    if (floor.current?.of !== of) floor.current = { of, pixels: floorPixels(data.world, data.occupancy, data.costs?.[layer]) };
    const { start, goal } = ends(m)!, shown: Shown = { floor: floor.current.pixels, view: view ?? wholeFloor(data.world), start, goal };
    if (family === 'global') { if (store) shown.search = { store, most: Math.max(...data.stores.map((s) => s.most)), others: alone ? data.stores.filter((_, i) => i !== k) : null }; } else shown.drive = { trail: frames.slice(0, cursor).map((f) => f[k]).filter(Boolean), lost: family === 'localise' };
    pane.current.draw(shown);
  }, [data, cursor, layer, alone, view, m.goal, m.route, family, size]);
  const off = frame ? Math.hypot(frame.pose[0] - frame.truth[0], frame.pose[1] - frame.truth[1]) : null;
  const [count, says, then] = family === 'global' ? [over && side && side.summary.expansions == null ? '–' : N(store?.expansions ?? 0), 'squares checked', over && side ? (side.status === 'found' ? `${num(metres(side), 1)} metres` : ended(side.status, side.planner)) : '']
    : family === 'control' ? [num(frame?.summary.path_length_m ?? (side && metres(side)), 1), 'metres driven', over && side ? ended(side.status) : ''] : [num(off, 2), 'metres wrong', over && side ? ended(side.status) : ''];
  const under = (e: { clientX: number; clientY: number }) => pane.current?.under(e.clientX, e.clientY) ?? null, label = labelsOf(m)[k];
  return <section aria-label={`${NTH[k]}: ${label}`} data-testid={`compare-pane-${k}`} data-method={names[k]}>
    <label><span className="cl-sr">{NTH[k]}</span><select value={names[k]} disabled={m.locked} data-testid={`compare-method-${k}`} onChange={(e) => m.chooseMethod(k, e.target.value)}>
      {(METHODS[family].includes(names[k]) ? METHODS[family] : [names[k], ...METHODS[family]]).map((id) => <option key={id} value={id}>{id === names[k] ? label : named(id)}</option>)}</select></label>
    <p><b>{count}</b> {says}{then && <small>{then}</small>}</p>
    <canvas ref={canvas} style={{ aspectRatio: data ? `${data.world.width} / ${data.world.height}` : '500 / 380' }} role="img" aria-label={`The floor for ${label}`} data-live={m.source.kind === 'live' || undefined}
      onPointerMove={(e) => onUnder(e.pointerType === 'mouse' ? under(e)?.cell ?? null : null)} onPointerLeave={() => onUnder(null)} onClick={(e) => { const at = under(e); if (at) m.chooseGoal([Number(at.xy[0].toFixed(3)), Number(at.xy[1].toFixed(3))]); }} />
  </section>;
}

function Numbers({ m }: { m: CompareModel }) {
  const side = (k: number) => m.result?.[KEYS[k]], rows: [id: string, name: string, of: (s: CompareSide) => string][] = [
    ...(m.family === 'global' ? [['expansions', 'Squares checked', (s: CompareSide) => (s.summary.expansions == null ? '–' : N(Number(s.summary.expansions)))]] as [string, string, (s: CompareSide) => string][] : []),
    ...(m.family === 'localise' ? [['wrong', 'Wrong at the end', (s: CompareSide) => num(s.summary.pose_error_m, 2, ' m')]] as [string, string, (s: CompareSide) => string][] : []),
    ['length', m.family === 'global' ? 'Length of its path' : 'Driven', (s) => num(metres(s), 2, ' m')],
    ...(m.family === 'global' ? [['cost', 'Cost of its path', (s: CompareSide) => (s.summary.path_cost == null ? '–' : num(Number(s.summary.path_cost), 2))]] as [string, string, (s: CompareSide) => string][] : []),
    ['clearance', 'Least room beside COCO’s body', (s) => num(s.summary.minimum_clearance_m, 2, ' m')],
    ['ms', 'Time on this device', (s) => num(s.summary.compute_ms, 1, ' ms')],
    ['status', 'How it ended', (s) => ended(s.status, s.planner)],
  ];
  return <section className="rs-group" aria-labelledby="cmp-numbers"><h2 id="cmp-numbers">The numbers</h2>
    <div className="rs-scroll" role="region" aria-label="The table of numbers" tabIndex={0}><table className="rs-table cmp-table" data-testid="compare-numbers">
      <thead><tr><td />{labelsOf(m).map((n, k) => <th key={k} scope="col">{n}</th>)}</tr></thead>
      <tbody>{rows.map(([id, name, of]) => <tr key={id}><th scope="row">{name}</th>{m.names.map((_, k) => <td key={k} data-testid={`compare-${id}-${k}`} data-status={id === 'status' ? side(k)?.status : undefined}>{side(k) ? of(side(k)!) : '…'}</td>)}</tr>)}</tbody>
    </table></div>{m.family !== 'global' && <p className="rs-note">{STOPS}</p>}</section>;
}

/** Where from and where to. */
function From({ m }: { m: CompareModel }) {
  const { source, goal, suites } = m, set = META.suites.find((s) => source.kind === 'suite' && s.id === source.id);
  const step = (d: number) => { if (source.kind === 'random') m.runSource({ kind: 'random', seed: Math.max(0, source.seed + d) }); else if (source.kind === 'suite') { const n = set?.n ?? 1; m.runSource({ ...source, index: (source.index + d + n) % n }); } };
  const put = (k: number, v: number) => { if (source.kind !== 'hand' || !Number.isFinite(v)) return; const start: [number, number, number] = [...source.start], to: [number, number] = [...source.goal]; if (k < 2) start[k] = v; else to[k - 2] = v; m.setSource({ kind: 'hand', start, goal: to }); };
  return <>
    <label className="cl-field">Start and goal<select value={m.table ? 'table' : source.kind} data-testid="compare-source" onChange={(e) => { const k = e.target.value as Source['kind'];
      m.runSource(k === 'random' ? { kind: 'random', seed: 1 } : k === 'suite' && suites.length ? { kind: 'suite', id: suites[0].id, index: 0 } : k === 'hand' ? { kind: 'hand', start: [goal[0] - 2, goal[1], 0], goal } : { kind: 'live' }); }}>
      {m.table && <option value="table" disabled>The route of the experiment</option>}
      <option value="live">COCO’s place, and a goal you choose</option><option value="random">A random route</option><option value="suite" disabled={!suites.length}>A route from a fixed set</option><option value="hand">Two places you type in</option></select></label>
    {source.kind === 'random' && <label className="cl-field">Its number<input type="number" min={0} step={1} value={source.seed} onChange={(e) => m.runSource({ kind: 'random', seed: Math.max(0, Math.floor(+e.target.value)) })} /></label>}
    {source.kind === 'suite' && <label className="cl-field">The set<select value={source.id} data-testid="compare-suite" onChange={(e) => m.runSource({ kind: 'suite', id: e.target.value, index: 0 })}>{suites.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select></label>}
    {source.kind === 'hand' && (['Start, x', 'Start, y', 'Goal, x', 'Goal, y'] as const).map((name, k) => <label key={name} className="cl-field">{name}, in metres<input type="number" step="any" value={k < 2 ? source.start[k] : source.goal[k - 2]} onChange={(e) => put(k, +e.target.value)} /></label>)}
    {source.kind === 'hand' && <button type="button" className="cl-btn cl-btn--line" onClick={() => m.runSource(source)}>Take these</button>}
    {(source.kind === 'random' || source.kind === 'suite') && <p className="cmp-step"><button type="button" className="tl-plain" onClick={() => step(-1)}>The one before</button><button type="button" className="tl-plain" data-testid="compare-next" onClick={() => step(1)}>The next</button>{source.kind === 'suite' && <span>{source.index + 1} of {set?.n}</span>}</p>}
  </>;
}

/** A setting that is taken over when the slider is let go, or with every step of the keyboard. */
function Slide({ says, value, min, max, step, take }: { says: (v: number) => string; value: number; min: number; max: number; step: number; take: (v: number) => void }) {
  const [now, setNow] = useState(value), taken = useRef(value), put = () => { if (taken.current !== now) { taken.current = now; take(now); } };
  useEffect(() => { setNow(value); taken.current = value; }, [value]);
  return <label className="cl-field">{says(now)}<input type="range" min={min} max={max} step={step} value={now} style={{ '--done': `${(100 * (now - min)) / (max - min)}%` } as CSSProperties} onChange={(e) => setNow(+e.target.value)} onPointerUp={put} onKeyUp={put} onBlur={put} /></label>;
}

/** A run from the results table keeps the settings of its experiment: they are named, not put on sliders that are not its own (v8.0.1). */
function TableSettings({ m }: { m: CompareModel }) {
  const table = m.table!, keys = differing(table.map((a) => a.params)), labels = labelsOf(m);
  const value = (v: unknown) => (Array.isArray(v) ? v.join(' ') : String(v));
  return <div className="in-hint" data-testid="compare-table-settings"><p>These are the experiment’s own settings, set in its form, so there are no sliders here. Change a method or the route, and Compare’s own settings come back.{keys.length ? ' Where they differ:' : ''}</p>
    {keys.length > 0 && <ul>{table.map((a, k) => <li key={k}>{labels[k]}: {keys.map((key) => `${key} ${value(a.params[key])}`).join(', ')}</li>)}</ul>}</div>;
}

function Change({ m, layer, setLayer, alone, setAlone }: { m: CompareModel; layer: CostLayer; setLayer: (l: CostLayer) => void; alone: boolean; setAlone: (on: boolean) => void }) {
  const { params: p, family } = m, most = family === 'global' ? 4 : 3;
  return <section className="rs-group" aria-labelledby="cmp-change"><h2 id="cmp-change">Change it</h2><div className="cmp-change">
    <fieldset disabled={m.locked} data-testid="compare-scenario"><legend className="cl-sr">What is compared, and where</legend><div className="tl-fields">
      <label className="cl-field">How many<select value={m.names.length} data-testid="compare-count" onChange={(e) => m.chooseCount(+e.target.value)}>{m.names.length === 1 && <option value={1}>One</option>}<option value={2}>Two</option><option value={most}>{most === 4 ? 'Four' : 'All three'}</option></select></label>
      <From m={m} />
      {family !== 'global' && m.source.kind === 'live' && <label className="cl-field">How long<select value={m.steps} data-testid="compare-steps" onChange={(e) => m.chooseSteps(+e.target.value)}><option value={60}>6 seconds</option><option value={200}>20 seconds</option></select></label>}
    </div>
    {m.route && <p data-testid="compare-scenario-note" className="in-hint">{m.route.id}: from x {m.route.start[0].toFixed(2)}, y {m.route.start[1].toFixed(2)} to x {m.route.goal[0].toFixed(2)}, y {m.route.goal[1].toFixed(2)}.</p>}</fieldset>
    {m.table && <TableSettings m={m} />}
    {family !== 'localise' && !m.table && <fieldset disabled={m.locked}><legend>What driving near a wall costs</legend><div className="tl-fields">
      <Slide says={(v) => `Costs extra up to ${v.toFixed(2)} m from a wall (inflation radius)`} value={p.inflation_radius} min={p.robot_radius} max={1.5} step={.05} take={(v) => m.chooseParam('inflation_radius', v)} />
      <Slide says={(v) => `How fast that falls off: ${v} (cost scaling factor)`} value={p.cost_scaling_factor} min={0} max={65} step={1} take={(v) => m.chooseParam('cost_scaling_factor', v)} />
      <Slide says={(v) => `COCO counts as a circle ${(2 * v).toFixed(2)} m across (robot radius)`} value={p.robot_radius} min={.1} max={.5} step={.01} take={(v) => m.chooseParam('robot_radius', v)} />
      {m.data?.costs && <label className="cl-field">Costs shown on the floor<select value={layer} data-testid="compare-layer" onChange={(e) => setLayer(e.target.value as CostLayer)}>{LAYERS.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>}
    </div></fieldset>}
    {family === 'global' && m.names.length > 1 && <label className="tl-check"><input type="checkbox" checked={alone} data-testid="compare-alone" onChange={(e) => setAlone(e.target.checked)} />Highlight what only one of them checked</label>}
    {m.source.kind === 'live' && <details className="tl-more"><summary>{family === 'localise' ? 'Type in where it is put down' : 'Type in a goal'}</summary><form className="tl-fields" onSubmit={(e) => { e.preventDefault(); const d = new FormData(e.currentTarget); m.chooseGoal([Number(d.get('x')), Number(d.get('y'))]); }}>
      {(['x', 'y'] as const).map((a, i) => <label key={`${a}${m.goal[i]}`} className="cl-field">{a}, in metres<input required name={a} type="number" step="any" defaultValue={m.goal[i]} /></label>)}
      <p className="rs-buttons"><button type="submit" className="cl-btn cl-btn--line" disabled={m.locked}>Use this goal</button></p></form></details>}
  </div></section>;
}

/** What the panes share, so that a difference comes from the method. */
function Same({ m }: { m: CompareModel }) {
  const { family } = m;
  return <details className="rs-fold cmp-same"><summary>What is the same for all of them</summary><div>
    <p>The floor ({WORLD_NAME[m.worldId] ?? m.worldId}), the start, the goal and {sharedSeed(m.source.kind === 'live' && !m.table)}.{!m.table && ' What the squares cost is worked out once, from the map and what COCO’s laser sees at the start.'}</p>
    {(m.source.kind !== 'live' || m.table) && <p>These are runs of an experiment, so the numbers are the ones in its table.</p>}
    {family === 'control' && <p>All of them follow the same path, which A* found, and each has its own laser. {m.source.kind === 'live' && `The drive ends when everybody has arrived, or after ${m.steps / 10} seconds.`}</p>}
    {family === 'localise' && <p>All of them drive with the same commands. {m.source.kind === 'live' && `After ${(Math.min(50, Math.max(1, Math.floor(m.steps / 3))) / 10).toFixed(1)} seconds COCO is put down at the ring, and nobody tells it. `}Each reads 12 beams of the laser, and the particle filters have 60 guesses.</p>}
    {family === 'global' && m.names.includes('dstar_lite') && <p>D* Lite searches from the goal back to COCO. This is its first plan. What it is made for is <a href={`${BASE}?view=learn&lesson=replan-or-repair`}>repairing a plan when something is in the way</a>.</p>}
  </div></details>;
}

export function CompareWorkspace() {
  const m = useCompare(), [layer, setLayer] = useState<CostLayer>('combined'), [alone, setAlone] = useState(false), [cell, setCell] = useState<number | null>(null), [whole, setWhole] = useState(false);
  const drives = m.family !== 'global', kept = useRef<View | null>(null), now = drives && !whole ? around(m) : null;
  if (!now || !kept.current || (['x', 'y', 'w', 'h'] as const).some((k) => Math.abs(now[k] - kept.current![k]) > .01)) kept.current = now;   // the same view stays the same object, so that nothing is drawn twice
  const view = kept.current;
  const { family, data, end, cursor, busy, locked } = m, time = family === 'global' ? `${N(cursor)} of ${N(end)} steps` : `${(cursor / 10).toFixed(1)} of ${(end / 10).toFixed(1)} s`, fidelity = m.opened?.spec.fidelity;
  const most = data ? Math.max(...data.stores.map((s) => s.most)) : 0;
  // the paths end at the nearest free square when the goal is none (coco_lab.sketch), and nobody said so
  const away = useMemo(() => {
    if (m.nowhere) return 'COCO has no room there, so it was not put down. Choose a place with more room around it.';
    const e = ends(m); if (!e || !m.result || !data || drives && family !== 'control') return '';
    const place = drives ? roomNear(data.world, data.occupancy, e.goal[0], e.goal[1], Number(m.table?.[0].params['window.robot_radius'] ?? m.params.robot_radius)) : null;
    return noRoom(drives ? (place ? Math.hypot(place[0] - e.goal[0], place[1] - e.goal[1]) : null) : data.stores.reduce<number | null>((d, s) => s.pathTo(e.goal, data.world) ?? d, null), family);
  }, [m.result, m.nowhere, family]);
  // a run from the table is already an experiment: that one, with its own settings
  const toExperiment = () => { window.location.href = experimentLink(m.table ? m.opened!.spec : experimentFromCompare(family, m.worldId, [...new Set(m.names)], m.params, m.source), new URL(BASE, location.href).href); };
  return <main className="rs cmp" data-tool="compare" data-bench="" data-testid="compare-workspace" data-ready={!!m.result && !busy} data-family={family}>
    <div className="rs-top"><Runs evidence={family === 'global' ? null : 'MODEL'} /><p className="rs-up"><a href={`${BASE}?view=workbench`}>Research</a></p><h1>Compare</h1><p>Same floor, same start, same goal. Watch where they differ.</p></div>
    {fidelity && <p className="tl-note" data-testid="compare-fidelity" role="note">In these runs the robot was made less perfect: {fidelityText(fidelity)}. Here it is as well.</p>}
    <div className="tl-tabs" role="tablist" aria-label="What to compare" onKeyDown={alongTabs}>{(Object.keys(FAMILY) as CompareFamily[]).map((f) => <button key={f} type="button" {...tab(f === family)} disabled={locked && f !== family} data-testid={`compare-family-${f}`} onClick={() => { if (f !== family) m.chooseFamily(f); }}>{FAMILY[f]}</button>)}</div>
    <section className="tl-band cl-live" aria-label="Side by side">
      {m.error && <Lost error={m.error}>It did not work.</Lost>}
      <div className="cmp-panes" data-n={m.names.length}>{m.names.map((_, k) => <Pane key={k} m={m} k={k} layer={layer} alone={alone && family === 'global'} view={view} onUnder={setCell} />)}</div>
      <div className="race-bar"><button type="button" className="cl-btn cl-btn--line" disabled={locked || !end} data-testid="compare-play" onClick={m.play}>{m.playing ? 'Pause' : cursor === end ? 'Play again' : 'Play'}</button>
        <input aria-label="Time" type="range" min={0} max={end || 1} value={cursor} disabled={locked} style={{ '--done': `${end ? (100 * cursor) / end : 0}%` } as CSSProperties} data-testid="compare-time" onChange={(e) => m.seek(+e.target.value)} />
        <output>{locked ? 'Working …' : busy ? `${(cursor / 10).toFixed(1)} s, driving …` : time}</output></div>
      {family === 'global' && !alone && most > 0 && <CostScale most={most} />}
      {away && <p role="note" className="cmp-now" data-testid="compare-moved">{away}</p>}
      <Key family={family} alone={alone && family === 'global'} costs={!!data?.costs} lite={m.names.includes('dstar_lite')} />
      <p className="cmp-now" data-testid="compare-under">{cell !== null && data?.costs && family !== 'localise' ? `This square costs ${data.costs[layer][cell]}. 254 is a wall.` : m.source.kind !== 'live' ? '' : family === 'localise' ? 'Choose a place on a floor, and COCO is put down there. It hardly ever finds out where it is in this hall: the four bays look alike.' : 'Choose a place on a floor: it becomes the goal for all of them.'}{drives && <> <button type="button" className="tl-plain" data-testid="compare-whole" onClick={() => setWhole(!whole)}>{whole ? 'Show it from closer' : 'Show the whole floor'}</button></>}</p>
    </section>
    <Change m={m} layer={layer} setLayer={setLayer} alone={alone} setAlone={setAlone} />
    <Numbers m={m} />
    <section className="rs-group" aria-labelledby="cmp-more"><h2 id="cmp-more">Now on many routes</h2><div><p className="tl-says">One route says little. An experiment runs the same methods on {m.table ? 'all the routes of the experiment these runs came from' : m.source.kind === 'suite' ? 'the whole set' : m.source.kind === 'hand' ? 'this route' : '20 routes'} and tells you which did better.</p>
      <p className="rs-buttons cmp-go"><button type="button" className="cl-btn" onClick={toExperiment} data-testid="compare-to-experiment">Make it an experiment</button></p></div></section>
    <Same m={m} />
  </main>;
}
