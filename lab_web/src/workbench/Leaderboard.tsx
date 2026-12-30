// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * R2.6: the COCO-Bench leaderboard (generated/r2/leaderboard.json: ranked by tools/r2/leaderboard.py from
 * leaderboard/results/ at every build). One table per set of routes and kind of job; only deterministic measures rank;
 * compute time is per device and never ranks. V9: one table at a time, chosen in the margin; each method's row opens to
 * the rest: how it did by difficulty, which routes it failed, how it was checked, its code, and its runs in ROS 2.
 */
import { Fragment, useRef, useState } from 'react';
import { REPO_BLOB_URL } from '../../site.config';
import { inWords } from '../design/EvidenceLabel';
import { useNarrow } from '../design/useMedia';
import { Lost } from '../design/Lost';
import { fmt } from './charts';
import { KIND, SETS, SetPages, setName, useChoice, useJson, type Choices } from './sets';
import { STOPS, type Family } from './spec';

const BASE = import.meta.env.BASE_URL;

interface Q { n: number; median: number | null; q1: number | null; q3: number | null }
interface Score {
  n: number; successes: number; success_rate: number | null; wilson95: [number, number] | null;
  path_ratio?: Q; expansions?: Q; min_clearance_m?: Q; time_s?: Q; final_err_xy_m?: Q; mean_err_xy_m?: Q; contacts?: number;
  compute_ms: Q; failures: { scenario: string; scenario_index: number; status: string }[];
}
interface Tier { n: number; successes: number; wilson95: [number, number] | null }
interface Part { score: Score; worst: { scenario_index: number; scenario: string; why: string } | null; digest: string; scenarios: number; merge_base?: string; tiers?: Record<'easy' | 'medium' | 'hard', Tier> }
interface Entry {
  entry: { suite: string; name: string; kind: 'submission' | 'builtin'; family: string; reference?: string | null; display_name: string; author: string; description: string; licence: string; paper: string | null; code_path: string; code_sha256: string | null };
  public: Part; held_out: Part; versions: Record<string, number | string>; checks: { deterministic: boolean; contract_problems: number; clamped_outputs: number };
  host?: { cpu?: string; python?: string; workers?: number };
  verification?: Verification;
  stack?: { label: string; rows: { metric: string; model: string; stack: string; gap: string }[]; source: string };
}
interface Index { boards: Record<string, Entry[]>; verifier: number }

/** V3 (Gautham, 2026-12-01): how much of an entry is run again when something changes that it depends on, and the weekly full run. */
export interface Verification { per_change: 'full' | 'sample'; checked: number | null; total: number | null; weekly_full: boolean }
export function verificationText(v: Verification): string {
  // (tools/r2/reverify_plan.py: not at every change, but at one that touches this entry)
  const runs = v.per_change === 'sample' ? `${v.checked} of its ${v.total} runs are` : `${v.total ? `All ${v.total} runs are` : 'All its runs are'}`;
  return `${runs} done again whenever its routes, its floor, its file or the version of the model or the verifier changes${v.weekly_full ? `, and ${v.per_change === 'sample' ? 'all of them' : 'all'} once a week` : ''}.`;
}

type Column = { key: keyof Score; label: string; says?: string; digits: number };
const COLUMNS: Record<string, Column[]> = {
  planning: [{ key: 'path_ratio', label: 'Path length', says: 'against the shortest from square to square', digits: 3 }, { key: 'min_clearance_m', label: 'Least room', says: 'beside COCO’s body, m, more is better', digits: 2 }, { key: 'expansions', label: 'Squares checked', says: 'less is better', digits: 0 }],
  // R3.2: contacts beside success -- a driver that pushes through others can still arrive
  control: [{ key: 'time_s', label: 'Time', says: 's, less is better', digits: 1 }, { key: 'min_clearance_m', label: 'Least room', says: 'beside COCO’s body, m, more is better', digits: 2 }, { key: 'contacts', label: 'Stopped by something', says: 'times in all, less is better', digits: 0 }],
  localisation: [{ key: 'final_err_xy_m', label: 'Off at the end', says: 'm, less is better', digits: 2 }, { key: 'mean_err_xy_m', label: 'Off on the way', says: 'm, less is better', digits: 2 }],
};
/** What decides the place: tools/r2/leaderboard.py ranks, this says it. */
export const RULE: Record<string, string> = {
  planning: 'The method that found a path on the most routes comes first. If that is equal, the shorter path counts, then more room beside COCO, then fewer squares checked.',
  control: 'The method that arrived most often comes first. If that is equal, the shorter time counts, then more room beside COCO.',
  localisation: 'The method that arrived most often, and knew where it was, comes first. If that is equal, the smaller error at the end counts.',
};
const MAKER = 'Gautham Anil';
const GOOD: Record<string, string> = { planning: 'found a path', control: 'arrived', localisation: 'arrived and knew where it was' };
/** A path against the shortest one from square to square, in words: 0.978 is "2.2% shorter". */
export const against = (ratio: number) => { const p = 100 * Math.abs(ratio - 1); return p < .05 ? 'the same' : `${p.toFixed(1)}% ${ratio < 1 ? 'shorter' : 'longer'}`; };
const value = (s: Score, c: Column) => {
  const v = typeof s[c.key] === 'number' ? s[c.key] as number : (s[c.key] as Q | undefined)?.median ?? null;
  return v === null ? '–' : c.key === 'path_ratio' ? against(v) : v.toLocaleString('en-US', { minimumFractionDigits: c.digits, maximumFractionDigits: c.digits });
};
const range = (s: Score) => (s.wilson95 ? `${(s.wilson95[0] * 100).toFixed(0)} to ${(s.wilson95[1] * 100).toFixed(0)}%` : '');

