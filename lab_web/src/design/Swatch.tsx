// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9: what a mark on a plan looks like, beside its name. */
export type Shape = 'square' | 'outline' | 'dots' | 'ring' | 'line';
export function Swatch({ shape, colour }: { shape: Shape; colour: string }) {
  return <svg className="cl-swatch" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" style={{ color: colour }}>
    {shape === 'line' ? <path d="M1 10h18" strokeWidth="4" /> : shape === 'dots' ? <><circle cx="5" cy="6" r="2.5" /><circle cx="14" cy="8" r="2.5" /><circle cx="8" cy="15" r="2.5" /></> : shape === 'ring' ? <circle cx="10" cy="10" r="7.5" fill="none" strokeWidth="1.5" strokeDasharray="3 2" /> : shape === 'outline' ? <rect x="3" y="3" width="14" height="14" fill="none" strokeWidth="1.5" /> : <rect x="3" y="3" width="14" height="14" />}
  </svg>;
}
