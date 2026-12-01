// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V3: the first visit's welcome, a three-step card on the title (not modal: the doors stay usable): what COCO Lab is, its three doors, what to try
 * first. Skippable at every step (SKIP, Escape); seen or skipped, it is remembered in prefs ('welcome': this
 * browser only, nothing sent) and not shown again. Settings can show it again.
 */
import { useEffect, useState } from 'react';
import { readPref, writePref } from '../prefs';

const BASE = import.meta.env.BASE_URL;

export const STEPS = [
  { title: 'COCO Lab', text: 'A robotics lab in your browser, around COCO: a small robot with an arm and a magnet, and a ROS 2 stack. It is simulated (no physical COCO exists); every view says if it is the browser MODEL, a recorded STACK run, or your own LIVE stack.' },
  { title: 'Three doors', text: 'Play: drive COCO and fetch things. Learn: ten modules on how a robot finds its way. Workbench: experiments, your own algorithm, the benchmark.' },
  { title: 'Try this first', text: 'Play: drive with W A S D (or drag on a phone), click the floor and press GO, then switch to SIM to see what COCO computes.', cta: { label: '▶ Play now', href: '?view=play' } },
];

export function welcomeSeen(): boolean {
  return readPref<boolean>('welcome', false, (v): v is boolean => typeof v === 'boolean');
}

export function Welcome({ onClose }: { onClose: () => void }) {
  const [k, setK] = useState(0);
  const done = () => { writePref('welcome', true); onClose(); };
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(); } };
    window.addEventListener('keydown', esc, true);
    return () => window.removeEventListener('keydown', esc, true);
  });
  const s = STEPS[k];
  // not modal: the doors behind it stay usable (and any key still plays); its own buttons take their keys
  return <div className="g1-welcome" role="region" aria-labelledby="welcome-title" data-testid="welcome"
    onKeyDown={(e) => e.stopPropagation()}>
    <div className="g1-welcome-card g1-glass">
      <div className="g1-eyebrow">{k + 1} / {STEPS.length}</div>
      <h2 id="welcome-title">{s.title}</h2>
      <p>{s.text}</p>
      <div className="g1-welcome-row">
        <button className="g1-big ghost small" data-testid="welcome-skip" onClick={done}>Skip</button>
        {k + 1 < STEPS.length
          ? <button className="g1-big small" data-testid="welcome-next" autoFocus onClick={() => setK(k + 1)}>Next</button>
          : <a className="g1-big small" data-testid="welcome-play" href={`${BASE}${s.cta!.href}`} onClick={() => writePref('welcome', true)}>{s.cta!.label}</a>}
      </div>
    </div>
  </div>;
}
