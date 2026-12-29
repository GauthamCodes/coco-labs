// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * One experiment in this browser: plan it, run it on the worker pool, pause, resume or stop it, and its statistics.
 * The builder and the answer pages share this. Nothing here computes a result: coco_lab does, in the workers.
 */
import { useEffect, useRef, useState } from 'react';
import { pyReason } from '../arena/py_error';
import { why } from '../design/Lost';
import { downloadExport } from './exports';
import type { DiagnoseRun } from './FailureReason';
import { defaultPoolSize, ExperimentPool, fairOrder, type PlanInfo, type Progress, type RunRecord } from './pool';
import type { Summary } from './Results';
import { runCount, worldId, type ExperimentSpec } from './spec';

/** A phone gets fewer workers and shorter suggestions. */
export const onPhone = () => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;

/** What a run must repeat exactly: its outcome, its hash chain and every number but the time it took. */
export const sameRun = (a: RunRecord, b: RunRecord) => {
  const numbers = (r: RunRecord) => JSON.stringify(Object.entries(r.metrics).filter(([k]) => k !== 'compute_ms').sort());
  return a.chain === b.chain && a.status === b.status && numbers(a) === numbers(b);
};

/** The planner's own words for the fields of the form (coco_lab.experiments, coco_lab.rng). */
const FIELDS: [RegExp, string][] = [[/^n (?=is )/, '“How many” '], [/^min_separation_m (?=is )/, '“At least this long” '], [/^min_clearance_m (?=is )/, '“Free space around each end” '], [/^limits\.max_ticks (?=is )/, '“Stop a run after” '],
  [/^seed must be an int in .*$/, '“Random seed” is a whole number from 0.']];
/** What the planner refuses, in its own words and without its program's lines (v8.0.1: the whole traceback stood beside the button), by the name that the form gives a field. */
export function refusal(message: string): string {
  const said = FIELDS.reduce((s, [is, name]) => s.replace(is, name), pyReason(message).replace(/^(Spec|Scenario|Value)Error: /, ''));
  return why(said.charAt(0).toUpperCase() + said.slice(1));
}

/** Shows what has come in: at once when the last time was longer than `gap` ago, else as soon as it is, so that the picture is never longer behind than that. */
export function paced(show: () => void, gap = 250) {
  let last = -Infinity, late: ReturnType<typeof setTimeout> | undefined;
  const now = () => { clearTimeout(late); late = undefined; last = performance.now(); show(); };
  return { call: () => { if (performance.now() - last >= gap) now(); else late ??= setTimeout(now, gap); }, stop: () => { clearTimeout(late); late = undefined; } };
}

export function useExperiment() {
  const [plan, setPlan] = useState<PlanInfo | null>(null);
  const [records, setRecords] = useState<RunRecord[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState<{ says: string; wrong?: boolean } | null>(null);   // the files being written, or why they were not
  const pool = useRef<ExperimentPool | null>(null);
  const handle = useRef<ReturnType<ExperimentPool['run']> | null>(null);
  const [ran, setRan] = useState('');   // the spec these records belong to, as text
  const getPool = () => (pool.current ??= new ExperimentPool(defaultPoolSize(navigator as Navigator & { deviceMemory?: number }, onPhone())));
  useEffect(() => () => pool.current?.close(), []);

  /** Which run is on the page: an answer that comes for an earlier one (a stopped run's statistics) is dropped (QA 2026-12-29). */
  const current = useRef(0);
  const clear = () => { current.current++; setPlan(null); setRecords([]); setSummary(null); setError(''); setSaving(null); };

  /** Run the whole spec, in the given order if there is one. Resolves with the statistics, or null when it stopped early or failed. */
  const run = async (spec: ExperimentSpec, { onPlan, order }: { onPlan?: () => void; order?: number[] } = {}): Promise<Summary | null> => {
    clear();
    const text = JSON.stringify(spec), world = worldId(spec);
    const got: RunRecord[] = [];
    // (a slow run left the table at "1 of 4" beside "3 of 4 done": v8.0.1)
    const soFar = paced(() => setRecords([...got]));
    try {
      setBusy('Starting COCO’s model…');
      const p = await getPool().plan(text, world, order?.length ?? runCount(spec));
      setRan(text); setPlan(p); setBusy(''); onPlan?.();
      const routes = p.scenarios.length, points = Math.max(1, p.sweep_points.length);
      const h = getPool().run(text, world, order ?? fairOrder(points, p.n_runs / (points * Math.max(1, routes)), routes), {
        onRecord: (r) => { got.push(r); soFar.call(); },
        onProgress: setProgress,
      });
      handle.current = h;
      const all = await h.done;
      soFar.stop(); handle.current = null; setRecords(all); setProgress(null);
      if (all.length < p.n_runs) return null;   // stop() works out the rest
      setBusy('Working out the statistics…');
      const sum = await getPool().summary(text, world, all) as unknown as Summary;
      setSummary(sum); setBusy('');
      return sum;
    } catch (e) { soFar.stop(); handle.current = null; setProgress(null); setBusy(''); setError(refusal(String((e as Error).message))); return null; }
  };

  /** Stop now and keep every finished run. */
  const stop = async (spec: ExperimentSpec) => {
    const h = handle.current; if (!h) return;
    h.cancel(); handle.current = null;
    const mine = current.current;
    const partial = await h.done; setRecords(partial); setProgress(null);
    if (!partial.length) return;
    // stopping ended every busy worker: the statistics wait for a new one, and meanwhile nothing else starts
    setBusy('Working out the statistics…');
    try {
      const sum = await getPool().summary(JSON.stringify(spec), worldId(spec), partial) as unknown as Summary;
      if (mine === current.current) setSummary(sum);
    } catch (e) { if (mine === current.current) setError(refusal(String((e as Error).message))); }
    setBusy('');
  };

  /** The files of these runs, saved. With `traces` every run is driven again, which takes a while: it says how far it is, and what went wrong. */
  const save = async (spec: ExperimentSpec, traces = false) => {
    const again = (done: number) => setSaving({ says: `Driving every run again for its trace: ${done} of ${records.length} done. Stay on this page until the file is saved.` });
    if (traces) again(0); else setSaving({ says: 'Writing the files…' });
    try { await downloadExport(getPool(), spec, records, hostInfo(getPool().size), traces, again); setSaving(null); } catch (e) { setSaving({ says: `Nothing was saved. ${refusal(String((e as Error).message))}`, wrong: true }); }
  };
  const specRan = () => JSON.parse(ran) as ExperimentSpec;
  const diagnose: DiagnoseRun | undefined = summary && ran ? (record) => getPool().diagnose(ran, worldId(specRan()), record) : undefined;
  return {
    plan, records, summary, progress, busy, error, saving, ran, diagnose, getPool, clear, run, stop, save, setBusy, setError,
    running: progress !== null || busy !== '',
    pause: () => handle.current?.pause(), resume: () => handle.current?.resume(),
  };
}

export function hostInfo(workers: number) {
  const nav = navigator as Navigator & { deviceMemory?: number; userAgentData?: { platform?: string } };
  return { runner: 'pyodide', user_agent: nav.userAgent, platform: nav.userAgentData?.platform ?? nav.platform,
    cores: nav.hardwareConcurrency ?? null, device_memory_gb: nav.deviceMemory ?? null, workers, page: window.location.origin };
}
