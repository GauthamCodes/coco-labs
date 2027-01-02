// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V6.3 URDF Studio (?view=urdf): see a robot description as a 3D robot, its parts, and the file itself, side by side;
 * move its joints; change the file (or use a ready-made change) and watch the robot change; load your own .urdf or
 * .zip; share a change as a link; download the result.
 *
 * Everything happens in this tab. Nothing is uploaded: a share link carries the URDF in its #fragment, which browsers
 * never send to a server.
 *
 * V10: the robot fills the window, on a blue grid and with its true axes, and the file stands beside it. There are four things to press: bigger wheels, a longer arm,
 * your own robot, and the download. The tree of parts opens when a part is pressed; what belongs to a change comes with the first change.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import COCO_URDF from '../../tools/assets/coco_robo2.urdf?raw';
import { useMedia } from '../design/useMedia';
import { saveBytes } from '../workbench/exports';
import { addSensorMount, bodyOf, cocoForBrowser, decodeShare, encodeShare, extendArm, formatXml, setWheelRadius, ShareError, standsOn, wheelsAre } from './edit';
import { checkUrdf, movable, type Robot } from './model';
import { Changes, Findings, ForGazebo } from './Paper';
import { Parts } from './Parts';
import { LIMITS, readUpload, UploadError } from './upload';
import type { Layers, MeshSource, UrdfView } from './view3d';
import { asFile, cm, elsewhere, HOW, isCoco, isWheel, mass, noShape, plainName, told } from './words';
import type { XmlEditor } from './xmlEditor';
import './studio.css';

const BASE = import.meta.env.BASE_URL;
const COCO_SOURCE = cocoForBrowser(COCO_URDF);
const COCO_TEXT = formatXml(COCO_SOURCE);
const SHARE_URL_MAX = 60_000;

type Source = { kind: 'coco' } | { kind: 'link' } | { kind: 'upload'; name: string; files: Map<string, Uint8Array>; urdfPath: string; skipped: string[]; others: string[]; packages: string[] };
type Sheet = 'file' | 'changes' | 'gazebo';
type Stage = 'loading' | 'ready' | 'unloaded' | 'no3d' | 'taken';

/** What was changed here, while this tab is open: whoever goes for a drive and comes back finds their robot as they left it. */
let kept: { text: string; source: Source; before: string; tried: number[] } | null = null;
/** COCO as it was changed here, while another robot is open: "Back to COCO" leads back to it. */
let left: { text: string; tried: number[] } | null = null;

