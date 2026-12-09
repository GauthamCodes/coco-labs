// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { useEffect } from 'react';
import { TABS } from '../workbench/tabs';
import { ModeNav, MODES } from '../ui/ModeNav';
const BASE = import.meta.env.BASE_URL;
const areas = [
  ...MODES.filter(m => m.id !== 'workbench'), ...TABS,
  { label: 'Compare methods', href: '?view=compare' },
  { label: 'Challenges', href: '?view=play&list=1' },
  { label: 'Inspect the robot', href: '?view=arena' },
  { label: 'Guide and paper', href: '?view=about' },
  { label: 'Earlier labs', href: 'v1/' },
];
export function Directory() {
  useEffect(() => { document.title = 'All tools · COCO Lab'; }, []);
  return <main className="about-page">
    <ModeNav current="about" /><h1>All tools</h1>
    <nav aria-label="All tools"><ul>{areas.map(area => <li key={area.href}>
      <a href={BASE + area.href}>{area.label}</a>
    </li>)}</ul></nav>
  </main>;
}
