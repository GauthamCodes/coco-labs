// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9: what stands on paper beside the robot, besides the file itself: what was changed, a copy for Gazebo, and what is wrong with the file. */
import { useMemo, type JSX, type ReactNode } from 'react';
import { saveBytes } from '../workbench/exports';
import { lineDiff, type DiffLine } from './edit';
import { checkUrdf, type Checked, type Robot } from './model';
import { sanitizeForGazebo, type Removed } from './sanitize';
import { asFile, many, READS, unread } from './words';

const BASE = import.meta.env.BASE_URL;

/** In every place that changed: each old line with the new one after it when there are as many of both, or all the old ones first. */
export function oldFirst(lines: DiffLine[]): (DiffLine & { pair?: string })[] {
  const out: (DiffLine & { pair?: string })[] = [];
  for (let i = 0; i < lines.length;) {
    if (lines[i].op === ' ') { out.push(lines[i++]); continue; }
    const from = i;
    while (i < lines.length && lines[i].op !== ' ') i++;
    const olds = lines.slice(from, i).filter((l) => l.op === '-'), news = lines.slice(from, i).filter((l) => l.op === '+');
    if (olds.length === news.length) olds.forEach((o, k) => out.push(o, { ...news[k], pair: o.text }));
    else out.push(...olds, ...news);
  }
  return out;
}
/** The new line, with the numbers and words that are not in the old one marked. */
function marked(line: string, old?: string): ReactNode {
  const cut = (t: string) => t.trimStart().split(/([\s"=<>/]+)/), now = cut(line), was = old === undefined ? null : cut(old);
  return !was || was.length !== now.length ? line : now.map((t, i) => (t === was[i] ? t : <mark key={i}>{t}</mark>));
}

export function Changes({ before, now }: { before: string; now: string }) {
  const lines = useMemo(() => oldFirst(lineDiff(before, now)), [before, now]);
  if (before === now) return <div className="ur-pane" role="tabpanel" aria-label="Your changes" data-testid="urdf-diff"><p>Nothing yet. Every line that you change shows here, beside the one it replaced.</p></div>;
  const near = new Set<number>(), out: JSX.Element[] = [];
  lines.forEach((l, i) => { if (l.op !== ' ') for (let k = i - 1; k <= i + 1; k++) near.add(k); });
  // the lines keep their steps in, less what they all share
  const steps = (t: string) => t.length - t.trimStart().length, shared = Math.min(...lines.filter((l) => l.op !== ' ' && l.text.trim()).map((l) => steps(l.text)));
  let gap = false;
  lines.forEach((l, i) => {
    if (!near.has(i)) { if (!gap && out.length) out.push(<li key={`g${i}`} className="ur-gap" aria-hidden="true">⋯</li>); gap = true; return; }
    gap = false;
    const line = l.text.trimStart(), style = { paddingLeft: `${2 + Math.min(12, Math.max(0, steps(l.text) - shared))}ch` };   // where it goes on below, two letters further in (studio.css)
    out.push(<li key={i} data-op={l.op === '+' ? 'new' : l.op === '-' ? 'old' : undefined}><span>{l.op === '-' ? l.a : l.b}</span><span>{l.op === '-' ? '−' : l.op}</span>{l.op === '-' ? <del style={style}>{line}</del> : l.op === '+' ? <ins style={style}>{marked(line, l.pair)}</ins> : <span style={style}>{line}</span>}</li>);
  });
  const count = (op: string) => lines.filter((l) => l.op === op).length, news = count('+'), olds = count('-');
  return <div className="ur-pane" role="tabpanel" aria-label="Your changes" tabIndex={0} data-testid="urdf-diff">
    <p>{news && olds ? `${many(news, 'new line')} (+) in place of ${many(olds, 'old one')} (−).` : news ? `${many(news, 'new line')} (+).` : `${many(olds, 'line')} taken out (−).`}</p>
    <ul className="ur-changes">{out}</ul>
  </div>;
}

const KINDS: [RegExp, (n: number) => string][] = [
  [/^mesh /, (n) => many(n, 'mesh', 'meshes')], [/^<sensor/, (n) => many(n, 'sensor')], [/^<plugin/, (n) => many(n, 'plugin')], [/^<ros2_control/, () => 'the motor drivers'], [/^<texture/, (n) => many(n, 'picture')], [/^<mimic/, () => 'who follows a joint that is not there'], [/./, (n) => many(n, 'other setting')],
];
/** "3 sensors, 6 plugins and the motor drivers" */
function kindsOf(removed: Removed[]): string {
  const count = new Map<number, number>();
  for (const x of removed) { const k = KINDS.findIndex(([is]) => is.test(x.what)); count.set(k, (count.get(k) ?? 0) + 1); }
  const said = KINDS.flatMap(([, say], k) => (count.has(k) ? [say(count.get(k)!)] : []));
  return said.length > 1 ? `${said.slice(0, -1).join(', ')} and ${said.at(-1)}` : said[0];
}

/** What would start a program on the reader's computer; whatever else is left out only cannot be used there. */
const STARTS = /^<(sensor|plugin|ros2_control)/;
export function ForGazebo({ robot, text, found, missing, coco, onLine }: { robot: Robot | null; text: string; found: Checked['findings']; missing: string[]; coco: boolean; onLine: (line: number) => void }) {
  const wrong = found.some((f) => f.level === 'error' && !f.physics);
  const copy = useMemo(() => {
    if (!robot || wrong) return null;
    const have = new Set(robot.files.filter((f) => f.kind === 'mesh' && !missing.includes(f.path)).map((f) => f.path));
    try { return sanitizeForGazebo(text, have); } catch (e) { return (e as Error).message; }
  }, [robot, text, wrong, missing]);
  // the copy is asked itself: two sensors of one name stop Gazebo, and the copy has none
  const refused = useMemo(() => {
    const still = new Set(copy && typeof copy !== 'string' ? checkUrdf(copy.text).findings.filter((f) => f.level === 'error').map((f) => f.message) : []);
    return still.size ? found.find((f) => still.has(f.message))?.line ?? 0 : null;
  }, [copy, found]);
  const programs = copy && typeof copy !== 'string' ? copy.removed.filter((x) => STARTS.test(x.what)) : [], rest = copy && typeof copy !== 'string' ? copy.removed.filter((x) => !STARTS.test(x.what)) : [];
  const file = `${asFile(robot?.name ?? '')}.gazebo.urdf`;
  // what goes along with the file, or happens in ROS and Gazebo without a mistake in it
  const meshes = robot && copy && typeof copy !== 'string' ? [...new Set(robot.files.filter((f) => f.kind === 'mesh' && copy.text.includes(f.path)).map((f) => f.path))] : [], solid = robot?.links.some((l) => l.collisions.some((s) => s.geometry?.kind === 'mesh'));
  const packages = [...new Set(meshes.filter((m) => m.startsWith('package://')).map((m) => m.slice(10).split('/')[0]))], follower = robot?.joints.find((j) => j.mimic), first = robot?.links.find((l) => l.name === robot.root);
  return <div className="ur-pane" role="tabpanel" aria-label="For Gazebo" data-testid="urdf-gazebo">
    {wrong ? <p>First correct what is wrong in the file.</p> : refused !== null ? <p>Gazebo refuses this robot as it is{refused ? <>: see <button type="button" className="tl-plain" onClick={() => onLine(refused)}>line {refused}</button></> : ''}.</p> : typeof copy === 'string' ? <p className="tl-wrong" role="alert">{copy}</p> : copy && robot && <>
      <p>The Gazebo simulator reads the same file. {programs.length ? <>This copy is the body alone: it leaves out {kindsOf(programs)}, because those start programs on your computer. It stands in Gazebo, but it neither sees nor drives there.{rest.length > 0 && ` It also leaves out ${kindsOf(rest)}: the reasons are below.`}</> : rest.length ? `It starts no programs. This copy leaves out ${kindsOf(rest)}: the ${rest.length === 1 ? 'reason is' : 'reasons are'} below.` : 'It starts no programs, so this copy leaves nothing out.'}</p>
      <button type="button" className="cl-btn cl-btn--line" onClick={() => saveBytes(file, new TextEncoder().encode(copy.text), 'application/xml')} data-testid="urdf-download-gazebo">Download the copy</button>
      {/* (Gazebo looks for a bare name in the folder where it was started, so the copy goes by its whole path) */}
      <p>With ROS 2 and Gazebo on your own computer, this puts it into the simulator. Run it in the folder that holds the copy:</p>
      <pre><code>ros2 run ros_gz_sim create -file "$PWD/{file}"</code></pre>
      {meshes.length > 0 && <p data-testid="urdf-gazebo-shapes">Its {meshes.length === 1 ? 'shape stands in a file of its own' : `shapes stand in ${meshes.length} files of their own`}, which the copy only names. {packages.length ? <>Gazebo finds {meshes.length === 1 ? 'it' : 'them'} where the ROS package{packages.length > 1 && 's'} {packages.map((p, i) => <span key={p}>{i > 0 && ', '}<code>{p}</code></span>)} {packages.length > 1 ? 'are' : 'is'} installed. </> : ''}Without {meshes.length === 1 ? 'it' : 'them'} the robot is there, but you do not see {meshes.length === 1 ? 'that part' : 'it'}{solid ? ', and parts that collide with such a shape fall through the floor' : ''}.</p>}
      {follower && <p>Joint <code>{follower.name}</code> follows another one. Gazebo’s usual physics engine does not make joints follow: there it hangs loose, unless ros2_control moves it.</p>}
      {first?.inertial && <p>ROS will warn about the mass on <code>{first.name}</code>, because its robot_state_publisher cannot use one on the first part. That does no harm. An empty first link, often called <code>base_footprint</code>, avoids it.</p>}
      {coco && <p>COCO itself comes ready for Gazebo, with nothing to install: <a href={`${BASE}?view=ros2`}>run real ROS 2</a>.</p>}
      {copy.removed.length > 0 && <details className="ur-fold"><summary>What is left out, and why</summary><ul className="ur-out">
        {copy.removed.map((x, i) => <li key={i}><code>{x.what}</code> Line {x.line}: {x.why}.</li>)}
        {robot.plugins.filter((p) => copy.kept.includes(p.filename)).map((p, i) => <li key={`k${i}`}><code>{`<plugin ${p.filename}>`}</code> Line {p.line} stays: {p.why}.</li>)}
      </ul></details>}
    </>}
  </div>;
}

/** What is wrong with the file, when something is. */
export function Findings({ found, missing, broken = [], huge = [], others = [], left, onLine }: { found: Checked['findings']; missing: string[]; broken?: string[]; huge?: { path: string; long: number }[]; others?: string[]; left: string[]; onLine: (line: number) => void }) {
  const wrong = found.filter((f) => f.level === 'error'), odd = found.filter((f) => f.level === 'warning');
  // a shape whose file is not here, and one in a kind of file that is not read
  const away = missing.filter((m) => !unread(m)), strange = missing.filter(unread), rest = left.filter((s) => !strange.some((m) => m.endsWith(`/${s.split('/').pop()}`)));
  const item = (f: Checked['findings'][number], i: number) => <li key={i} data-level={f.level}><button type="button" className="tl-plain" onClick={() => onLine(f.line)}>Line {f.line}</button>: {f.message}</li>;
  // where the file says they are, when that is one folder
  const folders = new Set(away.map((m) => (m.startsWith('package://') ? m.slice(10).split('/').slice(0, -1).join('/') : ''))), folder = folders.size === 1 ? [...folders][0] : '';
  const some = <T,>(list: T[], show: (t: T) => JSX.Element | string) => <>{list.slice(0, 5).map((x, i) => <span key={i}>{i > 0 && ', '}{show(x)}</span>)}{list.length > 5 && ` and ${list.length - 5} more`}</>;
  if (!wrong.length && !odd.length && !missing.length && !broken.length && !huge.length && !others.length && !rest.length) return null;
  return <div className="ur-found" data-testid="urdf-findings">
    {wrong.length + odd.length > 0 && <ul>{[...wrong, ...odd].map(item)}</ul>}
    {strange.length > 0 && <p data-testid="urdf-unread">{strange.length === 1 ? 'A shape is' : `${strange.length} shapes are`} not drawn, because this page reads only {READS} files: {some(strange, (m) => <code title={m}>{m.split('/').pop()}</code>)}.</p>}
    {away.length > 0 && <p data-testid="urdf-missing">{away.length === 1 ? 'A shape is not drawn, because its file is not here' : `${away.length} shapes are not drawn, because their files are not here`}: {some(away, (m) => <code title={m}>{m.split('/').pop()}</code>)}. {folder ? <>Load a .zip that has {away.length === 1 ? 'it' : 'them'} in <code>{folder}</code>.</> : 'Load them in one .zip with the robot’s file.'}</p>}
    {broken.length > 0 && <p data-testid="urdf-broken">{broken.length === 1 ? 'A shape is not drawn, because its file cannot be read' : `${broken.length} shapes are not drawn, because their files cannot be read`}: {some(broken, (m) => <code title={m}>{m.split('/').pop()}</code>)}. {broken.length === 1 ? 'It is' : 'They are'} here, but cut short or not of the kind {broken.length === 1 ? 'its name says' : 'their names say'}.</p>}
    {huge.length > 0 && <p data-testid="urdf-huge">{some(huge, (h) => <><code title={h.path}>{h.path.split('/').pop()}</code> is {Math.round(h.long).toLocaleString('en')} m long here</>)}. URDF counts in metres. A shape that was drawn in millimetres needs <code>scale="0.001 0.001 0.001"</code>.</p>}
    {others.length > 0 && <p data-testid="urdf-others">The .zip has {others.length === 1 ? 'another robot' : `${others.length} more robots`}, which {others.length === 1 ? 'is' : 'are'} not shown: {some(others, (s) => <code title={s}>{s.split('/').pop()}</code>)}.</p>}
    {rest.length > 0 && <p>Not read: {some(rest, (s) => s)}.</p>}
  </div>;
}
