// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * R3.5: "Model vs ROS 2" -- the browser model (MODEL) against real Nav2 in Gazebo (STACK) on the same COCO-Bench v1
 * scenarios (generated/r3/gap.json, from tools/r3/gap.py over the committed paired runs). No physical robot: STACK is a
 * simulation of the full ROS 2 stack. V9: one set of routes at a time; every route is a column, with the browser model
 * above and ROS 2 below, so both the score and the agreement can be seen; every number is counted from the file.
 */
import { REPO_BLOB_URL } from '../../site.config';
import { Lost } from '../design/Lost';
import { SETS, SetPages, setName, useChoice, useJson, type Choices } from './sets';

const BASE = import.meta.env.BASE_URL;
const GEN = `${BASE}generated/`;

interface Pair {
  n: number; label: string; metric: string; model: string;
  confusion: { both: number; model_only: number; stack_only: number; neither: number };
  agreement: number | null; model_optimistic: number | null; model_pessimistic: number | null;
  ratio_median: number | null; ratio_n: number;
}
type Of = Record<string, Record<string, Pair>>;
interface Gap { about: string; planning: Of; control: Of; localisation?: Of; notes?: string[]; downloads?: { label: string; path: string }[] }

/** Each pair in plain words: what ran in the browser, what ran in ROS 2, and what a reader has to know about the two. */
const PAIRS: Record<string, [string, string, string?]> = {
  compute_path_to_pose: ['A*', 'Nav2’s Smac 2D', 'Nav2 finds no path when the start or the goal is blocked on its own map.'],
  'compute_path_to_pose+snapped': ['A*', 'Nav2’s Smac 2D, blocked ends moved', 'As in COCO Lab: a blocked start or goal moves to the nearest free place.'],
  'compute_path_to_pose@NavFn': ['Dijkstra', 'Nav2’s NavFn', 'Nav2 finds no path when the start or the goal is blocked on its own map.'],
  'compute_path_to_pose@NavFn+snapped': ['Dijkstra', 'Nav2’s NavFn, blocked ends moved', 'As in COCO Lab: a blocked start or goal moves to the nearest free place.'],
  'compute_path_to_pose@SmacHybrid+snapped': ['A*', 'Nav2’s Smac Hybrid-A*', 'This one drives like a car, which COCO is not. It is here only for reference.'],
  user_compute_path_to_pose: ['The A* starter', 'the same file as a ROS 2 node'],
  dwb: ['DWA', 'Nav2’s DWB'], rpp: ['Regulated Pure Pursuit', 'Nav2’s Regulated Pure Pursuit'], mppi: ['MPPI', 'Nav2’s MPPI'],
  'amcl:mcl': ['MCL', 'Nav2’s AMCL'], 'amcl:mcl_augmented': ['MCL that adds random guesses', 'Nav2’s AMCL'], 'pf:mcl': ['MCL', 'the particle filter starter as a ROS 2 node'],
};
const words = (key: string, p: Pair) => PAIRS[key] ?? [p.model, p.label];
const KEEP = 'ctrl-dynamic-30 (actors keep schedule)';
const title = (suite: string) => (suite === KEEP ? 'Forklifts and walkers, in the way' : suite === 'ctrl-dynamic-30' ? 'Forklifts and walkers, making way' : setName(suite));
const sum = (of: Of, f: (p: Pair, key: string) => number) => Object.values(of).reduce((s, v) => s + Object.entries(v).reduce((t, [k, p]) => t + f(p, k), 0), 0);
const agree = (p: Pair) => p.confusion.both + p.confusion.neither;

/** What the whole comparison comes to, counted from the file. */
function Findings({ gap }: { gap: Gap }) {
  const same = (k: string) => (p: Pair, key: string) => (key === k ? agree(p) : 0), of = (k: string) => (p: Pair, key: string) => (key === k ? p.n : 0);
  const drove = ['dwb', 'mppi', 'rpp'].map((k) => sum(gap.control, same(k))), drives = sum(gap.control, of('dwb'));
  const missed = sum(gap.planning, (p) => p.confusion.stack_only), loc = gap.localisation ?? {};
  return <dl className="tl-found">
    <div><dt>Finding a path</dt><dd><b>Close.</b> The same A* program, run here and in ROS 2, came to the same result on {sum(gap.planning, same('user_compute_path_to_pose'))} of {sum(gap.planning, of('user_compute_path_to_pose'))} routes. ROS 2 {missed === 0 ? 'never found' : `${missed} times found`} a way that the browser model missed.</dd></div>
    <div><dt>Driving</dt><dd><b>Not close.</b> The two agreed on whether COCO arrives in only {Math.min(...drove)} to {Math.max(...drove)} of {drives} drives, depending on the method.</dd></div>
    {Object.keys(loc).length > 0 && <div><dt>Knowing where it is</dt><dd><b>In between.</b> They agreed in {sum(loc, same('amcl:mcl'))} of {sum(loc, of('amcl:mcl'))} drives.</dd></div>}
  </dl>;
}