const choices = (idx: Index): Choices[] => (['planning', 'control', 'localisation'] as Family[]).map((fam) => ({ title: KIND[fam],
  items: Object.keys(SETS).filter((s) => idx.boards[`${s}:${fam}`]).map((s) => ({ id: `board-${s}-${fam}`, label: setName(s) })) })).filter((g) => g.items.length);

export function LeaderboardTab() {
  const idx = useJson<Index>('r2/leaderboard.json');
  if (idx === null) return <p className="rs-note" role="status">Loading the results…</p>;
  if (idx === 'lost') return <Lost>The results did not load.</Lost>;
  if (!Object.keys(idx.boards).length) return <p className="rs-note">Nobody has sent in a method yet. <a href={`${REPO_BLOB_URL}leaderboard/CONTRIBUTING.md`}>How to add yours</a></p>;
  return <div data-testid="leaderboard"><Boards idx={idx} /></div>;
}

function Boards({ idx }: { idx: Index }) {
  const groups = choices(idx), at = useChoice(groups), [, suite, fam] = /^board-(.+)-([a-z]+)$/.exec(at)!;
  const entries = idx.boards[`${suite}:${fam}`], cols = COLUMNS[fam], n = entries[0].public.score.n;
  const add = useRef<HTMLDetailsElement>(null);
  let place = 0;
  return <SetPages groups={groups} at={at} what="Sets of routes">
    <section key={at} aria-labelledby="set-name">
      <h2 id="set-name">{KIND[fam as Family]}: {setName(suite).replace(/^(All|Long|Tight|A|The|Many|Forklifts|From|Unknown|Picked) /, (w) => w.toLowerCase())}</h2>
      <p className="tl-says">{SETS[suite]?.says} <a href={`${BASE}?view=workbench&tab=benchmarks#${suite}`}>See the routes on the map</a></p>
      <p className="rs-note">{RULE[fam]}{fam === 'control' && ` ${STOPS}`}</p>
      <p className="rs-buttons"><button type="button" className="tl-plain" onClick={() => { const d = add.current!; d.open = true; d.scrollIntoView({ block: 'start' }); }}>Add your own method</button></p>
      <table className="rs-table tl-ranking" data-testid={at}>
        <thead><tr><th scope="col"><span className="cl-sr">Place</span></th><th scope="col">Method</th><th scope="col">{GOOD[fam][0].toUpperCase() + GOOD[fam].slice(1)}<small>of {n}</small></th>
          {cols.map((c, i) => <th key={c.key} scope="col" className={i ? 'tl-side' : undefined}>{c.label}{c.says && <small>{c.says}</small>}</th>)}
          <th scope="col" className="tl-side">On new routes<small>it had not seen</small></th><th scope="col"><span className="cl-sr">More</span></th></tr></thead>
        <tbody>{entries.map((e) => <Row key={e.entry.name} e={e} place={e.entry.reference ? null : ++place} cols={cols} good={GOOD[fam]} />)}</tbody>
      </table>
      <p className="rs-note">Numbers are medians; the small range is the 95% interval.{fam === 'control' && ' Time and least room count only the drives that arrived, so a method that arrives on fewer and shorter routes can look quicker.'}{fam === 'planning' && ' They count the routes on which a method found a path.'}{fam === 'planning' && ' On each route the path is measured against the shortest one that goes from square to square. A method that cuts across the squares can be shorter still.'} COCO’s browser model did all of these runs.</p>
      <details className="rs-fold" data-testid="lb-submit" ref={add}><summary>Add your own method</summary><div className="tl-in"><ol className="tl-steps">
        <li>Write a planner, a controller or a localiser. <a href={`${BASE}?view=workbench&tab=studio`}>The editor</a> has a starter for each.</li>
        <li>Choose the set of routes it is for, from the list on this page.</li>
        <li>Open a pull request that adds <code>leaderboard/submissions/{suite}/&lt;name&gt;/</code> with <code>algorithm.py</code>, <code>meta.yaml</code> and <code>summary.json</code>.</li>
        <li>The project runs it again, twice and without a network, on these routes and on new ones drawn for your pull request. When the numbers agree, a maintainer merges it.</li>
      </ol><p><a className="cl-link" href={`${REPO_BLOB_URL}leaderboard/CONTRIBUTING.md`}>Read the full guide</a></p></div></details>
    </section>
  </SetPages>;
}

