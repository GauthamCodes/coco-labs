// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * MODEL, STACK or LIVE: said once per screen, in one place (the header, or the top of the game), with the explanation
 * behind a tap. This is the only component that writes the word.
 */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { Evidence } from '../ui/ModeNav';

export const EVIDENCE: Record<Evidence, { name: string; says: string }> = {
  MODEL: {
    name: 'MODEL · kinematic',
    says: 'COCO here is a model that runs in your browser, not ROS 2 and not Gazebo. It works out where the wheels take the robot. It leaves out friction, contact forces and tipping. No physical COCO exists.',
  },
  STACK: { name: 'STACK', says: 'This was recorded from COCO’s full ROS 2 software running in the Gazebo simulator. No physical COCO exists.' },
  LIVE: { name: 'LIVE', says: 'COCO’s own ROS 2 software is running in the Gazebo simulator right now, and this page shows what it does. No physical COCO exists.' },
  REMOTE: { name: 'REMOTE', says: 'COCO’s own ROS 2 software is running in the Gazebo simulator on a server, and this page shows it over the internet. No physical COCO exists.' },
};

export function EvidenceLabel({ evidence, children }: { evidence: Evidence; children?: ReactNode }) {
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
  const { name, says } = EVIDENCE[evidence];
  return <div className="cl-label" ref={box}>
    <button ref={button} type="button" data-testid="evidence-badge" data-evidence={evidence} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}><span>{name}</span></button>
    <div className="cl-says" id={id} hidden={!open} data-testid="evidence-says"><p>{says}</p>{children}</div>
  </div>;
}
