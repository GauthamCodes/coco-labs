// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * What this screen shows, said once, in one place (the header, or the top of the game), with the explanation behind a
 * tap. Visitors read it in words; Research keeps the project's own MODEL, STACK and LIVE, as its data and the docs do
 * (Gautham, 2026-12-24). This is the only component that writes either.
 */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { Evidence } from './evidence';

/** The last sentence of each explanation. A page that lists all of them says it once itself. */
export const NOT_BUILT = ' No physical COCO exists.';
export const EVIDENCE: Record<Evidence, { name: string; says: string }> = {
  MODEL: {
    name: 'Browser model',
    says: 'COCO here is a model that runs in your browser, not ROS 2 and not Gazebo. It works out where the wheels take the robot. It leaves out friction, contact forces and tipping. No physical COCO exists.',
  },
  STACK: { name: 'Recorded ROS 2', says: 'This was recorded from COCO’s full ROS 2 software running in the Gazebo simulator. No physical COCO exists.' },
  LIVE: { name: 'Live ROS 2', says: 'COCO’s own ROS 2 software is running in the Gazebo simulator right now, and this page shows what it does. No physical COCO exists.' },
  REMOTE: { name: 'Live ROS 2', says: 'COCO’s own ROS 2 software is running in the Gazebo simulator on a server, and this page shows it over the internet. No physical COCO exists.' },
  EXTERNAL: { name: 'Live ROS 2', says: 'This comes from your own robot or simulator, through Foxglove Bridge on your computer. COCO Lab shows it and stores nothing.' },
};

/** The data's own MODEL and STACK, in the words its table uses. */
export const inWords = (text: string) => text.replace(/\bMODEL\b/g, 'Browser model').replace(/\bSTACK\b/g, 'ROS 2');

/** `evidence` is one kind, or two on a page that sets them side by side (the browser model against ROS 2). */
export function EvidenceLabel({ evidence, research = false, children }: { evidence: Evidence | readonly Evidence[]; research?: boolean; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key !== 'Escape') return; e.stopPropagation(); setOpen(false); button.current?.focus(); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('focusin', away);
    window.addEventListener('keydown', esc, true);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('focusin', away); window.removeEventListener('keydown', esc, true); };
  }, [open]);
  const kinds = typeof evidence === 'string' ? [evidence] : evidence;
  return <div className="cl-label" ref={box}>
    <button ref={button} type="button" data-testid="evidence-badge" data-evidence={kinds.join('+')} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}><span>{kinds.map((k, i) => (research ? k : i ? EVIDENCE[k].name.toLowerCase().replace('ros', 'ROS') : EVIDENCE[k].name)).join(' and ')}</span></button>
    <div className="cl-says" id={id} hidden={!open} data-testid="evidence-says">{kinds.map((k) => <p key={k}>{EVIDENCE[k].says}</p>)}{children}</div>
  </div>;
}
