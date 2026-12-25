// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: what stays on the world while driving: the map with the speed under it, the label with Pause, the stick, one action
 * button, and STOP. Everything else is behind Pause or comes only when it is needed.
 * A button is called what is written on it, for voice control and screen readers too.
 */
import type { ReactNode } from 'react';
import type { Evidence } from '../design/evidence';
import { EvidenceLabel } from '../design/EvidenceLabel';
import { FAR, NEAR, SCALE_CSS, TICKS } from '../design/turbo';
import type { Action } from './action';

export function Speed({ v, live }: { v: number; live: string }) {
  return <p className="dr-speed" data-testid="speed"><b className="v">{Math.abs(v).toFixed(2)}</b> <span><span className="dr-unit">metres a second{v < -0.002 && ', back'}</span><abbr title="metres a second">m/s</abbr></span>
    {live && <span className="dr-sim" data-testid="v8-sim-speed">{live}</span>}</p>;
}

/** What the colours of COCO's laser mean, in numbers. Equal steps on it are equal ratios (design/turbo.ts). */
export function LaserScale() {
  return <div className="cl-scale" data-testid="laser-scale" role="img" aria-label={`The colours of the laser: red is ${NEAR} metre and less, green 2 to 3 metres, blue ${FAR} metres and more.`}>
    <p>What its laser measures</p><i style={{ background: SCALE_CSS }} /><ul>{TICKS.map(({ m, at }) => <li key={m} style={{ left: `${100 * at}%` }}>{m} m</li>)}</ul></div>;
}

/** The one line while the model is not there yet: how much of it is, truly. The world is already there. */
export function Getting({ share, slow, words, testId, onAgain }: { share: number; slow: boolean; words: string | null; testId?: string; onAgain(): void }) {
  const n = Math.round(100 * share);
  return <section className="dr-get" data-testid="g1-loading">
    <p role="status" data-testid={testId ?? 'dr-load-message'}>{words ?? (slow ? 'This is taking longer than usual.' : 'COCO is getting ready')}</p>
    <div role="progressbar" aria-label="How much of COCO’s model is there" aria-valuemin={0} aria-valuemax={100} aria-valuenow={n}><i style={{ transform: `scaleX(${share})` }} /></div>
    <span aria-hidden="true">{n} %</span>
    {slow && <button type="button" onClick={onAgain}>Start again</button>}
  </section>;
}

export function Corner({ evidence, keys, onPause, children }: { evidence: Evidence | readonly Evidence[]; keys: boolean; onPause(): void; children?: ReactNode }) {
  return <div className="dr-corner">
    <EvidenceLabel evidence={evidence}>{children}</EvidenceLabel>
    <button type="button" className="dr-pause" data-testid="g1-pause" onClick={onPause}><i aria-hidden="true" /><span className="cl-sr">Pause </span>{keys && <kbd>Esc</kbd>}</button>
  </div>;
}

export function ActionButton({ a, keys, quiet, onPress }: { a: Action; keys: boolean; /** a page is open over the world, and has the main action */ quiet: boolean; onPress(): void }) {
  const now = a.can && a.kind !== 'set' && !quiet;   // orange only when COCO can do something here and now
  return <button type="button" className="dr-act" data-now={now || undefined} data-kind={a.kind} data-testid="hud-primary" aria-disabled={!a.can} onClick={onPress}>
    <span>{a.label}</span>
    {a.why && <>{' '}<small>{a.why}</small></>}
    {keys && !a.why && <>{' '}<kbd>G</kbd></>}
    {a.progress !== undefined && <i aria-hidden="true" style={{ transform: `scaleX(${a.progress})` }} />}
  </button>;
}

/** One line (or a few) at the top: a running challenge, a Codespace starting, the view that shows what COCO senses. */
export function Note({ children, testId, label, wide = false }: { children: ReactNode; testId?: string; label?: string; wide?: boolean }) {
  return <section className="dr-note" data-testid={testId} aria-label={label} data-wide={wide || undefined}>{children}</section>;
}
