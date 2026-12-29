// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * R2.3 · Algorithm Studio (Research): write a planner, controller or localiser in Python against
 * coco_lab.api, run it on one route and watch it think, put it beside one of COCO's own, test it on a
 * whole set of routes with R1's statistics, save it, share it. V9: the code on paper, its run on the
 * dark floor beside it, and one button.
 *
 * Everything the file does happens in the user-code sandbox (sandbox.ts; ADR 0012). Code from a
 * link is shown, never run, until the reader presses "Run this code".
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { setLive } from '../design/evidence';
import { inWords } from '../design/EvidenceLabel';
import { Scroll } from '../design/Scroll';
import { useNarrow } from '../design/useMedia';
import { Lost } from '../design/Lost';
import { readPref, writePref } from '../prefs';
import { label as algoLabel, META, STOPS, type ExperimentSpec } from '../workbench/spec';
import { FailureReason, type Diagnosis, type DiagnoseRun } from '../workbench/FailureReason';
import { Results, type Summary } from '../workbench/Results';
import { timeLeft, type PlanInfo, type RunRecord } from '../workbench/pool';
import { Sandbox, type Chunk, type Ended, type Family } from './sandbox';
import { SandboxPool, type PoolProgress } from './sandbox_pool';
import { onPhone } from '../workbench/useExperiment';
import { setName, useJson } from '../workbench/sets';
import { floorMap, StudioView, type Floor, type Look, type MapInfo, type RunDraw } from './StudioView';
import { ASKED, ended, FIRST, GROUPS, measure, measured, TIES } from './words';
import { codeFragment, isRouteIndex, readCodeFragment } from './codelink';
import { saveBytes, zipFiles } from '../workbench/exports';
import { codeSha256, FAMILY_OF, kindOf, TEMPLATES, templateById, type Kind, type StudioFamily } from './templates';
import type { StudioEditor } from './editor';
import { REPO_BLOB_URL } from '../../site.config';

const BASE = import.meta.env.BASE_URL;
const API_DOC = `${REPO_BLOB_URL}docs/v2/r2/API.md`;
const MAX_FILE = 256 * 1024;

interface Draft { code: string; file: string; template: string; suite: string; index: number }
const isDraft = (v: unknown): v is Draft => typeof v === 'object' && v !== null && typeof (v as Draft).code === 'string'
  && typeof (v as Draft).file === 'string' && typeof (v as Draft).suite === 'string' && isRouteIndex((v as Draft).index);
/** What the page says when a link names a set of routes, or a route, that is not there (v8.0.1): it opens on what is. */
export const SET_GONE = 'This link names a set of routes COCO Lab doesn’t have.';
export const SET_ELSE = 'This link names a set of routes that is not for this kind of code, so it opened on another set.';
export const ROUTE_GONE = (set: string, n?: number | null) => `This link names a route that doesn’t exist${typeof n === 'number' ? `: “${set}” has ${n} routes` : ` in “${set}”`}. It opened on route 1.`;
/** What a link (a code link, or a leaderboard entry) may set: a set COCO Lab has, and one for this kind of code, and a route by
 * its place in it; anything else keeps the page's own set, opens route 1 and says why. `asked`: the route to check against the
 * set once it has come (its upper end). Exported for the tests. */
export function linkRoutes(suite: string | undefined, index: unknown, family: StudioFamily | null, current: string): { suite?: string; index?: number; asked?: number; error?: string } {
  const set = suite === undefined ? undefined : META.suites.find((x) => x.id === suite);
  if (suite !== undefined && !(set && (family === null || (set.families as string[]).includes(family)))) return { index: 0, error: set ? SET_ELSE : SET_GONE };
  if (index === undefined) return { suite: set?.id };
  if (!isRouteIndex(index)) { const of = set ?? META.suites.find((x) => x.id === current); return { suite: set?.id, index: 0, error: ROUTE_GONE(setName(of?.id ?? current), of?.n) }; }
  return { suite: set?.id, index, asked: index };
}
/** Once the set has come: a route it does not have becomes route 1, and a link that asked for it is told (null: it has it). */
export function fitRoute(index: number, n: number, asked: number | null, set: string): { index: number; error?: string } | null {
  if (isRouteIndex(index) && index < n) return null;
  return asked !== null ? { index: 0, error: ROUTE_GONE(set, n) } : { index: 0 };
}

interface Scenario { id: string; start: number[]; goal: number[]; seed: number }
interface SuiteFile { id: string; version: number; world: string; families: string[]; scenarios: Scenario[] }
interface Report {
  problems: { message: string; tick: number | null }[]; last_problem?: { message: string; tick: number | null } | null; n_problems: number; clamped: number; clamp_examples: string[];
  calls: number; call_ms_max?: number; call_ms_total?: number; dropped_events: number; console: string; notes?: string[];
  error: { type: string; message: string; line: number | null; frames: { line: number; function: string }[]; problems?: { line: number; message: string }[] } | null;
}
interface Rec extends RunRecord { deterministic?: boolean; report?: Report; draw?: { path_cells: number[][]; cut: number } }
interface Pane { draw: RunDraw; rec: Rec | null; failure: Ended | null; title: string; diagnose?: DiagnoseRun }
export interface StackEntry { label: string; rows: { metric: string; model: string; stack: string; gap: string }[]; source: string }

