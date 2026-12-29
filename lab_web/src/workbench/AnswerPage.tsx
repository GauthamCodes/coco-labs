// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: one question, answered. The answer comes from runs worked out beforehand with the same code (docs/v9/data/answers);
 * the page draws every one of them. "Run it again here" repeats them in this browser and holds each new run against the
 * stored one: its outcome, its hash chain and every number must be the same. Searches take seconds, so all of them are
 * repeated; a drive takes far longer to work out, so there it is the chosen one, or all of them on request. Under that:
 * how sure the answer is, how it was tested, the same routes in ROS 2, and every run with a link that replays it.
 */
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Scroll } from '../design/Scroll';
import { useNarrow } from '../design/useMedia';
import { Lost } from '../design/Lost';
import { REPO_BLOB_URL } from '../../site.config';
import { chance, leftOut, luck, NUMBERS, WORDS, type Counted, type Numbers } from './answers';
import { compareHrefFor } from './compare_link';
import { saveBytes } from './exports';
import { drawn, Mark, PairChart, type Pair } from './PairChart';
import type { PlanInfo, RunRecord } from './pool';
import type { questionFor } from './questions';
import { QUESTIONS } from './questions';
import { GROUPS, questionHref } from './ResearchHome';
import { addressFor } from '../publicPages';
import type { Summary } from './Results';
import { PICTURED, TwoPictures } from './TwoPictures';
import { runCount, SUCCESS_MEANS, worldId, type Family } from './spec';
import { onPhone, sameRun, useExperiment } from './useExperiment';
import './pages.css';

const Results = lazy(() => import('./Results').then((m) => ({ default: m.Results })));
const BASE = import.meta.env.BASE_URL;
/** A number to read: whole when it is large, two decimals when it is small. */
const N = (v: number) => v.toLocaleString('en-US', { minimumFractionDigits: v !== 0 && Math.abs(v) < 1 ? 2 : 0, maximumFractionDigits: Math.abs(v) >= 1000 ? 0 : 2 }).replace('-', '−');
/** No line may end between a number and its unit, or inside "ROS 2". */
const keep = (text: string) => text.replaceAll('ROS 2', 'ROS\u00a02').replace(/(\d) (cm|m|s|seconds)\b/g, '$1\u00a0$2');
type Question = ReturnType<typeof questionFor>;
interface Stored { plan: PlanInfo; summary: Summary; records: RunRecord[] }
interface GapPair { n: number; label: string; confusion: { both: number; model_only: number; stack_only: number } }
const big = (word: string) => word[0].toUpperCase() + word.slice(1);

/** The question that is told on another one's page, and keeps its own for every run behind it. */
const ALSO = { id: 'narrow-search', on: 'depot-search' } as const;
const HREF = (id: string) => new URL(addressFor(new URLSearchParams({ view: 'workbench', question: id })) ?? questionHref(id), window.location.href).href;

/** The other questions, in the margin of a wide screen. */
function Margin({ id }: { id: string }) {
  return <div className="rs-margin">
    <p className="rs-up"><a href={`${BASE}?view=workbench`}>All questions</a></p>
    <nav aria-label="Questions">{GROUPS.map((g) => <div key={g.id}><b>{g.title}</b><ul>{g.ids.map((x) => <li key={x}>
      <a href={questionHref(x)} aria-current={x === id ? 'page' : id === ALSO.id && x === ALSO.on ? true : undefined}>{QUESTIONS.find((q) => q.id === x)!.question}</a></li>)}</ul></div>)}</nav>
  </div>;
}

const WHY: Record<string, string> = { timeout: 'ran out of time', no_valid_control: 'saw no safe way on', failed_to_make_progress: 'got stuck', not_localised: 'wrong about where it was' };

