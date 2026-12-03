// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { useEffect } from 'react';
import { TABS } from '../workbench/tabs';
import { MODES } from '../ui/ModeNav';
const BASE = import.meta.env.BASE_URL;
const areas = [
  ...MODES.filter(m => m.id !== 'workbench'), ...TABS,
  { label: 'Challenges', href: '?view=play&list=1' },
  { label: 'Inspect the robot', href: '?view=arena' },
  { label: 'Connect to ROS 2', href: '?view=live' },
  { label: 'Guide and paper', href: '?view=about' },
  { label: 'Earlier labs', href: 'v1/' },
];
export function Directory() {
  useEffect(() => { document.title = 'All tools · COCO Lab'; }, []);
  return <main className="about-page">
    <a href={BASE}>← Choose a goal</a><h1>All tools</h1>
    <nav aria-label="All tools"><ul>{areas.map(area => <li key={area.href}>
      <a href={BASE + area.href}>{area.label}</a>
    </li>)}</ul></nav>
  </main>;
}
