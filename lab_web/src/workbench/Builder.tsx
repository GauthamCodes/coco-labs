// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * R1: the experiment builder, a form over the experiment's spec, which can also be edited as JSON or YAML. The form
 * checks nothing itself: coco_lab.experiments.plan in the worker decides, and what it refuses is shown in its own words.
 * V9: what most people need is open (what to compare, the methods, the routes); every other setting is one fold away.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { FidelityEditor } from './Fidelity';
import { otherChoices, usualText } from './form_rules';
import { NumberIn, numbers, Typed } from './Typed';
import { setName } from './sets';
import { firstValues, oneOf, sweepable, withMethods } from './sweep';
import {
  applies, COMMON_PARAMS, defaultSpec, FAMILY_LABEL, label, META, misshapen, worldId, worldOf,
  type AlgorithmSpec, type ExperimentSpec, type Family, type ParamDef, type Scenarios,
} from './spec';

/** An emptied field: the planner says what is missing. */
const or = (v: number | undefined) => v ?? NaN;
type Pairs = Extract<Scenarios, { kind: 'pairs' }>['pairs'];
/** One route on a line: four or five numbers. A line with a typing error is never a different route: it counts as one without places, and the form says which (spec.ts empty). */
export const readPairs = (text: string): Pairs => text.split('\n').filter((ln) => ln.trim() !== '').map((ln) => ln.split(',').map((t) => (t.trim() === '' ? NaN : Number(t))))
  .map((v) => ((v.length === 4 || v.length === 5) && v.every(Number.isFinite) ? v : [NaN, NaN, NaN, NaN]))
  .map((v) => (v.length === 4 ? { start: [v[0], v[1], 0], goal: [v[2], v[3]] } : { start: [v[0], v[1], v[2]], goal: [v[3], v[4]] }));
/** A route to copy: on the floor that is chosen, with free ends and a way between them (coco_lab/test/test_experiments.py drives it). */
export const EXAMPLE = (world: string | undefined) => (world?.startsWith('coco_arena') ? '-4.5, 0, 5, -4' : '1.5, 1.5, 16, 8');
const zoneName = (z: string) => z.replace('zone_', '').replace(/_/g, ' ');

export const Part = ({ title, children }: { title: string; children: ReactNode }) =>
  <section className="tl-part"><h2>{title}</h2><div>{children}</div></section>;
const Check = ({ on, set, children, name }: { on: boolean; set: (on: boolean) => void; children: ReactNode; name?: string }) =>
  <label className="tl-check"><input type={name ? 'radio' : 'checkbox'} name={name} checked={on} onChange={(e) => set(e.target.checked)} />{children}</label>;

function ParamInput({ k, def, value, onChange, scope }: { k: string; def: ParamDef; value: unknown; onChange: (v: number | string | number[] | undefined) => void; scope: number }) {
  // V3 (A-P2-9): named for its method, so two methods' settings of the same name keep their own labels
  const id = `p-${scope}-${k}`;
  const shown = value === undefined ? '' : Array.isArray(value) ? value.join(', ') : String(value);
  const usual = usualText(def);
  return <label className="cl-field" htmlFor={id}><code>{k}</code>
    {def.choices
      ? <select id={id} value={shown} onChange={(e) => onChange(e.target.value === '' ? undefined : def.type === 'str' ? e.target.value : Number(e.target.value))}>
        <option value="">{usual} (as usual)</option>{otherChoices(def).map((c) => <option key={String(c)} value={String(c)}>{String(c)}</option>)}</select>
      : def.type === 'list' ? <Typed id={id} inputMode="decimal" placeholder={usual} value={value as number[] | undefined} show={(v) => v?.join(', ') ?? ''} read={(t) => (t.trim() === '' ? undefined : numbers(t))} onChange={onChange} />
      : def.type === 'str' ? <input id={id} value={shown} placeholder={usual} onChange={(e) => onChange(e.target.value.trim() === '' ? undefined : e.target.value)} />
      : <NumberIn id={id} placeholder={usual} value={value as number | undefined} set={onChange} />}
    {def.doc && <small>{def.doc}</small>}</label>;
}

