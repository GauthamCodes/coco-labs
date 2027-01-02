// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * R1: an experiment's results. Every aggregate shows its N; success rates carry
 * Wilson 95% intervals; metrics are medians with IQRs over the runs where the
 * metric is defined; paired tests (Wilcoxon signed-rank with effect sizes, McNemar
 * for success, Holm-adjusted) say "no significant difference" plainly. Every run is
 * in the table, failures and timeouts included. The numbers come from
 * coco_lab.exp_stats in a worker (summary.json); this file only lays them out.
 * V9: the methods side by side first; the tests and the table of every run are a fold away.
 */
import { useMemo, useState } from 'react';
import { Scroll } from '../design/Scroll';
import { BoxPlot, fmt, Heatmap, Key, Legend, Scatter, SuccessBars, SweepLine, type Series } from './charts';
import { FailureReason, type DiagnoseRun } from './FailureReason';
import { fidelityText } from './Fidelity';
import type { PlanInfo, RunRecord } from './pool';
import { canMiss, label, measure, META, STOPS, SUCCESS_MEANS, unitOf as unit, type ExperimentSpec, type MetricDef } from './spec';

interface Describe { n: number; median: number | null; q1: number | null; q3: number | null; iqr: number | null; min: number | null; max: number | null; timing: boolean }
interface Group { sweep_index: number; sweep: Record<string, number | string>; algorithm: string; n: number; successes: number; success: { rate: number; low: number; high: number } | null; status: Record<string, number>; metrics: Record<string, Describe> }
interface Test { n_pairs: number; n_excluded: number; p: number | null; p_holm?: number | null; verdict?: string; reason: string | null; [k: string]: unknown }
interface Paired { sweep_index: number; a: string; b: string; n_shared: number; success: Test & { a_only: number; b_only: number; risk_difference: number | null }; metrics: Record<string, Test & { median_diff: number | null; hodges_lehmann: number | null; rank_biserial: number | null; n_nonzero: number; n_rounding_ties?: number; method: string | null }> }
export interface Summary { n_runs: number; n_planned: number; complete: boolean; digest: string; groups: Group[]; paired: Paired[]; scenario_info: Record<string, unknown> }

