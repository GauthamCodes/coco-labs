// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: one question, answered. The answer comes from runs worked out beforehand with the same code (docs/v9/data/answers);
 * the page draws every one of them. "Run it again here" repeats them in this browser and holds each new run against the
 * stored one: its outcome, its hash chain and every number must be the same. Under that: how sure the answer is, how it
 * was tested, the same routes in ROS 2, and every run with a link that replays it.
 */
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { REPO_BLOB_URL } from '../../site.config';
import { chance, NUMBERS, WORDS, type Numbers } from './answers';
import { compareHrefFor } from './compare_link';
import { downloadExport, saveBytes } from './exports';
import { drawn, Mark, PairChart, type Pair } from './PairChart';
import type { PlanInfo, RunRecord } from './pool';
import type { questionFor } from './questions';
import { QUESTIONS } from './questions';
import { GROUPS, questionHref } from './ResearchHome';
import type { Summary } from './Results';
import { runCount, SUCCESS_MEANS, worldId } from './spec';
import { hostInfo, onPhone, sameRun, useExperiment } from './useExperiment';
import './pages.css';

const Results = lazy(() => import('./Results').then((m) => ({ default: m.Results })));
const BASE = import.meta.env.BASE_URL;
/** A number to read: whole when it is large, two decimals when it is small. */
const N = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: Math.abs(v) >= 1000 ? 0 : 2 });
type Question = ReturnType<typeof questionFor>;
interface Stored { plan: PlanInfo; summary: Summary; records: RunRecord[] }
interface GapPair { n: number; label: string; confusion: { both: number; model_only: number; stack_only: number } }

const HREF = (id: string) => new URL(questionHref(id), window.location.href).href;

/** The other questions, in the margin of a wide screen. */
function Margin({ id }: { id: string }) {
  return <div className="rs-margin">
    <p className="rs-up"><a href={`${BASE}?view=workbench`}>All questions</a></p>
    <nav aria-label="Questions">{GROUPS.map((g) => <div key={g.id}><b>{g.title}</b><ul>{g.ids.map((x) => <li key={x}>
      <a href={questionHref(x)} aria-current={x === id ? 'page' : undefined}>{QUESTIONS.find((q) => q.id === x)!.question}</a></li>)}</ul></div>)}</nav>
  </div>;
}

/** The two methods and the chosen route's numbers: the chart's key and its reading, in one line. */
function Reading({ q, names, pairs, at, onAt, stored }: { q: Question; names: [string, string]; pairs: readonly Pair[]; at: number; onAt: (i: number) => void; stored: Stored | null }) {
  const w = WORDS[q.id], [scenario, a, b, okA, okB] = pairs[at];
  const run = stored?.records.find((r) => r.scenario_index === scenario);
  const one = (which: 'a' | 'b', name: string, v: number | null, ok: 0 | 1) => <span className="rs-read">
    <svg width="16" height="16" aria-hidden="true"><Mark which={which} ok={ok === 1} x={8} y={8} r={5} /></svg>
    <b>{name}</b> {v === null ? 'no number' : w.said(v)}{ok ? '' : ', did not finish'}</span>;
  const step = (to: number, name: string, d: string) => <button type="button" className="rs-step" aria-label={name} disabled={to < 0 || to >= pairs.length} onClick={() => onAt(to)}>
    <svg width="12" height="16" viewBox="0 0 12 16" aria-hidden="true"><path d={d} /></svg></button>;
  return <div className="rs-reading">
    <div className="rs-route">{step(at - 1, 'The column before', 'M9 2 3 8l6 6')}<b>Route {scenario + 1}</b>{step(at + 1, 'The next column', 'm3 2 6 6-6 6')}</div>
    <p>{one('a', names[0], a, okA)}{one('b', names[1], b, okB)}</p>
    <a className="cl-link" href={compareHrefFor(q.spec, run ?? { index: scenario, fail_tick: null, success: true } as RunRecord)} data-testid="rs-watch">{w.watch}</a>
  </div>;
}

const time = (s: number) => (s < 90 ? `${Math.max(5, Math.round(s / 5) * 5)} seconds` : `${Math.round(s / 60)} minutes`);

