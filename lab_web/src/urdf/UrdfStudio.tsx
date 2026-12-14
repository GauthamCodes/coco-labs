// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V6.3 URDF Studio (?view=urdf): see a robot description as a 3D robot, its tree of links and joints,
 * and the XML itself, side by side; move its joints; edit the XML (or use a guided edit) and watch the
 * robot change; load your own .urdf or .zip; share a change as a link; download the result.
 *
 * Everything happens in this tab. Nothing is uploaded: a share link carries the URDF in its #fragment,
 * which browsers never send to a server. Spawning a robot in a real Gazebo needs a hosted session (V6.5).
 */
import { ModelLine } from '../shell/ModelLine';
import { useCallback, useEffect, useMemo, useRef, useState, type JSX } from 'react';
import COCO_URDF from '../../tools/assets/coco_robo2.urdf?raw';
import { ModeNav } from '../ui/ModeNav';
import { checkUrdf, movable, treeOf, type Checked, type Joint, type Link, type Robot } from './model';
import { addSensorMount, cocoForBrowser, COCO_WHEEL_RADIUS, decodeShare, encodeShare, extendArm, formatXml, lineDiff, setWheelRadius } from './edit';
import { readUpload, UploadError, LIMITS } from './upload';
import { sanitizeForGazebo } from './sanitize';
import type { UrdfView, Layers, MeshSource } from './view3d';
import type { XmlEditor } from './xmlEditor';
import { saveBytes } from '../workbench/exports';
import './studio.css';

const BASE = import.meta.env.BASE_URL;
const COCO_SOURCE = cocoForBrowser(COCO_URDF);
const COCO_TEXT = formatXml(COCO_SOURCE);
const SHARE_URL_MAX = 60_000;

type Source = { kind: 'coco' } | { kind: 'upload'; name: string; files: Map<string, Uint8Array>; urdfPath: string; skipped: string[] } | { kind: 'link' };
type Sel = { kind: 'link'; name: string } | { kind: 'joint'; name: string } | null;
type Tab = 'xml' | 'changes' | 'gazebo';

const EXPLAIN = {
  link: 'A link is one rigid part of the robot. Its visual is what you see, its collision is the simpler shape the physics engine touches, and its inertial is its mass and how hard it is to turn.',
  joint: 'A joint connects a parent link to a child link. fixed never moves; revolute turns between limits; continuous turns forever (wheels); prismatic slides.',
  tree: 'A URDF is a tree: one root link, and every other link hangs from exactly one parent through a joint.',
  plugins: 'Gazebo plugins are code the simulator loads. An uploaded robot keeps only plugins on a short allowlist; everything else is removed before it could ever reach a hosted Gazebo.',
};

function fmtV(v: number[]) { return v.map((x) => +x.toFixed(4)).join('  '); }

