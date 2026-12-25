// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9: what a mark on a plan looks like, beside its name. */
export type Shape = 'square' | 'outline' | 'dots' | 'ring' | 'line' | 'thin' | 'fan' | 'disc' | 'pair' | 'steps';
export function Swatch({ shape, colour }: { shape: Shape; colour: string }) {
  return <svg className="cl-swatch" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" style={{ color: colour }}>
    {shape === 'line' ? <path d="M1 10h18" strokeWidth="4" /> : shape === 'thin' ? <path d="M1 15 19 5" strokeWidth="1.75" /> : shape === 'disc' ? <circle cx="10" cy="10" r="5" />
      : shape === 'fan' ? <><path d="M2 18 7 2M2 18 18 13" strokeWidth="1" /><circle cx="8" cy="3" r="2" /><circle cx="13.5" cy="7" r="2" /><circle cx="17" cy="12.5" r="2" /></> : shape === 'pair' ? <><circle cx="6.5" cy="12" r="5" /><circle cx="16" cy="6" r="2.25" /></>
      : shape === 'steps' ? <><rect x="1" y="7" width="6" height="6" /><rect x="7" y="7" width="6" height="6" opacity=".6" /><rect x="13" y="7" width="6" height="6" opacity=".3" /></> : shape === 'dots' ? <><circle cx="5" cy="6" r="2.5" /><circle cx="14" cy="8" r="2.5" /><circle cx="8" cy="15" r="2.5" /></> : shape === 'ring' ? <circle cx="10" cy="10" r="7.5" fill="none" strokeWidth="1.5" strokeDasharray="3 2" /> : shape === 'outline' ? <rect x="3" y="3" width="14" height="14" fill="none" strokeWidth="1.5" /> : <rect x="3" y="3" width="14" height="14" />}
  </svg>;
}
