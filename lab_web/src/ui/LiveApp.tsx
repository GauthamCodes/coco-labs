// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * The Live view's page (`?view=live`), kept in `main` until M5 (M2 prompt,
 * M2.10). It was one tab of the v1 lab app; the lab views are retired, so
 * the page is now the Live view alone, unchanged, with links to the Arena,
 * Learn and the frozen v1 build.
 */

import { RosGuide } from '../concepts/RosGuide';
import { PathStep } from '../shell/PathStep';
import { intentHref } from '../shell/intent';
import { useEffect, useState } from 'react';

import { LiveView } from './LiveView';
import { ExternalRobot } from './ExternalRobot';
import { ModeNav } from './ModeNav';


export function LiveApp() {
  useEffect(() => { document.title = 'Live Stack · COCO Lab'; }, []);
  const [liveText, setLiveText] = useState('Live Stack (simulated) — local');
  // V3 (re-audit R-P0-2): the badge says what this page shows: your own container (LIVE) or the scheduled demo (REMOTE)
  const [local, setLocal] = useState(true);
  // V5.5 audit D10: the own-robot page said LIVE before anything connected
  const [externalLive, setExternalLive] = useState(false);
  // QA 2026-12-11: the same rule for the COCO simulation page -- LIVE/REMOTE only once a stack is connected
  const [connected, setConnected] = useState(false);
  const query = new URLSearchParams(window.location.search);
  const external = query.get('robot') === 'external';
  const guided = query.get('guide') === 'ros2';
  if (external) return <div className="app"><ModeNav current="connect" evidence={externalLive ? 'LIVE' : undefined} />
    {guided && <RosGuide live />}
    <ExternalRobot onConnected={setExternalLive} />
  </div>;
  return (
    <div className="app">
      {/* V3 (audit A-P1-9): the site's one top bar; this page is About's "Live Stack" */}
      <ModeNav current="connect" evidence={connected ? (local ? 'LIVE' : 'REMOTE') : undefined} />
      <header className="top">
        <h1>Live Stack <span className="sub">COCO's ROS 2 stack in Gazebo</span></h1>
        <span className={connected ? 'mode-badge mode-live' : 'mode-badge mode-live not-connected'} data-testid="mode-badge">
          {connected ? liveText : `${liveText} · not connected`}
        </span>
      </header>
      <PathStep intent="develop" step="Connect to the COCO simulation">
        <a href={`${import.meta.env.BASE_URL}?view=live&robot=external`}>Connect my ROS 2 robot</a>
        <a href={intentHref('develop')}>Test a Python algorithm instead</a>
      </PathStep>
      {guided && <RosGuide live />}
      <LiveView onLabel={setLiveText} onLocal={setLocal} onConnected={setConnected} />
    </div>
  );
}