function initialText(): { text: string; source: Source; note: string | null } {
  const m = /[#&]urdf=([A-Za-z0-9_.-]+)/.exec(window.location.hash);
  if (m) {
    try { return { text: decodeShare(m[1]), source: { kind: 'link' }, note: 'Opened from a share link. COCO\'s meshes are used where the file names match; other meshes are not part of a link.' }; }
    catch (e) { return { text: COCO_TEXT, source: { kind: 'coco' }, note: `The share link could not be read (${(e as Error).message}); showing COCO.` }; }
  }
  return { text: COCO_TEXT, source: { kind: 'coco' }, note: null };
}

export function UrdfStudio() {
  const init = useMemo(initialText, []);
  const [text, setText] = useState(init.text);
  const [baseline, setBaseline] = useState(init.source.kind === 'link' ? COCO_TEXT : init.text);
  const [source, setSource] = useState<Source>(init.source);
  const [checked, setChecked] = useState<Checked>(() => checkUrdf(init.text));
  const [shown, setShown] = useState<Robot | null>(null);         // the model the 3D view last built
  const [sel, setSel] = useState<Sel>(null);
  const [layers, setLayers] = useState<Layers>({ visual: true, collision: false, inertia: false, axes: false });
  const [tab, setTab] = useState<Tab>('xml');
  const [note, setNote] = useState<string | null>(init.note);
  const [missing, setMissing] = useState<string[]>([]);
  const [joints, setJoints] = useState<Record<string, number>>({});
  const [wheel, setWheel] = useState(COCO_WHEEL_RADIUS);
  const [ready, setReady] = useState(false);
  const [phonePane, setPhonePane] = useState<'robot' | 'tree' | 'xml'>('robot');
  const viewHost = useRef<HTMLDivElement>(null), editorHost = useRef<HTMLDivElement>(null);
  const view = useRef<UrdfView | null>(null), editor = useRef<XmlEditor | null>(null);
  const cocoSrc = useRef<MeshSource | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const debounce = useRef(0);

  // the 3D view and the editor load on first open (three.js, urdf-loader and CodeMirror are their own chunks)
  useEffect(() => {
    let alive = true;
    void (async () => {
      const [v3, ed] = await Promise.all([import('./view3d'), import('./xmlEditor')]);
      if (!alive || !viewHost.current || !editorHost.current) return;
      const glb = await v3.loadCocoGlb();
      if (!alive) return;
      cocoSrc.current = { kind: 'coco', glb, origins: v3.cocoOrigins(checkUrdf(COCO_SOURCE).robot!) };
      view.current = new v3.UrdfView(viewHost.current);
      view.current.onPick = (link) => setSel(link ? { kind: 'link', name: link } : null);
      editor.current = ed.createXmlEditor(editorHost.current, init.text, (s) => {
        window.clearTimeout(debounce.current);
        debounce.current = window.setTimeout(() => setText(s), 250);
      });
      setReady(true);
    })();
    return () => { alive = false; view.current?.dispose(); editor.current?.destroy(); view.current = null; editor.current = null; };
  }, [init.text]);

  const meshSource = useCallback((): MeshSource => {
    if (source.kind === 'upload') return { kind: 'upload', files: source.files, urdfPath: source.urdfPath };
    return cocoSrc.current ?? { kind: 'none' };
  }, [source]);

  // check on every change; rebuild the 3D only when there is no error
  useEffect(() => {
    const c = checkUrdf(text);
    setChecked(c);
    editor.current?.mark(c.findings);
    if (!ready || !view.current || !c.robot || c.findings.some((f) => f.level === 'error')) return;
    const first = !shown;
    try { view.current.build(text, c.robot, meshSource()); }
    catch (e) { setNote(`The 3D view could not draw this robot: ${String((e as Error).message ?? e).slice(0, 200)}`); return; }
    setMissing([...new Set(view.current.missing)]);
    setShown(c.robot);
    const jv: Record<string, number> = {};
    for (const j of movable(c.robot)) jv[j.name] = view.current.jointValue(j.name);
    setJoints(jv);
    if (first) view.current.frame();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, ready, meshSource]);

  useEffect(() => { view.current?.setLayers(layers); }, [layers, ready]);
  useEffect(() => {
    if (!sel) { view.current?.select(null); return; }
    const r = checked.robot;
    if (sel.kind === 'link') view.current?.select(sel.name);
    else view.current?.select(r?.joints.find((j) => j.name === sel.name)?.child ?? null);
    const line = sel.kind === 'link' ? r?.links.find((l) => l.name === sel.name)?.line : r?.joints.find((j) => j.name === sel.name)?.line;
    if (line) editor.current?.goto(line);
  }, [sel, checked.robot]);

  const replaceText = (t: string, why: string | null) => {
    editor.current?.setText(t);
    setText(t);
    if (why) setNote(why);
  };

  // test hook (read-only facts and the two actions a check needs)
  useEffect(() => {
    (window as unknown as { __cocoUrdf: unknown }).__cocoUrdf = {
      get ready() { return ready; },
      get text() { return text; },
      get findings() { return checked.findings; },
      get links() { return checked.robot?.links.map((l) => l.name) ?? []; },
      get joints() { return checked.robot?.joints.map((j) => j.name) ?? []; },
      get shownLinks() { return shown?.links.length ?? 0; },
      get missing() { return missing; },
      setText: (t: string) => replaceText(t, null),
      setJoint: (n: string, v: number) => { view.current?.setJoint(n, v); setJoints((s) => ({ ...s, [n]: v })); },
      png: () => view.current?.png(),
      materials: () => view.current?.materialSummary(),
    };
  });

  const errors = checked.findings.filter((f) => f.level === 'error');
  const warnings = checked.findings.filter((f) => f.level === 'warning');
  const r = checked.robot && !errors.length ? checked.robot : shown;
  const diff = useMemo(() => (tab === 'changes' ? lineDiff(baseline, text) : []), [tab, baseline, text]);
  const changed = text !== baseline;
  const isCoco = useMemo(() => !!r?.links.some((l) => l.name === 'm_link2') && r.joints.some((j) => j.name === 'm_link2_Revolute-7'), [r]);

  const guided = (f: () => string, why: string) => {
    try { replaceText(f(), why); setTab('changes'); } catch (e) { setNote((e as Error).message); }
  };

  const onFile = async (file: File) => {
    try {
      if (file.size > LIMITS.zip_bytes) throw new UploadError(`${file.name} is ${(file.size / 1e6).toFixed(1)} MB; the limit is ${LIMITS.zip_bytes / 1e6} MB`);
      const u = readUpload(file.name, new Uint8Array(await file.arrayBuffer()));
      setSource({ kind: 'upload', name: u.name, files: u.files, urdfPath: u.urdfPath, skipped: u.skipped });
      setBaseline(u.urdf);
      setSel(null);
      replaceText(u.urdf, `Loaded ${u.urdfPath} with ${u.files.size} mesh file${u.files.size === 1 ? '' : 's'}${u.skipped.length ? `; ${u.skipped.length} other file${u.skipped.length === 1 ? '' : 's'} ignored` : ''}. It stays in this tab.`);
      setShown(null);
    } catch (e) { setNote(e instanceof UploadError ? e.message : `Could not read ${file.name}: ${String(e)}`); }
  };

  const share = async () => {
    const url = `${window.location.origin}${BASE}?view=urdf#urdf=${encodeShare(text)}`;
    if (url.length > SHARE_URL_MAX) { setNote(`This robot is too large for a link (${Math.round(url.length / 1000)} k characters). Download the URDF instead.`); return; }
    try { await navigator.clipboard.writeText(url); setNote(`Link copied (${Math.round(url.length / 100) / 10} k characters). The robot travels inside the link; nothing is uploaded.${source.kind === 'upload' && source.files.size ? ' Your mesh files are not in the link.' : ''}`); }
    catch { window.history.replaceState(null, '', url); setNote('The link is now in the address bar (the clipboard was not available).'); }
  };

  const download = () => saveBytes(`${r?.name ?? 'robot'}.urdf`, new TextEncoder().encode(text), 'application/xml');
  const gazebo = useMemo(() => {
    if (tab !== 'gazebo' || !checked.robot || errors.length) return null;
    const uploaded = new Set(checked.robot.files.filter((f) => f.kind === 'mesh' && !missing.includes(f.path)).map((f) => f.path));
    try { return sanitizeForGazebo(text, uploaded); } catch (e) { return { error: (e as Error).message }; }
  }, [tab, text, checked.robot, errors.length, missing]);

  const reset = () => { setSource({ kind: 'coco' }); setBaseline(COCO_TEXT); setSel(null); setWheel(COCO_WHEEL_RADIUS); replaceText(COCO_TEXT, 'Back to COCO as it ships.'); if (window.location.hash) window.history.replaceState(null, '', `${BASE}?view=urdf`); };

  const selLink = sel?.kind === 'link' ? r?.links.find((l) => l.name === sel.name) : undefined;
  const selJoint = sel?.kind === 'joint' ? r?.joints.find((j) => j.name === sel.name) : sel?.kind === 'link' ? r?.joints.find((j) => j.child === sel.name) : undefined;

  return <div className="urdf-studio" data-testid="urdf-studio" data-pane={phonePane}>
    <ModeNav current="urdf" />
    <div className="urdf-bar" role="toolbar" aria-label="URDF Studio">
      <h1>URDF Studio <span className="urdf-tag" data-testid="urdf-model-tag" title="A kinematic preview in your browser: joint angles are set, not simulated; no physics, not Gazebo">MODEL · kinematic</span></h1>
      <ModelLine where="urdf" />
      <span className="urdf-name" data-testid="urdf-name">{source.kind === 'upload' ? source.name : source.kind === 'link' ? 'from a link' : 'COCO'}{changed ? ' · edited' : ''}</span>
      <button onClick={() => fileInput.current?.click()} data-testid="urdf-upload">Load your robot (.urdf or .zip)</button>
      <input ref={fileInput} type="file" accept=".urdf,.xml,.zip" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void onFile(f); e.target.value = ''; }} data-testid="urdf-file" />
      <button onClick={reset} data-testid="urdf-reset">COCO</button>
      <button onClick={() => void share()} disabled={!!errors.length} data-testid="urdf-share">Share link</button>
      <button onClick={download} data-testid="urdf-download">Download URDF</button>
    </div>
    {note && <p className="urdf-note" role="status" data-testid="urdf-note">{note} <button className="link" onClick={() => setNote(null)} aria-label="Dismiss">×</button></p>}
    <nav className="urdf-phone-tabs" aria-label="Panes">
      {(['robot', 'tree', 'xml'] as const).map((p) => <button key={p} aria-pressed={phonePane === p} onClick={() => setPhonePane(p)}>{p === 'robot' ? 'Robot' : p === 'tree' ? 'Parts' : 'XML'}</button>)}
    </nav>
    <div className="urdf-grid">
      <aside className="urdf-tree" aria-label="Links and joints" data-testid="urdf-tree">
        <h2>Parts <small title={EXPLAIN.tree}>{r ? `${r.links.length} links · ${r.joints.length} joints` : ''}</small></h2>
        {r?.root ? <Tree robot={r} sel={sel} onSel={setSel} /> : <p className="muted">No tree until the errors are fixed.</p>}
        <Inspector link={selLink} joint={selJoint} jointValue={selJoint ? joints[selJoint.name] : undefined}
          onJoint={(n, v) => { view.current?.setJoint(n, v); setJoints((s) => ({ ...s, [n]: v })); }} onLine={(l) => { setTab('xml'); setPhonePane('xml'); editor.current?.goto(l); }} />
      </aside>
      <section className="urdf-view" aria-label="3D view">
        <div className="urdf-canvas" ref={viewHost} data-testid="urdf-canvas">{!ready && <p className="urdf-loading">Loading the 3D view…</p>}</div>
        {errors.length > 0 && <p className="urdf-stale" role="alert" data-testid="urdf-stale">{errors.length} error{errors.length === 1 ? '' : 's'}: the 3D shows the last version without errors. {errors[0].message} (line {errors[0].line})</p>}
        <div className="urdf-layers" role="group" aria-label="Show">
          {(['visual', 'collision', 'inertia', 'axes'] as const).map((k) => <label key={k}><input type="checkbox" checked={layers[k]} onChange={(e) => setLayers((s) => ({ ...s, [k]: e.target.checked }))} data-testid={`urdf-layer-${k}`} />{k === 'visual' ? 'Visual' : k === 'collision' ? 'Collision' : k === 'inertia' ? 'Inertia' : 'Frames and axes'}</label>)}
          <button className="link" onClick={() => view.current?.frame()}>Fit</button>
        </div>
        {r && <Sliders robot={r} values={joints} onJoint={(n, v) => { view.current?.setJoint(n, v); setJoints((s) => ({ ...s, [n]: v })); }} />}
        {isCoco && source.kind !== 'upload' && <div className="urdf-guided" data-testid="urdf-guided">
          <h2>Try a guided edit</h2>
          <label>Wheel radius <input type="range" min={0.04} max={0.09} step={0.0025} value={wheel} onChange={(e) => setWheel(Number(e.target.value))} data-testid="urdf-wheel" /> <output>{(wheel * 100).toFixed(2)} cm</output></label>
          <button onClick={() => guided(() => setWheelRadius(text, wheel), `Wheel radius set to ${(wheel * 100).toFixed(2)} cm: the four collision cylinders, the wheel meshes, each wheel's inertia, and the base height (so the wheels still touch the ground) changed. See Changes.`)} data-testid="urdf-apply-wheel">Apply</button>
          <button onClick={() => guided(() => addSensorMount(text), 'Added a sensor mount: one link (with mass, inertia, visual and collision) on a fixed joint to base_link. See Changes.')} data-testid="urdf-add-mount">Add a sensor mount</button>
          <button onClick={() => guided(() => extendArm(text, 0.05), 'Made the arm 5 cm longer: the elbow joint moved out along the link and an orange cylinder fills the gap. The CAD mesh is not stretched. See Changes.')} data-testid="urdf-extend-arm">Longer arm (+5 cm)</button>
        </div>}
      </section>
      <section className="urdf-code" aria-label="XML">
        <div className="urdf-tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'xml'} onClick={() => setTab('xml')} data-testid="urdf-tab-xml">XML</button>
          <button role="tab" aria-selected={tab === 'changes'} onClick={() => setTab('changes')} data-testid="urdf-tab-changes">Changes{changed ? ' •' : ''}</button>
          <button role="tab" aria-selected={tab === 'gazebo'} onClick={() => setTab('gazebo')} data-testid="urdf-tab-gazebo">For Gazebo</button>
        </div>
        <div className="urdf-editor" ref={editorHost} hidden={tab !== 'xml'} data-testid="urdf-editor" />
        {tab === 'changes' && <Diff lines={diff} changed={changed} />}
        {tab === 'gazebo' && <GazeboPane robot={checked.robot} result={gazebo} errors={errors.length} missing={missing} />}
        <Findings errs={errors} warnings={warnings} missing={missing} skipped={source.kind === 'upload' ? source.skipped : []} onLine={(l) => { setTab('xml'); editor.current?.goto(l); }} />
      </section>
    </div>
  </div>;
}