/** Repeat the stored runs here and hold each one against the stored one. */
function Again({ q, x, stored, order, onChecked }: { q: Question; x: ReturnType<typeof useExperiment>; stored: Stored | null; order: number[]; onChecked: (routes: ReadonlySet<number>) => void }) {
  const n = runCount(q.spec), [stopped, setStopped] = useState(false), began = useRef(0);
  const want = useMemo(() => new Map(stored?.records.map((r) => [r.index, r])), [stored]);
  const differ = useMemo(() => x.records.filter((r) => { const w = want.get(r.index); return !w || !sameRun(r, w); }), [x.records, want]);
  useEffect(() => {
    const seen = new Map<number, number>();
    for (const r of x.records) if (!differ.includes(r)) seen.set(r.scenario_index, (seen.get(r.scenario_index) ?? 0) + 1);
    onChecked(new Set([...seen].filter(([, k]) => k === 2).map(([s]) => s)));
    if (x.records.length && !began.current) began.current = performance.now();
  }, [x.records, differ, onChecked]);
  const start = () => { setStopped(false); began.current = 0; void x.run(q.spec, { order }); };
  /** What is left, from how long each stored run took: a long search counts for more than a short one. */
  const left = () => {
    const work = (r?: RunRecord) => Number(r?.metrics.compute_ms ?? 1), all = [...want.values()].reduce((s, r) => s + work(r), 0);
    const done = x.records.reduce((s, r) => s + work(want.get(r.index)), 0);
    return began.current && done > all * .05 ? ((performance.now() - began.current) / 1000) * (all - done) / done : null;
  };
  const done = x.records.length, same = done - differ.length, all = !x.running && done === n && !differ.length && x.summary?.digest === stored?.summary.digest;
  if (!x.running && !done && !x.error) return <div className="rs-again">
    <button type="button" className="cl-btn" onClick={start} disabled={!stored} data-testid="rs-again-start">Run it again here</button>
    <p>Your browser repeats all {n} runs{took(q.id)}. Each one has to come out exactly the same.</p>
  </div>;
  const wait = left();
  return <div className="rs-again">
    <div className="rs-bar" role="progressbar" aria-label="Runs repeated" aria-valuemin={0} aria-valuemax={n} aria-valuenow={done}><span style={{ width: `${(100 * done) / n}%` }} /></div>
    <p role="status" data-testid="rs-again-says">{x.error ? <><b>It stopped.</b> {x.error}</>
      : differ.length > 0 ? <><b>{differ.length} of {done} came out differently here.</b> That should not happen. Please report it: run {differ.slice(0, 5).map((r) => r.index).join(', ')}.</>
        : all ? <><b>All {n} came out exactly the same.</b> The answer is now your own result too.</>
          : done === 0 ? <><b>Starting COCO’s model.</b> The first time, your browser downloads it.</>
            : <><b>{same} of {n} done, all exactly the same.</b>{stopped ? ' You stopped it here.' : x.progress?.paused ? ' It is paused.' : wait === null ? '' : ` About ${time(wait)} left.`}</>}</p>
    <div className="rs-buttons">
      {x.progress && <><button type="button" className="cl-btn cl-btn--line" onClick={() => (x.progress?.paused ? x.resume() : x.pause())}>{x.progress.paused ? 'Go on' : 'Pause'}</button>
        <button type="button" className="cl-btn cl-btn--line" onClick={() => { setStopped(true); void x.stop(q.spec); }}>Stop here</button></>}
      {!x.running && !all && <button type="button" className="cl-btn cl-btn--line" onClick={start}>Start over</button>}
      {!x.running && x.summary && <button type="button" className="cl-btn cl-btn--line" onClick={() => void downloadExport(x.getPool(), q.spec, x.records, hostInfo(x.getPool().size), false)}>Download your runs</button>}
    </div>
    {x.summary && <p className="rs-note">Digest <code data-testid="wb-digest">{x.summary.digest.slice(0, 16)}…</code>{all ? ', the same as the stored runs’' : ''}</p>}
  </div>;
}
/** How long it took in a browser here (docs/v9/data/answers/browser_time.json), as part of a sentence. */
const took = (id: string) => { const s = (NUMBERS[id] as Numbers & { browser_s?: number }).browser_s; return s ? ` in about ${time(s * (onPhone() ? 2 : 1))}` : ''; };

const power = (p: number) => { const [m, e] = p.toExponential(1).split('e'); return <>{m} × 10<sup>{e.replace('-', '−')}</sup></>; };

