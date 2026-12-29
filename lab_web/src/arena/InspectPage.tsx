// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: looking inside COCO, and every recording. One page for all of them: what it is, what runs (dark), what the marks
 * mean and which of them to show, and below it what can be changed or what was measured.
 *
 *   ?view=arena[&lens=plan|localise|map|move|decide]   COCO's model, live: choose a place and it goes there
 *   ?view=research&casefile=<id>                       a drive recorded from ROS 2 in Gazebo
 *   ?view=arena&replay=<id>                            a search, square by square
 *   ?view=arena&run=…                                  a run that somebody shared, driven again from its inputs
 */
import { useEffect } from 'react';
import { Swatch, type Shape } from '../design/Swatch';
import { alongTabs, tab } from '../design/tabs';
import { GAPS_HREF, useGaps } from '../learn/gaps';
import { PLANNER_LABEL, type PlayPlanner } from '../game/planners';
import { SEARCHES, inWords, runsOf, testOf, type CaseGroup, type Run } from '../research/recordings';
import { checked, runHref, Sentences, useGroups } from '../research/parts';
import { evidenceHref } from '../learn/evidence';
import { costWords, searchedWords } from './inspect_words';
import { lately } from './lens/captions';
import { LensControls } from './lens/controls';
import { holds } from './lens/localise';
import { MissionPanel } from './lens/mission';
import { EventLog, LensCharts, LensInspector } from './lens/panels';
import { NoWebGL } from '../pages/Errors';
import { LENS_BY_ID, LENSES, layerMeaning, type LayerDef, type LensId } from './lens/registry';
import { PerfOverlay } from './PerfOverlay';
import { Player } from './Player';
import { PLAN, scaled, type Colour } from './render/palette';
import { FAR, NEAR, SCALE_CSS } from '../design/turbo';
import type { LayerVisibility } from './render/Renderer';
import type { CameraMode } from './render/scene3d';
import { useArenaScene, type ArenaSceneModel } from './sceneCore';
import '../workbench/tools.css';
import '../design/replay.css';
import { Lost } from '../design/Lost';
import './inspect.css';
import { Runs } from '../design/EvidenceLabel';

const BASE = import.meta.env.BASE_URL;
const CAMERAS: readonly [CameraMode, string][] = [['topdown', 'Above'], ['follow', 'Behind COCO'], ['orbit', 'Free'], ['robot_eye', 'COCO’s eyes']];

/** The marks that do not belong to one lens. */
const WORLD: readonly { id: keyof LayerVisibility; label: string; meaning: string; colour: Colour; scale?: readonly [string, string]; sign: Shape }[] = [
  { id: 'robot', label: 'COCO', meaning: 'Where it really is.', colour: 'robot', sign: 'square' },
  { id: 'believed', label: 'Where it believes it is', meaning: 'Shown when that is not where it really is.', colour: 'believed', sign: 'outline' },
  { id: 'lidar', label: 'Its laser', meaning: 'As far as it reaches, and what it hits.', colour: 'lidar', scale: [`${FAR} m and more`, `${NEAR} m`], sign: 'fan' },
  { id: 'footprint', label: 'The space it needs', meaning: 'Its planner keeps this circle clear of walls.', colour: 'footprint', sign: 'ring' },
  { id: 'occupancy', label: 'Walls', meaning: 'The ones on COCO’s map.', colour: 'occupied', sign: 'square' },
];
const SIGN: Partial<Record<string, Shape>> = { path: 'line', given_path: 'thin', chosen: 'line', candidates: 'thin', rejected: 'thin', heatmap: 'steps', slam_pose: 'line', graph: 'line', estimate: 'line', odometry: 'line', covariance: 'ring', landmarks: 'ring', local_window: 'outline', bays: 'outline', particles: 'dots', slam_particles: 'dots', detection: 'pair', lookahead: 'disc', actors: 'disc' };
/** A recording's laser is drawn from the stack's belief, where it has one: that is how one sees that COCO is lost. */
const FROM_BELIEF = 'What it hits, seen from where COCO believes it is. If that does not fit the walls, COCO is lost.';
/** What a recording must hold before a mark can be drawn at all. */
const NEEDS: Partial<Record<string, string>> = { particles: 'localise.particles.set', estimate: 'estimate.pose', covariance: 'estimate.pose', odometry: 'estimate.pose', built_map: 'map.grid.snapshot', slam_pose: 'map.grid.snapshot', landmarks: 'map.slam.landmarks', slam_particles: 'map.slam.particles', graph: 'map.slam.nodes',
  chosen: 'control.local.candidates', candidates: 'control.local.candidates', rejected: 'control.local.candidates', local_window: 'control.local.command', lookahead: 'control.local.command', belief: 'decide.search.belief', detection: 'decide.search.observation', bays: 'decide.search.header' };

