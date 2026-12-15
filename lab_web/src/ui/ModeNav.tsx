// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * Play, Learn, Compare and Workbench share navigation and an evidence badge
 * (R1, Gautham 2026-10-31: Research became the Workbench, whose Recordings tab is the
 * library at ?view=research). Legacy mode IDs map to their current homes. About links
 * to Live Stack (simulated) and the frozen v1 labs.
 */

import { ModelLine } from '../shell/ModelLine';
import { HelpButton, type HelpArea } from '../shell/help';
import { Settings } from 'lucide-react';
import { openSettings } from '../shell/settings_events';
import '../shell/shell.css';
const BASE = import.meta.env.BASE_URL;

export type ModeId = 'learn' | 'play' | 'sandbox' | 'casefiles' | 'compare' | 'research' | 'workbench' | 'about' | 'concepts' | 'connect' | 'home' | 'urdf';
// V3 (re-audit R-P0-2): LIVE and REMOTE for the Live Stack page (additive)
export type Evidence = 'MODEL' | 'STACK' | 'LIVE' | 'REMOTE';

export const MODES: { id: ModeId; label: string; href: string }[] = [
  { id: 'play', label: 'Play', href: '?view=play' },
  { id: 'concepts', label: 'Explore concepts', href: '?view=concepts' },
  { id: 'learn', label: 'Learn', href: '?view=learn' },
  { id: 'urdf', label: 'URDF Studio', href: '?view=urdf' },
  { id: 'workbench', label: 'Research', href: '?view=workbench' },
  { id: 'connect', label: 'Run real ROS 2', href: '?view=ros2' },
];

/** What each class means, said where the badge is (README §3). */
export const EVIDENCE_MEANING: Record<Evidence, string> = {
  MODEL: 'A model in your browser: coco_lab, not the robot and not Gazebo',
  STACK: 'Recorded from the full ROS 2 stack in Gazebo (simulation); no physical robot exists',
  LIVE: 'COCO\'s ROS 2 stack in Gazebo, running now in your own container (a simulation); no physical robot exists',
  REMOTE: 'COCO\'s ROS 2 stack in Gazebo, running on a server and controlled over the network (a simulation)',
};

export function EvidenceBadge({ evidence }: { evidence: Evidence }) {
  return (
    <span className={`evidence-badge ${evidence.toLowerCase()}`} data-testid="evidence-badge" title={EVIDENCE_MEANING[evidence]}>
      {evidence}{evidence === 'MODEL' && ' · kinematic'}
    </span>
  );
}

export function ModeNav({ current, evidence }: { current: ModeId; evidence?: Evidence }) {
  const mode = current === 'sandbox' ? 'play'
    : current === 'casefiles' || current === 'research' || current === 'compare' ? 'workbench' : current;
  const helpArea: HelpArea = mode === 'workbench' ? 'research' : mode === 'urdf' ? 'learn' : mode;
  return (
    <header className="mode-head" data-testid="mode-head">
      <a className="brand" href={BASE}>COCO Lab</a>
      <nav className="modes" aria-label="Modes" ref={(el) => {   // QA 2026-12-12: on a phone the row scrolls; show the current mode
        const cur = el?.querySelector<HTMLElement>('[aria-current=page]');
        if (el && cur && el.scrollWidth > el.clientWidth) el.scrollLeft = Math.max(0, cur.offsetLeft - el.offsetLeft - 24);
      }}>
        {MODES.map((m) => (
          <a key={m.id} href={`${BASE}${m.href}`} data-testid={`mode-${m.id}`}
            aria-current={m.id === mode ? 'page' : undefined}>{m.label}</a>
        ))}
      </nav>
      {evidence && <EvidenceBadge evidence={evidence} />}
      {evidence === 'MODEL' && <ModelLine where="nav" />}
      <div className="mode-actions">
        <HelpButton area={helpArea} />
        <button className="settings-gear" aria-label="Settings" onClick={openSettings}><Settings size={20}/></button>
      </div>
    </header>
  );
}