function Sure({ q, d, names, stored }: { q: Question; d: Numbers; names: [string, string]; stored: Stored | null }) {
  const groups = stored?.summary.groups;
  const half = (i: number) => { const m = groups?.[i].metrics[q.metric]; return m && m.q1 !== null && m.q3 !== null ? `${N(m.q1)} to ${N(m.q3)}` : '…'; };
  const rate = (i: number) => { const s = groups?.[i].success; return s ? `${Math.round(s.low * 100)}% to ${Math.round(s.high * 100)}%` : '…'; };
  return <section className="rs-part" aria-labelledby="rs-sure">
    <h2 id="rs-sure">How sure is this?</h2>
    {d.p === null ? <p>On every route the two numbers were the same, so there is no difference to test. That holds for these {d.n} routes on this floor.</p>
      : <p>{d.p < .05 ? 'It is very unlikely to be luck.' : 'It could be luck.'} If the two were really equal, a difference as clear as this would come up {chance(d.p)}. That holds for these {d.n} routes on this floor, not for every robot everywhere.</p>}
    <div className="rs-scroll"><table className="rs-table">
      <thead><tr><td /><th scope="col">{names[0]}</th><th scope="col">{names[1]}</th></tr></thead>
      <tbody>
        <tr><th scope="row">On a typical route (the median)</th><td>{N(d.median[0])}</td><td>{N(d.median[1])}</td></tr>
        <tr><th scope="row">On the middle half of the routes</th><td>{half(0)}</td><td>{half(1)}</td></tr>
        <tr><th scope="row">Runs that succeeded</th><td>{d.ok[0]} of {d.n}</td><td>{d.ok[1]} of {d.n}</td></tr>
        <tr><th scope="row">Success to expect on more routes like these (95% interval)</th><td>{rate(0)}</td><td>{rate(1)}</td></tr>
      </tbody></table></div>
    <p className="rs-note">A run succeeds when {SUCCESS_MEANS[q.spec.family]}.{d.p !== null && <> The test is a paired Wilcoxon signed-rank test: p = {d.p < 1e-3 ? power(d.p) : d.p.toFixed(3)}{d.difference !== null && <>, estimated difference {N(d.difference)}</>}.</>}</p>
  </section>;
}

function InRos2({ q }: { q: Question }) {
  const pairs = WORDS[q.id].ros2, suite = q.spec.scenarios.kind === 'suite' ? q.spec.scenarios.id : '';
  const [rows, setRows] = useState<(GapPair & { name: string })[] | null>(null);
  useEffect(() => {
    if (!pairs) return;
    let on = true;
    void fetch(`${BASE}generated/r3/gap.json`, { credentials: 'omit' }).then((r) => (r.ok ? r.json() : null))
      .then((gap) => { const of = gap?.[q.spec.family]?.[suite]; if (on && of) setRows(pairs.filter(([key]) => of[key]).map(([key, name]) => ({ ...of[key], name }))); }).catch(() => {});
    return () => { on = false; };
  }, [q, pairs, suite]);
  if (!pairs || !rows?.length) return null;
  return <section className="rs-part" aria-labelledby="rs-ros2">
    <h2 id="rs-ros2">The same routes in ROS 2</h2>
    <p>{rows[0].n} of these routes were also recorded in ROS 2 with the Gazebo simulator and Nav2, the navigation software that many real robots use. How often each one reached its goal:</p>
    <div className="rs-scroll"><table className="rs-table">
      <thead><tr><td /><th scope="col">Browser model</th><th scope="col">ROS 2 in Gazebo</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={r.label}><th scope="row">{r.name}</th><td>{r.confusion.both + r.confusion.model_only} of {r.n}</td><td>{r.confusion.both + r.confusion.stack_only} of {r.n}</td></tr>)}</tbody></table></div>
    <p><a href={`${BASE}?view=workbench&tab=gap#gap-${suite}-${q.spec.family}`}>See every comparison with ROS 2</a></p>
  </section>;
}