/** What the marks mean. Each can be switched off. The first are what one needs to follow the picture; the rest waits below them. */
function Key({ m, lens }: { m: ArenaSceneModel; lens: LensId }) {
  const p = PLAN, recording = m.mode === 'recording', channels = m.session?.families.channels().join(' ') ?? '', headers = [...(m.session?.headers.keys() ?? [])].join(' ');
  const has = (l: LayerDef) => !recording || (l.id === 'given_path' ? !!m.session?.givenPaths.length : l.id === 'actors' ? m.session!.history.some((t) => t.actors?.length) : l.id === 'estimate' || l.id === 'covariance' ? !!m.session && holds({ session: m.session }, 'estimate') : l.id === 'odometry' ? !!m.session && holds({ session: m.session }, 'odometry') : !NEEDS[l.id] || `${channels} ${headers}`.includes(NEEDS[l.id]!));
  const inPlan = lens === 'plan', own = LENS_BY_ID[lens].layers.filter(has), trace = recording && m.evidence === 'MODEL';
  const row = (id: string, label: string, meaning: string, colour: Colour, scale: readonly [string, string | null] | undefined, sign: Shape, on: boolean, flip: () => void) => <li key={id}><label title={meaning}><input type="checkbox" checked={on} onChange={flip} data-testid={`layer-${id}`} />
    {scaled(colour) ? <i className="in-heat" style={{ background: SCALE_CSS }} /> : <Swatch shape={sign} colour={p[colour] as string} />}
    <span>{label}<small>{meaning}</small>{scale && <small className="in-ends">{scale[0]}<i style={{ background: SCALE_CSS }} role="img" aria-label="from blue to red" />{scale[1] ?? (m.session?.shownSearch?.most.toFixed(1) || '…')}</small>}</span></label></li>;
  // without a recorded belief (Lab 3's tours) the laser is drawn from where COCO really was (replay_case.ts, scanPose)
  const believed = !!m.converted?.casePoses?.belief.t.length;
  const world = (w: (typeof WORLD)[number]) => row(w.id, w.label, w.id === 'lidar' && recording && !trace && believed ? FROM_BELIEF : w.meaning, w.colour, w.scale, w.sign, m.layers[w.id], () => m.toggle(w.id));
  const stack = recording && m.evidence === 'STACK', meaning = (l: LayerDef) => layerMeaning(l, stack);
  const layer = (l: LayerDef) => (inPlan ? row(l.id, l.label, meaning(l), l.colour, l.scale, SIGN[l.id] ?? 'square', m.layers[l.id as keyof LayerVisibility], () => m.toggle(l.id as keyof LayerVisibility))
      : row(l.id, l.label, meaning(l), l.colour, l.scale, SIGN[l.id] ?? 'square', m.lensOn[l.id] ?? false, () => m.setLensOn((o) => ({ ...o, [l.id]: !o[l.id] }))));
  const more = [...own.filter((l) => l.from !== 'watch').map(layer), ...(trace ? [] : WORLD.filter((w) => w.id === 'footprint').map(world))];
  return <div className="in-key"><h2>What you see</h2>
    <ul>{trace ? null : WORLD.slice(0, 3).map(world)}{own.filter((l) => l.from === 'watch').map(layer)}{WORLD.filter((w) => w.id === 'occupancy').map(world)}</ul>
    {more.length > 0 && <details key={lens} open={m.level !== 'watch'}><summary data-testid="more-layers">More to see</summary><ul>{more}</ul></details>}
  </div>;
}