/** The two methods and the chosen route's numbers: the chart's key and its reading, in one line. */
function Reading({ q, names, pairs, at, onAt, stored, tiny }: { tiny: boolean; q: Question; names: [string, string]; pairs: readonly Pair[]; at: number; onAt: (i: number) => void; stored: Stored | null }) {
  const w = WORDS[q.id], [scenario, a, b, okA, okB] = pairs[at];
  const [run, other] = stored?.records.filter((r) => r.scenario_index === scenario) ?? [];   // in the order of the two methods
  /** What ended a drive that did not make it, as its own record says. A stuck round says it in its number. */
  const lost = (r?: RunRecord) => (w.one === 'round' ? '' : `, ${WHY[r?.status ?? ''] ?? 'did not arrive'}`);
  const one = (which: 'a' | 'b', name: string, v: number | null, ok: 0 | 1, r?: RunRecord) => <span className="rs-read">
    <svg width="16" height="16" aria-hidden="true"><Mark which={which} ok={ok === 1} x={8} y={8} r={5} solid={tiny} /></svg>
    <span><b>{name}</b> {v === null ? 'no number' : w.said(v)}{ok ? '' : lost(r)}</span></span>;
  const step = (to: number, name: string, d: string) => <button type="button" className="rs-step" aria-label={name} disabled={to < 0 || to >= pairs.length} onClick={() => onAt(to)}>
    <svg width="12" height="16" viewBox="0 0 12 16" aria-hidden="true"><path d={d} /></svg></button>;
  return <div className="rs-reading">
    <div className="rs-route">{step(at - 1, 'The column before', 'M9 2 3 8l6 6')}<b>{big(w.one ?? 'route')} {scenario + 1}</b>{step(at + 1, 'The next column', 'm3 2 6 6-6 6')}</div>
    <p>{one('a', names[0], a, okA, run)}{one('b', names[1], b, okB, other)}</p>
    <a className="cl-link" href={compareHrefFor(q.spec, run ?? { index: scenario, fail_tick: null, success: true } as RunRecord)} data-testid="rs-watch">{w.watch}</a>
  </div>;
}

const time = (s: number) => (s < 90 ? `${Math.max(5, Math.round(s / 5) * 5)} seconds` : `${Math.round(s / 60)} minutes`);
/** Seconds since `on` became true, for a job that has nothing else to show while it works. */
function useClock(on: boolean) {
  const [s, setS] = useState(0);
  useEffect(() => {
    if (!on) return;
    const t0 = performance.now(); setS(0);
    const every = setInterval(() => setS(Math.round((performance.now() - t0) / 1000)), 1000);
    return () => clearInterval(every);
  }, [on]);
  return s;
}