/**
 * What an entry's own file says wrong about itself. The file stays as it is, because the stored runs carry its checksum (Gautham, 2026-12-30), so it is
 * put right here: the comment in Theta*'s file says "as the grid planners price each step" (docs/v8.0.1/checks/planners.py).
 */
export const CORRECTED: Record<string, string> = {
  'depot-nav-100/theta_star': 'It takes the mean of both squares. The planners that go from square to square, such as A* and Dijkstra, take the square that is entered. The comment in its file, that both do the same, is wrong.',
};

function Row({ e, place, cols, good }: { e: Entry; place: number | null; cols: Column[]; good: string }) {
  const [open, setOpen] = useState(false), narrow = useNarrow();
  const s = e.public.score, h = e.held_out.score, sub = e.entry.kind === 'submission', worst = e.public.worst, t = e.public.tiers;
  const studio = `${BASE}?view=workbench&tab=studio&entry=${encodeURIComponent(`${e.entry.suite}/${e.entry.name}`)}`, id = `more-${e.entry.name}`;
  return <>
    <tr data-testid={`entry-${e.entry.name}`} className={place === null ? 'tl-aside' : undefined}>
      <td className="tl-place">{place ?? '–'}</td>
      <th scope="row">{e.entry.display_name}<small>{sub ? `sent in by ${e.entry.author}${e.entry.author === MAKER ? ', who made COCO Lab' : ''}` : place === null ? 'for comparison, not placed' : 'built into COCO Lab'}</small></th>
      <td>{s.successes}<small>{range(s)}</small></td>
      {cols.map((c, i) => <td key={c.key} className={i ? 'tl-side' : undefined}>{value(s, c)}</td>)}
      <td className="tl-side">{h.successes} of {h.n}</td>
      <td className="tl-act"><button type="button" className="tl-plain" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>{open ? 'Less' : 'More'}<span className="cl-sr"> about {e.entry.display_name}</span></button></td>
    </tr>
    <tr id={id} className="tl-opened" hidden={!open}><td /><td colSpan={narrow ? 4 : cols.length + 4}>
      {e.entry.reference && <p data-testid="lb-reference-note">{e.entry.reference}</p>}
      <dl className="tl-facts">
        {cols.slice(1).map((c) => <div key={c.key} className="tl-small"><dt>{c.label}{c.says && ` (${c.says})`}</dt><dd>{value(s, c)}</dd></div>)}
        <div className="tl-small"><dt>On new routes</dt><dd>{h.successes} of {h.n}</dd></div>
        {CORRECTED[`${e.entry.suite}/${e.entry.name}`] && <div><dt>What a step costs</dt><dd data-testid="lb-corrected">{CORRECTED[`${e.entry.suite}/${e.entry.name}`]}</dd></div>}
        {t && <div><dt>By difficulty</dt><dd data-testid="lb-tiers">{(['easy', 'medium', 'hard'] as const).map((k) => `${t[k].successes} of ${t[k].n} ${k}`).join(', ')}</dd></div>}
        {s.failures.length > 0 && <div><dt>Not on</dt><dd>{s.failures.slice(0, 50).map((f, i) => <Fragment key={f.scenario}>{i > 0 && ', '}{f.scenario} <span className="tl-quiet">({f.status.replace(/_/g, ' ')})</span></Fragment>)}</dd></div>}
        <div><dt>Thinking time</dt><dd>{fmt(s.compute_ms.median, 2)} ms, {e.host?.cpu?.replace(/\s+/g, ' ') ?? 'on a computer we did not record'}. It does not count, because it depends on the computer.</dd></div>
        {e.verification && <div><dt>How it is checked</dt><dd data-testid="lb-verification">{verificationText(e.verification)}</dd></div>}
        <div><dt>Whose it is</dt><dd>{e.entry.author}, {e.entry.licence}{e.entry.paper?.startsWith('https://') && <>, <a href={e.entry.paper} rel="noopener noreferrer">the paper</a></>}</dd></div>
      </dl>
      <p className="rs-buttons"><a className="cl-link" href={`${REPO_BLOB_URL}${e.entry.code_path}`}>Read its code</a>
        {sub && <a className="cl-link" href={studio}>Run it yourself</a>}
        {sub && worst && <a className="cl-link" href={`${studio}&scenario=${worst.scenario_index}`}>See its worst run<span className="cl-sr">: {worst.scenario}, {worst.why}</span></a>}</p>
      {e.stack && <><h3>The same file as a ROS 2 node</h3><p>{e.stack.label}.</p>
        <dl className="tl-facts">{e.stack.rows.map((r) => <div key={r.metric}><dt>{r.metric}</dt><dd>{[['Browser model', r.model], ['ROS 2', r.stack], ['Difference', r.gap]].filter((x) => x[1] !== '—').map(([k, v]) => <span key={k} className="tl-of"><span className="tl-quiet">{k}</span> {v}</span>)}</dd></div>)}</dl>
        <p className="rs-note">{inWords(e.stack.source)}</p></>}
      <p className="cl-sr">{s.successes} of {s.n} {good}.</p>
    </td></tr>
  </>;
}