/** R2.7: the same file in the browser's model and as a real ROS 2 node in Gazebo + Nav2. */
export function BrowserVsRos({ s }: { s: StackEntry }) {
  const narrow = useNarrow();
  return <section className="rs-part" data-testid="studio-stack">
    <h2>The same file in ROS 2</h2>
    <p>This exact file has also run as a ROS 2 node, as a part of Nav2 in the Gazebo simulator.</p>
    <Scroll label="The browser model against ROS 2">{narrow
      // on a phone each measure has a line of its own, with its three values under it
      ? <table className="rs-table st-both"><thead><tr><th scope="col">Browser model</th><th scope="col">ROS 2 in Gazebo</th><th scope="col">Difference</th></tr></thead>
        {s.rows.map((r) => <tbody key={r.metric}><tr><th scope="rowgroup" colSpan={3}>{measure(r.metric)}</th></tr>
          <tr><td>{measured(r.model)}</td><td>{measured(r.stack)}</td><td>{measured(r.gap)}</td></tr></tbody>)}</table>
      : <table className="rs-table"><thead><tr><th scope="col">Measure</th><th scope="col">Browser model</th><th scope="col">ROS 2 in Gazebo</th><th scope="col">Difference</th></tr></thead>
        <tbody>{s.rows.map((r) => <tr key={r.metric}><th scope="row">{measure(r.metric)}</th><td>{measured(r.model)}</td><td>{measured(r.stack)}</td><td>{measured(r.gap)}</td></tr>)}</tbody></table>}</Scroll>
    {/* V3 (re-audit R-P2-16): the evidence paths are links, as in the lessons */}
    <p className="rs-note">What was tested: {s.label}. {inWords(s.source).split(/(docs\/[\w./-]*\w)/).map((part, i) => (i % 2
      ? <a key={i} href={`${REPO_BLOB_URL}${part}`} target="_blank" rel="noreferrer">{part}</a> : part))}</p>
  </section>;
}

/** What the per-call times were measured on: what the browser offers without a user-agent string. */
function deviceLabel(): string {
  const d = (navigator as Navigator & { userAgentData?: { brands?: { brand: string }[]; platform?: string } }).userAgentData;
  const brand = d?.brands?.map((b) => b.brand).find((b) => !/Not.?A.?Brand|Chromium/i.test(b));
  return `${brand ?? 'this browser'}${d?.platform ? ` on ${d.platform}` : ''}, ${navigator.hardwareConcurrency ?? '?'} cores`;
}

const fmtN = (v: unknown) => (typeof v === 'number' ? (Number.isInteger(v) ? String(v) : v.toFixed(3)) : v === null || v === undefined ? '—' : String(v));

/** When in a drive something was wrong; nothing for a planner, which is asked once. */
const atTime = (p: { tick: number | null }) => (p.tick !== null ? `At ${(p.tick * .1).toFixed(1)} s: ` : '');
/** The answer that ended a run, if one did. A drive forgives a wrong answer for up to 0.3 s, so an earlier one may have nothing to do with how it ended. */
const endedBy = (rec: Rec) => (!rec.success && BY_AN_ANSWER.has(rec.status) ? rec.report?.last_problem ?? undefined : undefined);
const BY_AN_ANSWER = new Set(['error', 'invalid_output', 'invalid_path', 'collision', 'no_valid_control']);
/** Whose results still stand on the page, after the file or the set of routes has changed. */
const earlier = (file: boolean, routes: string) => (file || routes ? `This is about ${[file && 'your file as it was before you changed it', routes && `the routes of “${routes}”`].filter(Boolean).join(', and about ')}.` : undefined);
/** The set of routes that an experiment ran on. */
const routesOf = (s: ExperimentSpec) => (s.scenarios.kind === 'suite' ? s.scenarios.id : '');
const isStarterAstar = (code: string) => code === templateById('planner_astar')?.source;

/** The method each kind of file is measured against first. */
const OWN: Record<StudioFamily, string> = { planning: 'astar', control: 'dwa', localisation: 'mcl' };

