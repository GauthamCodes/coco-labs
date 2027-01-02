// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * The one header (V10: five words). src/main.tsx draws it outside the page, so its place, height and width cannot depend on the page under it. What a screen shows
 * (the browser's model, a recording, live ROS 2) is said where COCO drives, by that screen itself.
 */
import { useEffect, useRef, useState } from 'react';

const BASE = import.meta.env.BASE_URL;
export type Place = 'drive' | 'learn' | 'build' | 'research' | 'ros2' | null;
const ITEMS: { id: Exclude<Place, null>; name: string; href: string }[] = [
  { id: 'drive', name: 'Drive', href: '?view=play' },
  { id: 'learn', name: 'Learn', href: '?view=learn' },
  { id: 'build', name: 'Build', href: '?view=urdf' },
  { id: 'research', name: 'Research', href: '?view=workbench' },
  { id: 'ros2', name: 'Real ROS 2', href: '?view=ros2' },
];

/** `over`: it lies on the picture that opens the page. */
export function SiteHeader({ here, over = false }: { here: Place; over?: boolean }) {
  const [open, setOpen] = useState(false), button = useRef<HTMLButtonElement>(null), root = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); button.current?.focus(); } };
    const away = (e: Event) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    // Back and Forward change the page under the header, which stays: the menu closes with them (QA 2026-12-29)
    const moved = () => setOpen(false);
    window.addEventListener('keydown', esc);
    window.addEventListener('popstate', moved);
    document.addEventListener('pointerdown', away);
    return () => { window.removeEventListener('keydown', esc); window.removeEventListener('popstate', moved); document.removeEventListener('pointerdown', away); };
  }, [open]);
  const links = ITEMS.map((i) => <a key={i.id} href={BASE + i.href} aria-current={i.id === here ? 'page' : undefined} onClick={() => setOpen(false)}>{i.name}</a>);
  return <header className="cl-head" ref={root} data-testid="site-header" data-over={over || undefined}>
    <a className="cl-name" href={BASE}>COCO Lab</a>
    <nav className="cl-nav" aria-label="Main">{links}</nav>
    <button ref={button} type="button" className="cl-menu-btn" aria-expanded={open} aria-controls="cl-menu" data-testid="menu" onClick={() => setOpen(!open)}>{open ? 'Close' : 'Menu'}</button>
    <nav className="cl-menu" id="cl-menu" aria-label="Menu" data-open={open || undefined}>{links}</nav>
  </header>;
}