function Method({ family, a, index, onChange, onRemove }: { family: Family; a: AlgorithmSpec; index: number; onChange: (a: AlgorithmSpec) => void; onRemove?: () => void }) {
  const table = META.params[family];
  const keys = Object.keys(table).filter((k) => applies(family, a.name, k));
  const common = keys.filter((k) => COMMON_PARAMS[family].includes(k)), rest = keys.filter((k) => !common.includes(k));
  const set = (k: string, v: number | string | number[] | undefined) => {
    const params = { ...(a.params ?? {}) };
    if (v === undefined) delete params[k]; else params[k] = v;
    onChange({ ...a, params });
  };
  const changed = Object.keys(a.params ?? {}).length;
  const field = (k: string) => <ParamInput key={k} k={k} scope={index} def={table[k]} value={a.params?.[k]} onChange={(v) => set(k, v)} />;
  return <div className="tl-method">
    <label className="cl-field">Method {index + 1}<select value={a.name} onChange={(e) => onChange({ name: e.target.value, id: a.id, label: a.label })}>
      {META.algorithms[family].map((n) => <option key={n} value={n}>{label(n)}</option>)}</select></label>
    <details><summary>{changed ? `Settings (${changed} changed)` : 'Settings'}</summary>
      <div className="tl-fields">
        <label className="cl-field">Name in the results<input value={a.id ?? ''} placeholder={a.name} onChange={(e) => onChange({ ...a, id: e.target.value || undefined })} /></label>
        {common.map(field)}
      </div>
      {rest.length > 0 && <details className="tl-more"><summary>{rest.length} more</summary><div className="tl-fields">{rest.map(field)}</div></details>}
    </details>
    {onRemove && <button type="button" className="tl-plain" onClick={onRemove} aria-label={`Remove method ${index + 1}`}>Remove</button>}
  </div>;
}