function Tree({ robot, sel, onSel }: { robot: Robot; sel: Sel; onSel: (s: Sel) => void }) {
  const kids = useMemo(() => treeOf(robot), [robot]);
  const node = (link: string, depth: number): JSX.Element => <li key={link}>
    <button className={sel?.kind === 'link' && sel.name === link ? 'on' : ''} onClick={() => onSel({ kind: 'link', name: link })} data-testid={`urdf-link-${link}`}>▣ {link}</button>
    {(kids.get(link) ?? []).length > 0 && <ul>{(kids.get(link) ?? []).map((j) => <li key={j.name}>
      <button className={`joint ${sel?.kind === 'joint' && sel.name === j.name ? 'on' : ''}`} onClick={() => onSel({ kind: 'joint', name: j.name })} data-testid={`urdf-joint-${j.name}`}>↳ {j.name} <small>{j.type}</small></button>
      <ul>{node(j.child, depth + 1)}</ul></li>)}</ul>}
  </li>;
  return <ul className="urdf-tree-list">{robot.root && node(robot.root, 0)}</ul>;
}

function Inspector({ link, joint, jointValue, onJoint, onLine }: { link?: Link; joint?: Joint; jointValue?: number; onJoint: (n: string, v: number) => void; onLine: (l: number) => void }) {
  if (!link && !joint) return <div className="urdf-inspect"><p className="muted">Click a part in the tree or in the 3D view.</p><p className="urdf-explain">{EXPLAIN.link}</p></div>;
  return <div className="urdf-inspect" data-testid="urdf-inspect">
    {link && <>
      <h3>Link {link.name} <button className="link" onClick={() => onLine(link.line)}>line {link.line}</button></h3>
      <dl>
        <dt>Mass</dt><dd>{link.inertial ? `${+link.inertial.mass.toPrecision(4)} kg` : 'none (no <inertial>)'}</dd>
        {link.inertial && <><dt>Inertia</dt><dd>ixx {link.inertial.inertia.ixx.toExponential(2)} · iyy {link.inertial.inertia.iyy.toExponential(2)} · izz {link.inertial.inertia.izz.toExponential(2)} kg·m²</dd></>}
        <dt>Visual</dt><dd>{link.visuals.map((v) => v.geometry?.kind === 'mesh' ? v.geometry.filename.split('/').pop() : v.geometry?.kind).join(', ') || 'none'}</dd>
        <dt>Collision</dt><dd>{link.collisions.map((v) => v.geometry?.kind === 'mesh' ? `mesh ${v.geometry.filename.split('/').pop()}` : v.geometry?.kind).join(', ') || 'none'}</dd>
      </dl>
      <p className="urdf-explain">{EXPLAIN.link}</p>
    </>}
    {joint && <>
      <h3>{link ? 'Its joint' : 'Joint'} {joint.name} <button className="link" onClick={() => onLine(joint.line)}>line {joint.line}</button></h3>
      <dl>
        <dt>Type</dt><dd>{joint.type}{joint.mimic ? ` (follows ${joint.mimic})` : ''}</dd>
        <dt>Parent → child</dt><dd>{joint.parent} → {joint.child}</dd>
        <dt>Origin xyz (m)</dt><dd>{fmtV(joint.origin.xyz)}</dd>
        <dt>Origin rpy (rad)</dt><dd>{fmtV(joint.origin.rpy)}</dd>
        {joint.type !== 'fixed' && <><dt>Axis</dt><dd>{fmtV(joint.axis)}</dd></>}
        {joint.limit && <><dt>Limits</dt><dd>{joint.type === 'continuous' ? 'none (turns forever)' : `${joint.limit.lower} … ${joint.limit.upper} ${joint.type === 'prismatic' ? 'm' : 'rad'}`} · effort {joint.limit.effort} · velocity {joint.limit.velocity}</dd></>}
      </dl>
      {jointValue !== undefined && <JointSlider j={joint} v={jointValue} onJoint={onJoint} />}
      <p className="urdf-explain">{EXPLAIN.joint}</p>
    </>}
  </div>;
}

