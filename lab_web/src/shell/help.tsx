// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { lazy, Suspense, useEffect, useState } from 'react';
import './help.css';

export type HelpArea = 'home' | 'play' | 'concepts' | 'learn' | 'research' | 'connect' | 'about';
const HELP_OPEN = 'coco:help';
const HelpDialog = lazy(() => import('./HelpDialog'));
const names: Record<HelpArea, string> = {
  home: 'COCO Lab', play: 'Play', concepts: 'Concepts', learn: 'Learn',
  research: 'Research', connect: 'Connect ROS 2', about: 'COCO Lab',
};

export function HelpButton({ area, className = 'context-help-button', beforeOpen }: {
  area: HelpArea; className?: string; beforeOpen?: () => void;
}) {
  return <button type="button" className={className} aria-label={`Help with ${names[area]}`} title="What can I do here?" onClick={() => {
    beforeOpen?.();
    window.dispatchEvent(new CustomEvent<HelpArea>(HELP_OPEN, { detail: area }));
  }}>?</button>;
}

export function GlobalHelp() {
  const [area, setArea] = useState<HelpArea | null>(null);
  useEffect(() => {
    const open = (event: Event) => setArea((event as CustomEvent<HelpArea>).detail);
    const close = () => setArea(null);
    window.addEventListener(HELP_OPEN, open);
    window.addEventListener('popstate', close);
    return () => { window.removeEventListener(HELP_OPEN, open); window.removeEventListener('popstate', close); };
  }, []);
  return area && <Suspense fallback={null}><HelpDialog area={area} onClose={() => setArea(null)} /></Suspense>;
}