/** Repeat the stored runs here and hold each one against the stored one. */
function Again({ q, x, stored, order, chosen, checked, onChecked }: {
  q: Question; x: ReturnType<typeof useExperiment>; stored: Stored | null; order: number[]; chosen: number; checked: ReadonlySet<number>; onChecked: (routes: ReadonlySet<number>, from?: 'new') => void;
}) {
  const w = WORDS[q.id], one = w.one ?? 'route', long = q.spec.family !== 'planning', all = runCount(q.spec);
  const [asked, setAsked] = useState<number[]>([]), [stopped, setStopped] = useState(false), began = useRef(0);
  const n = asked.length, whole = n === all;
  const want = useMemo(() => new Map(stored?.records.map((r) => [r.index, r])), [stored]);
  const differ = useMemo(() => x.records.filter((r) => { const s = want.get(r.index); return !s || !sameRun(r, s); }), [x.records, want]);
  useEffect(() => {
    const seen = new Map<number, number>();
    for (const r of x.records) if (!differ.includes(r)) seen.set(r.scenario_index, (seen.get(r.scenario_index) ?? 0) + 1);
    onChecked(new Set([...seen].filter(([, k]) => k === 2).map(([s]) => s)));
    if (x.records.length && !began.current) began.current = performance.now();
  }, [x.records, differ, onChecked]);
  const start = (runs: number[]) => {
    setStopped(false); setAsked(runs); began.current = 0;
    if (runs.length === all) onChecked(new Set(), 'new');
    void x.run(q.spec, { order: runs });
  };
  /** What is left, from how long each stored run took: a long search counts for more than a short one. */
  const left = () => {
    const work = (r?: RunRecord) => Number(r?.metrics.compute_ms ?? 1), whole = [...want.values()].reduce((s, r) => s + work(r), 0);
    const done = x.records.reduce((s, r) => s + work(want.get(r.index)), 0);
    return began.current && done > whole * .05 ? ((performance.now() - began.current) / 1000) * (whole - done) / done : null;
  };
  const done = x.records.length, same = done - differ.length, complete = !x.running && n > 0 && done === n && !differ.length && (!whole || x.summary?.digest === stored?.summary.digest);
  const driving = x.running && !whole && (x.progress?.running ?? 0) > 0, clock = useClock(driving), wait = whole ? left() : null;
  const two = [chosen, order.length / 2 + chosen], started = x.running || done > 0 || !!x.error;
  return <div className="rs-again">
    {started && <>
      <div className="rs-bar" role="progressbar" aria-label="Runs repeated" aria-valuemin={0} aria-valuemax={n} aria-valuenow={done}><span style={{ width: `${(100 * done) / Math.max(1, n)}%` }} /></div>
      <p role="status" data-testid="rs-again-says">{x.error ? <><b>It stopped.</b> {x.error}</>
        : differ.length > 0 ? <><b>{differ.length} of {done} came out differently here.</b> That should not happen. Please report it: run {differ.slice(0, 5).map((r) => r.index).join(', ')}.</>
          : complete ? (whole ? <><b>All {n} came out exactly the same.</b> The answer is now your own result too.</>
            : <><b>Both came out exactly the same.</b> You have checked {checked.size} of the {all / 2} {one}s. Choose another column to check that one too.</>)
            : driving && done === 0 ? <><b>Both methods are at it now.</b> <span aria-hidden="true">{clock} seconds so far.</span></>
              : done === 0 ? <><b>Starting COCO’s model.</b> The first time, your browser downloads it.</>
                : <><b>{same} of {n} done, {same === 1 ? '' : 'all '}exactly the same.</b>{stopped ? ' You stopped it here.' : x.progress?.paused ? ' It is paused.' : driving ? ' The other one is still going.' : wait === null ? '' : ` About ${time(wait)} left.`}</>}</p>
    </>}
    {x.running ? x.progress && <div className="rs-buttons">
      {whole && <button type="button" className="cl-btn cl-btn--line" onClick={() => (x.progress?.paused ? x.resume() : x.pause())}>{x.progress.paused ? 'Go on' : 'Pause'}</button>}
      <button type="button" className="cl-btn cl-btn--line" onClick={() => { setStopped(true); void x.stop(q.spec); }}>Stop here</button></div>
      : <div className="rs-buttons">
        {long ? !(complete && (whole || checked.has(chosen))) && <button type="button" className="cl-btn" onClick={() => start(two)} disabled={!stored} data-testid="rs-again-start">Run {one} {chosen + 1} again here</button>
          : !(complete && whole) && <button type="button" className={started ? 'cl-btn cl-btn--line' : 'cl-btn'} onClick={() => start(order)} disabled={!stored} data-testid="rs-again-start">{started ? 'Start over' : 'Run it again here'}</button>}
        {long && !(complete && whole) && <button type="button" className="tl-plain" onClick={() => start(order)} disabled={!stored} data-testid="rs-again-all">Run all {all}</button>}
        {x.records.length > 0 && <button type="button" className={long ? 'tl-plain' : 'cl-btn cl-btn--line'} onClick={() => void x.save(q.spec)} disabled={!!x.saving && !x.saving.wrong}>Download your runs</button>}
      </div>}
    {x.saving?.wrong && <p role="alert" className="tl-wrong">{x.saving.says}</p>}
    {!started && <p>{long ? <>Your browser does this {one} twice, once {w.one === 'round' ? 'each way' : 'with each method'}, and checks that both come out exactly as ours did. {took(q.id, one)}All {all} runs take much longer.</>
      : <>Your browser repeats all {all} runs and checks that each comes out exactly as ours did. {took(q.id)}</>}</p>}
    {x.summary && whole && <p className="rs-note">Digest <code data-testid="wb-digest">{x.summary.digest.slice(0, 16)}…</code>{complete ? ', the same as the stored runs’' : ''}</p>}
  </div>;
}
/** How long it took in a browser on this project's laptop (docs/v9/data/answers/browser_time.json): everything, or a typical drive. */
const took = (id: string, one?: string) => { const s = NUMBERS[id].browser_s; return s ? `On our laptop ${one ? `a typical ${one}` : 'that'} took ${time(s)}${onPhone() ? '; a phone needs longer' : ''}. ` : ''; };

const power = (p: number) => { const [m, e] = p.toExponential(1).split('e'); return <>{m} × 10<sup>{e.replace('-', '−')}</sup></>; };

