// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * R1 · Research Workbench: Experiments · Benchmarks · Recordings · Datasets.
 *
 * An experiment opened from a link is rebuilt from its spec and re-run here; when the
 * link carries the creator's digest the page says whether every count reproduced
 * exactly. Verify re-runs a random 10% of the runs and checks each one's hash chain
 * and counts against the records already on the page.
 */
import { AnswerReport } from './AnswerReport';
import { QUESTIONS, questionFor } from './questions';
import { PathStep } from '../shell/PathStep';
import { following } from '../shell/intent';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { ModeNav } from '../ui/ModeNav';
import { Builder } from './Builder';
import type { DiagnoseRun } from './FailureReason';
import { defaultPoolSize, ExperimentPool, type PlanInfo, type Progress, type RunRecord } from './pool';
import { ProgressBar, Results, type Summary } from './Results';
import { experimentLink, readExperimentLink } from './links';
import { defaultSpec, planningPreset, runCount, worldId, type ExperimentSpec, type PlanningPreset } from './spec';
import { downloadExport } from './exports';
import { BenchmarksTab } from './Benchmarks';
import { DatasetsTab } from './Datasets';
import { LeaderboardTab } from './Leaderboard';
import { ModelVsRos2Tab } from './ModelVsRos2';
import { compareHrefFor } from './compare_link';
import { TABS, WorkbenchTabs, type Tab } from './tabs';
import './workbench.css';
import '../game/fonts.css';
// R2.3: the Algorithm Studio (and CodeMirror with it) loads only when its tab opens
const WorldEditor = lazy(() => import('../editor/WorldEditor').then((m) => ({ default: m.WorldEditor })));
const FleetApp = lazy(() => import('../fleet/FleetApp').then((m) => ({ default: m.FleetApp })));
const StudioTab = lazy(() => import('../studio/StudioTab'));
const BASE = import.meta.env.BASE_URL;
const SITE = () => new URL(BASE, window.location.href).href;

type Check = { kind: 'link'; ok: boolean; digest: string; expected: string } | { kind: 'verify'; checked: number; bad: number[] };

function hostInfo(workers: number) {
  const nav = navigator as Navigator & { deviceMemory?: number; userAgentData?: { platform?: string } };
  return { runner: 'pyodide', user_agent: nav.userAgent, platform: nav.userAgentData?.platform ?? nav.platform,
    cores: nav.hardwareConcurrency ?? null, device_memory_gb: nav.deviceMemory ?? null, workers, page: window.location.origin };
}