export default function StudioTab() {
  const asked = useMemo(() => templateById(new URLSearchParams(window.location.search).get('template') ?? ''), []);
  const draft = useMemo(() => (asked ? null : readPref<Draft | null>('studio', null, (v): v is Draft | null => v === null || isDraft(v))), [asked]);
  const first = asked ?? templateById(draft?.template ?? 'planner_astar') ?? TEMPLATES[0];
  const [code, setCode] = useState(draft?.code ?? first.source);
  const [file, setFile] = useState(draft?.file ?? `${first.id}.py`);
  const [template, setTemplate] = useState(draft?.template ?? first.id);
  const [suiteId, setSuiteId] = useState(draft?.suite ?? 'arena-nav-50');
  const [index, setIndex] = useState(draft?.index ?? 0);
  const [look, setLook] = useState<Look>(() => readPref<Look>('view', 'game', (v): v is Look => v === 'game' || v === 'sim'));
  const [linked, setLinked] = useState<{ consented: boolean } | null>(null);
  const [linkError, setLinkError] = useState('');
  const [suites, setSuites] = useState<Record<string, SuiteFile>>({});
  const [map, setMap] = useState<{ world: string; info: MapInfo } | null>(null);
  const [panes, setPanes] = useState<Pane[]>([]);
  const [busy, setBusy] = useState('');
  const [guard, setGuard] = useState<{ line: number; message: string }[]>([]);
  const [rival, setRival] = useState('');
  const [turn, setTurn] = useState(0);
  const [share, setShare] = useState<{ url?: string; error?: string } | null>(null);
  const [exp, setExp] = useState<{ spec: ExperimentSpec; source: string; plan: PlanInfo; records: RunRecord[]; summary: Summary | null; /** how far it is; at its end it works out the sums */ progress: PoolProgress | 'sums' | null } | null>(null);
  const [rivals, setRivals] = useState<string[]>([]);
  const [probe, setProbe] = useState<Record<string, string> | null>(null);
  const [stack, setStack] = useState<StackEntry | null>(null);
  // R2.7: Browser vs ROS 2 -- shown only for the exact file (sha256) that ran in Gazebo + Nav2
  useEffect(() => {
    let alive = true;
    void codeSha256(code).then((sha) => fetch(`${BASE}generated/r2/stack.json`).then((r) => (r.ok ? r.json() : null))
      .then((d: { entries?: Record<string, StackEntry> } | null) => { if (alive) setStack(d?.entries?.[sha] ?? null); })).catch(() => {});
    return () => { alive = false; };
  }, [code]);
  const editor = useRef<StudioEditor | null>(null);
  // the code the editor must show when it is created: a link or an entry may arrive before CodeMirror
  // has loaded, and the editor must never show other code than the code Run would run
  const codeRef = useRef(code);
  codeRef.current = code;
  const host = useRef<HTMLDivElement>(null), view = useRef<HTMLDivElement>(null);
  const sandbox = useRef<Sandbox | null>(null);
  const pool = useRef<SandboxPool | null>(null);
  const kind: Kind | null = kindOf(code);
  const family = kind ? FAMILY_OF[kind] : null;
  // a controller or a filter is tried out with COCO driving in the browser model; a planner only finds a path
  useEffect(() => { setLive(family && family !== 'planning' ? 'MODEL' : null); return () => setLive(null); }, [family]);
  const suiteOptions = META.suites.filter((s) => family && (s.families as string[]).includes(family));
  const suite = suites[suiteId], [lost, setLost] = useState('');   // a set of routes that did not come
  const wanted = useRef('');   // the method that a link compares with: it waits here until the page knows what kind of file came
  const blocked = linked !== null && !linked.consented;
  /** the route a link names, until the set it belongs to has come and shows whether it has that route */
  const askedRoute = useRef<number | null>(null);

  const follow = (to: ReturnType<typeof linkRoutes>) => {
    if (to.suite) setSuiteId(to.suite);
    if (to.index !== undefined) setIndex(to.index);
    askedRoute.current = to.asked ?? null;
    if (to.error) setLinkError(to.error);
  };
  // a code link (or a leaderboard entry): show it, never run it until the reader says so
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const entry = q.get('entry');
    if (entry && /^[a-z0-9-]+\/[a-z0-9_-]+$/.test(entry)) {
      const [s, n] = entry.split('/');
      void fetch(`${BASE}generated/r2/submissions/${s}/${n}.py`).then((r) => { if (!r.ok) throw new Error(`no entry ${entry}`); return r.text(); }).then((t) => {
        codeRef.current = t;
        setCode(t); setFile(`${n}.py`); setTemplate('');
        const sc = q.get('scenario'), k = kindOf(t);
        follow(linkRoutes(s, sc === null ? 0 : /^\d+$/.test(sc) ? Number(sc) : NaN, k ? FAMILY_OF[k] : null, suiteId));
        setLinked({ consented: false });
        editor.current?.setText(t);
      }).catch((e: Error) => setLinkError(e.message));
      return;
    }
    void readCodeFragment(window.location.hash).then((l) => {
      if (!l) return;
      codeRef.current = l.code;
      setCode(l.code); setFile(l.file); setTemplate(l.template ?? '');
      const k = kindOf(l.code);
      follow(linkRoutes(l.suite, l.index, k ? FAMILY_OF[k] : null, suiteId));
      if (l.with) { wanted.current = l.with; setRival((r) => (META.algorithms[FAMILY_OF[kindOf(l.code) ?? 'planner']].includes(l.with!) ? l.with! : r)); }
      setLinked({ consented: false });
      editor.current?.setText(l.code);
    }).catch((e: Error) => setLinkError(e.message));
  }, []);
  // the editor (CodeMirror loads only here)
  useEffect(() => {
    let alive = true;
    void import('./editor').then(({ createEditor }) => {
      if (!alive || !host.current) return;
      editor.current = createEditor(host.current, codeRef.current, (s) => setCode(s));
    });
    return () => { alive = false; editor.current?.destroy(); editor.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // the local draft (prefs; storage may be unavailable): not a stranger's code before consent
  useEffect(() => {
    if (blocked) return;
    const t = setTimeout(() => writePref('studio', { code, file, template, suite: suiteId, index } satisfies Draft), 500);
    return () => clearTimeout(t);
  }, [code, file, template, suiteId, index, blocked]);
  useEffect(() => () => { sandbox.current?.terminate(); pool.current?.close(); }, []);
  // the suite's scenarios (R1's frozen files, as shipped)
  useEffect(() => {
    const s = META.suites.find((x) => x.id === suiteId);
    if (!s || suites[suiteId]) return;
    fetch(`${BASE}generated/r1/benchmarks/${s.id}.v${s.version}.json`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }).then((j: SuiteFile) => setSuites((m) => ({ ...m, [suiteId]: j })), () => setLost(suiteId));
  }, [suiteId, suites]);
  useEffect(() => { if (family && !suiteOptions.some((s) => s.id === suiteId) && suiteOptions[0]) setSuiteId(suiteOptions[0].id); setRival(family && META.algorithms[family].includes(wanted.current) ? wanted.current : ''); setRivals(family ? [OWN[family]] : []); }, [family]); // eslint-disable-line react-hooks/exhaustive-deps
  // a route the set does not have (from a link, or a draft saved with another set): route 1, and a link is told why
  useEffect(() => {
    if (!suite) return;
    const to = fitRoute(index, suite.scenarios.length, askedRoute.current, setName(suiteId));
    askedRoute.current = null;
    if (!to) return;
    if (to.error) setLinkError(to.error);
    setIndex(to.index);
  }, [suite, index]); // eslint-disable-line react-hooks/exhaustive-deps
  const floors = useJson<{ floors: Record<string, Floor> }>('r1/sets.json'), floor = floors && floors !== 'lost' && suite ? floors.floors[suite.world] : undefined;
  const early = useMemo(() => (floor ? floorMap(floor) : null), [floor]);

  const started = useRef(false), box = () => (sandbox.current ??= new Sandbox());
  const going = useRef(0);   // the run that is shown: an earlier one writes nothing any more
  const clear = () => { going.current += 1; setPanes([]); };
  /** The big test is about one file and one set of routes. When another takes its place, it ends. */
  const drop = () => { pool.current?.close(); pool.current = null; setExp(null); };

  const pickTemplate = (id: string) => {
    const t = templateById(id);
    if (!t) return;
    setTemplate(id); setFile(`${id}.py`); setCode(t.source); editor.current?.setText(t.source);
    clear(); setGuard([]); editor.current?.mark([]); drop();
  };

  /** Check the file in the sandbox (its top level runs there, guarded). */
  const check = useCallback(async (fam: Family): Promise<boolean> => {
    setBusy(started.current ? 'Checking your code…' : 'Starting Python for your code. The first time takes a few seconds.');
    started.current = true;
    const e = await box().run({ op: 'check', code: [code] }, fam);
    if (!e.ok) { setBusy(''); setGuard([{ line: 0, message: e.message }]); return false; }
    const c = JSON.parse(e.result) as { ok: boolean; problems?: { line: number; message: string }[]; error?: Report['error'] };
    const probs = c.ok ? [] : c.problems ?? (c.error ? [{ line: c.error.line ?? 0, message: `${c.error.type}: ${c.error.message}` }] : []);
    setGuard(probs);
    editor.current?.mark(probs.map((p) => ({ line: p.line, message: p.message })));
    if (probs[0]?.line) editor.current?.goto(probs[0].line);
    setBusy('');
    return c.ok;
  }, [code]);

  const ensureMap = async (world: string, fam: Family) => {
    if (map?.world === world) return;
    const e = await box().run({ op: 'map', world }, fam);
    if (e.ok) setMap({ world, info: JSON.parse(e.result) as MapInfo });
  };

  const specFor = async (algos: { name: string; id: string; label: string }[]): Promise<ExperimentSpec> => {
    const sha = await codeSha256(code);
    return { schema: 'coco.experiment.v1', family: family!, world: suite.world,
      algorithms: algos.map((a) => (a.name === 'user' ? { ...a, api: 1, code_sha256: sha } : a)) as ExperimentSpec['algorithms'],
      scenarios: { kind: 'suite', id: suite.id }, limits: { max_ticks: 3000 } };
  };

  const explainInSandbox = async (spec: ExperimentSpec, source: string, run: RunRecord): Promise<Diagnosis> => {
    if (!/^[0-9a-f]{64}$/.test(run.chain)) throw new Error('The sandbox stopped before it could save a trace.');
    const mode = spec.family;
    if (mode === 'fulltask' || mode === 'multirobot') throw new Error('This experiment uses a different runner.');
    const result = await box().run({ op: 'diagnosis', spec, code: [source], index: run.index, chain: run.chain }, mode);
    if (!result.ok) throw new Error(result.message);
    return JSON.parse(result.result) as Diagnosis;
  };

  /** One run, drawn as it streams; returns its pane. */
  const runPane = async (spec: ExperimentSpec, runIndex: number, title: string, slot: number, mine: number): Promise<void> => {
    const sc = suite.scenarios[index];
    // only the run that is shown writes into the picture
    const show = (pane: (before: Pane | undefined) => Pane) => { if (going.current === mine) setPanes((ps) => { const next = [...ps]; next[slot] = pane(next[slot]); return next; }); };
    const draw: RunDraw = { family: family!, frames: [], expand: [], push: [], pathCells: [], start: sc.start, goal: sc.goal, done: false, label: `${title} · ${sc.id}`, tree: slot === 1 && ['rrt', 'rrt_star'].includes(rival) };
    const update = () => show((p) => ({ rec: null, failure: null, title, ...p, draw: { ...draw } }));
    show(() => ({ draw, rec: null, failure: null, title }));
    let pendingFrame = 0;
    const onChunk = (c: Chunk) => {
      draw.frames.push(...c.frames);
      for (const [k, list] of Object.entries(c.events)) {
        const dst = k === 'expand' ? draw.expand : k === 'push' || k === 'frontier' ? draw.push : null;
        if (dst) for (const d of list) { const x = Number(d.x), y = Number(d.y); if (Number.isFinite(x) && Number.isFinite(y)) dst.push(x, y); }
      }
      if (!pendingFrame) pendingFrame = requestAnimationFrame(() => { pendingFrame = 0; update(); });
    };
    const e = await box().run({ op: 'scenario', spec, code: [code], indices: [runIndex] }, family!, onChunk);
    draw.done = true;
    let rec: Rec | null = null;
    if (e.ok) {
      rec = JSON.parse(e.result) as Rec;
      draw.pathCells = rec.draw?.path_cells ?? [];
    }
    show(() => ({ draw: { ...draw }, rec, failure: e.ok ? null : e, title, diagnose: (run) => explainInSandbox(spec, code, run) }));
    const err = rec?.report?.error;
    if (slot === 0 && err?.line) editor.current?.mark([{ line: err.line, message: `${err.type}: ${err.message}` }]);
  };

  const runOne = async () => {
    if (!family || !suite) return;
    // the big test's results stay while they are still about this code and these routes
    if (!(exp?.source === code && routesOf(exp.spec) === suiteId)) drop();
    clear(); setTurn((t) => t + 1);
    const mine = going.current, top = view.current?.getBoundingClientRect().top ?? 0;
    if (top > window.innerHeight * .6 || top < 0) view.current?.scrollIntoView({ block: 'start' });
    try {
      if (!(await check(family))) return;
      setBusy('Running it…');
      await ensureMap(suite.world, family);
      const algos = [{ name: 'user', id: 'yours', label: file.replace(/\.py$/, '') }];
      if (rival) algos.push({ name: rival, id: rival, label: algoLabel(rival) });
      const spec = await specFor(algos);
      await runPane(spec, index, 'Your code', 0, mine);
      if (rival) { setBusy(`That was yours. Now ${algoLabel(rival)}…`); await runPane(spec, suite.scenarios.length + index, algoLabel(rival), 1, mine); }
    } catch (e) { setGuard([{ line: 0, message: String((e as Error).message) }]); }
    setBusy('');
  };

  /** One route of the big test, on the floor above; for a row of another method, that method beside the reader's. */
  const [picked, setPicked] = useState(0);
  const pick = (r: RunRecord) => { setSuiteId(routesOf(exp!.spec)); setIndex(r.scenario_index); setRival(r.algorithm === 'yours' ? '' : r.name); setPicked((n) => n + 1); };
  useEffect(() => { if (picked) void runOne(); }, [picked]); // eslint-disable-line react-hooks/exhaustive-deps

  const runExperiment = async () => {
    if (blocked || !family || !suite) return;
    clear();
    if (!(await check(family))) return;
    const spec = await specFor([{ name: 'user', id: 'yours', label: file.replace(/\.py$/, '') },
      ...rivals.map((r) => ({ name: r, id: r, label: algoLabel(r) }))]);
    const phone = onPhone();
    const size = Math.max(1, Math.min(phone ? 1 : 4, (navigator.hardwareConcurrency ?? 2) - 1));
    drop();
    const p = (pool.current = new SandboxPool(size));
    let locked = true;   // from here to the first run nothing else can be started; after that a single run can, and it has the page's lock
    try {
      setBusy('Getting ready…');
      const plan = JSON.parse(await p.call('plan', { spec, code: [code] }, family)) as PlanInfo;
      const nScen = plan.scenarios.length;
      const algos = plan.spec.algorithms as { id: string; name: string }[];
      setExp({ spec, source: code, plan, records: [], summary: null, progress: { done: 0, total: plan.n_runs, failed: 0, etaMs: null } });
      setBusy('');
      locked = false;
      const got: RunRecord[] = [];
      const all = await p.run(spec, [code], family, [...Array(plan.n_runs).keys()], (r) => { got.push(r); setExp((x) => x && { ...x, records: [...got] }); },
        (pr) => setExp((x) => x && { ...x, progress: pr }),
        (i) => ({ algorithm: algos[Math.floor(i / nScen)].id, name: algos[Math.floor(i / nScen)].name, scenario_index: i % nScen, scenario: plan.scenarios[i % nScen].id as string }));
      if (pool.current !== p) return;
      setExp((x) => x && { ...x, progress: 'sums' });
      const summary = JSON.parse(await p.call('summary', { spec, code: [code], records: all }, family)) as Summary;
      if (pool.current === p) setExp((x) => x && { ...x, records: all, summary, progress: null });
    } catch (e) {
      if (pool.current !== p) return;
      p.close(); pool.current = null;   // what still runs in it says nothing any more
      setGuard([{ line: 0, message: String((e as Error).message) }]);
      setExp((x) => x && { ...x, progress: null });
      if (locked) setBusy('');
    }
  };

  const download = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([code], { type: 'text/x-python' }));
    a.download = file.endsWith('.py') ? file : `${file}.py`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  const upload = (f: File | undefined) => {
    if (!f) return;
    if (f.size > MAX_FILE) { setGuard([{ line: 0, message: `${f.name} is over ${MAX_FILE / 1024} KB` }]); return; }
    void f.text().then((t) => { setCode(t); setFile(f.name.replace(/[^\w.-]/g, '_')); setTemplate(''); editor.current?.setText(t); clear(); setGuard([]); drop(); });
  };
  /** Download the committed starter immediately. Export edited files in the sandbox. */
  const exportRos = async () => {
    if (blocked || !family) return;
    const name = file.replace(/\.py$/, '').toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/^[^a-z]+/, '').slice(0, 40) || 'algorithm';
    setBusy('Generating the ROS 2 package…');
    try {
      let files: Record<string, string> | undefined;
      if (name === 'planner_astar' && code === templateById('planner_astar')?.source) {
        const starter = await fetch(`${BASE}generated/studio-starter.json`)
          .then(r => r.ok ? r.json() as Promise<{ sha256: string; files: Record<string, string> }> : undefined)
          .catch(() => undefined);
        if (starter && starter.sha256 === await codeSha256(code).catch(() => undefined)) files = starter.files;
      }
      if (!files) {
        // the same check as before a run, so that a mistake is told in the same words
        if (!(await check(family))) return;
        setBusy('Generating the ROS 2 package…');
        const result = await box().run({ op: 'export', code: [code], name }, family);
        if (!result.ok) { setGuard([{ line: 0, message: result.message }]); return; }
        files = JSON.parse(result.result) as Record<string, string>;
      }
      const enc = new TextEncoder();
      saveBytes(`coco_user_${name}.zip`, zipFiles(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, enc.encode(v)]))));
    } catch (error) {
      setGuard([{ line: 0, message: String((error as Error).message) }]);
    } finally {
      setBusy('');
    }
  };
  const copyLink = async () => {
    try {
      const frag = await codeFragment({ code, file, suite: suiteId, index, template, ...(rival && { with: rival }) });
      const url = `${new URL(BASE, window.location.href).href}?view=workbench&tab=studio#${frag}`;
      try { await navigator.clipboard.writeText(url); } catch { /* shown below anyway */ }
      setShare({ url });
    } catch (e) { setShare({ error: (e as Error).message }); }
  };

  const main = panes[0], rep = main?.rec?.report, scenario = suite?.scenarios[index], n = suite?.scenarios.length ?? 0;
  /** What is wrong with the code, or went wrong: always above the floor, where the reader looks after pressing Run. */
  const broke = main?.rec ? endedBy(main.rec) : undefined;
  const wrong = guard.length ? guard : rep?.error ? [{ line: rep.error.line ?? 0, message: `${rep.error.type}: ${rep.error.message}` }] : broke ? [{ line: 0, message: `${atTime(broke)}${broke.message}.` }] : [];
  const ready = !busy && !!family && !!suite, all = n * (1 + rivals.length);
  const step = (by: number, words: string, d: string) => <button type="button" className="rs-step" aria-label={words} disabled={!!busy || !suite || index + by < 0 || index + by >= n} onClick={() => { setIndex(index + by); clear(); }}>
    <svg width="12" height="16" viewBox="0 0 12 16" aria-hidden="true"><path d={d} /></svg></button>;
  const says = (p: Pane): string => {
    if (p.failure && !p.failure.ok) return `It was stopped: ${p.failure.message}.`;
    if (!p.rec) return family === 'planning' ? 'Looking for a way…' : 'Driving…';
    const words = ended(p.draw.family, p.rec.status, p.rec.name), m = p.rec.metrics;
    if (!p.rec.success) return `${words}.`;
    return p.draw.family === 'planning' ? `${words} of ${short(m.path_length_m, 'm')}.${typeof m.expansions === 'number' ? ` It checked ${short(m.expansions)} squares.` : ''}` : p.draw.family === 'control' ? `${words} after ${short(m.time_s, 's')}.` : `${words}, ${short(m.final_err_xy_m, 'm')} off at the end.`;
  };
  return <section className="st" data-testid="studio">
    {linkError && <p className="tl-wrong" role="alert">{linkError}</p>}
    {blocked && <div className="st-consent" role="alert" data-testid="studio-consent">
      <p><b>This code came with the link.</b> Read it first. It runs only when you press the button, apart from the page: without the network or storage, and with limits on time and memory.</p>
      <button type="button" className="cl-btn" disabled={!ready} onClick={() => { setLinked({ consented: true }); void runOne(); }} data-testid="studio-consent-run">Run this code</button>
    </div>}
    <div className="st-head">
    <form className="st-form" id="st-form" onSubmit={(e) => { e.preventDefault(); if (!blocked && ready) void runOne(); }}>
      <label className="cl-field">Start from<select value={template} onChange={(e) => pickTemplate(e.target.value)} disabled={!!busy} data-testid="studio-template">
        {!templateById(template) && <option value="">{file}</option>}
        {GROUPS.map(([k, name]) => <optgroup key={k} label={name}>{TEMPLATES.filter((t) => t.kind === k).map((t) => <option key={t.id} value={t.id}>{t.label.replace(/^\w+: (.)/, (_, c: string) => c.toUpperCase())}</option>)}</optgroup>)}</select></label>
      <label className="cl-field">Set of routes<select value={suiteId} disabled={!!busy} data-testid="studio-suite" onChange={(e) => { setSuiteId(e.target.value); setIndex(0); clear(); }}>
        {suiteOptions.map((s) => <option key={s.id} value={s.id}>{setName(s.id)}</option>)}</select></label>
      <div className="cl-field" role="group" aria-label="Route" data-testid="studio-scenario"><span>Route</span><div className="rs-route">{step(-1, 'The route before', 'M9 2 3 8l6 6')}<b>{suite ? `${index + 1} of ${n}` : '…'}</b>{step(1, 'The next route', 'm3 2 6 6-6 6')}</div></div>
      <label className="cl-field">Compare with<select value={rival} disabled={!!busy} onChange={(e) => { wanted.current = ''; setRival(e.target.value); clear(); }} data-testid="studio-rival"><option value="">Nothing</option>
        {(family ? META.algorithms[family] : []).map((a) => <option key={a} value={a}>{algoLabel(a)}</option>)}</select></label>
    </form>
    {!blocked && <div className="tl-run st-run">
      <p className="tl-run-says">{busy || (main?.rec ? 'Change a line and run it again.' : main ? says(main) : !guard.length ? 'Not run yet.' : guard[0].line ? `Nothing ran. Look at line ${guard[0].line}.` : 'Nothing ran.')}</p>
      <button className="cl-btn" form="st-form" disabled={!ready} data-testid="studio-run">{busy ? 'Running…' : rival ? 'Run both' : 'Run it'}</button>
    </div>}
    </div>

    <div className="st-work">
    <div className="st-code">
      <div className="st-paper">
        <div className="st-name">
          <input aria-label="File name" value={file} onChange={(e) => setFile(e.target.value.replace(/[^\w.-]/g, '_').slice(0, 64))} spellCheck={false} autoCapitalize="off" />
          <label className="tl-plain studio-upload">Open a file<input type="file" accept=".py,text/x-python,text/plain" disabled={!!busy} onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ''; }} /></label>
          <button type="button" className="tl-plain" onClick={download}>Download</button>
        </div>
        <div className="st-lines" ref={host} data-testid="studio-editor" />
        <p className="st-leave" id="code-leave">Tab moves a line in. To leave the code, press Esc and then Tab.</p>
      </div>
      <p className="st-asked" data-testid="studio-kind" data-kind={kind ?? undefined}>{kind ? <><code>{ASKED[kind][0]}</code> {ASKED[kind][1]}</> : <>Write one function: <code>plan()</code>, <code>control()</code> or <code>localise()</code>.</>} <a href={API_DOC} target="_blank" rel="noreferrer">Everything it can use</a></p>
      <p className="st-more">
        <button type="button" className="tl-plain" onClick={() => void copyLink()} data-testid="studio-share">Copy a link to it</button>
        <button type="button" className="tl-plain" onClick={() => void exportRos()} disabled={blocked || !family || !!busy} data-testid="studio-ros2">Get it as a ROS 2 package</button>
      </p>
      {share?.url && <label className="cl-field st-link">The link. Your code is inside it, so it never reaches a server.<input readOnly value={share.url} onFocus={(e) => e.currentTarget.select()} data-testid="studio-link" /></label>}
      {share?.error && <p className="tl-wrong" role="alert">{share.error}</p>}
    </div>

    <div className="st-right" ref={view}>
      {wrong.length > 0 && <div className="tl-wrong" role="alert" data-testid="studio-guard">{wrong.map((g, i) => <p key={i}>{g.line ? <><button type="button" className="tl-plain" onClick={() => editor.current?.goto(g.line)}>Line {g.line}</button>: </> : null}{g.message}</p>)}</div>}
      {lost === suiteId && !suite && <Lost>The routes did not load.</Lost>}
      <StudioView map={map?.world === suite?.world ? map?.info ?? early : early} ends={scenario ? { start: scenario.start, goal: scenario.goal } : null} turn={turn} look={look} onLook={(l) => { setLook(l); writePref('view', l); }}
        panes={panes.length ? panes.map((p) => ({ title: p.title, says: says(p), run: p.draw })) : [{ title: `Route ${index + 1}`, says: 'From the dot to the ring.', run: null }]}
        says={busy || (main?.rec ? 'This ran in COCO’s browser model, not in ROS 2.' : main ? '' : guard.length ? 'Nothing ran. Put it right and run it again.' : 'Run it to see what the code does. Then change a line and run it again.')} />
      {main && <Numbers panes={panes} />}
      {panes.flatMap((p) => (p.rec?.report?.notes ?? []).filter((x) => p === main || !x.startsWith('plan()')).map((x) => <p key={p.title + x} className="rs-note" data-testid="studio-note">{panes.length > 1 && <b>{p.title}. </b>}{x}</p>))}
      {panes[1]?.rec?.name === 'astar' && isStarterAstar(code) && <p className="rs-note" data-testid="studio-ties">{TIES}</p>}
      {main?.rec && family !== 'planning' && <p className="rs-note" data-testid="studio-stops">{STOPS}</p>}
      {panes.map((p) => p.rec && !p.rec.success && p.diagnose && !p.rec.report?.error && !endedBy(p.rec) ? <FailureReason key={p.rec.chain} run={p.rec} diagnose={p.diagnose} /> : null)}
      {main && (main.rec || main.failure) && <div>
        {!!rep?.console && <details className="rs-fold"><summary>What it printed</summary><pre className="st-console" data-testid="studio-console">{rep.console}</pre></details>}
        {rep?.error && rep.error.frames.length > 1 && <details className="rs-fold"><summary>How it got to that line</summary><pre className="st-console">{rep.error.frames.map((f) => `line ${f.line}, in ${f.function}`).join('\n')}</pre></details>}
        <details className="rs-fold"><summary>All measures</summary><AllMeasures panes={panes} /></details>
        {rep && <details className="rs-fold" data-testid="studio-validation"><summary>How your code behaved</summary><Behaved pane={main} /></details>}
      </div>}
    </div>
    </div>

    <section className="rs-part">
      <h2>Test it on {n ? `all ${n} routes` : 'every route'}</h2>
      <p>One route can be luck. This runs your code and the methods you tick on every route of “{setName(suiteId)}”. Yours runs twice each time, to check that it gives the same result.</p>
      <div className="tl-checks" role="group" aria-label="Against">{(family ? META.algorithms[family] : []).map((a) => <label key={a} className="tl-check"><input type="checkbox" checked={rivals.includes(a)}
        onChange={(e) => setRivals((r) => (e.target.checked ? [...r, a] : r.filter((x) => x !== a)))} />{algoLabel(a)}</label>)}</div>
      <div className="rs-buttons">
        <button type="button" className="cl-btn cl-btn--line" onClick={() => void runExperiment()} disabled={blocked || !ready || !!exp?.progress} data-testid="studio-experiment">Start the {all || ''} runs</button>
        {exp?.progress === 'sums' ? <span role="status">Working out the statistics…</span> : exp?.progress && <><span role="status">{[`${exp.progress.done} of ${exp.progress.total} done`, exp.progress.failed && `${exp.progress.failed} stopped`, timeLeft(exp.progress.etaMs)].filter(Boolean).join(', ')}</span><button type="button" className="tl-plain" onClick={() => pool.current?.cancel()}>Stop</button></>}
      </div>
      {exp?.progress && exp.progress !== 'sums' && <div className="rs-bar" aria-hidden="true"><span style={{ width: `${100 * exp.progress.done / Math.max(1, exp.progress.total)}%` }} /></div>}
      {exp && <Results whose={earlier(exp.source !== code, routesOf(exp.spec) !== suiteId ? setName(routesOf(exp.spec)) : '')} spec={exp.spec} plan={exp.plan} records={exp.records} summary={exp.summary} onPick={busy || exp.source !== code ? undefined : pick}
        diagnose={exp.summary ? (run) => explainInSandbox(exp.spec, exp.source, run) : undefined} />}
      {exp?.summary && isStarterAstar(exp.source) && exp.spec.algorithms.some((a) => a.name === 'astar') && <p className="rs-note">{TIES}</p>}
    </section>
    {stack && <BrowserVsRos s={stack} />}
    <details className="rs-fold" data-testid="studio-probe">
      <summary>What your code can’t do here</summary>
      <div className="tl-in">
        <p>Your code runs apart from the page: without the network, storage, other tabs or devices, with a time limit for every call and a limit on memory. The button tries each of these from the inside and shows what happened. It uses COCO Lab’s own test, not your code.</p>
        <button type="button" className="cl-btn cl-btn--line" onClick={() => void box().probe().then((r) => setProbe({ ...r.js, ...r.python })).catch((e: Error) => setProbe({ error: e.message }))} data-testid="studio-probe-run">Try them all</button>
        {probe && <Scroll label="What it tried"><table className="rs-table"><tbody>{Object.entries(probe).map(([k, v]) => <tr key={k}><th scope="row"><code>{k}</code></th><td data-testid={`probe-${k}`}>{v}</td></tr>)}</tbody></table></Scroll>}
      </div>
    </details>
  </section>;
}