function initial(): { text: string; source: Source; note: string | null; before?: string; tried?: number[] } {
  const m = /[#&]urdf=([A-Za-z0-9_.-]+)/.exec(window.location.hash);
  if (m) {
    try { return { text: decodeShare(m[1]), source: { kind: 'link' }, note: null }; }
    catch (e) { return { text: COCO_TEXT, source: { kind: 'coco' }, note: `${e instanceof ShareError ? `This link does not work here: ${e.message}` : 'This link is not complete'}, so here is COCO.` }; }
  }
  return kept ? { ...kept, note: null } : { text: COCO_TEXT, source: { kind: 'coco' }, note: null };
}
const LAYERS: [keyof Layers, string][] = [['visual', 'Shape'], ['collision', 'Collision shape'], ['inertia', 'Mass'], ['axes', 'Axes']];
const SHEETS: Record<Exclude<Sheet, 'file'>, string> = { changes: 'What you changed', gazebo: 'A copy for Gazebo' };

export function UrdfStudio() {
  const init = useMemo(initial, []);
  const [text, setText] = useState(init.text), [source, setSource] = useState<Source>(init.source), [before, setBefore] = useState(init.before ?? (init.source.kind === 'link' ? COCO_TEXT : init.text));
  const [shown, setShown] = useState<Robot | null>(null);         // the robot the 3D view last built
  const [part, setPart] = useState<string | null>(null), [layers, setLayers] = useState<Layers>({ visual: true, collision: false, inertia: false, axes: true });
  const [sheet, setSheet] = useState<Sheet>('file'), [tree, setTree] = useState(false);
  /** What was said last, and about which file: it goes with the next change, whoever makes it. */
  const [said, setSaid] = useState<{ words: string; about: string } | null>(init.note ? { words: init.note, about: init.text } : null), note = said?.about === text ? said.words : null;
  const [stage, setStage] = useState<Stage>('loading'), [square, setSquare] = useState(0.1), [only, setOnly] = useState(false);   // the robot has no shape of its own: its collision shapes stand in for it
  const [away, setAway] = useState<{ missing: string[]; broken: string[]; huge: { path: string; long: number }[] }>({ missing: [], broken: [], huge: [] }), { missing } = away, [joints, setJoints] = useState<Record<string, number>>({});
  const phone = useMedia('(max-width: 699px), (max-height: 480px)');
  const lowWindow = useMedia('(min-width: 600px) and (max-height: 560px) and (orientation: landscape)');   // the list of parts stands beside the picture then, not over it (studio.css)
  const viewHost = useRef<HTMLDivElement>(null), editorHost = useRef<HTMLDivElement>(null);
  const view = useRef<UrdfView | null>(null), editor = useRef<XmlEditor | null>(null), cocoSource = useRef<MeshSource | null>(null);
  const typed = useRef(0), fresh = useRef(true), wheelsFrom = useRef<{ before: string; after: string } | null>(null);
  const [attempt, setAttempt] = useState(0), [tried, setTried] = useState<number[]>(init.tried ?? []);
  const at = useRef(text);
  at.current = text;
  const setNote = useCallback((words: string | null, about = at.current) => setSaid(words ? { words, about } : null), []);
  const quick = useRef(false);   // a ready-made change opens its part too, but on a phone the page stays where its button was pressed
  useEffect(() => { kept = text === COCO_TEXT && source.kind === 'coco' ? null : { text, source, before, tried }; }, [text, source, before, tried]);

  // the 3D view and the editor load on first open (three.js, urdf-loader and CodeMirror are their own chunks)
  useEffect(() => {
    let on = true;
    void import('./xmlEditor').then((ed) => {
      if (!on || !editorHost.current || editor.current) return;
      editor.current = ed.createXmlEditor(editorHost.current, init.text, (s) => { window.clearTimeout(typed.current); typed.current = window.setTimeout(() => setText(s), 250); });
    });
    return () => { on = false; editor.current?.destroy(); editor.current = null; };
  }, [init.text]);
  useEffect(() => {
    let on = true;
    setStage('loading');
    void (async () => {
      let v3: typeof import('./view3d'), glb: Awaited<ReturnType<typeof v3.loadCocoGlb>>;
      try { v3 = await import('./view3d'); glb = await v3.loadCocoGlb(); } catch { if (on) setStage('unloaded'); return; }
      if (!on || !viewHost.current) return;
      cocoSource.current = { kind: 'coco', glb, origins: v3.cocoOrigins(checkUrdf(COCO_SOURCE).robot!) };
      try { view.current = new v3.UrdfView(viewHost.current); } catch { setStage('no3d'); return; }
      view.current.onPick = (link) => { setPart(link); if (link) { setTree(true); setSheet('file'); } };
      view.current.onLive = (live) => setStage(live ? 'ready' : 'taken');
      fresh.current = true;
      setStage('ready');
    })();
    return () => { on = false; view.current?.dispose(); view.current = null; };
  }, [attempt]);

  const meshes = useCallback((): MeshSource => (source.kind === 'upload' ? { kind: 'upload', files: source.files, urdfPath: source.urdfPath } : cocoSource.current ?? { kind: 'none' }), [source]);
  const checked = useMemo(() => { const c = checkUrdf(text); return source.kind === 'upload' && c.robot ? { ...c, findings: [...c.findings, ...elsewhere(c.robot, source.packages)] } : c; }, [text, source]);
  // a mistake that only a simulator minds is said, and the robot shown all the same
  const errors = checked.findings.filter((f) => f.level === 'error'), stops = errors.filter((f) => !f.physics), good = checked.robot && !stops.length ? checked.robot : null;
  const ready = stage === 'ready' || stage === 'taken';

  // checked on every change; the robot is built again only when there is no mistake
  useEffect(() => {
    editor.current?.mark(checked.findings);
    if (ready && view.current && !good && !shown) { view.current.empty(); setOnly(false); }   // another robot was opened, and nothing of it can be shown: the one before does not stand in for it
    if (!ready || !view.current || !good) return;
    try { view.current.build(text, good, meshes()); }
    catch (e) { setNote(`This robot could not be drawn: ${String((e as Error).message ?? e).slice(0, 200)}`); return; }
    setAway({ missing: [...new Set(view.current.missing)], broken: [...new Set(view.current.broken)], huge: view.current.huge });
    setShown(good);
    setJoints(Object.fromEntries(movable(good).map((j) => [j.name, view.current!.jointValue(j.name)])));
    setSquare(view.current.square); setOnly(view.current.bare);
    if (fresh.current) {
      fresh.current = false;
      if (view.current.bare) setNote(noShape(good, view.current.broken.length > 0 && !view.current.missing.length));
      view.current.frame();
    }
    // `good` changes with `checked`, and `checked` with the text
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checked, ready, meshes]);

  /** COCO's own file, changed or not; another robot's text may have been put in its place. */
  const r = good ?? shown, coco = isCoco(r) && source.kind !== 'upload', cocos = source.kind === 'coco' && (coco || !r);
  useEffect(() => { view.current?.setLayers(layers); }, [layers, ready]);
  // the robot stands between the title and the buttons, wherever this screen puts them; the list of parts takes its side of the picture
  const title = useRef<HTMLHeadingElement>(null), under = useRef<HTMLDivElement>(null), beside = useRef<HTMLElement>(null), room = useRef('');
  useEffect(() => {
    const v = view.current, all = viewHost.current?.getBoundingClientRect();
    if (!v || !all || !title.current || !under.current) return;
    const side = phone ? 16 : 40, margin = { left: tree && !phone && !lowWindow ? 372 + side : side, right: side, top: title.current.getBoundingClientRect().bottom - all.top + (phone ? 6 : 14), bottom: all.bottom - under.current.getBoundingClientRect().top + (phone ? 8 : 14) };
    if (room.current === JSON.stringify(margin)) return;
    room.current = JSON.stringify(margin); v.margin = margin;
    if (v.first) v.frame();
  });
  /** The part that the file beside the robot is open at: the one that was pressed, or the one whose number is good to change first. */
  const about = part ?? (coco ? 'wheel1' : null), link = about ? r?.links.find((l) => l.name === about) : undefined, joint = link && r?.joints.find((j) => j.child === link.name);
  useEffect(() => { view.current?.select(part); }, [part, ready]);
  const [editing, setEditing] = useState(false);
  useEffect(() => { if (editor.current) setEditing(true); const t = window.setInterval(() => { if (editor.current) { setEditing(true); window.clearInterval(t); } }, 60); return () => window.clearInterval(t); }, []);
  useEffect(() => {
    if (link) editor.current?.goto(link.line);
    // choosing a part moves to its lines; typing in the file does not
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [about, editing]);
  const shownAt = useRef<string | null>(null);
  useEffect(() => {
    // the number that decides: a wheel's radius, or how long the piece is that made the arm longer (edit.ts)
    const more = link?.name === 'm_link2' ? text.indexOf('"m_link2_extension"', link.start) : -1;
    const at = !good || !link || !coco ? null : isWheel(link.name) ? { start: link.start, end: link.end, name: 'radius' } : more > 0 && more < link.end ? { start: more, end: link.end, name: 'length' } : null;
    editor.current?.spot(at, editing && shownAt.current !== about);
    if (editing) shownAt.current = about;
  }, [good, link, coco, editing, about]);

  const change = (t: string, why: string | null) => { window.clearTimeout(typed.current); editor.current?.setText(t); setText(t); setNote(why, t); };
  const move = (joint: string, v: number) => { view.current?.setJoint(joint, v); setJoints((s) => ({ ...s, [joint]: v })); };
  const toLine = (line: number) => { setSheet('file'); requestAnimationFrame(() => { editor.current?.goto(line); editor.current?.view.focus(); }); };

  // the ready-made changes: each writes to the file, opens the part it changes, and says what happened
  const edit = (f: () => string, open: string, why: (after: string) => string) => {
    try { const after = f(); change(after, why(after)); quick.current = phone; shownAt.current = null; setPart(open); setSheet('file'); } catch (e) { setNote((e as Error).message); }
  };
  const wheels = (radius: number) => edit(() => {
    // a slider moves in many small steps: every one starts from the file as it was before the first
    const from = wheelsFrom.current?.after === text ? wheelsFrom.current.before : text;
    const after = wheelsAre(from, radius) ? from : setWheelRadius(from, radius);
    wheelsFrom.current = { before: from, after };
    return after;
  }, part && /^wheel/.test(part) ? part : 'wheel1', (after) => `All four wheels have a radius of ${cm(radius)} cm. ${standsOn(after) ? 'The body moved with them, so they still stand on the floor.' : 'They do not all stand on the floor, because they are not all at one height.'}${told(radius)}`);
  const arm = () => edit(() => extendArm(text, 0.05), 'm_link2', (after) => { const more = bodyOf(after, 'm_link2') - bodyOf(text, 'm_link2'); return `The elbow is 5 cm further out. A plain plastic piece${more > 0 ? ` of ${mass(+more.toPrecision(2))}` : ''} fills the gap.`; });
  const mount = () => {
    if (r?.links.some((l) => l.name === 'sensor_mount')) { setPart('sensor_mount'); setNote('COCO has one already: this plate.'); return; }
    edit(() => addSensorMount(text), 'sensor_mount', () => 'A small plate on COCO’s right, on a joint that does not move. A sensor would go there.');
  };

  const load = async (file: File) => {
    setNote(`Opening ${file.name}…`);
    await new Promise((go) => requestAnimationFrame(() => setTimeout(go)));   // let the words show: a large robot takes a moment
    try {
      if (file.size > LIMITS.zip_bytes) throw new UploadError(`${file.name} is ${(file.size / 1e6).toFixed(1)} MB; the limit is ${LIMITS.zip_bytes / 1e6} MB`);
      const u = readUpload(file.name, new Uint8Array(await file.arrayBuffer()));
      fresh.current = true;
      if (source.kind === 'coco') left = text === COCO_TEXT ? null : { text, tried };
      setAway({ missing: [], broken: [], huge: [] });   // what was not here for the robot before
      setSource({ kind: 'upload', name: u.name, files: u.files, urdfPath: u.urdfPath, skipped: u.skipped, others: u.others, packages: u.packages });
      setBefore(u.urdf); setPart(null); setShown(null); setSheet('file'); setTree(true);
      change(u.urdf, null);
    } catch (e) { setNote(e instanceof UploadError ? `${e.message[0].toUpperCase()}${e.message.slice(1)}.` : `${file.name} could not be read: ${String(e)}`); }
  };
  const back = () => {
    if (window.location.hash) window.history.replaceState(null, '', `${BASE}?view=urdf`);
    fresh.current = source.kind !== 'coco' || !!view.current?.first;
    // from another robot back to COCO as it was left; the button beside a changed COCO takes every change back
    const to = source.kind === 'coco' ? null : left;
    left = null;
    setAway({ missing: [], broken: [], huge: [] });
    if (source.kind !== 'coco') setShown(null);   // the other robot goes, also when COCO was left with a mistake
    setSource({ kind: 'coco' }); setBefore(COCO_TEXT); setPart(null); setSheet('file'); setTree(false); setTried(to?.tried ?? []);
    change(to?.text ?? COCO_TEXT, to ? 'COCO as you left it, with your changes.' : null);
  };
  const share = async () => {
    const url = `${window.location.origin}${BASE}?view=urdf#urdf=${encodeShare(text)}`;
    if (url.length > SHARE_URL_MAX) { setNote('This robot is too large for a link. Download its file instead.'); return; }
    try { await navigator.clipboard.writeText(url); setNote(`Link copied. The whole file is inside the link, so nothing is uploaded.${source.kind === 'upload' && source.files.size ? ' Your meshes are not in it.' : ''}`); }
    catch { window.history.replaceState(null, '', url); setNote('The browser did not let this page copy. The link is in the address bar now.'); }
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
      setText: (t: string) => change(t, null),
      setJoint: move,
      png: () => view.current?.png(),
      materials: () => view.current?.materialSummary(),
      poses: () => view.current?.poses(),
    };
  });

  const changed = text !== before, bare = stage === 'no3d' || stage === 'unloaded';
  const says = stage === 'loading' ? 'Loading the 3D view…' : stage === 'unloaded' ? 'The 3D model did not load. Check your connection.' : stage === 'no3d' ? 'This browser shows no 3D here. The parts and the file still work.'
    : stage === 'taken' ? 'The browser took the graphics card away from this page. It usually comes back by itself in a moment.' : note;
  const name = link ? link.name : sheet === 'file' ? `${r?.name || 'This robot'}’s file` : '', plain = link ? plainName(link.name, coco) : null;
  /** what the part is and how it moves, in one sentence */
  const sentence = !link ? 'One text file describes the whole robot. Press a part to see its lines.' : <>{plain ? `${plain}. ` : ''}{!joint ? 'Every other part hangs from it.' : <>It {joint.type === 'fixed' ? 'is held by ' : `${HOW[joint.type]}, on `}<code>{joint.name}</code>.</>}</>;
  /** Another sheet beside the robot. On a phone it is further down than where it was asked for. */
  const open = (to: Sheet) => { setSheet(to); if (phone) requestAnimationFrame(() => beside.current?.scrollIntoView({ block: 'start' })); };
  const did = (i: number, go: () => void) => () => { go(); setTried((t) => (t.includes(i) ? t : [...t, i])); };
  const file = <input type="file" accept=".urdf,.xml,.zip,.xacro,.sdf" onChange={(e) => { const f = e.target.files?.[0]; if (f) void load(f); e.target.value = ''; }} data-testid="urdf-file" />;

  return <main className="ur" data-testid="urdf-studio" data-tree={tree || undefined}>
    <section className="ur-view" aria-label="The robot">
      <div className="ur-canvas" ref={viewHost} data-testid="urdf-canvas" />
      {stage === 'no3d' && source.kind === 'coco' && <img className="ur-still" src={`${BASE}scene/file-wide.webp`} alt="COCO on a blue grid, with the axes of its parts" />}
      <h1 ref={title} data-testid="urdf-name">{cocos ? 'COCO, part by part' : source.kind === 'link' ? 'A robot from a link' : `${r?.name || (source.kind === 'upload' ? source.name : 'Your robot')}, part by part`}</h1>
      <div className="ur-under" ref={under}>
        {errors.length > 0 && stage === 'ready'
          ? <p className="ur-says" data-wrong="" role="alert" data-testid="urdf-stale">{stops.length ? <>There is a mistake on <button type="button" onClick={() => toLine(stops[0].line)}>line {stops[0].line}</button>.{shown && ' You see the robot as it was before.'}</>
            : <>A simulator could not take this robot: see <button type="button" onClick={() => toLine(errors[0].line)}>line {errors[0].line}</button>.</>}</p>
          : <p className="ur-says"><span role="status" data-testid="urdf-note">{says ?? `Drag to turn it, or press a part. Each square is ${square < 1 ? `${square * 100} cm` : `${square} m`}.`}</span>
            {stage === 'unloaded' ? <> <button type="button" onClick={() => setAttempt((n) => n + 1)}>Try again</button></> : !tree && r && <> <button type="button" onClick={() => setTree(true)} data-testid="urdf-parts">All {r.links.length} parts</button></>}</p>}
        <div className="ur-do">
          {cocos && <><button type="button" className="cl-go" data-line={tried.length ? '' : undefined} onClick={did(0, () => wheels(0.075))} data-testid="urdf-try-wheels">Bigger wheels</button>
            <button type="button" className="cl-go" data-line="" onClick={did(1, arm)} data-testid="urdf-try-arm">Longer arm</button></>}
          <label className="cl-go" data-line="">Open your own robot{file}</label>
        </div>
      </div>
    </section>

    <aside className="ur-tree" aria-label="Parts" hidden={!tree} data-testid="urdf-tree">
      <button type="button" className="ur-close" onClick={() => { setTree(false); setPart(null); }}>Close</button>
      {r ? <Parts robot={r} coco={coco} values={joints} open={part} still={quick} onOpen={(l) => { setPart(l); setNote(null); }} onJoint={move} onLine={toLine} edits={coco ? { wheels, arm, mount } : null} />
        : <><h2>Parts</h2><p>They show when the mistakes in the file are gone.</p></>}
      <fieldset className="ur-show" hidden={bare}><legend>What the picture shows</legend>
        {LAYERS.map(([k, says]) => <label key={k} data-layer={k}><input type="checkbox" checked={layers[k] || (k === 'collision' && only)} disabled={k === 'collision' && only} onChange={(e) => setLayers((s) => ({ ...s, [k]: e.target.checked }))} data-testid={`urdf-layer-${k}`} />{says}</label>)}
        <button type="button" onClick={() => view.current?.frame()} data-testid="urdf-fit">See all of it</button>
      </fieldset>
      <details className="ur-read"><summary>How to read the file</summary><dl>
        <div><dt>Link</dt><dd>One rigid part. The file gives its shape, a simpler shape for when things touch, and its mass.</dd></div>
        <div><dt>Joint</dt><dd>What holds one link to another. It is fixed, turns between two limits, turns freely like a wheel, or slides.</dd></div>
        <div><dt>Tree</dt><dd>One link comes first. Every other link hangs from exactly one before it.</dd></div>
        <div data-testid="urdf-drive-note"><dt>Your own robot</dt><dd>A .urdf file, or a .zip of up to {LIMITS.zip_bytes / 1e6} MB with its .stl, .dae or .obj meshes. You can look at it here and move its joints. You can’t drive it.</dd></div>
      </dl></details>
      <button type="button" className="ur-quiet" onClick={() => open('gazebo')} data-testid="urdf-tab-gazebo">A copy for Gazebo</button>
    </aside>

    <section className="ur-file" aria-label="The robot’s file" ref={beside}>
      <header>
        <h2>{sheet === 'file' ? name : SHEETS[sheet]}</h2>
        {sheet !== 'file' ? <button type="button" className="ur-quiet" onClick={() => open('file')} data-testid="urdf-tab-xml">Back to the file</button>
          : <p>{sentence}{source.kind === 'upload' && ' Your robot stays in this tab: nothing is uploaded.'}{source.kind === 'coco' && changed && <span data-testid="urdf-only-here"> You see your changes on this page only. Drive keeps COCO as it is.</span>}</p>}
      </header>
      <div className="ur-lines" ref={editorHost} role="group" aria-label="The file" hidden={sheet !== 'file'} data-testid="urdf-editor" />
      {sheet === 'changes' && <Changes before={before} now={text} />}
      {sheet === 'gazebo' && <ForGazebo robot={checked.robot} text={text} found={checked.findings} missing={missing} coco={coco} onLine={toLine} />}
      <p className="st-leave" id="code-leave">Press Esc, then Tab, to leave the file.</p>
      {sheet !== 'gazebo' && <Findings found={checked.findings} {...away} others={source.kind === 'upload' ? source.others : []} left={source.kind === 'upload' ? source.skipped : []} onLine={toLine} />}
      <footer>
        <button type="button" className="cl-more" onClick={() => saveBytes(`${asFile(r?.name ?? '')}.urdf`, new TextEncoder().encode(text), 'application/xml')} data-testid="urdf-download">Download the file</button>
        {changed && sheet !== 'changes' && <button type="button" className="ur-quiet" onClick={() => open('changes')} data-testid="urdf-tab-changes">What changed</button>}
        {(changed || source.kind !== 'coco') && <><button type="button" className="ur-quiet" disabled={stops.length > 0} onClick={() => void share()} data-testid="urdf-share">Copy a link</button>
          <button type="button" className="ur-quiet" onClick={back} data-testid="urdf-reset">{source.kind === 'coco' ? 'Undo all' : 'Back to COCO'}</button></>}
      </footer>
    </section>
  </main>;
}