function Routes({ spec, onChange }: { spec: ExperimentSpec; onChange: (s: Scenarios) => void }) {
  const sc = spec.scenarios, w = worldOf(worldId(spec));
  if (spec.family === 'fulltask') {
    const ft = META.fulltask, game = sc.kind === 'rounds' ? sc.game : 'fetch_colour';
    const all = ft.fetch_rush.modes.flatMap((mode) => ft.fetch_rush.seeds.map((seed) => ({ seed, mode })));
    return <>
      <label className="cl-field">Round<select value={game} onChange={(e) => onChange(e.target.value === 'fetch_rush' ? { kind: 'rounds', game: 'fetch_rush' } : { kind: 'rounds', game: 'fetch_colour', colours: ft.fetch_colour.colours })}>
        <option value="fetch_colour">Fetch a coloured rod (rules {ft.fetch_colour.rules})</option><option value="fetch_rush">Deliver (rules {ft.fetch_rush.rules})</option></select></label>
      {game === 'fetch_colour' && sc.kind === 'rounds' && <div className="tl-checks" role="group" aria-label="Rods">{ft.fetch_colour.colours.map((c) => {
        const cur = sc.colours ?? ft.fetch_colour.colours;
        return <Check key={c} on={cur.includes(c)} set={(on) => onChange({ ...sc, colours: on ? [...cur, c] : cur.filter((x) => x !== c) })}>{c}</Check>;
      })}</div>}
      {game === 'fetch_rush' && sc.kind === 'rounds' && <div className="tl-checks" role="group" aria-label="Rounds">{all.map((r) => {
        const cur = sc.rounds ?? all;
        return <Check key={r.mode + r.seed} on={cur.some((x) => x.seed === r.seed && x.mode === r.mode)} set={(on) => onChange({ ...sc, rounds: on ? [...cur, r] : cur.filter((x) => !(x.seed === r.seed && x.mode === r.mode)) })}>{r.mode === 'full' ? 'Three' : 'Two'} things, {r.seed}</Check>;
      })}</div>}
      <p className="rs-note">These rounds are stored with COCO Lab: six deliveries of two things, six of three, and the four coloured rods.</p>
    </>;
  }
  const sets = [...META.suites, ...META.suitesV1].filter((s) => s.world === spec.world && s.families.includes(spec.family));
  // a fleet's random rounds are drawn from their number and seed alone (coco_lab.fleet.sample_fleet): the other fields did nothing (QA 2026-12-29)
  const fleet = spec.family === 'multirobot';
  const key = (id: string, version = 0) => version === 0 ? id : `${id}:v${version}`;
  const pick = (s: { id: string; version: number }): Scenarios => ({ kind: 'suite', id: s.id, ...(s.version ? { version: s.version } : {}) });
  return <>
    <div className="tl-checks tl-which" role="radiogroup" aria-labelledby="which-routes"><b id="which-routes">Which routes</b>
      <Check name="routes" on={sc.kind === 'sampled'} set={() => onChange({ kind: 'sampled', n: 20, seed: Number.isFinite(spec.seed) ? spec.seed : 1, min_separation_m: 3 })}>Random</Check>
      {sets.length > 0 && <Check name="routes" on={sc.kind === 'suite'} set={() => onChange(pick(sets[0]))}>A ready-made set</Check>}
      <Check name="routes" on={sc.kind === 'pairs'} set={() => onChange({ kind: 'pairs', pairs: [] })}>My own</Check>
    </div>
    {sc.kind === 'sampled' && <>
      <div className="tl-fields">
        <label className="cl-field">How many<NumberIn value={sc.n} set={(v) => onChange({ ...sc, n: or(v) })} /></label>
        {!fleet && <label className="cl-field">At least this long (m)<NumberIn value={sc.min_separation_m ?? 2} set={(v) => onChange({ ...sc, min_separation_m: or(v) })} /></label>}
      </div>
      <details className="tl-more"><summary>More about the routes</summary>
        <div className="tl-fields">
          {!fleet && <label className="cl-field">Free space around each end (m)<NumberIn value={sc.min_clearance_m ?? 0.35} set={(v) => onChange({ ...sc, min_clearance_m: or(v) })} /></label>}
          <label className="cl-field">Random seed for the routes<NumberIn value={sc.seed ?? spec.seed ?? 1} set={(v) => onChange({ ...sc, seed: or(v) })} /></label>
        </div>
        {!fleet && w && Object.keys(w.regions).length > 0 && <div className="tl-checks" role="group" aria-label="Zones">
          <span>Only in these zones:</span>
          {Object.keys(w.regions).map((z) => <Check key={z} on={(sc.zones ?? []).includes(z)} set={(on) => { const cur = sc.zones ?? [], next = on ? [...cur, z] : cur.filter((x) => x !== z); onChange({ ...sc, zones: next.length ? next : null }); }}>{zoneName(z)}</Check>)}
          <Check on={sc.stratify === 'zone'} set={(on) => onChange({ ...sc, stratify: on ? 'zone' : 'none' })}>The same number from each zone</Check>
        </div>}
        {!fleet && <Check on={sc.require_reachable !== false} set={(on) => onChange({ ...sc, require_reachable: on })}>Only routes that exist (the results say how many were left out)</Check>}
      </details>
    </>}
    {sc.kind === 'suite' && <label className="cl-field">Set<select value={key(sc.id, sc.version)} onChange={(e) => {
      const set = sets.find((s) => key(s.id, s.version) === e.target.value); if (set) onChange(pick(set));
    }}>{sets.map((s) => <option key={key(s.id, s.version)} value={key(s.id, s.version)}>{setName(s.id)} ({s.n}){s.version === 0 ? ', older' : ''}</option>)}</select></label>}
    {sc.kind === 'pairs' && <label className="cl-field">One route on each line: start x, y, goal x, y, in metres on the map
      <Typed rows={5} placeholder={EXAMPLE(spec.world)} value={sc.pairs} show={(ps) => ps.map((p) => [...p.start, ...p.goal].join(', ')).join('\n')} read={readPairs} onChange={(pairs) => onChange({ kind: 'pairs', pairs })} /></label>}
  </>;
}