const N = (n: number) => n.toLocaleString('en');
/** What is said when COCO goes somewhere else than one asked, because its body has no room there (v8.0.1: nothing was). */
export const movedBy = (by: number | null) => (by === null ? ' COCO has no room there, nor anywhere within two metres of it.' : by <= .15 ? '' : ` COCO has no room where you wanted it, so it goes to the nearest place that has, ${by.toFixed(1)} metres away.`);
/** What the search found, in a sentence: in squares where the grid has no size (a bare trace, v8.0.1). */
const searched = (m: ArenaSceneModel) => searchedWords(m.plan, m.world?.cells ? null : m.res);

/** The one line under the picture: what just happened, or how the shared run is going. */
function Now({ m, lens }: { m: ArenaSceneModel; lens: LensId }) {
  const tick = m.tick?.tick ?? 0, said = m.session ? lately(lens, m.session.families, tick) : null;
  if (m.picked) {
    const c = m.picked;
    return <p data-testid="inspector"><b>The square in row {c.row}, column {c.col}</b> {c.expansion === null || c.expansion === undefined ? `is ${c.state === 'none' ? 'one the search never checked' : c.state === 'frontier' ? 'one it would check next' : c.state}` : <>was checked as number <span data-testid="inspector-order">{N(c.expansion)}</span></>}.{c.g != null && <> The way there costs <span data-testid="inspector-g">{c.g.toFixed(2)}</span>{costWords(c, m.session?.shownSearch?.planner || m.plan?.planner || '')}</>}{c.parent && ` It was reached from row ${c.parent[0]}, column ${c.parent[1]}.`}</p>;
  }
  if (m.nowhere) return <p>COCO has no room there, so it was not put down. Choose a place with more room around it.</p>;
  return <p>{said ?? (lens === 'plan' ? searched(m) : null) ?? (m.asked === null ? '' : null) ?? (m.mode === 'attract' ? 'This is a recording of the model. Choose a place on the map, and COCO goes there.' : m.showLive && m.mode === 'live' ? 'Choose a place on the map, and COCO goes there.' : '')}{m.mode === 'live' && movedBy(m.asked)}</p>;
}

/** COCO's stop: always there while the model runs, and with the space bar. */
function Stop({ m }: { m: ArenaSceneModel }) {
  return m.latched
    ? <button type="button" className="cl-stop" data-latched="" data-testid="hud-release" onClick={() => { m.latchedRef.current = false; m.setLatched(false); }}>Let it drive again{!m.coarse && <kbd>R</kbd>}</button>
    : <button type="button" className="cl-stop" data-testid="hud-stop" onClick={() => { m.takeOver(); m.queue.current.push({ kind: 'stop' }); m.latchedRef.current = true; m.setLatched(true); }}>STOP{!m.coarse && <kbd>Space</kbd>}</button>;
}

function Stage({ m, lens }: { m: ArenaSceneModel; lens: LensId }) {
  const running = m.mode === 'live' || m.mode === 'attract';
  return <section className="tl-band cl-live" aria-label="What COCO does">
    <div className="in-stage">
      <div className="in-picture" data-camera={m.camera === 'topdown' ? 'plan' : 'stage'}>
        <canvas ref={m.canvas} className="arena-canvas" data-testid="arena-canvas" role="img" aria-label={running ? 'The hall from above. Press on a place, and COCO goes there.' : 'The hall, and COCO in it.'} />
        {m.no3d && <div className="in-no3d" data-testid="arena-no-3d" role="note"><p><b>The picture needs 3D, and your browser did not give it any.</b> What is written on this page is still right.</p><NoWebGL /></div>}
        {!m.world && !m.error && !m.no3d && <p className="in-wait" data-testid="arena-status">{m.recId || m.caseId ? 'The recording is loading.' : 'COCO’s model is starting.'}</p>}
        {m.hover && <span className="in-hover" data-testid="hover-label" style={{ left: m.hover.x, top: m.hover.y }}>{m.hover.text}</span>}
        {running && !m.coarse && <Stop m={m} />}
      </div>
      <Key m={m} lens={lens} />
      <div className="in-under">
        <Player session={m.session} live={running} search={lens === 'plan'} />
        {!(m.mode === 'recording' && m.evidence === 'MODEL') && <div className="in-camera" role="radiogroup" aria-label="Where you look from">{CAMERAS.map(([id, name]) => <button key={id} type="button" role="radio" aria-checked={m.camera === id} data-testid={`camera-${id}`} onClick={() => m.chooseCamera(id)}>{name}</button>)}</div>}
        <div className="in-now" data-testid="lens-caption"><Now m={m} lens={lens} /></div>
        {lens === 'decide' && m.session && <MissionPanel session={m.session} tick={m.tick?.tick ?? 0} />}
      </div>
    </div>
  </section>;
}