export function AnswerPage({ q }: { q: Question }) {
  const d = NUMBERS[q.id], w = WORDS[q.id], names = w.names ?? d.names;
  const [stored, setStored] = useState<Stored | null>(null), [lost, setLost] = useState(false);
  useEffect(() => {
    let on = true;
    fetch(`${BASE}generated/answers/${q.id}/answer.json`, { credentials: 'omit' }).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then((s: Stored) => { if (on) setStored(s); }).catch(() => { if (on) setLost(true); });
    return () => { on = false; };
  }, [q.id]);
  useEffect(() => { document.title = `${q.question} · COCO Lab`; }, [q]);
  const pairs = useMemo(() => drawn(d.pairs, w.difference), [d, w]);
  const [at, setAt] = useState(() => Math.floor(pairs.length / 2));
  const [checked, setChecked] = useState<ReadonlySet<number>>(new Set());
  const order = useMemo(() => pairs.flatMap((p) => [p[0], d.n + p[0]]), [pairs, d.n]);
  const [copied, setCopied] = useState('');
  const link = HREF(q.id), x = useExperiment();
  const spec = JSON.stringify(q.spec);
  const copy = async () => { try { await navigator.clipboard.writeText(link); setCopied('Copied.'); } catch { setCopied(link); } };
  const seen = useCallback((routes: ReadonlySet<number>) => setChecked(routes), []);
  const says = (p: Pair) => `Route ${p[0] + 1}: ${names[0]} ${p[1] === null ? 'no number' : w.said(p[1])}, ${names[1]} ${p[2] === null ? 'no number' : w.said(p[2])}`;
  const markdown = () => {
    const md = [`# ${q.question}`, '', `**${w.short(d)}** ${w.long(d)}`, '', `Tried on ${w.tried} ${d.runs} runs in COCO Lab's browser model (MODEL, no ROS 2). Digest ${d.digest}.`, '', link, '',
      `| | ${names[0]} | ${names[1]} |`, '| --- | --- | --- |', `| ${w.axis}, median | ${N(d.median[0])} | ${N(d.median[1])} |`, `| Runs that succeeded | ${d.ok[0]} of ${d.n} | ${d.ok[1]} of ${d.n} |`, ''];
    saveBytes(`coco-answer-${q.id}.md`, new TextEncoder().encode(md.join('\n')), 'text/markdown;charset=utf-8');
  };
  const next = QUESTIONS[(QUESTIONS.findIndex((x) => x.id === q.id) + 1) % QUESTIONS.length];

  return <main className="rs rs-spread" data-testid="workbench">
    <Margin id={q.id} />
    <article className="rs-answer" data-testid="research-answer">
      <div className="rs-first">
        <h1>{q.question}</h1>
        <div className="rs-said">
          <p className="rs-short">{w.short(d)}</p>
          <p data-testid="research-finding">{w.long(d)}</p>
        </div>
        <figure className="rs-figure">
          <PairChart pairs={pairs} axis={w.axis} at={at} onAt={setAt} says={says} difference={w.difference} checked={x.records.length ? checked : undefined} />
          <Reading q={q} names={names} pairs={pairs} at={at} onAt={setAt} stored={stored} />
          <figcaption>Each column is one route, {w.order}. {d.ok[0] + d.ok[1] < d.runs && 'A cross is a run that ended before its goal. '}Press a column to see its numbers.</figcaption>
        </figure>
        <Again q={q} x={x} stored={stored} order={order} onChecked={seen} />
      </div>
      <Sure q={q} d={d} names={names} stored={stored} />
      <section className="rs-part" aria-labelledby="rs-how">
        <h2 id="rs-how">How it was tested</h2>
        <p>{w.tried} Both methods got the same routes and the same settings, which makes {d.runs} runs.</p>
        <p>The runs are <a href={`${REPO_BLOB_URL.replace('/blob/', '/tree/')}docs/v9/data/answers/${q.id}`}>stored with the project</a>, with everything needed to repeat them. You can also <a href={`${BASE}?view=workbench&tab=experiments&question=${q.id}`}>change something and run your own version</a>.</p>
      </section>
      <InRos2 q={q} />
      <section className="rs-part" aria-labelledby="rs-runs">
        <h2 id="rs-runs">Every run</h2>
        {lost ? <p role="alert">The list of runs did not load. Reload the page to try again.</p>
          : <details className="rs-fold"><summary>All {d.runs} runs, and everything else that was measured</summary>
            {stored && <Suspense fallback={<p role="status">Opening the runs…</p>}><Results spec={q.spec} plan={stored.plan} records={stored.records} summary={stored.summary} compareHref={(r) => compareHrefFor(q.spec, r)}
              diagnose={(r) => x.getPool().diagnose(spec, worldId(q.spec), r)} inside /></Suspense>}
          </details>}
        <div className="rs-buttons rs-take">
          <button type="button" className="cl-btn cl-btn--line" onClick={() => void copy()}>Copy a link to this answer</button>
          <a className="cl-btn cl-btn--line" href={`${BASE}generated/answers/${q.id}/results.csv`} download={`coco-${q.id}.csv`}>Download the runs (CSV)</a>
          <button type="button" className="cl-btn cl-btn--line" onClick={markdown}>Save as text</button>
          <button type="button" className="cl-btn cl-btn--line" onClick={() => window.print()}>Print</button>
          {copied && <output className="rs-note">{copied}</output>}
        </div>
      </section>
      <p className="rs-next">Next question: <a href={questionHref(next.id)}>{next.question}</a></p>
    </article>
  </main>;
}