function Sweep({ spec, onChange }: { spec: ExperimentSpec; onChange: (s: ExperimentSpec['sweep']) => void }) {
  const params = spec.sweep?.params ?? [], keys = sweepable(spec), other = oneOf(keys, params);
  const begin = (name: string) => ({ name, values: firstValues(META.params[spec.family][name]) });
  const set = (i: number, p: { name: string; values: (number | string)[] } | null) => {
    const next = [...params];
    if (p === null) next.splice(i, 1); else next[i] = p;
    onChange(next.length ? { params: next } : undefined);
  };
  return <details className="rs-fold" open={params.length > 0}><summary>Vary a setting</summary><div className="tl-in">
    <p className="rs-note">One setting gives a line, two give a grid. The value you vary replaces that setting in every method that has it.</p>
    {params.map((p, i) => <div className="tl-fields" key={i}>
      <label className="cl-field">Setting<select value={p.name} onChange={(e) => set(i, begin(e.target.value))}>{keys.filter((k) => k === p.name || !params.some((q) => q.name === k)).map((k) => <option key={k}>{k}</option>)}</select></label>
      <label className="cl-field">Values, with commas between<Typed inputMode="decimal" value={p.values} show={(v) => v.join(', ')} read={numbers} onChange={(values) => set(i, { ...p, values })} /></label>
      <button type="button" className="tl-plain" onClick={() => set(i, null)}>Remove</button>
    </div>)}
    {params.length < 2 && other && <button type="button" className="cl-btn cl-btn--line" onClick={() => set(params.length, begin(other))}>{params.length ? 'Vary a second one' : 'Choose a setting to vary'}</button>}
  </div></details>;
}

function AsText({ spec, onSpec }: { spec: ExperimentSpec; onSpec: (s: ExperimentSpec) => void }) {
  const [text, setText] = useState(''), [format, setFormat] = useState<'json' | 'yaml'>('json'), [wrong, setWrong] = useState('');
  useEffect(() => {
    let alive = true;
    if (format === 'json') setText(JSON.stringify(spec, null, 2));
    else void import('yaml').then((y) => { if (alive) setText(y.stringify(spec)); });
    return () => { alive = false; };
  }, [spec, format]);
  const apply = async () => {
    try {
      const parsed = format === 'json' ? JSON.parse(text) : (await import('yaml')).parse(text);
      const slip = misshapen(parsed); if (slip) throw new Error(slip);
      setWrong(''); onSpec(parsed as ExperimentSpec);
    } catch (e) { setWrong(String((e as Error).message)); }
  };
  return <details className="rs-fold wb-text"><summary>The experiment as text</summary><div className="tl-in">
    <div className="tl-checks" role="radiogroup" aria-label="Text format">
      {(['json', 'yaml'] as const).map((f) => <Check key={f} name="wb-format" on={format === f} set={() => setFormat(f)}>{f.toUpperCase()}</Check>)}
    </div>
    <textarea aria-label={`The experiment as ${format.toUpperCase()}`} spellCheck={false} rows={16} value={text} onChange={(e) => setText(e.target.value)} />
    <button type="button" className="cl-btn cl-btn--line" onClick={() => void apply()}>Apply the text</button>
    {wrong && <p role="alert" className="tl-wrong">{wrong}</p>}
  </div></details>;
}

