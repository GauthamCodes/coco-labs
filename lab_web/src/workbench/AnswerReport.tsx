// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { useEffect, useState } from 'react';
import { FailureReason, type DiagnoseRun } from './FailureReason';
import { finding, percent } from './answer';
import { BoxPlot, SuccessBars, type Series } from './charts';
import { saveBytes } from './exports';
import type { PlanInfo, RunRecord } from './pool';
import type { Summary } from './Results';
import { label, META, type ExperimentSpec } from './spec';
import { compareHrefFor } from './compare_link';
import { experimentLink } from './links';

const BASE = import.meta.env.BASE_URL;
const absolute = (href: string) => new URL(href, window.location.href).href;
const escapeMarkdown = (text: string) => text.replace(/[\\`*_{}\[\]<>()#+.!|]/g, '\\$&');
const caveat = 'The MODEL results come from the browser simulation. Related STACK runs use ROS 2 in Gazebo and may use different implementations, sensors and motion rules. Treat them as a comparison of systems under recorded conditions.';

export function AnswerReport({ question, description, metric, spec, plan, summary, records, questionId, diagnose }: {
  question: string; description: string; metric: string; spec: ExperimentSpec; plan: PlanInfo;
  summary: Summary; records: RunRecord[]; questionId: string; diagnose?: DiagnoseRun;
}) {
  const suite = spec.scenarios.kind === 'suite' ? spec.scenarios.id : null;
  const gapHref = suite && `${BASE}?view=workbench&tab=gap#gap-${suite}-${spec.family}`;
  const [hasStack, setHasStack] = useState<boolean | null>(null);
  useEffect(() => {
    let active = true;
    setHasStack(null);
    if (!suite) { setHasStack(false); return; }
    void fetch(`${BASE}generated/r3/gap.json`, { credentials: 'omit' })
      .then(r => r.ok ? r.json() : null)
      .then(data => { if (active) setHasStack(Boolean(data?.[spec.family]?.[suite])); })
      .catch(() => { if (active) setHasStack(false); });
    return () => { active = false; };
  }, [suite, spec.family]);

  const algo = plan.spec.algorithms as { id: string; label: string }[];
  const series: Series[] = algo.map((a, slot) => ({ id: a.id, label: a.label || label(a.id), slot }));
  const byId = new Map(series.map(s => [s.id, s]));
  const names = new Map(series.map(s => [s.id, s.label]));
  const words = finding(summary, metric, description, names);
  if (!words) return null;
  const outcomes = summary.groups.map(g => ({ series: byId.get(g.algorithm)!, k: g.successes, n: g.n,
    low: g.success?.low ?? null, high: g.success?.high ?? null }));
  const measures = summary.groups.flatMap(g => g.metrics[metric]
    ? [{ series: byId.get(g.algorithm)!, stats: g.metrics[metric] }] : []);
  const unit = META.metrics[spec.family].find(m => m.id === metric)?.unit ?? '';
  const failures = records.filter(r => !r.success).sort((a, b) => a.index - b.index);
  const reproduce = new URL(experimentLink(spec, absolute(BASE), summary.digest));
  reproduce.searchParams.set('intent', 'research');
  reproduce.searchParams.set('question', questionId);
  const printAnswer = () => {
    document.body.dataset.printAnswer = '';
    window.addEventListener('afterprint', () => { delete document.body.dataset.printAnswer; }, { once: true });
    window.print();
  };
  const exportMd = () => {
    const md = [`# ${escapeMarkdown(question)}`, '', words, '',
      `MODEL · ${summary.n_runs} runs · digest ${summary.digest}`, '',
      `[Reproduce this experiment](${reproduce.href})`, '', '## Success rates', '',
      '| Method | Successful runs | 95% interval |', '| --- | --- | --- |',
      ...outcomes.map(row => `| ${escapeMarkdown(row.series.label)} | ${row.k} / ${row.n} | ${row.low === null || row.high === null ? '—' : `${percent(row.low)}–${percent(row.high)}`} |`),
      '', '## Metric distribution', '', '| Method | N | Min | Q1 | Median | Q3 | Max |',
      '| --- | --- | --- | --- | --- | --- | --- |',
      ...measures.map(({ series: s, stats }) => `| ${escapeMarkdown(s.label)} | ${stats.n} | ${[stats.min, stats.q1, stats.median, stats.q3, stats.max].map(v => v ?? '—').join(' | ')} |`),
      '', `## Failures (${failures.length})`, '',
      ...failures.map(r => `- ${escapeMarkdown(r.status)} · [Replay run ${r.index}](${absolute(compareHrefFor(spec, r))})`)];
    if (hasStack && gapHref) md.push('', '## ROS 2 comparison', '', caveat, '', `[Recorded runs](${absolute(gapHref)})`);
    saveBytes(`coco-answer-${questionId}.md`, new TextEncoder().encode(md.join('\n') + '\n'), 'text/markdown;charset=utf-8');
  };
  return <section className="wb-section wb-answer" aria-labelledby="answer-title" data-testid="research-answer">
    <h2 id="answer-title">{question}</h2>
    <p><b>MODEL</b> · {summary.n_runs} runs <span className="wb-print-digest">· digest {summary.digest}</span></p>
    <p data-testid="research-finding">{words}</p>
    <div className="wb-actions">
      <a href={reproduce.href}>Reproduce this experiment</a>
      <button onClick={exportMd} disabled={hasStack === null}>Download Markdown</button>
      <button onClick={printAnswer} disabled={hasStack === null}>Print or save as PDF</button>
    </div>
    <div className="wb-charts">
      <figure><figcaption>Success rate, with 95% intervals</figcaption>
        <SuccessBars title="Success rate by method" rows={outcomes} />
      </figure>
      <figure><figcaption>{description}. Box shows the middle half of the measurements.</figcaption>
        <BoxPlot title={description} unit={unit} rows={measures} />
      </figure>
    </div>
    <h3>Failed runs ({failures.length})</h3>
    {failures.length ? <ul>{failures.map(r => <li key={r.index}>
      {names.get(r.algorithm)} · {r.scenario} · {r.status.replaceAll('_', ' ')} · <a href={compareHrefFor(spec, r)}>Replay run {r.index}</a>
      {diagnose && <FailureReason key={r.chain} run={r} diagnose={diagnose} />}
    </li>)}</ul> : <p>Every run met the success condition.</p>}
    {hasStack && gapHref && <p>{caveat} <a href={gapHref}>See the recorded ROS 2 results</a></p>}
  </section>;
}