const cells = (panes: Pane[], f: (p: Pane, i: number) => React.ReactNode) => panes.map((p, i) => <td key={i}>{f(p, i)}</td>);
const UNIT = (id: string, v: unknown) => { const u = META.metrics.planning.concat(META.metrics.control, META.metrics.localisation).find((m) => m.id === id)?.unit; return typeof v === 'number' && u && !['count', 'cost', 'cells', 'ratio'].includes(u) ? ` ${u}` : ''; };
const value = (p: Pane, id: string) => { const v = p.rec?.metrics[id]; return p.rec || p.failure ? `${typeof v === 'number' && Number.isInteger(v) ? v.toLocaleString('en-US') : fmtN(v)}${UNIT(id, v)}` : ''; };
/** A number to read: centimetres and tenths of a second are plenty (all its digits are under "All measures"). */
const short = (v: unknown, unit = '') => (typeof v !== 'number' ? '—' : `${v.toLocaleString('en-US', unit === 's' ? { minimumFractionDigits: 1, maximumFractionDigits: 1 } : unit || !Number.isInteger(v) ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : {})}${unit && ` ${unit}`}`);

function Numbers({ panes }: { panes: Pane[] }) {
  const family = panes[0].draw.family;
  return <table className="rs-table st-numbers" data-testid="studio-results"><caption className="cl-sr">What came out</caption>
    <thead><tr><td />{panes.map((p, i) => <th key={i} scope="col">{p.title}</th>)}</tr></thead>
    <tbody>
      <tr><th scope="row">How it ended</th>{panes.map((p, i) => <td key={i} data-testid={`studio-status-${i}`} data-chain={p.rec?.chain} data-status={p.rec?.status ?? (p.failure && !p.failure.ok ? p.failure.reason : 'running')}>
        {p.rec ? (p.rec.success ? ended(family, p.rec.status) : <b>{ended(family, p.rec.status, p.rec.name)}</b>) : p.failure ? <b>Stopped</b> : '…'}</td>)}</tr>
      {FIRST[family].map(([id, words]) => <tr key={id}><th scope="row">{words}</th>{cells(panes, (p) => (p.rec || p.failure ? short(p.rec?.metrics[id], UNIT(id, 1).trim()) : ''))}</tr>)}
      <tr><th scope="row">The same result twice</th>{panes.map((p, i) => <td key={i} data-testid={`studio-det-${i}`} data-same={p.rec?.deterministic}>
        {!p.rec ? '' : p.rec.deterministic === undefined ? 'not run twice' : p.rec.deterministic ? 'Yes' : <b>No, so it can’t enter the leaderboard</b>}</td>)}</tr>
    </tbody></table>;
}

