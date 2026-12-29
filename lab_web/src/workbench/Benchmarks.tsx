// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * R1.5, V3, V9: Benchmarks -- the 15 sets of COCO-Bench v1, one at a time: its real routes, how hard they are and how they
 * were chosen, and where they are used. A set that is older than v1 also has the reference results of its first version
 * (docs/v2/r1/bench/: every built-in algorithm at its default parameters, `coco experiment run`), which run again here.
 */
import { useEffect, useState } from 'react';
import { Scroll } from '../design/Scroll';
import { REPO_BLOB_URL } from '../../site.config';
import { fmt } from './charts';
import { experimentLink } from './links';
import { KIND, SETS, setInfo, SetMap, SetPages, setName, useChoice, useJson, type Choices } from './sets';
import { defaultSpec, FAMILY_LABEL, KEY_METRICS, label, measure, MEASURED, META, SUCCESS_MEANS, unitOf, type ExperimentSpec, type Family } from './spec';

const BASE = import.meta.env.BASE_URL;
const GEN = `${BASE}generated/r1/`;

interface Group { algorithm: string; n: number; successes: number; success: { rate: number; low: number; high: number } | null; metrics: Record<string, { n: number; median: number | null; q1: number | null; q3: number | null }> }
interface Reference { suite: string; family: Family; summary: { n_runs: number; groups: Group[]; digest: string }; spec: ExperimentSpec }

/** The families a suite has committed reference results for (docs/v2/r1/bench/<suite>/<family>/). */
export const REFERENCE_FAMILIES: Record<string, Family[]> = {
  'arena-nav-50': ['planning', 'control', 'localisation'], 'depot-nav-100': ['planning', 'control'],
  'depot-narrow-30': ['planning', 'control'], 'colour-fetch-4': ['fulltask'],
};
/** The colour rods were a set of their own before they became part of the whole job. */
const BEFORE: Record<string, string> = { 'task-fetch-10': 'colour-fetch-4' };
/** Which sets also have runs in ROS 2 (docs/v2/r3/data/r35/gap.json), and as what. */
const IN_ROS2: Record<string, Family[]> = {
  'depot-nav-100': ['planning'], 'depot-long-50': ['planning'], 'depot-narrow-30': ['planning'], 'depot-clutter-50': ['planning'],
  'ctrl-corners-30': ['control'], 'ctrl-corridor-30': ['control'], 'ctrl-dynamic-30': ['control'], 'loc-track-30': ['localisation'],
};

export const SET_GROUPS: Choices[] = [
  { title: 'Finding a path, and driving it', items: ['depot-nav-100', 'depot-long-50', 'depot-narrow-30', 'depot-clutter-50', 'arena-nav-50'] },
  { title: 'Driving', items: ['ctrl-corners-30', 'ctrl-corridor-30', 'ctrl-dynamic-30'] },
  { title: 'Knowing where it is', items: ['loc-track-30', 'loc-global-20', 'loc-global-active-20', 'loc-kidnap-20', 'loc-kidnap-active-20'] },
  { title: 'More than one job', items: ['multi-depot-30', 'task-fetch-10'] },
].map((g) => ({ title: g.title, items: g.items.map((id) => ({ id, label: setName(id) })) }));

interface Suite { tiers: { counts: Record<string, number>; features: string[] }; held_out: { n: number }; world: string | null; scenarios: unknown[]; families: Family[] }
const FEATURE: Record<string, string> = { path_length_m: 'length', min_clearance_m: 'the narrowest place', turns: 'the number of turns', zones: 'the zones they cross', narrow_run_m: 'the stretch in narrow places',
  actor_exposure_m: 'the stretch near forklifts and walkers', kidnap_m: 'how far COCO is carried', robots: 'the number of robots', static_soc_steps: 'the distance they cover together', independent_conflicts: 'how often they would meet', route_m: 'length', orders: 'the number of things to deliver' };
const list = (a: string[]) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);