/** The table's rows: what was measured, how often it worked, and how often to expect that. */
function rowsOf(q: Question, d: Numbers, stored: Stored | null): [name: string, a: string, b: string][] {
  const w = WORDS[q.id], one = w.one ?? 'route', groups = stored?.summary.groups, unit = w.unit ? `, in ${w.unit}` : '';
  const half = (i: number) => { const m = groups?.[i].metrics[q.metric]; return m && m.q1 !== null && m.q3 !== null ? `${N(m.q1)} to ${N(m.q3)}` : '…'; };
  const rate = (i: number) => { const s = groups?.[i].success; return s ? `${Math.round(s.low * 100)}% to ${Math.round(s.high * 100)}%` : '…'; };
  const first: [string, string, string][] = w.rows === 'total' ? [[`${w.count}, in all ${d.n} ${one}s`, N(d.total[0]), N(d.total[1])]]
    : w.rows === 'both' ? [[`${w.count} on a typical ${one} that both finished (the median of ${d.both.n})`, N(d.both.median[0]), N(d.both.median[1])]]
      : [[`On a typical ${one}${unit} (the median)`, N(d.median[0]), N(d.median[1])], [`On the middle half of the ${one}s${unit}`, half(0), half(1)]];
  return [...first, [w.won ?? 'Runs that succeeded', `${d.ok[0]} of ${d.n}`, `${d.ok[1]} of ${d.n}`], ['Likely success rate (95% interval)', rate(0), rate(1)]];
}

const P = ({ p }: { p: number }) => <>p = {p < 1e-3 ? power(p) : p.toFixed(3)}</>;
function Sure({ q, d, names, stored }: { q: Question; d: Numbers; names: [string, string]; stored: Stored | null }) {
  const w = WORDS[q.id], one = w.one ?? 'route';
  return <section className="rs-part" aria-labelledby="rs-sure">
    <h2 id="rs-sure">How sure is this?</h2>
    {w.sure ? <p>{w.sure(d)} That holds for these {d.n} {one}s on this floor, not for every robot everywhere.</p>
      : d.p === null ? <p>On every {one} the two numbers were the same, so there is no difference to test. That holds for these {d.n} {one}s on this floor.</p>
        : <p>{luck(d.p)} If the two were really equal, a difference as clear as this would come up {chance(d.p)}. That holds for these {d.n} {one}s on this floor, not for every robot everywhere.</p>}
    <Scroll label="The numbers"><table className="rs-table">
      <thead><tr><td /><th scope="col">{names[0]}</th><th scope="col">{names[1]}</th></tr></thead>
      <tbody>{rowsOf(q, d, stored).map(([name, a, b]) => <tr key={name}><th scope="row">{name}</th><td>{a}</td><td>{b}</td></tr>)}</tbody></table></Scroll>
    <p className="rs-note">A run succeeds when {SUCCESS_MEANS[q.spec.family]}.{w.sure ? <> The tests are a paired Wilcoxon signed-rank test on the times (<P p={d.both.p!} />) and McNemar’s exact test on the arrivals (<P p={d.alone.p!} />).</>
      : d.p !== null && <> The test is a paired Wilcoxon signed-rank test: <P p={d.p} />{!!d.difference && <>, estimated difference {N(d.difference)}{w.unit && ` ${w.unit}`}</>}.</>}</p>
  </section>;
}

