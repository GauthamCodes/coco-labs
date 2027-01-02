// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * R1: build an experiment and run it here. One opened from a link is rebuilt from its spec and run again; when the link
 * carries its creator's digest, the page says whether every count came out exactly the same. Verify runs a random 10%
 * again and checks each one's hash chain and counts against the records already on the page.
 * V9: the form on the left, what will run and its button beside it (at the bottom of a phone's screen), the results below.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { BROKEN_LINK } from '../design/Lost';
import { reducedMotion } from '../prefs';
import { Builder } from './Builder';
import { verifyWords } from './form_rules';
import { compareHrefFor, replayable } from './compare_link';
import { downloadExport } from './exports';
import { experimentLink, readExperimentLink } from './links';
import { ownSpec, QUESTIONS } from './questions';
import { Results } from './Results';
import { setName } from './sets';
import { defaultSpec, heavy, MEASURED, META, planningPreset, runCount, worldId, type ExperimentSpec, type PlanningPreset } from './spec';
import { timeLeft } from './pool';
import { hostInfo, onPhone, sameRun, useExperiment } from './useExperiment';

const SITE = () => new URL(import.meta.env.BASE_URL, window.location.href).href;
type Check = { kind: 'link'; ok: boolean; digest: string; expected: string } | { kind: 'verify'; checked: number; bad: number[] };
// a measured 200-run A* and Dijkstra experiment, with the browser's setup (docs/v4/data/paths-candidate/v4-{desktop,landscape}-research.json)
const SECONDS_200 = () => (onPhone() ? 108.472 : 67.018);
const PRESETS: PlanningPreset[] = ['quick', 'thorough'];
const some = (n: number, one: string) => `${Number.isFinite(n) ? n : 0} ${one}${n === 1 ? '' : 's'}`;

/** `&set=<id>&for=<family>`: a fixed set of routes to start from (the Benchmarks page's link), ready but not running. */
function specOnSet(q: URLSearchParams): ExperimentSpec | null {
  const s = META.suitesV1.find((x) => x.id === q.get('set')), family = s?.families.find((f) => f === q.get('for'));
  return s && family ? { ...defaultSpec(family), title: `${setName(s.id)}: ${MEASURED[family]}`, world: s.world, scenarios: { kind: 'suite', id: s.id, version: s.version } } : null;
}

export function Experiments() {
  const opened = useMemo(() => { try { return { link: readExperimentLink(window.location.search, window.location.hash), error: '' }; } catch { return { link: null, error: BROKEN_LINK }; } }, []);
  const asked = QUESTIONS.find((q) => q.id === new URLSearchParams(window.location.search).get('question'));
  const onSet = useMemo(() => specOnSet(new URLSearchParams(window.location.search)), []);
  /** What the form was filled from: a preset, a question, the link, or nothing any more once it was changed. */
  const [from, setFrom] = useState(() => (opened.link ? 'link' : asked?.id ?? (onSet ? '' : 'quick')));
  const [spec, setSpec] = useState<ExperimentSpec>(() => opened.link?.spec ?? (asked && ownSpec(asked)) ?? onSet ?? planningPreset('quick'));
  const [check, setCheck] = useState<Check | null>(null);
  const [copied, setCopied] = useState<{ link: string; ok: boolean } | null>(null);
  const x = useExperiment();
  const { plan, records, summary, running, progress: p } = x;
  const below = useRef<HTMLDivElement>(null);
  // the results open under a long form: bring them into view when a run starts (phones above all)
  const reveal = () => requestAnimationFrame(() => below.current?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' }));

  const run = async (s: ExperimentSpec = spec) => {
    setCheck(null); setCopied(null);
    const sum = await x.run(s, { onPlan: reveal });
    if (sum?.complete && opened.link?.digest && JSON.stringify(opened.link.spec) === JSON.stringify(s)) {
      setCheck({ kind: 'link', ok: sum.digest === opened.link.digest, digest: sum.digest, expected: opened.link.digest });
    }
  };
  useEffect(() => { if (opened.link) void run(opened.link.spec); else if (opened.error) x.setError(opened.error); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const verify = async () => {
    const n = Math.max(1, Math.round(records.length * 0.1));
    const pick = records.map((r) => [crypto.getRandomValues(new Uint32Array(1))[0], r] as const).sort((a, b) => a[0] - b[0]).slice(0, n).map((q) => q[1]);
    x.setBusy(`Running ${n} of them again…`);
    try {
      const again = await x.getPool().run(x.ran, worldId(spec), pick.map((r) => r.index)).done;
      const want = new Map(pick.map((r) => [r.index, r]));
      setCheck({ kind: 'verify', checked: again.length, bad: again.filter((r) => !sameRun(r, want.get(r.index)!)).map((r) => r.index) });
    } catch (e) { x.setError(String((e as Error).message)); }
    x.setBusy('');
  };
  const link = () => experimentLink(spec, SITE(), summary?.complete && x.ran === JSON.stringify(spec) ? summary.digest : undefined);
  const copy = async () => {
    const l = link();
    // the link is always shown too: a browser may refuse the clipboard, and it is worth seeing
    try { await navigator.clipboard.writeText(l); setCopied({ link: l, ok: true }); } catch { setCopied({ link: l, ok: false }); }
  };
  const change = (next: ExperimentSpec, now = '') => { if (running) return; setSpec(next); setFrom(now); x.clear(); setCopied(null); setCheck(null); };
  // a download that fails says why, and while it is made nothing else starts (a long trace export used to show nothing)
  const save = (traces: boolean) => {
    x.setBusy(traces ? 'Recording every step of every run…' : 'Making the files…');
    downloadExport(x.getPool(), spec, records, hostInfo(x.getPool().size), traces).catch((e: unknown) => x.setError(String((e as Error).message))).finally(() => x.setBusy(''));
  };

  const n = runCount(spec), points = (spec.sweep?.params ?? []).reduce((all, q) => all * Math.max(1, q.values.length), 1), methods = spec.algorithms.length;
  const load = heavy(spec, onPhone()), done = summary && !running;
  const seconds = PRESETS.includes(from as PlanningPreset) ? Math.ceil(SECONDS_200() * n / 200) : null;
  const left = p && (p.paused ? 'paused' : timeLeft(p.etaMs));

  return <>
    {opened.link && <p role="note" className="tl-note">This experiment came with the link. Your browser is running it again{opened.link.digest ? ' and will say whether every number is the same' : ''}.</p>}
    {check?.kind === 'link' && <p className={check.ok ? 'tl-note' : 'tl-wrong'} role="status" data-testid="wb-link-check">{check.ok
      ? `Reproduced exactly: every outcome, hash chain and count is the same as in the link (digest ${check.digest.slice(0, 16)}…).`
      : `DIFFERS from the link: the digest is ${check.digest.slice(0, 16)}… here and ${check.expected.slice(0, 16)}… in the link. Please report this.`}</p>}
    <Builder spec={spec} onSpec={(next) => change(next)} onRun={() => void run()}
      start={<label className="cl-field">Start from<select value={from} onChange={(e) => {
        const id = e.target.value, q = QUESTIONS.find((z) => z.id === id);
        change(q ? ownSpec(q) : planningPreset(id as PlanningPreset), id);
      }}>
        {from === '' && <option value="">Your own</option>}{from === 'link' && <option value="link">The one in the link</option>}
        <option value="quick">A quick one, 20 runs</option><option value="thorough">A thorough one, 100 runs</option>
        <optgroup label="A question from the list">{QUESTIONS.map((q) => <option key={q.id} value={q.id}>{q.question}</option>)}</optgroup>
      </select></label>}
      run={<>
        <p className="tl-count"><b>{p ? p.done : Number.isFinite(n) ? n : 0}</b> {p ? `of ${p.total} done` : n === 1 ? 'run' : 'runs'}</p>
        {p ? <>
          <div className="rs-bar" role="progressbar" aria-label="Runs finished" aria-valuemin={0} aria-valuemax={p.total} aria-valuenow={p.done}><span style={{ width: `${100 * p.done / Math.max(1, p.total)}%` }} /></div>
          <p className="tl-run-says" role="status">{left}</p>
          <div className="rs-buttons"><button type="button" className="cl-btn cl-btn--line" onClick={p.paused ? x.resume : x.pause}>{p.paused ? 'Go on' : 'Pause'}</button>
            <button type="button" className="cl-btn cl-btn--line" onClick={() => void x.stop(spec)}>Stop here</button></div>
        </> : <>
          <p className="tl-run-says">{some(methods, 'method')} on {some(n / methods / points, 'route')}{points > 1 && `, ${points} settings`}.{seconds !== null && ` About ${seconds} seconds in our test.`}{load.warn && ` ${load.reason}`}</p>
          <button type="submit" className="cl-btn" disabled={running}>{x.busy.startsWith('Starting') ? 'Starting…' : done ? 'Run it again' : 'Run the experiment'}</button>
        </>}
        {x.busy && <p role="status" className="tl-run-says">{x.busy}</p>}
        {x.error && <p role="alert" className="tl-wrong">{x.error}</p>}
      </>} />
    <div ref={below} className="tl-below" />
    {plan && <>
      <Results spec={spec} plan={plan} records={records} summary={summary} compareHref={replayable(spec.family) ? (r) => compareHrefFor(spec, r) : undefined} diagnose={x.diagnose} />
      {summary && <section className="tl-take" aria-label="Keep or check these results">
        <h3>Keep it, or check it</h3>
        <p>Run the same experiment anywhere and you get the same numbers. The link carries it, and says whether they match.</p>
        <div className="rs-buttons">
          <button type="button" className="cl-btn cl-btn--line" onClick={() => void copy()}>Copy link</button>
          <button type="button" className="cl-btn cl-btn--line" onClick={() => void verify()} disabled={running} data-testid="wb-verify">Run a random 10% again</button>
          <button type="button" className="cl-btn cl-btn--line" onClick={() => save(false)} disabled={running}>Download the results</button>
          {/* a fleet's runs have no one robot's steps to record (arena_glue's trace op reads one Arena): QA 2026-12-29 */}
          {spec.family !== 'planning' && spec.family !== 'multirobot' && <button type="button" className="cl-btn cl-btn--line" onClick={() => save(true)} disabled={running}>Export with traces</button>}
        </div>
        {copied && <label className="cl-field tl-linked">{copied.ok ? 'Copied. This is the link:' : 'Copy this link:'}
          <input readOnly value={copied.link} data-testid="wb-link" onFocus={(e) => e.currentTarget.select()} /></label>}
        {check?.kind === 'verify' && <p className={check.bad.length ? 'tl-wrong' : ''} role="status" data-testid="wb-verify-result">{verifyWords(check.checked, check.bad)}</p>}
        <p className="rs-digest" data-testid="wb-digest">Digest {summary.digest.slice(0, 16)}… · {x.getPool().size} worker{x.getPool().size === 1 ? '' : 's'}</p>
      </section>}
    </>}
  </>;
}