const PAGE = 50;
const pct = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${(v * 100).toFixed(1)}%`);
const pval = (p: number | null | undefined) => (p === null || p === undefined ? '—' : p < 1e-4 ? p.toExponential(1) : p.toFixed(4));
const words = (status: string) => status.replaceAll('_', ' ');

/** A method's name in the results: the one it was given, or its own. The planner fills an empty label with the method's own name. */
export const called = (a: { id: string; name: string; label: string }) => (a.label && a.label !== label(a.name) ? a.label : a.id !== a.name ? a.id : a.label || label(a.name));
/** `inside`: under a heading that already says what these runs are (an answer's last fold). */
/** The random routes that were drawn and not used, and why. */
export function leftOut(closed: number, short: number): string {
  const n = closed + short, why = [closed && 'no path connects its ends', short && 'it was too short'].filter(Boolean);
  if (!n) return '';
  if (n === 1) return ` One random route was left out, because ${why[0]}.`;
  return why.length === 1 ? ` ${n} random routes were left out, because ${closed ? 'no path connects their ends' : 'they were too short'}.` : ` ${n} random routes were left out: ${closed} without a path between their ends, ${short} that were too short.`;
}

export function Results({ spec, plan, records, summary, compareHref, onPick, diagnose, inside, whose }: { /** what these runs are about, when the page has gone on to something else */ whose?: string; spec: ExperimentSpec; plan: PlanInfo; records: RunRecord[]; summary: Summary | null; compareHref?: (r: RunRecord) => string; onPick?: (r: RunRecord) => void; diagnose?: DiagnoseRun; inside?: boolean }) {
  const family = spec.family;
  const metrics = META.metrics[family];
  const algos = (plan.spec.algorithms as { id: string; name: string; label: string }[]);
  const series: Series[] = algos.map((a, i) => ({ id: a.id, label: called(a), slot: i }));
  const byId = new Map(series.map((s) => [s.id, s]));
  const [metric, setMetric] = useState(metrics.find((m) => m.test && !m.timing)?.id ?? metrics[0].id);
  const [point, setPoint] = useState(0);
  const [filterAlgo, setFilterAlgo] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [failures, setFailures] = useState(false);
  const [everyRun, setEveryRun] = useState(!!inside);
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 }>({ key: 'index', dir: 1 });
  const [page, setPage] = useState(0);
  const m: MetricDef = metrics.find((x) => x.id === metric) ?? metrics[0];
  const sweepNames = (plan.spec.sweep as { params: { name: string; values: (number | string)[] }[] }).params.map((p) => p.name);
  const groups = summary?.groups.filter((g) => g.sweep_index === point) ?? [];
  const mixed = new Set(groups.flatMap((g) => Object.keys(g.status))).size > 1;
  const missed = groups.filter((g) => g.status.no_path && canMiss(records.find((r) => r.algorithm === g.algorithm)?.name ?? '')).map((g) => byId.get(g.algorithm)!.label);
  const live = useMemo(() => {
    const out = new Map<string, { n: number; k: number }>();
    for (const r of records) { const o = out.get(r.algorithm) ?? { n: 0, k: 0 }; o.n++; if (r.success) o.k++; out.set(r.algorithm, o); }
    return out;
  }, [records]);
  const rows = useMemo(() => {
    const rs = records.filter((r) => (!filterAlgo || r.algorithm === filterAlgo) && (!filterStatus || r.status === filterStatus) && (!failures || !r.success));
    const val = (r: RunRecord): number | string => sort.key === 'index' ? r.index : sort.key === 'status' ? r.status : sort.key === 'algorithm' ? r.algorithm : sort.key === 'scenario' ? r.scenario : (r.metrics[sort.key] as number | null) ?? Number.NEGATIVE_INFINITY;
    return [...rs].sort((a, b) => { const x = val(a), y = val(b); return (x < y ? -1 : x > y ? 1 : a.index - b.index) * sort.dir; });
  }, [records, filterAlgo, filterStatus, failures, sort]);
  const statuses = [...new Set(records.map((r) => r.status))].sort(), failed = records.filter((r) => !r.success).length;
  const shownMetrics = metrics.filter((x) => (plan.spec.metrics as string[]).includes(x.id));
  const axes = (family === 'planning' ? ['expansions', 'path_length_m'] : family === 'fulltask' ? ['time_used_s', 'path_efficiency']
    : family === 'multirobot' ? ['soc_steps', 'makespan_s'] : ['path_length_m', 'time_s']).map((id) => metrics.find((x) => x.id === id)!);
  const head = (key: string, text: string) => <th key={key} scope="col" aria-sort={sort.key === key ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
    <button type="button" className="tl-sort" onClick={() => setSort((s) => ({ key, dir: s.key === key ? (-s.dir as 1 | -1) : 1 }))}>{text}</button></th>;
  const at = sweepNames.length > 0 && Object.entries(plan.sweep_points[point]).map(([k, v]) => `${k} ${v}`).join(', ');
  const left = plan.scenario_info.kind === 'sampled' ? [Number(plan.scenario_info.rejected_unreachable), Number(plan.scenario_info.rejected_separation)] : [0, 0];

  return <section className={inside ? 'tl-results tl-inside' : 'tl-results wb-results'} aria-label="Results">
    {!inside && <>
      <h2>{spec.title || 'Your experiment'} <small>{records.length} of {plan.n_runs} runs</small></h2>
      {whose && <p role="note" data-testid="wb-whose">{whose}</p>}
      <p>A run succeeds when {SUCCESS_MEANS[family]}.{leftOut(left[0], left[1])}</p>
    </>}
    {spec.fidelity && <p data-testid="wb-fidelity-chip" role="note">This robot is less perfect than usual: {fidelityText(spec.fidelity)}. Don’t compare these runs with runs of the usual one.</p>}

    {!summary && records.length > 0 && <table className="rs-table"><caption className="cl-sr">So far</caption>
      <thead><tr><th scope="col">So far</th><th scope="col">Runs</th><th scope="col">Succeeded</th></tr></thead>
      <tbody>{series.map((s) => <tr key={s.id}><th scope="row"><Key s={s} />{s.label}</th><td>{live.get(s.id)?.n ?? 0}</td><td>{live.get(s.id)?.k ?? 0}</td></tr>)}</tbody></table>}

    {summary && <>
      {!summary.complete && <p role="note">You stopped it after {summary.n_runs} of {summary.n_planned} runs. Everything below is about those.</p>}
      <div className="tl-fields">
        <label className="cl-field">Compare by<select value={metric} onChange={(e) => setMetric(e.target.value)}>{shownMetrics.map((x) => <option key={x.id} value={x.id}>{measure(x)}{unit(x)}{x.timing ? ', on this device' : ''}</option>)}</select></label>
        {at && <label className="cl-field">At<select value={point} onChange={(e) => setPoint(Number(e.target.value))}>{plan.sweep_points.map((pt, i) => <option key={i} value={i}>{Object.entries(pt).map(([k, v]) => `${k} ${v}`).join(', ')}</option>)}</select></label>}
      </div>
      <Scroll label="The methods side by side"><table className="rs-table" data-testid="wb-summary"><caption className="cl-sr">Each method{at ? ` at ${at}` : ''}</caption>
        <thead><tr><th scope="col">Method</th><th scope="col">Succeeded</th><th scope="col">Typical run{unit(m)}</th>{mixed && <th scope="col">Outcomes</th>}</tr></thead>
        <tbody>{groups.map((g) => { const s = byId.get(g.algorithm)!, d = g.metrics[metric]; return <tr key={g.algorithm}>
          <th scope="row"><Key s={s} />{s.label}</th>
          <td>{g.successes} of {g.n}{g.success && <small>{pct(g.success.low)} to {pct(g.success.high)}</small>}</td>
          <td>{fmt(d.median)}<small>{fmt(d.q1)} to {fmt(d.q3)}{d.n < g.n && `, from ${d.n} run${d.n === 1 ? '' : 's'}`}</small></td>
          {mixed && <td>{Object.entries(g.status).map(([k, v]) => `${words(k)} ${v}`).join(', ')}</td>}</tr>; })}</tbody></table></Scroll>
      {missed.length > 0 && <p className="rs-note" data-testid="wb-can-miss">Where {missed.join(', ').replace(/, ([^,]*)$/, ' or $1')} found no path there can still be one: {missed.length === 1 ? 'it' : 'each'} can miss a way.</p>}
      {(metric === 'contacts' || (metric === 'min_clearance_m' && spec.family !== 'planning')) && <p className="rs-note" data-testid="wb-stops">{STOPS}</p>}
      {(metric === 'time_s' || (metric === 'path_length_m' && family !== 'planning')) && groups.some((g) => g.successes < g.n) && <p className="rs-note" data-testid="wb-ended">{metric === 'time_s' ? 'A drive that never arrives counts with the time at which it ended. So a method that gives up early looks quick here.' : 'A drive that never arrives counts with the metres it drove. So a method that gives up early looks short here.'}</p>}
      <p className="rs-note">Typical is the median. Under it is the range of the middle half of the runs; under “Succeeded”, the 95% interval.</p>

      <div className="tl-charts wb-charts">
        <figure><figcaption>{measure(m)}{unit(m)}: the lowest and the highest run, the middle half, and the median{m.timing ? ', on this device' : ''}</figcaption>
          <BoxPlot title={`${m.label} for each method`} unit={unit(m) ? m.unit : ''} rows={groups.map((g) => ({ series: byId.get(g.algorithm)!, stats: g.metrics[metric] }))} /></figure>
        <figure><figcaption>How often each one succeeds, with a 95% interval</figcaption>
          <SuccessBars title="How often each method succeeds" rows={groups.map((g) => ({ series: byId.get(g.algorithm)!, k: g.successes, n: g.n, low: g.success?.low ?? null, high: g.success?.high ?? null }))} /></figure>
        {sweepNames.length === 1 && <figure className="tl-wide"><figcaption>{measure(m)} as {sweepNames[0]} changes: the median, and a band for the middle half</figcaption>
          <SweepLine title={`${m.label} against ${sweepNames[0]}`} xLabel={sweepNames[0]} yLabel={`${measure(m)}${unit(m)}`}
            lines={series.map((s) => ({ series: s, pts: (summary.groups.filter((g) => g.algorithm === s.id)).map((g) => ({ x: Number(g.sweep[sweepNames[0]]), median: g.metrics[metric].median, q1: g.metrics[metric].q1, q3: g.metrics[metric].q3, n: g.metrics[metric].n })) }))} /></figure>}
        {sweepNames.length === 2 && <HeatmapBlock summary={summary} plan={plan} series={series} sweepNames={sweepNames} metric={m} />}
        <figure className="tl-wide"><figcaption>One mark for every run<Legend series={series} /></figcaption>
          <Scatter title={`${axes[0].label} against ${axes[1].label}, every run`} xLabel={`${measure(axes[0])}${unit(axes[0])}`} yLabel={`${measure(axes[1])}${unit(axes[1])}`}
            onPick={onPick ? (i) => { const r = records.find((x) => x.index === i); if (r) onPick(r); } : undefined}
            points={records.filter((r) => r.sweep_index === point && typeof r.metrics[axes[0].id] === 'number' && typeof r.metrics[axes[1].id] === 'number')
              .map((r) => ({ x: r.metrics[axes[0].id] as number, y: r.metrics[axes[1].id] as number, slot: byId.get(r.algorithm)!.slot, run: r.index, tip: `Run ${r.index}: ${byId.get(r.algorithm)!.label}, route ${r.scenario}, ${words(r.status)}` }))} /></figure>
      </div>

      {summary.paired.some((p) => p.sweep_index === point) && <details className="rs-fold"><summary>Is the difference more than luck?</summary><div className="tl-in">
        <p className="rs-note">Both methods had the same routes, so the test compares them route by route. The differences are the first method minus the second, in {measure(m).toLowerCase()}{unit(m)}. The p values are corrected for the number of pairs (Holm).</p>
        <Scroll label="The paired tests"><table className="rs-table tl-all" data-testid="wb-paired"><caption className="cl-sr">Each pair of methods on the routes they share: {m.label}</caption>
          <thead><tr><th scope="col">First and second</th><th scope="col">Verdict</th><th scope="col">Routes used</th><th scope="col">Median difference</th><th scope="col">Hodges–Lehmann</th><th scope="col">Rank-biserial</th><th scope="col">Wilcoxon p, corrected</th><th scope="col">Only the first, only the second succeeded</th><th scope="col">McNemar p, corrected</th></tr></thead>
          <tbody>{summary.paired.filter((p) => p.sweep_index === point).map((p) => { const t = p.metrics[metric]; return <tr key={p.a + p.b}>
            <th scope="row">{byId.get(p.a)?.label} and {byId.get(p.b)?.label}</th>
            {t ? <><td>{t.p === null ? t.reason : t.verdict}</td><td>{t.n_pairs}{t.n_excluded > 0 && `, ${t.n_excluded} left out`}</td><td>{fmt(t.median_diff)}</td><td>{fmt(t.hodges_lehmann)}</td><td>{fmt(t.rank_biserial, 2)}</td>
              <td>{t.p === null ? '—' : `${pval(t.p)}, ${pval(t.p_holm)}${t.method === 'exact' ? '' : ' (normal approximation)'}`}</td></>
              : <td colSpan={6}>not tested for this</td>}
            <td>{p.success.a_only}, {p.success.b_only}</td><td>{p.success.p === null ? p.success.reason : `${pval(p.success.p)}, ${pval(p.success.p_holm)}: ${p.success.verdict}`}</td></tr>; })}</tbody></table></Scroll>
      </div></details>}
    </>}

    {records.length > 0 && <>
      {failed > 0 && <p className="tl-failed">{failed} run{failed === 1 ? ' did' : 's did'} not succeed. <button type="button" className="tl-plain" onClick={() => { setFailures(true); setEveryRun(true); setPage(0); }}>{failed === 1 ? 'See why' : 'See them'}</button></p>}
      <details className="rs-fold" data-testid="wb-every-run" open={everyRun} onToggle={(e) => setEveryRun(e.currentTarget.open)}><summary>Every run</summary><div className="tl-in">
        <div className="tl-fields" role="group" aria-label="Which runs to list">
          <label className="cl-field">Method<select value={filterAlgo} onChange={(e) => { setFilterAlgo(e.target.value); setPage(0); }}><option value="">All</option>{series.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
          <label className="cl-field">Outcome<select value={filterStatus} onChange={(e) => { setFilterStatus(e.target.value); setPage(0); }}><option value="">All</option>{statuses.map((s) => <option key={s} value={s}>{words(s)}</option>)}</select></label>
          <label className="tl-check"><input type="checkbox" checked={failures} onChange={(e) => { setFailures(e.target.checked); setPage(0); }} />Only the ones that failed</label>
          <output aria-live="polite">{rows.length} of {records.length}</output>
        </div>
        <Scroll label="Every run"><table className="rs-table tl-all" data-testid="wb-runs"><caption className="cl-sr">Every run, the failed ones too</caption>
          <thead><tr>{head('index', 'Run')}{sweepNames.map((n) => <th key={n} scope="col">{n}</th>)}{head('algorithm', 'Method')}{head('scenario', 'Route')}{head('status', 'Outcome')}
            {shownMetrics.slice(0, 6).map((x) => head(x.id, x.label))}<th scope="col">{compareHref || onPick ? 'Watch it' : 'Why it failed'}</th></tr></thead>
          <tbody>{rows.slice(page * PAGE, page * PAGE + PAGE).map((r) => <tr key={r.index} data-chain={r.chain}>
            <td>{r.index}</td>{sweepNames.map((n) => <td key={n}>{String(r.sweep[n])}</td>)}<td>{byId.get(r.algorithm)?.label ?? r.algorithm}</td><td>{r.scenario}</td>
            <td>{r.success ? words(r.status) : <b>{words(r.status)}</b>}{r.error ? ` (${r.error})` : ''}</td>
            {shownMetrics.slice(0, 6).map((x) => <td key={x.id}>{typeof r.metrics[x.id] === 'boolean' ? (r.metrics[x.id] ? 'yes' : 'no') : fmt(r.metrics[x.id] as number | null)}</td>)}
            <td>{compareHref ? <a href={compareHref(r)}>{r.success || r.fail_tick === null || spec.family === 'multirobot' ? 'Replay' : `Replay from ${(r.fail_tick * 0.1).toFixed(1)} s`}</a>
              : onPick && <button type="button" className="tl-plain" onClick={() => onPick(r)}>Watch it</button>}{!r.success && diagnose && <FailureReason key={r.chain} run={r} diagnose={diagnose} />}</td></tr>)}</tbody></table></Scroll>
        {rows.length > PAGE && <div className="rs-buttons"><button type="button" className="cl-btn cl-btn--line" disabled={page === 0} onClick={() => setPage((x) => x - 1)}>Previous</button><span>Page {page + 1} of {Math.ceil(rows.length / PAGE)}</span><button type="button" className="cl-btn cl-btn--line" disabled={(page + 1) * PAGE >= rows.length} onClick={() => setPage((x) => x + 1)}>Next</button></div>}
      </div></details>
    </>}
  </section>;
}

function HeatmapBlock({ summary, plan, series, sweepNames, metric }: { summary: Summary; plan: PlanInfo; series: Series[]; sweepNames: string[]; metric: MetricDef }) {
  const [algo, setAlgo] = useState(series[0].id);
  const params = (plan.spec.sweep as { params: { name: string; values: (number | string)[] }[] }).params;
  const xs = params[0].values, ys = params[1].values;
  const cell = (xi: number, yi: number) => {
    const g = summary.groups.find((gg) => gg.algorithm === algo && gg.sweep[sweepNames[0]] === xs[xi] && gg.sweep[sweepNames[1]] === ys[yi]);
    return { v: g?.metrics[metric.id].median ?? null, n: g?.metrics[metric.id].n ?? 0 };
  };
  return <figure className="tl-wide"><figcaption>The median of {measure(metric).toLowerCase()}{unit(metric)} for each pair of settings
    {series.length > 1 && <label className="cl-field">Method<select value={algo} onChange={(e) => setAlgo(e.target.value)}>{series.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>}</figcaption>
    <Heatmap xs={xs} ys={ys} cell={cell} xLabel={sweepNames[0]} yLabel={sweepNames[1]} title={`${metric.label} for ${series.find((s) => s.id === algo)!.label}`} better={metric.better} /></figure>;
}