function InRos2({ q }: { q: Question }) {
  const w = WORDS[q.id], pairs = w.ros2, suite = q.spec.scenarios.kind === 'suite' ? q.spec.scenarios.id : '';
  const [found, setFound] = useState<{ rows: (Counted & { name: string })[]; left: number } | null>(null);
  useEffect(() => {
    if (!pairs) return;
    let on = true;
    void fetch(`${BASE}generated/r3/same_ends.json`).then((r) => (r.ok ? r.json() : null)).then((gap) => {
      const ids = [suite, w.ros2Too].filter((id) => id && gap?.[q.spec.family]?.[id]), sets = ids.map((id) => gap[q.spec.family][id!] as Record<string, GapPair>);
      const add = (key: string, of: (p: GapPair) => number) => sets.reduce((t, set) => t + (set[key] ? of(set[key]) : 0), 0);
      const of = (key: string): Counted => ({ n: add(key, (p) => p.n), both: add(key, (p) => p.confusion.both), model_only: add(key, (p) => p.confusion.model_only), stack_only: add(key, (p) => p.confusion.stack_only) });
      if (on && sets.length) setFound({ rows: pairs.filter(([key]) => sets[0][key]).map(([key, name]) => ({ name, ...of(key) })), left: ids.reduce((n, id) => n + gap.left_out[q.spec.family][id!].length, 0) });
    }).catch(() => {});
    return () => { on = false; };
  }, [q, w, pairs, suite]);
  if (!found?.rows.length) return null;
  const { rows, left } = found, one = w.one ?? 'route', says = [w.agrees(rows), leftOut(left, one)].filter(Boolean).join(' ');
  return <section className="rs-part" aria-labelledby="rs-ros2">
    <h2 id="rs-ros2">The same {one}s in ROS 2</h2>
    <p>{keep(`${rows[0].n === NUMBERS[q.id].n ? 'All ' : ''}${rows[0].n} of these ${one}s can be compared with ROS 2, recorded with the Gazebo simulator and Nav2, the navigation software that many real robots use. ${w.notThere ? `${w.notThere} What can be compared is how often` : 'How often'} ${q.spec.family === 'planning' ? 'each search found a path' : 'COCO arrived'}. ROS 2 did each one three times, and it counts when at least two of the three did:`)}</p>
    <Scroll label="The browser model against ROS 2"><table className="rs-table">
      <thead><tr><td /><th scope="col">Browser model</th><th scope="col">ROS 2 in Gazebo</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={r.name}><th scope="row">{r.name}</th><td>{r.both + r.model_only} of {r.n}</td><td>{r.both + r.stack_only} of {r.n}</td></tr>)}</tbody></table></Scroll>
    {says && <p>{keep(says)}</p>}
    <p><a href={`${BASE}?view=workbench&tab=gap#gap-${suite}-${q.spec.family}`}>See every comparison with ROS 2</a></p>
  </section>;
}

/** V10: what else belongs to this question. These pages are in no list of Research, so each question leads to those that go on from it. */
const BESIDE: Partial<Record<Family, readonly { href: string; name: string; says: string }[]>> = (() => {
  const board = { href: '?view=workbench&tab=leaderboard', name: 'The leaderboard', says: 'how every other method did on the same routes' }, inside = { href: '?view=arena', name: 'Look inside COCO', says: 'what it searches, guesses and tries, while it drives where you send it' };
  return {
    planning: [board, { href: '?view=research', name: 'Recordings', says: 'searches of COCO’s real software, to replay step by step' }],
    control: [board, { href: '?view=research', name: 'Recordings', says: 'drives of COCO’s real software in Gazebo, to replay step by step' }],
    localisation: [{ href: '?view=research', name: 'Recordings', says: 'drives on which COCO’s real software lost its place, to replay step by step' }, inside],
    multirobot: [{ href: '?view=workbench&tab=fleet', name: 'A fleet of COCOs', says: 'up to four of them on the floor, planned the way you choose' }],
  };
})();
function Beside({ q }: { q: Question }) {
  return <section className="rs-part" aria-labelledby="rs-beside">
    <h2 id="rs-beside">Go on from here</h2>
    <ul className="rs-beside">{(BESIDE[q.spec.family] ?? []).map((b) => <li key={b.name}><a href={BASE + b.href}>{b.name}</a>: {b.says}.</li>)}</ul>
  </section>;
}

/** "And in narrow aisles?", under the answer about the whole Depot. */
function Also() {
  const w = WORDS[ALSO.id], d = NUMBERS[ALSO.id];
  return <section className="rs-part" aria-labelledby="rs-also" data-testid="rs-also">
    <h2 id="rs-also">And in narrow aisles?</h2>
    <p><b>{w.short(d)}</b> {keep(w.long(d))}</p>
    <TwoPictures id={ALSO.id} href={questionHref(ALSO.id)} link={`See all ${d.n} routes`} />
  </section>;
}