/** Everything a program would want to know. */
function Numbers({ m, lens }: { m: ArenaSceneModel; lens: LensId }) {
  const L = LENS_BY_ID[lens], tick = m.tick?.tick ?? 0;
  return <details className="rs-fold" open={m.level === 'inspect'}><summary>Every number at this moment</summary><div className="in-every" data-testid="lens-inspect">
    <p className="tl-code" data-testid="arena-tick">{m.world ? `step ${tick}, t = ${(m.tick?.t_world ?? 0).toFixed(1)} s, ${m.tick?.mode ?? 'idle'}` : ''}{m.plan ? `\n${m.plan.planner}: ${m.plan.status}, ${m.plan.summary.expansions} expansions${m.plan.summary.path_cost != null ? `, path cost ${Number(m.plan.summary.path_cost).toFixed(2)}` : ''}` : ''}{m.note ? <span data-testid="stack-note">{`\n${m.note}`}</span> : ''}</p>
    {m.session && <><LensInspector lens={L} store={m.session.families} tick={tick} /><LensCharts lens={L} store={m.session.families} tick={tick} /><EventLog lens={L} store={m.session.families} tick={tick} /></>}
  </div></details>;
}
function Differs({ lens }: { lens: LensId }) {
  const gaps = useGaps(BASE), of = LENS_BY_ID[lens].gaps.filter((g) => gaps[g]);
  return of.length ? <details className="rs-fold"><summary>How the browser model differs from ROS 2 here</summary><div className="in-every" data-testid="gap-chips">{of.map((g) => <p key={g} data-testid={`gap-${g}`}>{gaps[g].text}</p>)}<p><a href={`${GAPS_HREF}#${gaps[of[0]].anchor}`} target="_blank" rel="noreferrer">How we measured that</a>. <a href={`${BASE}?view=workbench&tab=gap`}>The same routes in both</a>.</p></div></details> : null;
}

/** The model, live: another search, a place typed in, or the settings of the lens. */
function Change({ m }: { m: ArenaSceneModel }) {
  const w = m.world;
  return <section className="rs-group" aria-labelledby="in-change"><h2 id="in-change">Change it</h2><div>
    {m.lens === 'plan' ? <div className="tl-fields">
      <label className="cl-field">How it searches<select value={m.planner} data-testid="planner" disabled={!w} onChange={(e) => m.choosePlanner(e.target.value)}>{(w?.planners ?? [m.planner]).map((p) => <option key={p} value={p}>{PLANNER_LABEL[p as PlayPlanner] ?? p}</option>)}</select></label>
      <label className="tl-check"><input type="checkbox" checked={m.inspect} data-testid="inspect-toggle" onChange={() => m.setInspect((v) => !v)} />Press on a square to ask about it</label>
    </div> : m.mode === 'live' ? <LensControls key={m.lens} lens={m.lens} send={m.sendConfig} initial={m.told} /> : <p className="rs-buttons"><button type="button" className="cl-btn" onClick={() => m.takeOver()} disabled={!m.liveReady}>{m.liveReady ? 'Start the model' : 'The model is starting'}</button></p>}
    <details className="tl-more"><summary>Type in a place</summary><form className="tl-fields" onSubmit={(e) => { e.preventDefault(); const d = new FormData(e.currentTarget); m.goal(Number(d.get('x')), Number(d.get('y'))); }}>
      {(['x', 'y'] as const).map((a, i) => <label key={a} className="cl-field">{a}, in metres<input required name={a} type="number" step="any" min={w?.origin[i]} max={w ? w.origin[i] + (i ? w.height : w.width) * w.resolution : undefined} /></label>)}
      <p className="rs-buttons"><button type="submit" className="cl-btn cl-btn--line" disabled={!w || m.latched}>Send COCO there</button></p></form></details>
  </div></section>;
}
function Share({ m }: { m: ArenaSceneModel }) {
  return <section className="rs-group" aria-labelledby="in-share"><h2 id="in-share">Share it</h2><div>
    <p>A link to this run holds everything you did. Whoever opens it sees COCO drive it again, step by step.</p>
    <p className="rs-buttons"><button type="button" className="cl-btn cl-btn--line" data-testid="share-make" disabled={m.mode !== 'live'} onClick={m.makeShare}>Make a link</button></p>
    {m.share && <label className="cl-field in-link">The link<input readOnly value={m.share} data-testid="share-url" onFocus={(e) => e.target.select()} /></label>}
  </div></section>;
}