export function Experiments() {
  const opened = useMemo(() => { try { return { link: readExperimentLink(window.location.search, window.location.hash), error: '' }; } catch (e) { return { link: null, error: String((e as Error).message) }; } }, []);
  const guided = following('research');
  const [question, setQuestion] = useState(() => questionFor(new URLSearchParams(window.location.search).get('question')));
  const [search, setSearch] = useState('');
  const phone = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;
  const [preset, setPreset] = useState<PlanningPreset | null>(
    () => !opened.link && phone && (!guided || question.id === 'depot-search') ? 'quick' : null);
  const [spec, setSpec] = useState<ExperimentSpec>(
    () => opened.link?.spec ?? (preset ? planningPreset(preset) : guided ? question.spec : defaultSpec('planning')));
  const [plan, setPlan] = useState<PlanInfo | null>(null);
  const [records, setRecords] = useState<RunRecord[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState(opened.error);
  const [check, setCheck] = useState<Check | null>(null);
  const [copied, setCopied] = useState<{ link: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState('');
  const pool = useRef<ExperimentPool | null>(null);
  const handle = useRef<ReturnType<ExperimentPool['run']> | null>(null);
  const ran = useRef<string>('');
  const below = useRef<HTMLDivElement>(null);
  // the results open below a long form: bring them into view when a run starts (phones above all)
  const reveal = () => requestAnimationFrame(() => below.current?.scrollIntoView({
    behavior: document.documentElement.dataset.motion === 'reduced' ? 'auto' : 'smooth', block: 'start' }));
  const getPool = () => (pool.current ??= new ExperimentPool(defaultPoolSize(navigator as Navigator & { deviceMemory?: number }, phone)));
  useEffect(() => () => pool.current?.close(), []);

  const run = async (s: ExperimentSpec = spec) => {
    setError(''); setCheck(null); setSummary(null); setRecords([]); setPlan(null); setCopied(null);
    const text = JSON.stringify(s), world = worldId(s);
    try {
      setBusy('Preparing the model in the workers…');
      const p = await getPool().plan(text, world, runCount(s));
      ran.current = text;
      setPlan(p); setBusy(''); reveal();
      const got: RunRecord[] = [];
      const h = getPool().run(text, world, [...Array(p.n_runs).keys()], {
        onRecord: (r) => { got.push(r); if (got.length === 1 || got.length % 4 === 0 || got.length === p.n_runs) setRecords([...got]); },
        onProgress: setProgress,
      });
      handle.current = h;
      const all = await h.done;
      handle.current = null;
      setRecords(all); setProgress(null);
      setBusy('Computing the statistics…');
      const sum = await getPool().summary(text, world, all) as unknown as Summary;
      setSummary(sum); setBusy('');
      ran.current = text;
      if (opened.link?.digest && JSON.stringify(opened.link.spec) === text && sum.complete) {
        setCheck({ kind: 'link', ok: sum.digest === opened.link.digest, digest: sum.digest, expected: opened.link.digest });
      }
    } catch (e) { handle.current = null; setProgress(null); setBusy(''); setError(String((e as Error).message)); }
  };
  useEffect(() => { if (opened.link) void run(opened.link.spec); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const cancel = async () => {
    const h = handle.current; if (!h) return;
    h.cancel(); handle.current = null;
    const partial = await h.done; setRecords(partial); setProgress(null);
    if (!partial.length) return;
    const text = JSON.stringify(spec);
    try { setSummary(await getPool().summary(text, worldId(spec), partial) as unknown as Summary); } catch (e) { setError(String((e as Error).message)); }
  };

  const verify = async () => {
    if (!records.length) return;
    const n = Math.max(1, Math.round(records.length * 0.1));
    const pick = [...records].map((r) => [crypto.getRandomValues(new Uint32Array(1))[0], r] as const).sort((a, b) => a[0] - b[0]).slice(0, n).map((x) => x[1]);
    setBusy(`Verifying ${n} randomly chosen run${n === 1 ? '' : 's'}…`);
    try {
      const again = await getPool().run(ran.current, worldId(spec), pick.map((r) => r.index)).done;
      const want = new Map(pick.map((r) => [r.index, r]));
      const counts = (r: RunRecord) => JSON.stringify(Object.entries(r.metrics).filter(([k]) => k !== 'compute_ms').sort());
      const bad = again.filter((r) => r.chain !== want.get(r.index)!.chain || counts(r) !== counts(want.get(r.index)!) || r.status !== want.get(r.index)!.status).map((r) => r.index);
      setCheck({ kind: 'verify', checked: again.length, bad });
    } catch (e) { setError(String((e as Error).message)); }
    setBusy('');
  };

  const link = () => experimentLink(spec, SITE(), summary?.complete && ran.current === JSON.stringify(spec) ? summary.digest : undefined);
  const copy = async () => {
    const l = link();
    // the link is always shown too: a browser may refuse the clipboard, and it is worth seeing
    try { await navigator.clipboard.writeText(l); setCopied({ link: l, ok: true }); } catch { setCopied({ link: l, ok: false }); }
  };
  const changeSpec = (next: ExperimentSpec, size: PlanningPreset | null = null) => {
    setSpec(next); setPreset(size);
    setSummary(null); setPlan(null); setRecords([]); setError(''); setCopied(null); setCheck(null);
  };
  const selectQuestion = (next: typeof question) => {
    setQuestion(next);
    if (phone && next.id === 'depot-search') changeSpec(planningPreset('quick'), 'quick');
    else changeSpec(next.spec);
  };
  const usePreset = (size: PlanningPreset) => changeSpec(planningPreset(size), size);
  // Scale the measured 200-run V4.1 experiment as a rough reference, including the browser's setup.
  // Evidence: docs/v4/data/paths-candidate/v4-{desktop,landscape}-research.json.
  const referenceSeconds = phone ? 108.472 : 67.018;
  const estimate = Math.ceil(referenceSeconds * runCount(spec) / 200);
  const questions = QUESTIONS.filter(q => q.question.toLowerCase().includes(search.trim().toLowerCase()));
  const activeQuestion = guided && [question.spec, ...(question.id === 'depot-search'
    ? [planningPreset('quick'), planningPreset('thorough')] : [])]
    .some(candidate => JSON.stringify(spec) === JSON.stringify(candidate)) ? question : null;
  const running = handle.current !== null || busy !== '';
  const diagnose: DiagnoseRun | undefined = summary && ran.current ? (record) =>
    getPool().diagnose(ran.current, worldId(JSON.parse(ran.current) as ExperimentSpec), record) : undefined;
  const showPresets = !activeQuestion || activeQuestion.id === 'depot-search';
  const presetChoices = showPresets && <div className="wb-row" role="group" aria-label="Experiment presets">
    <button disabled={running} aria-pressed={preset === 'quick'} onClick={() => usePreset('quick')}>Quick · 20 runs</button>
    <button disabled={running} aria-pressed={preset === 'thorough'} onClick={() => usePreset('thorough')}>Thorough · 100 runs</button>
    {activeQuestion && <button disabled={running} aria-pressed={preset === null}
      onClick={() => changeSpec(activeQuestion.spec)}>Recorded benchmark · {runCount(activeQuestion.spec)} runs</button>}
  </div>;
  return <>
    {opened.link && <p className="wb-note" role="note">Opened from a link: this experiment is being rebuilt from its spec and re-run in your browser.{opened.link.digest ? ' The page will say whether every count matches the creator’s.' : ''}</p>}
    {check?.kind === 'link' && <p className={check.ok ? 'wb-ok' : 'wb-error'} role="status" data-testid="wb-link-check">{check.ok
      ? `Reproduced exactly: every run's status, hash chain and counts match the link (digest ${check.digest.slice(0, 16)}…).`
      : `DIFFERS from the link: digest ${check.digest.slice(0, 16)}… here, ${check.expected.slice(0, 16)}… in the link. Please report this.`}</p>}
    {activeQuestion ? <section className="wb-section">
      <PathStep intent="research" step={running ? 'Run the experiment' : summary?.complete ? 'Read the answer' : 'Choose a question'} />
      {!opened.link && <>
        <fieldset disabled={running}>
          <legend>Research question</legend>
          <label>Search questions<input type="search" value={search} onChange={e => setSearch(e.target.value)} /></label>
          <label>Choose a question<select value={questions.some(q => q.id === question.id) ? question.id : ''} onChange={e => selectQuestion(questionFor(e.target.value))}>
            <option value="" disabled>{questions.length ? 'Choose a matching question' : 'No questions match'}</option>
            {questions.map(q => <option key={q.id} value={q.id}>{q.question}</option>)}
          </select></label>
        </fieldset>
        <p>{activeQuestion.measure}.</p>
        {presetChoices}
        {preset && <p>About {estimate} seconds on the reference laptop. Your browser may take longer.</p>}
        <button className="wb-primary" disabled={running || !questions.some(q => q.id === question.id)} onClick={() => void run()}>
          {running ? 'Running…' : 'Run this experiment'}
        </button>
      </>}
      {error && <p role="alert">{error}</p>}
      <p><a href={BASE + '?view=workbench'}>Build your own experiment</a> · <a href={BASE + '?view=workbench&tab=studio'}>Test your own code</a></p>
    </section> : <>
      <section className="wb-section">
        <h2>Start with a preset</h2>
        {presetChoices}
        {preset && <p role="status">About {estimate} seconds on the reference laptop. Your browser may take longer.</p>}
        <details><summary>ⓘ How the time is estimated</summary><p>The estimate scales a measured 200-run A* and Dijkstra experiment on the Depot. The reference phone size uses emulation on the same laptop.</p></details>
      </section>
      <Builder spec={spec} onSpec={next => {
        if (running) return;
        changeSpec(next);
      }} onRun={() => void run()} running={running} error={error} />
    </>}
    <div ref={below} />
    {busy && <p role="status" className="wb-muted">{busy}</p>}
    {progress && <ProgressBar p={progress} onPause={() => handle.current?.pause()} onResume={() => handle.current?.resume()} onCancel={() => void cancel()} />}
    {running && plan && records.length > 0 && !summary && <section className="wb-section" aria-label="Answer so far" data-testid="answer-so-far">
      <h2>Answer so far</h2>
      <p>MODEL · {records.length} of {plan.n_runs} runs received. Final statistics will use all completed runs.</p>
      <ul>{(plan.spec.algorithms as { id: string; label: string }[]).map(method => {
        const completed = records.filter(row => row.algorithm === method.id);
        return <li key={method.id}>{method.label || method.id}: {completed.length
          ? `${completed.filter(row => row.success).length} of ${completed.length} runs succeeded.`
          : 'Waiting for the first result.'}</li>;
      })}</ul>
    </section>}
    {activeQuestion && plan && summary?.complete && <AnswerReport question={activeQuestion.question} description={activeQuestion.measure}
      metric={activeQuestion.metric} questionId={activeQuestion.id} spec={spec} plan={plan} summary={summary} records={records} diagnose={diagnose} />}
    {!activeQuestion && summary?.complete && <section className="wb-section" aria-label="Answer" data-testid="experiment-answer">
      <h2>Answer</h2>
      <p>MODEL · {summary.n_runs} runs finished. {records.filter(r => r.success).length} met the success condition.</p>
      <ul>{summary.groups.map(g => <li key={g.algorithm + ':' + g.sweep_index}>
        {g.algorithm}{Object.entries(g.sweep).map(([name, value]) => ' · ' + name + ' ' + value)} succeeded in {g.successes} of {g.n} runs.
      </li>)}</ul>
      <p>The report below gives the measured differences and shows every run.</p>
    </section>}
    {plan && <div className="wb-actions">
      <button onClick={() => void copy()} disabled={!summary}>Copy link</button>
      <button onClick={() => void verify()} disabled={!summary || running} title={!summary ? 'Run the experiment first' : undefined} data-testid="wb-verify">Verify (re-run a random 10%)</button>
      <button onClick={() => void downloadExport(getPool(), spec, records, hostInfo(getPool().size), false)} disabled={!summary || running} title={!summary ? 'Run the experiment first' : undefined}>Export results (zip)</button>
      <button onClick={() => void downloadExport(getPool(), spec, records, hostInfo(getPool().size), true)} disabled={!summary || running || spec.family === 'planning'} title={spec.family === 'planning' ? 'A search has no ticks to trace' : !summary ? 'Run the experiment first' : undefined}>Export with traces</button>
      {spec.family === 'planning' && <span className="wb-muted" data-testid="wb-traces-why">Traces: planning runs are one search, with no ticks to trace.</span>}
      {summary && <span className="wb-muted" data-testid="wb-digest">Digest {summary.digest.slice(0, 16)}… · {getPool().size} worker{getPool().size === 1 ? '' : 's'}</span>}
      {copied && <label className="wb-copied">{copied.ok ? 'Link copied:' : 'Copy this link:'}
        <input readOnly value={copied.link} data-testid="wb-link" onFocus={(e) => e.currentTarget.select()} /></label>}
    </div>}
    {check?.kind === 'verify' && <p className={check.bad.length ? 'wb-error' : 'wb-ok'} role="status" data-testid="wb-verify-result">{check.bad.length
      ? `Verify: ${check.bad.length} of ${check.checked} re-run(s) differ (runs ${check.bad.join(', ')}).`
      : `Verify: ${check.checked} randomly chosen run(s) re-run; every hash chain and count matches.`}</p>}
    {plan && <Results spec={spec} plan={plan} records={records} summary={summary} compareHref={(r) => compareHrefFor(spec, r)} diagnose={diagnose} question={activeQuestion?.question} />}
  </>;
}

export function WorkbenchApp() {
  const q = new URLSearchParams(window.location.search);
  // V3: ?view=fleet (its old links, and a fleet run's #xexp=..&xrun=) opens the Fleet tab
  const tab = (q.get('view') === 'fleet' ? 'fleet' : q.get('tab') ?? 'experiments') as Tab;
  const area = TABS.find(item => item.id === tab)?.label ?? 'Workbench';
  useEffect(() => { document.title = area + ' · COCO Lab'; }, [area]);
  return <main className="wb" data-testid="workbench">
    <ModeNav current="workbench" evidence="MODEL" />
    <header className="wb-head"><p className="eyebrow">WORKBENCH</p><h1>{tab === 'studio' ? 'Test your own algorithm' : tab === 'experiments' ? 'What do you want to test?' : 'Research tools'}</h1>
      <p>Run a test in your browser (MODEL). Share a link so someone else can repeat it. Open Recordings to see how ROS 2 drove the simulated robot (STACK).</p>
      {following('research') || following('develop')
        ? <details><summary>All Workbench tools</summary><WorkbenchTabs current={tab} /></details>
        : <WorkbenchTabs current={tab} />}</header>
    {tab === 'studio' ? <Suspense fallback={<p className="wb-muted" role="status">Loading the Algorithm Studio…</p>}><StudioTab /></Suspense>
      : tab === 'editor' ? <Suspense fallback={<p className="wb-muted" role="status">Loading the world editor…</p>}><WorldEditor /></Suspense>
      : tab === 'fleet' ? <Suspense fallback={<p className="wb-muted" role="status">Loading the fleet…</p>}><FleetApp embedded /></Suspense>
      : tab === 'benchmarks' ? <BenchmarksTab /> : tab === 'leaderboard' ? <LeaderboardTab /> : tab === 'gap' ? <ModelVsRos2Tab /> : tab === 'datasets' ? <DatasetsTab /> : <Experiments />}
  </main>;
}
