// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: what stays on the world while driving: the map with the speed and Sensors under it, pause with the label, the
 * stick, one action button, and STOP. Everything else is behind Pause or comes only when it is needed.
 * A button is called what is written on it, for voice control and screen readers too.
 */
import type { ReactNode } from 'react';
import type { Evidence } from '../design/evidence';
import { EvidenceLabel } from '../design/EvidenceLabel';
import type { Action } from './action';

export function Speed({ v, live }: { v: number; live: string }) {
  return <p className="dr-speed" data-testid="speed"><span className="v">{Math.abs(v).toFixed(2)}</span> m/s{v < -0.002 && ' back'}
    {live && <span className="dr-sim" data-testid="v8-sim-speed">{live}</span>}</p>;
}

/** What COCO's laser hits, its map and its way, over the world: on or off. */
export function Sensors({ on, keys, onPress }: { on: boolean; keys: boolean; onPress(): void }) {
  return <button type="button" className="dr-sensors" data-testid="dr-sensors" aria-pressed={on} onClick={onPress}><i aria-hidden="true" />Sensors{keys && <>{' '}<kbd>V</kbd></>}</button>;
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