const range = (j: Joint): [number, number] => j.type === 'continuous' || !j.limit ? [-Math.PI, Math.PI] : [j.limit.lower, j.limit.upper];
function JointSlider({ j, v, onJoint }: { j: Joint; v: number; onJoint: (n: string, v: number) => void }) {
  const [lo, hi] = range(j);
  return <label className="urdf-slider"><span>{j.name}</span>
    <input type="range" min={lo} max={hi} step={(hi - lo) / 400} value={v} onChange={(e) => onJoint(j.name, Number(e.target.value))} data-testid={`urdf-slider-${j.name}`} aria-label={`${j.name} (${j.type === 'prismatic' ? 'metres' : 'radians'})`} />
    <output>{j.type === 'prismatic' ? `${(v * 100).toFixed(1)} cm` : `${(v * 180 / Math.PI).toFixed(0)}°`}</output></label>;
}

function Sliders({ robot, values, onJoint }: { robot: Robot; values: Record<string, number>; onJoint: (n: string, v: number) => void }) {
  const js = movable(robot);
  if (!js.length) return <p className="muted urdf-sliders">This robot has no movable joints.</p>;
  return <details className="urdf-sliders" open data-testid="urdf-sliders"><summary>Move the joints ({js.length})</summary>
    {js.map((j) => <JointSlider key={j.name} j={j} v={values[j.name] ?? 0} onJoint={onJoint} />)}
  </details>;
}

