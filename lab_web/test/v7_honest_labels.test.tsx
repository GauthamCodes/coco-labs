// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ModelLine, RUN_REAL_ROS2_HREF } from '../src/shell/ModelLine';
import { GazeboBar, RosoutConsole, TelemetryStrip } from '../src/game/hud/RosHud';

const src = (p: string) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

describe('V7.1 honest labels', () => {
  it('says "Browser model, not ROS 2" with one tap to run the real stack', () => {
    const html = renderToStaticMarkup(<ModelLine where="t" />);
    expect(html).toContain('Browser model, not ROS 2');
    expect(html).toContain(`href="${RUN_REAL_ROS2_HREF}"`);
    expect(html).toContain('Run real ROS 2');
  });
  it('labels the ROS-styled HUD visibly as MODEL while the model drives, and LIVE only when live', () => {
    expect(renderToStaticMarkup(<TelemetryStrip s={null} />)).toMatch(/<b class="g2-src">MODEL<\/b>/);
    expect(renderToStaticMarkup(<TelemetryStrip s={null} live />)).toMatch(/<b class="g2-src">LIVE<\/b>/);
    expect(renderToStaticMarkup(<RosoutConsole lines={[]} />)).toContain('MODEL events · none yet');
    const clock = { sim: 1, iterations: 10, rtf: () => 1, real: () => 1 } as unknown as Parameters<typeof GazeboBar>[0]['clock'];
    expect(renderToStaticMarkup(<GazeboBar clock={clock} now={0} />)).toContain('MODEL clock');
  });
  it('places the line on every page where the browser model drives COCO', () => {
    // the shared nav carries it on every MODEL page (Compare, Arena, Workbench, Learn, Course); Play, Fleet and URDF Studio
    // have their own headers
    for (const [file, where] of [['game/PlayGame.tsx', 'play'], ['ui/ModeNav.tsx', 'nav'], ['fleet/FleetApp.tsx', 'fleet'],
      ['urdf/UrdfStudio.tsx', 'urdf']]) {
      expect(src(file), file).toContain(`<ModelLine where="${where}"`);
    }
    // the model's clock bar is never drawn over a LIVE session
    expect(src('game/PlayGame.tsx')).toContain("view === 'sim' && !liveOn && <GazeboBar");
    expect(src('ui/ModeNav.tsx')).toContain("evidence === 'MODEL' && <ModelLine");
    // the hosted-sessions status page runs nothing itself, so it carries no LIVE badge
    expect(src('shell/HostedStatus.tsx')).not.toMatch(/evidence="LIVE"/);
  });
});
