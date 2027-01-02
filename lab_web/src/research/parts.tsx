// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9: what the pages of Recordings share: the published list, one drive as a small mark, and sentences with where they are from. */
import { useEffect, useState } from 'react';
import { evidenceHref } from '../learn/evidence';
import type { CaseGroup, Converted, Outcome, Run, Sentence } from './recordings';
import './recordings.css';

const BASE = import.meta.env.BASE_URL;
let cached: Promise<CaseGroup[]> | null = null;
/** The recordings and what they showed; null while it loads. */
export function useGroups(wanted = true): [CaseGroup[] | null, string | null] {
  const [groups, setGroups] = useState<CaseGroup[] | null>(null), [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    if (!wanted) return;
    let mine = true;
    cached ??= fetch(`${BASE}generated/casefiles/cases.json`).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }).then((j: { groups: CaseGroup[] }) => j.groups);
    cached.then((g) => { if (mine) setGroups(g); }, (e: Error) => { cached = null; if (mine) setFailed(e.message); });
    return () => { mine = false; };
  }, [wanted]);
  return [groups, failed];
}
let classes: Promise<Map<string, string>> | null = null;
/** Each converted run's evidence class (generated/v2/index.json), so that a line says where it was worked out; empty while it loads or if it does not. */
export function useEvidence(): ReadonlyMap<string, string> {
  const [of, setOf] = useState<ReadonlyMap<string, string>>(new Map());
  useEffect(() => {
    let mine = true;
    classes ??= fetch(`${BASE}generated/v2/index.json`).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }).then((j: { runs?: Converted[] }) => new Map((j.runs ?? []).map((r) => [r.id, r.evidence])));
    classes.then((m) => { if (mine) setOf(m); }, () => { classes = null; });
    return () => { mine = false; };
  }, []);
  return of;
}
export const runHref = (id: string) => `${BASE}?view=research&casefile=${encodeURIComponent(id)}`;

/** A dot: it worked. Half a dot: it arrived, but through a person. A cross: it failed. A ring: not counted. A square: there was nothing to achieve. */
export function Sign({ outcome }: { outcome: Outcome }) {
  return <svg className="rc-sign" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" data-outcome={outcome}>{outcome === 'ok' ? <circle cx="8" cy="8" r="6" /> : outcome === 'through' ? <><circle cx="8" cy="8" r="5.25" /><path d="M8 2a6 6 0 0 0 0 12z" /></> : outcome === 'not' ? <path d="M3 3l10 10M13 3 3 13" /> : outcome === 'void' ? <circle cx="8" cy="8" r="5.25" /> : <rect x="3" y="3" width="10" height="10" />}</svg>;
}
export const Marks = ({ runs }: { runs: readonly Run[] }) => <ul className="rc-marks">{runs.map((r) => <li key={r.id}><a href={runHref(r.id)} title={`${r.name}. ${r.says}`} data-testid={`casefile-${r.id}`}><Sign outcome={r.outcome} /><span className="cl-sr">{r.name}. {r.says}</span></a></li>)}</ul>;

/** "SIMULATION RESULT" in the data, "Simulation result" on a page. */
const kind = (label: string) => label.charAt(0) + label.slice(1).toLowerCase();
/** A file, or a heading of docs/RESULTS.md without the milestone it was written in and without what it says in brackets. */
export const sourceName = (r: string) => { const last = r.split(' > ').at(-1)!; if (last === r) return r.replace(/^docs\//, ''); const s = last.replace(/^COCO Lab Phase \w+ — /, '').replace(/ \((measured|derived)[^)]*\)$/, ''); return s.charAt(0).toUpperCase() + s.slice(1); };
/** Checked sentences (tools/casefiles.py). Those that come from the same place stand together, with the kind of claim and the files that show it below them, once. */
export function Sentences({ of, testId }: { of: readonly (Pick<Sentence, 'label' | 'text'> & { from: readonly string[] })[]; testId: string }) {
  const together: { label: string; from: readonly string[]; texts: string[] }[] = [];
  for (const { label, from, text } of of) { const last = together.at(-1); if (last && last.label === label && last.from.join() === from.join()) last.texts.push(text); else together.push({ label, from, texts: [text] }); }
  return <ul className="rc-said" data-testid={testId}>{together.map((s) => <li key={s.texts[0]}>{s.texts.map((t) => <p key={t}>{t}</p>)}<p className="tl-quiet">{kind(s.label)}, from {s.from.map((r, i) => <span key={r}>{i > 0 && ', '}<a href={evidenceHref(r)} target="_blank" rel="noreferrer">{sourceName(r)}</a></span>)}</p></li>)}</ul>;
}
export const checked = (of: readonly Sentence[]) => of.map((s) => ({ ...s, from: s.resolved }));