const cm = (metres: unknown) => (typeof metres === 'number' ? (metres < 1 ? `${(100 * metres).toFixed(0)} cm` : `${metres.toFixed(1)} m`) : null);
/** What Phase 1C measured of the three first drives (a bundle's own results). */
function Measured({ m }: { m: ArenaSceneModel }) {
  const s = m.stats, rows: [string, string | null][] = s ? [['It took', typeof s.duration_sim_s === 'number' ? `${s.duration_sim_s.toFixed(1)} seconds` : null], ['How far off its path', s.tracking_error_m ? `${cm(s.tracking_error_m.mean)} on average, ${cm(s.tracking_error_m.p95)} or less for 95 % of the time` : null],
    ['Where it stopped', cm(s.endpoint_error_m) && `${cm(s.endpoint_error_m)} from the goal`], ['How far off its belief was', cm(s.belief_gap_m?.mean) && `${cm(s.belief_gap_m?.mean)} on average`]] : [];
  const shown = rows.filter((r): r is [string, string] => !!r[1]);
  return shown.length || m.converted?.card ? <section className="rs-group" aria-labelledby="in-measured"><h2 id="in-measured">Measured</h2><div data-testid="stack-results">{shown.length ? <dl className="tl-facts">{shown.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl> : <p>{m.converted!.card}</p>}</div></section> : null;
}

/** What one recorded drive showed, what its whole test showed, and where the file is from. */
function About({ run, group, near }: { run: Run; group: CaseGroup; near: { next: Run | null } }) {
  const f = run.file, test = testOf(group.id)!;
  return <>
    {f.facts.length > 0 && <section className="rs-group" aria-labelledby="in-facts"><h2 id="in-facts">This drive</h2><div>
      <Sentences of={[{ label: f.facts[0].label, text: f.facts.map((x) => x.text).join(' '), from: f.facts[0].resolved }]} testId="facts" />
    </div></section>}
    {group.explain && <section className="rs-group" aria-labelledby="in-test"><h2 id="in-test">{test.title}</h2><div>
      <p>{test.says}</p><Sentences of={checked(group.explain)} testId="explain" />
      <p className="rs-buttons"><a className="cl-link" href={`${BASE}?view=research&case=${group.id}`}>All drives of this test</a>{near.next && <a className="cl-link" href={runHref(near.next.id)}>The next one</a>}</p>
    </div></section>}
    {!!group.unresolved?.length && <section className="rs-group" aria-labelledby="in-open"><h2 id="in-open">What we do not know</h2><div><Sentences of={checked(group.unresolved)} testId="unresolved" /></div></section>}
    <section className="rs-group" aria-labelledby="in-from"><h2 id="in-from">The recording</h2><div>
      <dl className="tl-facts" data-testid="citation">
        <div><dt>Recorded as</dt><dd>{(f.bags ?? []).join(', ')}</dd></div>
        {f.checksum && <div><dt>{f.checksum.checked ? 'Checked against' : 'Not checked'}</dt><dd>{f.checksum.checked ? <><a href={evidenceHref(f.checksum.cited_in!)} target="_blank" rel="noreferrer">{f.checksum.cited_in!.replace(/^docs\//, '')}</a>, sha256 {f.checksum.sha256?.slice(0, 12)}</> : 'no committed record names this recording’s checksum'}</dd></div>}
        <div><dt>Size</dt><dd>{f.bytes >= 1e6 ? `${(f.bytes / 1e6).toFixed(1)} MB` : `${Math.round(f.bytes / 1e3)} kB`}</dd></div>
      </dl>
      {!f.void && <p className="rs-buttons"><a className="cl-link" href={BASE + f.compare} data-testid="same-in-model">The same in the browser model</a></p>}
    </div></section>
  </>;
}

/** Lenses that have something to show here: all of them on the model, on a recording those it holds data for. */
export const lensesOf = (m: Pick<ArenaSceneModel, 'mode' | 'session' | 'lensesAvailable'>) => LENSES.filter((l) => m.mode !== 'recording' || (l.id === 'plan' ? !!m.session?.searches.size : m.lensesAvailable.has(l.id)));

/** The sentence about a shared run. `data-status` is for the checks. */
function sharedStatus(status: string): [string, string] {
  if (/^reproduced exactly/.test(status)) return ['same', 'COCO drove it again exactly: every step is the same as in the link.'];
  if (/^DIFFERS/.test(status)) return ['differs', 'COCO drove something else than the link says. It may have been changed.'];
  return ['running', /replaying/.test(status) ? 'COCO drives it again from what was pressed.' : 'COCO’s model is starting.'];
}

export default function InspectPage() {
  const m = useArenaScene(), drive = m.caseId ?? (m.recId && /^lab5_/.test(m.recId) ? m.recId : null), [groups, noList] = useGroups(!!drive);
  const group = groups?.find((g) => testOf(g.id) && g.casefiles.some((c) => c.id === drive)) ?? null, file = group?.casefiles.find((c) => c.id === drive), run = group && file ? inWords(testOf(group.id)!.id, file) : null;
  const all = run ? runsOf(groups!).filter((r) => r.test === run.test) : [], next = run ? all[all.findIndex((r) => r.id === run.id) + 1] ?? null : null;
  const search = SEARCHES.find((s) => s.id === m.recId), lenses = lensesOf(m), lens = m.lens, live = m.mode === 'live' || m.mode === 'attract';
  const title = run?.name ?? search?.name ?? (drive ? 'A recorded drive' : m.recId ? 'A recorded search' : m.runParam ? 'A run somebody shared' : 'Look inside COCO');
  useEffect(() => { document.title = `${title} · COCO Lab`; }, [title]);
  const shared = m.runParam ? sharedStatus(m.replay.status) : null;
  const Tabs = lenses.length > 1 || live ? <div className="tl-tabs" role="tablist" aria-label="What to look at" data-testid="lens-bar" onKeyDown={alongTabs}>{lenses.map((l) => <button key={l.id} type="button" {...tab(l.id === lens)} data-testid={`lens-${l.id}`} onClick={() => m.setLens(l.id)}>{l.title}</button>)}</div> : null;
  return <main className="rs in" data-tool="inside" data-bench="" data-testid="arena" data-mode={m.mode}>
    <div className="rs-top">
      <Runs evidence={m.mode === 'recording' && m.evidence === 'MODEL' ? null : m.evidence} />
      <p className="rs-up"><a href={`${BASE}${drive || search || m.recId ? '?view=research' : '?view=workbench'}`}>{drive || search || m.recId ? 'Recordings' : 'Research'}</a></p>
      <h1>{title}</h1>
      <p data-testid="arena-mode" data-mode={m.mode} data-status={shared?.[0]}>{shared?.[1] ?? run?.says ?? search?.says ?? (drive || m.recId ? 'Recorded from ROS 2 in Gazebo.' : 'COCO drives here, and you watch what it computes. Choose what to look at, then send it somewhere.')}{m.converted && m.evidence === 'STACK' && !m.converted.pose3d && !m.caseId && <span data-testid="planar-chip"> Its height and tilt were not recorded, so COCO stays flat in 3D.</span>}</p>
    </div>
    {m.error ? <Lost error={m.error} /> : noList && <Lost error={noList}>The words about this recording did not load.</Lost>}
    {m.qualityNote && <p className="tl-note" role="status">{m.qualityNote}</p>}
    {Tabs}
    <Stage m={m} lens={lens} />
    {live && <Change m={m} />}
    {run && group ? <About run={run} group={group} near={{ next }} /> : <Measured m={m} />}
    <div className="in-folds"><Numbers m={m} lens={lens} />{live && <Differs lens={lens} />}</div>
    {live && <Share m={m} />}
    {live && m.coarse && <div className="cl-stop-bar"><p>{m.latched ? 'COCO is stopped.' : 'COCO’s model is running.'}</p><Stop m={m} /></div>}
    {m.showPerf && <PerfOverlay />}
  </main>;
}