function References({ suite }: { suite: string }) {
  const [refs, setRefs] = useState<Reference[] | null>(null);
  const old = BEFORE[suite] ?? suite, families = REFERENCE_FAMILIES[old];
  useEffect(() => {
    let on = true; setRefs(null);
    const get = (path: string) => fetch(GEN + path).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    void Promise.all((families ?? []).map(async (family) => ({ suite: old, family, summary: await get(`bench/${old}/${family}/summary.json`), spec: await get(`bench/${old}/${family}/spec.json`) })))
      .then((all) => { if (on) setRefs(all.filter((r): r is Reference => !!r.summary && !!r.spec)); });
    return () => { on = false; };
  }, [old, families]);
  if (!refs?.length) return null;
  const site = new URL(BASE, window.location.href).href;
  return <>{refs.map((r) => {
    const metrics = META.metrics[r.family].filter((m) => KEY_METRICS[r.family].includes(m.id)), of = r.summary.groups[0]?.n ?? 0;
    const ran = r.summary.groups.reduce((s, g) => s + g.n, 0);
    return <details key={r.family} className="rs-fold" data-testid={`fold-${r.suite}-${r.family}`}><summary>{KIND[r.family]}: COCO’s own methods, {ran} runs</summary><div className="tl-in">
      <p>Every method built into COCO Lab, as it comes, on {r.suite === 'colour-fetch-4' ? 'the four coloured rods' : 'these routes'}. A run succeeds when {SUCCESS_MEANS[r.family]}.</p>
      <Scroll label="Every method on this set"><table className="rs-table" data-testid={`ref-${r.suite}-${r.family}`}>
        <thead><tr><th scope="col">Method</th><th scope="col">Succeeded of {of}</th>{metrics.map((m) => <th key={m.id} scope="col">{measure(m)}{unitOf(m)}</th>)}</tr></thead>
        <tbody>{r.summary.groups.map((g) => <tr key={g.algorithm}><th scope="row">{label(g.algorithm)}</th>
          <td>{g.successes}{g.success && <small>{(g.success.low * 100).toFixed(0)} to {(g.success.high * 100).toFixed(0)}%</small>}</td>
          {metrics.map((m) => { const d = g.metrics[m.id]; return <td key={m.id}>{d ? fmt(d.median) : '–'}{d && d.q1 !== null && <small>{fmt(d.q1)} to {fmt(d.q3)}</small>}</td>; })}</tr>)}</tbody>
      </table></Scroll>
      <p className="rs-note">The large number is the median, the small ones are the middle half of the runs, or the 95% interval of the success. Version 0 of the set, with the same routes.</p>
      <p className="rs-buttons"><a className="cl-link" href={experimentLink(r.spec, site, r.summary.digest)}>Run them again here</a>
        {['results.csv', 'summary.json', 'manifest.json'].map((f) => <a key={f} className="cl-link" href={`${GEN}bench/${r.suite}/${r.family}/${f}`} download>{f}</a>)}</p>
    </div></details>;
  })}</>;
}

/** The routes that nobody can practise on: only where somebody can send in a method. */
export const kept = (n: number, open: boolean): string => !n ? 'Nothing: these are all there are.' : open ? `${n} more like these, drawn afresh when somebody sends in a method, so that nobody can practise on them.`
  : `${n} more like these. They are not in use: nobody can send in a method for several robots yet.`;

export function BenchmarksTab() {
  const at = useChoice(SET_GROUPS, (h) => (h === 'colour-fetch-4' ? 'task-fetch-10' : h));
  const info = setInfo(at)!, suite = useJson<Suite>(`r1/benchmarks/${at}.v1.json`);
  const s = suite && suite !== 'lost' ? suite : null, families = info.families, site = new URL(BASE, window.location.href).href;
  const mine = families.find((f) => f === 'planning' || f === 'control' || f === 'localisation');
  const spec: ExperimentSpec | null = mine && info.world ? { ...defaultSpec(mine), title: `${setName(at)}: ${MEASURED[mine]}`, world: info.world, scenarios: { kind: 'suite', id: at, version: 1 } } : null;
  const boards = families.filter((f) => f !== 'multirobot' && f !== 'fulltask');
  return <SetPages groups={SET_GROUPS} at={at} what="Sets of routes">
    <section data-testid={`suite-${at}`} aria-labelledby="set-name">
      <h2 id="set-name">{setName(at)}</h2>
      <p className="tl-says">{SETS[at].says}</p>
      <SetMap id={at} />
      <dl className="tl-facts" data-testid="bench-v1">
        <div><dt>Used for</dt><dd>{list(families.map((f) => FAMILY_LABEL[f]))}</dd></div>
        <div><dt>How hard they are</dt><dd>{s ? <>{s.tiers.counts.easy} easy, {s.tiers.counts.medium} medium and {s.tiers.counts.hard} hard, judged by {list(s.tiers.features.map((f) => FEATURE[f] ?? f.replace(/_/g, ' ')))}.</> : '…'}</dd></div>
        <div><dt>Kept back</dt><dd data-testid="bench-kept">{s ? kept(s.held_out.n, boards.length > 0) : '…'}</dd></div>
        <div><dt>The set itself</dt><dd><a href={`${GEN}benchmarks/${at}.v1.json`} download>{at}.v1.json</a>, and <a href={`${REPO_BLOB_URL}docs/bench/v1/${at}.md`}>its datasheet</a>. It never changes: a change would be a new version.</dd></div>
      </dl>
      <p className="rs-buttons tl-onward">
        {boards.map((f) => <a key={f} className="cl-link" href={`${BASE}?view=workbench&tab=leaderboard#board-${at}-${f}`}>{boards.length > 1 ? `Results: ${KIND[f].toLowerCase()}` : 'How each method did'}</a>)}
        {(IN_ROS2[at] ?? []).map((f) => <a key={f} className="cl-link" href={`${BASE}?view=workbench&tab=gap#gap-${at}-${f}`}>The same routes in ROS 2</a>)}
        {spec && <a className="cl-link" href={experimentSetup(spec, site)}>Try your own comparison on them</a>}
        {at === 'multi-depot-30' && <a className="cl-link" href={`${BASE}?view=workbench&tab=fleet`}>Send a fleet yourself</a>}
        {at === 'task-fetch-10' && <a className="cl-link" href={`${BASE}?view=play&game=fetch_colour&colour=red&race=nav2`}>Race ROS 2 for the red rod</a>}
      </p>
      <References suite={at} />
    </section>
  </SetPages>;
}

/** The builder, filled with a set but not running yet (an experiment link would start at once). */
function experimentSetup(spec: ExperimentSpec, site: string): string {
  return `${site}?view=workbench&tab=experiments&set=${(spec.scenarios as { id: string }).id}&for=${spec.family}`;
}