/** Every route as a column: the browser model above, ROS 2 below. A disc arrived, a cross did not. */
function Strip({ p, a, b }: { p: Pair; a: string; b: string }) {
  const c = p.confusion, cols = ([['both', 1, 1], ['model_only', 1, 0], ['stack_only', 0, 1], ['neither', 0, 0]] as const).flatMap(([k, m, s]) => Array.from({ length: c[k] }, () => [m, s] as const));
  const row = (which: 0 | 1, name: string, where: string) => {
    const n = cols.filter((x) => x[which]).length;
    return <div className="tl-strip"><span>{name}<small>{where}</small></span>
      <svg viewBox={`0 0 ${p.n * 16} 16`} style={{ maxWidth: p.n * 20 }} aria-hidden="true">{cols.map((x, i) => (x[which]
        ? <circle key={i} className={which ? 'pc-ring' : 'pc-a'} cx={i * 16 + 8} cy={8} r={which ? 4.6 : 5.4} />
        : <path key={i} className={`pc-cross ${which ? 'pc-b' : 'pc-a'}`} d={`M${i * 16 + 4} 4l8 8m0-8l-8 8`} />))}</svg>
      <b>{n} of {p.n}</b></div>;
  };
  return <>{row(0, a, 'browser model')}{row(1, b[0].toUpperCase() + b.slice(1), 'ROS 2 in Gazebo')}</>;
}

export function ModelVsRos2Tab() {
  const gap = useJson<Gap>('r3/gap.json');
  return <div data-testid="model-vs-ros2">
    {gap === null && <p className="rs-note" role="status">Loading the comparison…</p>}
    {gap === 'lost' && <div data-testid="gap-pending"><Lost>The comparison did not load.</Lost></div>}
    {gap && gap !== 'lost' && <Pairs gap={gap} />}
  </div>;
}

function Pairs({ gap }: { gap: Gap }) {
  const families = [['planning', 'Finding a path', gap.planning], ['control', 'Driving', gap.control], ['localisation', 'Knowing where it is', gap.localisation ?? {}]] as const;
  const groups: Choices[] = families.map(([fam, name, of]) => ({ title: name, items: Object.keys(of).sort((a, b) => Object.keys(SETS).indexOf(a.split(' ')[0]) - Object.keys(SETS).indexOf(b.split(' ')[0]) || a.length - b.length).map((s) => ({ id: `gap-${s}-${fam}`, label: title(s) })) })).filter((g) => g.items.length);
  const at = useChoice(groups), [, suite, fam] = /^gap-(.+)-([a-z]+)$/.exec(at)!, of = families.find((f) => f[0] === fam)![2][suite], n = Object.values(of)[0].n;
  const planning = fam === 'planning';
  return <><Findings gap={gap} />
    <SetPages groups={groups} at={at} what="Sets of routes">
      <section aria-labelledby="set-name" data-testid="gap-contents">
        <h2 id="set-name">{title(suite)}<small>{n} routes in both</small></h2>
        <p className="tl-says">Every column is one route. A disc or a ring {planning ? 'found a path' : 'arrived'}, a cross did not.</p>
        <ul className="tl-pairs">{Object.entries(of).map(([key, p]) => { const [a, b, note] = words(key, p); return <li key={key}>
          <Strip p={p} a={a} b={b} />
          <p>The two agree on {agree(p)} of {p.n}.{p.ratio_median !== null && <> Where both {planning ? 'found a path, ROS 2’s was' : 'arrived, ROS 2 took'} {p.ratio_median.toFixed(2)} times as long.</>}{note && <> {note}</>}</p>
        </li>; })}</ul>
        <p className="rs-note">ROS 2 did each route three times; it counts when at least two of the three did. {fam === 'localisation' && 'In ROS 2, “arrived” here also means that COCO really was within 0.75 m of its goal. '}Nav2’s methods are its own versions of the same ideas, not the same code. There is no real COCO robot: ROS 2 drives a simulated one.</p>
        <p className="rs-buttons tl-onward">
          <a className="cl-link" href={`${BASE}?view=workbench&tab=benchmarks#${suite.split(' ')[0]}`}>See the routes</a>
          <a className="cl-link" href={`${REPO_BLOB_URL}docs/v2/r3/data/r35/README.md`}>How it was measured</a>
          {gap.downloads?.filter((d) => d.path.includes(fam)).map((d) => <a key={d.path} className="cl-link" href={GEN + d.path} download>Every run, as a file</a>)}
        </p>
        {gap.notes?.map((x) => <p key={x} className="rs-note">{x}</p>)}
      </section>
    </SetPages></>;
}