function AllMeasures({ panes }: { panes: Pane[] }) {
  const rest = META.metrics[panes[0].draw.family].filter((m) => !m.timing);
  return <table className="rs-table st-numbers"><caption className="cl-sr">All measures</caption>
    <thead><tr><td />{panes.map((p, i) => <th key={i} scope="col">{p.title}</th>)}</tr></thead>
    <tbody>{rest.map((m) => <tr key={m.id}><th scope="row">{m.label}</th>{cells(panes, (p) => value(p, m.id))}</tr>)}
      <tr><th scope="row">Time it took here<small>on {deviceLabel()}</small></th>{cells(panes, (p) => value(p, 'compute_ms'))}</tr></tbody></table>;
}

function Behaved({ pane }: { pane: Pane }) {
  const r = pane.rec!.report!, mean = r.calls && r.call_ms_total !== undefined ? r.call_ms_total / r.calls : null;
  const row = (words: string, v: React.ReactNode, more?: string[]) => <div><dt>{words}</dt><dd>{v}{more?.map((x, i) => <small key={i}>{x}</small>)}</dd></div>;
  return <dl className="tl-facts st-behaved">
    {row('Answers that broke the rules', r.n_problems, r.problems.map((p) => atTime(p) + p.message))}
    {row('Speeds cut to what COCO can do', r.clamped, r.clamp_examples.slice(0, 5))}
    {row('Calls', `${r.calls.toLocaleString('en-US')}${mean !== null ? `, ${mean.toFixed(2)} ms each` : ''}${r.call_ms_max !== undefined ? `, ${r.call_ms_max.toFixed(1)} ms at most` : ''}`, [`Measured on ${deviceLabel()}. It never counts for a ranking.`])}
    {row('Steps of its thinking left out of the picture', r.dropped_events + (pane.rec?.draw?.cut ?? 0))}
  </dl>;
}
