// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: Recordings (?view=research). Every drive recorded from COCO's ROS 2 software in Gazebo as one small mark in its
 * test, so that a page shows them all at once, failures included. `&case=<test>` is one test: its drives with a line each,
 * what they showed, and what we still do not know.
 */
import { useEffect } from 'react';
import { evidenceHref } from '../learn/evidence';
import { checked, Marks, runHref, Sentences, Sign, useGroups } from './parts';
import { linesOf, runsOf, SEARCHES, testOf, TESTS, type CaseGroup, type Run, type TestId } from './recordings';
import '../workbench/tools.css';

const BASE = import.meta.env.BASE_URL;
/** "3 of 5", counting only what is counted. */
export function tally(runs: readonly Run[]): string | null {
  const counted = runs.filter((r) => r.outcome === 'ok' || r.outcome === 'not');
  return counted.length ? `${counted.filter((r) => r.outcome === 'ok').length} of ${counted.length}` : null;
}
/** What these drives answered, although none of them was made for it. */
const QUESTIONS: readonly { id: string; name: string; says: string }[] = [
  { id: 'astar-myth', name: 'Does Nav2 find the same way as the textbook?', says: 'Its planner against ours, on one map of costs.' },
  { id: 'run15', name: 'What happened in run 15?', says: 'COCO had the thing in its hand and could not come home.' },
];

/** What the marks mean, but only those that are there. */
function Key({ runs }: { runs: readonly Run[] }) {
  const all = [['ok', 'It did what it was to do'], ['not', 'It did not'], ['void', 'Not counted: the test itself went wrong'], ['plain', 'A drive with no goal of its own']] as const, has = all.filter(([o]) => runs.some((r) => r.outcome === o));
  return has.length > 1 ? <ul className="rc-key">{has.map(([o, says]) => <li key={o}><Sign outcome={o} />{says}</li>)}</ul> : null;
}
function Rows({ test, runs }: { test: TestId; runs: readonly Run[] }) {
  return <div className="rc-rows">{testOf(test)!.rows.map((row) => { const own = runs.filter((r) => r.row === row), lines = linesOf(test, own); return <div key={row} className="rc-row" data-lone={lines.length === 1 || undefined}>
    <h3>{row}</h3>
    <div>{lines.map((l) => <div key={l.name} className="rc-line">{l.name && <b>{l.name}</b>}<Marks runs={l.runs} />{tally(l.runs) && <span>{tally(l.runs)}</span>}</div>)}</div>
  </div>; })}</div>;
}

function Library({ groups }: { groups: readonly CaseGroup[] }) {
  const runs = runsOf(groups);
  return <>
    <div className="rs-top"><p className="rs-up"><a href={`${BASE}?view=workbench`}>Research</a></p><h1>Recordings</h1>
      <p>{runs.length} drives of COCO’s ROS&nbsp;2 software in the Gazebo simulator, the good ones and the bad ones. Each mark is one drive. Open it to watch it again.</p>
      <Key runs={runs} />
    </div>
    {TESTS.map((t) => <section key={t.id} className="rs-group rc-test" aria-labelledby={t.id} data-testid={`test-${t.id}`}>
      <div><h2 id={t.id}>{t.title}</h2><p>{t.says}</p><p><a href={`${BASE}?view=research&case=${t.id}`}>What it showed</a></p></div>
      <Rows test={t.id} runs={runs.filter((r) => r.test === t.id)} />
    </section>)}
    <section className="rs-group" aria-labelledby="rc-more"><h2 id="rc-more">What else they answered</h2>
      <ul className="rs-list">{QUESTIONS.map((q) => <li key={q.id}><a href={`${BASE}?view=research&case=${q.id}`}><span className="rs-q">{q.name}</span><span className="rs-says">{q.says}</span></a></li>)}</ul>
    </section>
    <section className="rs-group" aria-labelledby="rc-search"><h2 id="rc-search">Searches, square by square</h2>
      <ul className="rs-list" data-testid="recorded-runs">{SEARCHES.map((s) => <li key={s.id}><a href={`${BASE}?view=research&replay=${s.id}`}><span className="rs-q">{s.name}</span><span className="rs-says">{s.says}</span></a></li>)}</ul>
    </section>
  </>;
}