function Diff({ lines, changed }: { lines: ReturnType<typeof lineDiff>; changed: boolean }) {
  if (!changed) return <p className="muted urdf-diff" data-testid="urdf-diff">No changes yet. Edit the XML or try a guided edit.</p>;
  const ctx = 2, show = new Set<number>();
  lines.forEach((l, i) => { if (l.op !== ' ') for (let k = i - ctx; k <= i + ctx; k++) show.add(k); });
  const out: JSX.Element[] = [];
  let gap = false;
  lines.forEach((l, i) => {
    if (!show.has(i)) { if (!gap) out.push(<div key={`g${i}`} className="gap">⋯</div>); gap = true; return; }
    gap = false;
    out.push(<div key={i} className={l.op === '+' ? 'add' : l.op === '-' ? 'del' : ''}><span className="n">{l.op === '-' ? l.a : l.b}</span>{l.op} {l.text}</div>);
  });
  const add = lines.filter((l) => l.op === '+').length, del = lines.filter((l) => l.op === '-').length;
  return <div className="urdf-diff" data-testid="urdf-diff"><p className="muted">+{add} −{del} lines, against the robot as loaded.</p><pre>{out}</pre></div>;
}

function GazeboPane({ robot, result, errors, missing }: { robot: Robot | null; result: { text: string; removed: { what: string; line: number; why: string }[]; kept: string[] } | { error: string } | null; errors: number; missing: string[] }) {
  return <div className="urdf-gazebo" data-testid="urdf-gazebo">
    <p>{EXPLAIN.plugins}</p>
    {robot && <>
      <h3>Plugins in this file ({robot.plugins.length})</h3>
      <ul>{robot.plugins.map((p, i) => <li key={i} className={p.allowed ? 'ok' : 'cut'}>{p.allowed ? '✓' : '✗'} <code>{p.filename || '(none)'}</code> <small>{p.why}</small></li>)}</ul>
      {robot.sensors.length > 0 && <p className="muted">{robot.sensors.length} sensor{robot.sensors.length === 1 ? '' : 's'} ({robot.sensors.map((s) => s.type).join(', ')}): removed for a spawn, which checks physics only.</p>}
    </>}
    {errors > 0 ? <p className="muted">Fix the errors first.</p> : result && 'error' in result ? <p role="alert">{result.error}</p> : result && <>
      <p><b>Gazebo-ready copy:</b> {result.removed.length} item{result.removed.length === 1 ? '' : 's'} removed{missing.length ? `, including ${missing.length} mesh${missing.length === 1 ? '' : 'es'} not found` : ''}. <button onClick={() => saveBytes(`${robot?.name ?? 'robot'}.gazebo.urdf`, new TextEncoder().encode(result.text), 'application/xml')} data-testid="urdf-download-gazebo">Download</button></p>
      {result.removed.length > 0 && <details><summary>What was removed and why</summary><ul>{result.removed.map((x, i) => <li key={i}><code>{x.what}</code> (line {x.line}): {x.why}</li>)}</ul></details>}
    </>}
    <p className="urdf-later" data-testid="urdf-drive-note"><b>Driving:</b> this robot is shown, but it can't be driven yet. Driving will be
      offered in a hosted session only for a differential-drive robot whose two wheel joints you mark (V6.5).</p>
    <p className="urdf-later"><b>Spawn it in a real Gazebo:</b> this needs a hosted ROS 2 session, which is waiting for approval (V6.5). Until then you can run the Gazebo-ready copy in your own ROS 2: <code>ros2 run ros_gz_sim create -file robot.gazebo.urdf</code>.</p>
  </div>;
}