export function Builder({ spec, onSpec, onRun, start, run }: { spec: ExperimentSpec; onSpec: (s: ExperimentSpec) => void; onRun: () => void; start: ReactNode; run: ReactNode }) {
  const family = spec.family, timed = family === 'control' || family === 'localisation';
  const setMethod = (i: number, a: AlgorithmSpec) => onSpec(withMethods(spec, spec.algorithms.map((x, j) => (j === i ? a : x))));
  return <form className="tl-build wb-builder" aria-label="Your experiment" onSubmit={(e) => { e.preventDefault(); onRun(); }}>
    <div className="tl-form">
      <Part title="Kind of experiment"><div className="tl-fields">
        {start}
        <label className="cl-field">Methods for<select value={family} onChange={(e) => onSpec(defaultSpec(e.target.value as Family))}>{META.families.map((f) => <option key={f} value={f}>{FAMILY_LABEL[f]}</option>)}</select></label>
      </div></Part>
      <Part title="Methods">
        {spec.algorithms.map((a, i) => <Method key={i} family={family} a={a} index={i} onChange={(x) => setMethod(i, x)} onRemove={spec.algorithms.length > 1 ? () => onSpec(withMethods(spec, spec.algorithms.filter((_, j) => j !== i))) : undefined} />)}
        {spec.algorithms.length < META.limits.algorithms && <button type="button" className="cl-btn cl-btn--line" onClick={() => onSpec({ ...spec, algorithms: [...spec.algorithms, { name: META.algorithms[family].find((n) => !spec.algorithms.some((a) => a.name === n)) ?? META.algorithms[family][0] }] })}>Add a method</button>}
        {family === 'fulltask' && <p className="rs-note">The method plans the route; the arm’s own approach is planned with A* each time, as in Drive.</p>}
      </Part>
      <Part title="Routes">
        {family !== 'fulltask' && <label className="cl-field">Floor<select value={spec.world} onChange={(e) => onSpec({ ...spec, world: e.target.value, scenarios: spec.scenarios.kind === 'suite' ? { kind: 'sampled', n: 20, seed: 1 } : spec.scenarios.kind === 'sampled' ? { ...spec.scenarios, zones: null, stratify: 'none' } : spec.scenarios })}>
          {META.worlds.map((w) => <option key={w.id} value={w.id}>{w.title}</option>)}</select></label>}
        {/* (a seed that cannot be read goes away with its field: it stands there only for routes of one's own) */}
        <Routes spec={spec} onChange={(s) => onSpec({ ...spec, ...(s.kind !== 'pairs' && !Number.isFinite(spec.seed ?? 1) ? { seed: 1 } : {}), scenarios: s })} />
      </Part>
      <Part title="More settings">
        {sweepable(spec).length > 0 && <Sweep spec={spec} onChange={(s) => { const next = { ...spec }; if (s) next.sweep = s; else delete next.sweep; onSpec(next); }} />}
        {timed && <FidelityEditor spec={spec} onSpec={onSpec} />}
        <details className="rs-fold"><summary>{(spec.scenarios.kind !== 'pairs' ? (timed ? 'Name and time limit' : 'Name') : timed ? 'Name, seed and time limit' : 'Name and seed')}</summary><div className="tl-in"><div className="tl-fields">
          <label className="cl-field">Name<input value={spec.title ?? ''} onChange={(e) => onSpec({ ...spec, title: e.target.value })} /></label>
          {/* only routes of one's own draw from it: random ones have their own seed (More about the routes), and those of a set or a round come with theirs */}
          {spec.scenarios.kind === 'pairs' && <label className="cl-field">Random seed<NumberIn value={spec.seed ?? 1} set={(v) => onSpec({ ...spec, seed: or(v) })} /></label>}
          {timed && <label className="cl-field">Stop a run after (steps of 0.1 s)<NumberIn value={spec.limits?.max_ticks ?? 3000} set={(v) => onSpec({ ...spec, limits: { max_ticks: or(v) } })} /></label>}
          {family === 'localisation' && <label className="cl-field">Move COCO without telling it, after (s)<NumberIn placeholder="never" value={spec.options?.kidnap_at_s ?? undefined} set={(v) => onSpec({ ...spec, options: v === undefined ? {} : { kidnap_at_s: v } })} /></label>}
        </div></div></details>
        <AsText spec={spec} onSpec={onSpec} />
      </Part>
    </div>
    <div className="tl-run wb-runbar">{run}</div>
  </form>;
}