/** The maps of the two tours as the mapping programs drew them, with their scores (Lab 3). */
function Maps({ of }: { of: readonly Record<string, unknown>[] }) {
  return <section className="rs-group" aria-labelledby="rc-maps" data-testid="backends"><h2 id="rc-maps">The maps they drew</h2><div className="rs-scroll" role="region" aria-label="The table of maps" tabIndex={0}>
    <table className="rs-table"><thead><tr><th>Program</th><th>Tour</th><th>May recognise places</th><th>Score of its map</th><th>Its place was off by</th></tr></thead>
      <tbody>{of.map((b, i) => <tr key={i}><td>{b.backend === 'cartographer' ? 'Cartographer' : 'slam_toolbox'}</td><td>{b.drive === 's1_tour' ? 'first' : 'second'}</td><td>{b['loop closure'] === 'on' ? 'yes' : 'no'}</td><td>{Math.round(100 * Number(b['map F1']))} of 100</td><td>{(100 * Number(b['ATE RMSE (m)'])).toFixed(0)} cm</td></tr>)}</tbody></table>
  </div></section>;
}

function OneTest({ group, groups }: { group: CaseGroup; groups: readonly CaseGroup[] }) {
  const test = testOf(group.id), question = QUESTIONS.find((q) => q.id === group.id), every = runsOf(groups);
  const runs = test ? every.filter((r) => r.test === test.id) : every.filter((r) => group.members?.includes(r.id));
  return <>
    <div className="rs-top"><p className="rs-up"><a href={`${BASE}?view=research`}>Recordings</a></p><h1>{test?.title ?? question?.name ?? group.title}</h1><p>{test?.says ?? question?.says}</p>{test && <Key runs={runs} />}</div>
    {test && <section className="rc-whole" aria-labelledby="rc-glance"><h2 id="rc-glance" className="cl-sr">All drives at a glance</h2><Rows test={test.id} runs={runs} /></section>}
    {!!group.explain?.length && <section className="rs-group" aria-labelledby="rc-said"><h2 id="rc-said">What it showed</h2><Sentences of={checked(group.explain)} testId="explain" /></section>}
    {!!group.unresolved?.length && <section className="rs-group" aria-labelledby="rc-open"><h2 id="rc-open">What we do not know</h2><Sentences of={checked(group.unresolved)} testId="unresolved" /></section>}
    {!!group.backends?.length && <Maps of={group.backends} />}
    <section className="rs-group" aria-labelledby="rc-each"><h2 id="rc-each">The drives</h2>
      <ul className="rs-list" data-testid="casefile-list">{runs.map((r) => <li key={r.id}><a href={runHref(r.id)}><span className="rs-q">{r.name}</span><span className="rs-says">{r.says}</span></a></li>)}</ul>
    </section>
    <p className="rs-next" data-testid="results-links">More about it in our results: {group.results_resolved?.map((r, i) => <span key={r}>{i > 0 && ', '}<a href={evidenceHref(r)} target="_blank" rel="noreferrer">{r.split(' > ').at(-1)}</a></span>)}</p>
  </>;
}

export function Recordings() {
  const id = new URLSearchParams(window.location.search).get('case'), [groups, failed] = useGroups(), group = id ? groups?.find((g) => g.id === id) : undefined;
  const title = group ? testOf(group.id)?.title ?? QUESTIONS.find((q) => q.id === group.id)?.name ?? group.title : 'Recordings';
  useEffect(() => { document.title = `${title} · COCO Lab`; }, [title]);
  return <main className="rs" data-testid={group ? 'casefile-group' : 'casefiles'} data-group={group?.id}>
    {!groups ? <><div className="rs-top"><h1>Recordings</h1>{!failed && <p role="status">The list is loading.</p>}</div>{failed && <><p className="tl-wrong" role="alert">The list did not load.</p><p className="rs-buttons"><button type="button" className="cl-btn" onClick={() => window.location.reload()}>Load the page again</button></p></>}</>
      : group ? <OneTest group={group} groups={groups} /> : <>{id && <p className="tl-wrong" role="alert">There is no test with this name. Here are all of them.</p>}<Library groups={groups} /></>}
  </main>;
}
