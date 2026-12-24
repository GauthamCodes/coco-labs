// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EVIDENCE } from '../src/design/EvidenceLabel';
import { evidenceOf, v9Screen } from '../src/design/scope';
import { SiteHeader } from '../src/design/SiteHeader';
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
    // the shared nav carries it on every MODEL page (Compare, Arena, Learn, Course); Play has its own header
    for (const [file, where] of [['game/PlayGame.tsx', 'play'], ['ui/ModeNav.tsx', 'nav']]) {
      expect(src(file), file).toContain(`<ModelLine where="${where}"`);
    }
    // V9: every page of Research says it in the header, and offers the real thing beside it
    const label = (query: string) => { const q = new URLSearchParams(query); return [v9Screen('workbench', q), evidenceOf('research', q)]; };
    for (const tab of ['', '&question=depot-search', '&tab=experiments', '&tab=studio', '&tab=editor', '&tab=fleet', '&tab=benchmarks', '&tab=leaderboard']) {
      expect(label(`view=workbench${tab}`), tab).toEqual(['research', 'MODEL']);
    }
    for (const tab of ['gap', 'datasets']) expect(label(`view=workbench&tab=${tab}`), tab).toEqual(['research', ['MODEL', 'STACK']]);
    // V9: Build says it in the header too, and that nothing is simulated there
    expect([v9Screen('urdf', new URLSearchParams()), evidenceOf('build', new URLSearchParams())]).toEqual(['build', 'MODEL']);
    expect(src('main.tsx')).toMatch(/note=\{v9 === 'build' \? 'On this page nothing is simulated: the joints go where you set them\.' : undefined\}/);
    const build = renderToStaticMarkup(<SiteHeader here="build" evidence="MODEL" note="Nothing is simulated." />);
    expect(build).toMatch(/data-testid="evidence-badge"[^>]*><span>Browser model<\/span>/);
    expect(build).toContain('<p>Nothing is simulated.</p>');
    expect(build).toContain(`href="${RUN_REAL_ROS2_HREF}"`);
    const header = renderToStaticMarkup(<SiteHeader here="research" evidence="MODEL" research />);
    expect(header).toMatch(/data-testid="evidence-badge"[^>]*><span>MODEL<\/span>/);
    expect(header).toContain(EVIDENCE.MODEL.says);
    expect(header).toContain(`href="${RUN_REAL_ROS2_HREF}"`);
    // V9: Drive says it with the one label, whose words change with the source; its explanation says "not ROS 2"
    expect(src('game/PlayGame.tsx')).toContain("<Corner evidence={liveOn ? 'LIVE' : 'MODEL'}");
    expect(src('design/EvidenceLabel.tsx')).toContain('not ROS 2 and not Gazebo');
    // the older games' screen says MODEL in its own markup (its clock bar too), so only Drive can go LIVE
    expect(src('game/PlayGame.tsx')).toContain('if (!drive) return;   // only Drive goes LIVE');
    expect(src('game/PlayGame.tsx').match(/openPage\(csWait \? 'waiting' : 'connect'\)/g)).toHaveLength(1);
    expect(src('ui/ModeNav.tsx')).toContain("evidence === 'MODEL' && <ModelLine");
    // the hosted-sessions status page runs nothing itself, so it carries no LIVE badge
    expect(src('shell/HostedStatus.tsx')).not.toMatch(/evidence="LIVE"/);
  });
});
