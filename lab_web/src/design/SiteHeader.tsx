// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: the one header. src/main.tsx draws it outside the page, so its place, height and width cannot depend on the page
 * under it. Four items; Run real ROS 2 is the button. Help and Settings are in the footer.
 */
import { useEffect, useRef, useState } from 'react';
import { useLive, type Evidence } from './evidence';
import { EvidenceLabel } from './EvidenceLabel';

const BASE = import.meta.env.BASE_URL;
export type Place = 'drive' | 'learn' | 'build' | 'research' | 'ros2' | null;
const ITEMS: { id: Exclude<Place, null | 'ros2'>; name: string; href: string }[] = [
  { id: 'drive', name: 'Drive', href: '?view=play' },
  { id: 'learn', name: 'Learn', href: '?view=learn' },
  { id: 'build', name: 'Build', href: '?view=urdf' },
  { id: 'research', name: 'Research', href: '?view=workbench' },
];

/** `note`: one more sentence in the label's explanation, for this page only. */
export function SiteHeader({ here, evidence, note, over = false }: { here: Place; evidence: Evidence | readonly Evidence[] | null; note?: string; /** V10: it lies on the picture that opens the page */ over?: boolean }) {
  const [open, setOpen] = useState(false), shown = useLive() ?? evidence;
  const button = useRef<HTMLButtonElement>(null), root = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); button.current?.focus(); } };
    const away = (e: Event) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('keydown', esc);
    document.addEventListener('pointerdown', away);
    return () => { window.removeEventListener('keydown', esc); document.removeEventListener('pointerdown', away); };
  }, [open]);
  const links = ITEMS.map((i) => <a key={i.id} href={BASE + i.href} aria-current={i.id === here ? 'page' : undefined} onClick={() => setOpen(false)}>{i.name}</a>);
  const ros2 = <a className="cl-btn cl-btn--line" href={`${BASE}?view=ros2`} aria-current={here === 'ros2' ? 'page' : undefined} onClick={() => setOpen(false)}>Run real ROS 2</a>;
  if (over) {
    const real = <a href={`${BASE}?view=ros2`} data-testid="home-ros2" onClick={() => setOpen(false)}>Real ROS 2</a>;
    return <header className="cl-over" ref={root} data-testid="site-header">
      <a className="cl-name" href={BASE}>COCO Lab</a>
      <nav className="cl-over-nav" aria-label="Main">{links}{real}</nav>
      <button ref={button} type="button" className="cl-over-btn" aria-expanded={open} aria-controls="cl-menu" data-testid="menu" onClick={() => setOpen(!open)}>{open ? 'Close' : 'Menu'}</button>
      <nav className="cl-over-menu" id="cl-menu" aria-label="Menu" data-open={open || undefined}>{links}{real}</nav>
    </header>;
  }
  return <header className="cl-head" ref={root} data-testid="site-header">
    <a className="cl-name" href={BASE}>COCO Lab</a>
    <nav className="cl-nav" aria-label="Main">{links}</nav>
    <div className="cl-head-end">
      {shown && <EvidenceLabel evidence={shown}>{note && <p>{note}</p>}</EvidenceLabel>}
      {ros2}
      <button ref={button} type="button" className="cl-menu-btn" aria-expanded={open} aria-controls="cl-menu" data-testid="menu" onClick={() => setOpen(!open)}>{open ? 'Close' : 'Menu'}</button>
    </div>
    <nav className="cl-menu" id="cl-menu" aria-label="Menu" data-open={open || undefined}>{links}{ros2}</nav>
  </header>;
}
