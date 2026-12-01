// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * The Live view's page (`?view=live`), kept in `main` until M5 (M2 prompt,
 * M2.10). It was one tab of the v1 lab app; the lab views are retired, so
 * the page is now the Live view alone, unchanged, with links to the Arena,
 * Learn and the frozen v1 build.
 */

import { useEffect, useState } from 'react';

import { LiveView } from './LiveView';
import { ModeNav } from './ModeNav';


export function LiveApp() {
  useEffect(() => { document.title = 'Live Stack · COCO Lab'; }, []);
  const [liveText, setLiveText] = useState('Live Stack (simulated) — local');
  return (
    <div className="app">
      {/* V3 (audit A-P1-9): the site's one top bar; this page is About's "Live Stack" */}
      <ModeNav current="about" evidence="MODEL" />
      <header className="top">
        <h1>Live Stack <span className="sub">COCO's ROS 2 stack, connected</span></h1>
        <span className="mode-badge mode-live" data-testid="mode-badge">{liveText}</span>
      </header>
      <LiveView onLabel={setLiveText} />
    </div>
  );
}
