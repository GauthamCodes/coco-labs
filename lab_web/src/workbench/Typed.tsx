// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: a field that keeps exactly what is typed, while the experiment gets what can be read from it: "0." stays "0." on
 * its way to 0.35, an empty field stays empty, and half a line of a route is not thrown away. (The old fields printed the
 * number back on every key, so no decimal could be typed.)
 */
import { useState, type InputHTMLAttributes } from 'react';

type Rest = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>;

export function Typed<T>({ value, show, read, onChange, rows, ...rest }: Rest & { value: T; show: (v: T) => string; read: (text: string) => T; onChange: (v: T) => void; rows?: number }) {
  const [typed, setTyped] = useState<{ text: string; is: string } | null>(null);
  // the typed text is shown for as long as the experiment holds what that text says; otherwise its own value is
  const text = typed && typed.is === (JSON.stringify(value) ?? '') ? typed.text : show(value);
  const change = (t: string) => { const v = read(t); setTyped({ text: t, is: JSON.stringify(v) ?? '' }); onChange(v); };
  return rows
    ? <textarea rows={rows} placeholder={rest.placeholder} aria-label={rest['aria-label']} value={text} onChange={(e) => change(e.target.value)} />
    : <input {...rest} value={text} onChange={(e) => change(e.target.value)} />;
}

/** One number; an empty field is `undefined`. */
export function NumberIn({ value, set, ...rest }: Rest & { value: number | undefined; set: (v: number | undefined) => void }) {
  return <Typed inputMode="decimal" {...rest} value={value} show={(v) => (v === undefined || Number.isNaN(v) ? '' : String(v))} read={(t) => (t.trim() === '' ? undefined : Number(t))} onChange={set} />;
}
/** Numbers with commas between them. What cannot be read is NaN, and the form says so before it runs (spec.ts empty). */
export const numbers = (text: string) => text.split(',').map((x) => x.trim()).filter((x) => x !== '').map(Number);
