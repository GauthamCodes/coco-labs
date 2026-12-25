// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9: something the reader sets: its name, its value large enough to read while dragging, and a line to drag along. */
import { useId, type CSSProperties, type ReactNode } from 'react';
import '../design/replay.css';

export function Dial({ name, value, min, max, step, shown, says, ends, onChange, testid }: {
  name: ReactNode; value: number; min: number; max: number; step: number;
  /** the value as it is read */
  shown: string;
  /** what a screen reader says instead, when that is not enough */
  says?: string;
  /** what the two ends mean */
  ends?: readonly [string, string];
  onChange: (value: number) => void; testid?: string;
}) {
  const id = useId();
  return <div className="dial">
    <p><label htmlFor={id}>{name}</label><output htmlFor={id} data-testid={testid && `value-${testid}`}>{shown}</output></p>
    <input id={id} type="range" min={min} max={max} step={step} value={value} aria-valuetext={says ?? shown} data-testid={testid && `slider-${testid}`}
      style={{ '--done': `${(100 * (value - min)) / (max - min)}%` } as CSSProperties} onChange={(e) => onChange(Number(e.target.value))} />
    {ends && <p className="dial-ends" aria-hidden="true"><span>{ends[0]}</span><span>{ends[1]}</span></p>}
  </div>;
}

/** A few ways to choose from, one after another in a row; the chosen one is filled. */
export function Pick<T extends string>({ name, plain, of, value, onPick, testid }: { name: string; /** the buttons say it all: their question is only heard */ plain?: boolean; of: readonly { id: T; name: string }[]; value: T; onPick: (id: T) => void; testid?: string }) {
  return <div className="picks" role="group" aria-label={name}>
    {!plain && <span aria-hidden="true">{name}</span>}
    {of.map((o) => <button key={o.id} type="button" aria-pressed={o.id === value} data-testid={testid && `${testid}-${o.id}`} onClick={() => onPick(o.id)}>{o.name}</button>)}
  </div>;
}