export function AnswerPage({ q }: { q: Question }) {
  const d = NUMBERS[q.id], w = WORDS[q.id], names = w.names ?? d.names;
  const [stored, setStored] = useState<Stored | null>(null), [lost, setLost] = useState(false);
  useEffect(() => {
    let on = true;
    fetch(`${BASE}generated/answers/${q.id}/answer.json`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then((s: Stored) => { if (on) setStored(s); }).catch(() => { if (on) setLost(true); });
    return () => { on = false; };
  }, [q.id]);
  const pairs = useMemo(() => drawn(d.pairs, w.difference), [d, w]);
  const [at, setAt] = useState(() => pairs.findIndex((p) => p[0] === PICTURED[q.id].scenario));   // the one in the pictures: the middle one of those where the two differ
  const [checked, setChecked] = useState<ReadonlySet<number>>(new Set());
  const order = useMemo(() => pairs.flatMap((p) => [p[0], d.n + p[0]]), [pairs, d.n]);
  const [copied, setCopied] = useState('');
  const link = HREF(q.id), x = useExperiment(), narrow = useNarrow();
  const spec = JSON.stringify(q.spec);
  const copy = async () => { try { await navigator.clipboard.writeText(link); setCopied('Copied.'); } catch { setCopied(link); } };
  const seen = useCallback((routes: ReadonlySet<number>, from?: 'new') => setChecked((old) => (from ? routes : [...routes].every((r) => old.has(r)) ? old : new Set([...old, ...routes]))), []);
  const one = w.one ?? 'route';
  const says = (p: Pair) => `${big(one)} ${p[0] + 1}: ${names[0]} ${p[1] === null ? 'no number' : w.said(p[1])}, ${names[1]} ${p[2] === null ? 'no number' : w.said(p[2])}`;
  const markdown = () => {
    const md = [`# ${q.question}`, '', `**${w.short(d)}** ${w.long(d)}`, '', `Tried on ${w.tried} ${d.runs} runs in COCO Lab's browser model (MODEL, no ROS 2). Digest ${d.digest}.`, '', link, '',
      `| ${w.axis} | ${names[0]} | ${names[1]} |`, '| --- | --- | --- |', ...rowsOf(q, d, stored).map((r) => `| ${r.join(' | ')} |`), ''];
    saveBytes(`coco-answer-${q.id}.md`, new TextEncoder().encode(md.join('\n')), 'text/markdown;charset=utf-8');
  };
  const listed: readonly string[] = GROUPS.flatMap((g) => g.ids), next = QUESTIONS.find((x) => x.id === listed[(listed.indexOf(q.id === ALSO.id ? ALSO.on : q.id) + 1) % listed.length])!;

  return <main className="rs rs-spread" data-testid="workbench">
    <Margin id={q.id} />
    <article className="rs-answer" data-testid="research-answer">
      <div className="rs-first">
        <h1>{q.question}</h1>
        <div className="rs-said">
          <p className="rs-short">{w.short(d)}</p>
          <p data-testid="research-finding">{keep(w.long(d))}</p>
        </div>
        <Again q={q} x={x} stored={stored} order={order} chosen={pairs[at][0]} checked={checked} onChecked={seen} />
        <TwoPictures id={q.id} href={compareHrefFor(q.spec, stored?.records.find((r) => r.scenario_index === PICTURED[q.id].scenario) ?? { index: PICTURED[q.id].scenario, fail_tick: null, success: true } as RunRecord)} link={w.watch} />
        <figure className="rs-figure">
          <PairChart pairs={pairs} axis={w.axis} at={at} onAt={setAt} says={says} difference={w.difference} checked={x.running || checked.size ? checked : undefined} />
          <Reading q={q} names={names} pairs={pairs} at={at} onAt={setAt} stored={stored} tiny={narrow && pairs.length > 45} />
          <figcaption>Each column is one {one}, {w.order}. {w.cross && `${w.cross} `}The marked one is the {one} in the pictures, until you press another.</figcaption>
        </figure>
      </div>
      {q.id === ALSO.on && <Also />}
      <Sure q={q} d={d} names={names} stored={stored} />
      <section className="rs-part" aria-labelledby="rs-how">
        <h2 id="rs-how">How it was tested</h2>
        <p>{keep(w.tried)} Both methods got the same {one}s and the same settings, which makes {d.runs} runs.</p>
        <p>The runs are <a href={`${REPO_BLOB_URL.replace('/blob/', '/tree/')}docs/v9/data/answers/${q.id}`}>stored with the project</a>, with everything needed to repeat them. You can also {q.spec.family === 'multirobot' && <><a href={`${BASE}?view=workbench&tab=fleet`}>send a fleet yourself</a> or </>}<a href={`${BASE}?view=workbench&tab=experiments&question=${q.id}`}>change something and run your own version</a>.</p>
      </section>
      <Beside q={q} />
      <InRos2 q={q} />
      <section className="rs-part" aria-labelledby="rs-runs">
        <h2 id="rs-runs">Every run</h2>
        {lost ? <Lost>The list of runs did not load.</Lost>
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