function Findings({ errs, warnings, missing, skipped, onLine }: { errs: Checked['findings']; warnings: Checked['findings']; missing: string[]; skipped: string[]; onLine: (l: number) => void }) {
  if (!errs.length && !warnings.length && !missing.length && !skipped.length) return <p className="urdf-ok" data-testid="urdf-findings">✓ Valid URDF: one tree, every moving link has mass and inertia, every limit is sane.</p>;
  return <div className="urdf-findings" data-testid="urdf-findings">
    {errs.map((w, i) => <p key={`e${i}`} className="err"><button className="link" onClick={() => onLine(w.line)}>line {w.line}</button> {w.message}</p>)}
    {warnings.map((w, i) => <p key={i} className="warn"><button className="link" onClick={() => onLine(w.line)}>line {w.line}</button> {w.message}</p>)}
    {missing.length > 0 && <p className="warn" data-testid="urdf-missing">Not found, so not drawn: {missing.slice(0, 6).map((m) => <code key={m}>{m}</code>)}{missing.length > 6 ? ` and ${missing.length - 6} more` : ''}. Put the meshes in a .zip with the URDF.</p>}
    {skipped.length > 0 && <p className="muted">Ignored in the zip: {skipped.slice(0, 5).join(', ')}{skipped.length > 5 ? ` and ${skipped.length - 5} more` : ''} (only .urdf, .stl, .dae, .obj are read).</p>}
  </div>;
}
