// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V7.1, and since V10 without a label in the header: "Browser model", "Recorded ROS 2" and "Live ROS 2" stand on every screen where COCO drives, and only
 * there (Gautham, 2026-12-25). Everything else on the site is a page one reads. The chapters' labels are in v9_chapters.test.ts, which renders them.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EVIDENCE, Runs } from '../src/design/EvidenceLabel';
import { SiteHeader } from '../src/design/SiteHeader';

const SRC = new URL('../src/', import.meta.url), src = (p: string) => readFileSync(new URL(p, SRC), 'utf8');

describe('V7.1 honest labels', () => {
  it('the header is the same on every page, has no label, and leads to the real thing', () => {
    for (const here of ['drive', 'learn', 'build', 'research', 'ros2', null] as const) {
      const header = renderToStaticMarkup(<SiteHeader here={here} />);
      expect(header, String(here)).not.toMatch(/evidence|Browser model|Recorded|Live/);
      expect(header, String(here)).toMatch(/href="[^"]*\?view=ros2"[^>]*>Real ROS 2</);
    }
  });

  it('the label says in everyday words what drives COCO, that it is not ROS 2 where it is not, and nothing where nobody drives', () => {
    const label = renderToStaticMarkup(<Runs evidence="MODEL" />);
    expect(label).toMatch(/data-testid="evidence-badge"[^>]*><span>Browser model<\/span>/);
    expect(label).toContain(EVIDENCE.MODEL.says);
    expect(EVIDENCE.MODEL.says).toContain('not ROS 2 and not Gazebo');
    expect(renderToStaticMarkup(<Runs evidence="STACK" />)).toContain('<span>Recorded ROS 2</span>');
    for (const live of ['LIVE', 'REMOTE', 'EXTERNAL'] as const) expect(renderToStaticMarkup(<Runs evidence={live} />)).toContain('<span>Live ROS 2</span>');
    expect(renderToStaticMarkup(<Runs evidence={null} />)).toBe('');
    for (const { says } of Object.values(EVIDENCE)) expect(says).toMatch(/No physical COCO exists|your own robot or simulator/);
  });

  it('every page where COCO drives says so, and a tool that only searches or lists does not', () => {
    // the game: the label's words change with the source
    expect(src('game/PlayGame.tsx')).toContain("<Corner evidence={liveOn ? 'LIVE' : 'MODEL'}");
    // Look inside COCO drives, and so do the recordings of drives; a recorded search alone (a MODEL recording) has nobody driving
    expect(src('arena/InspectPage.tsx')).toContain("<Runs evidence={m.mode === 'recording' && m.evidence === 'MODEL' ? null : m.evidence} />");
    expect(src('compare/CompareWorkspace.tsx')).toContain("<Runs evidence={family === 'global' ? null : 'MODEL'} />");
    expect(src('fleet/FleetApp.tsx')).toContain("useEffect(() => { setLive('MODEL'); return () => setLive(null); }, []);");
    expect(src('studio/StudioTab.tsx')).toContain("setLive(family && family !== 'planning' ? 'MODEL' : null); return () => setLive(null);");
    expect(src('workbench/WorkbenchApp.tsx')).toContain('const drives = useLive();');
    expect(src('workbench/WorkbenchApp.tsx')).toContain('<Runs evidence={drives} />');
    // the live pages, only while something is connected
    expect(src('live/InsideRos2.tsx')).toContain("<Runs evidence={connected ? isLocal(url) ? 'LIVE' : 'REMOTE' : null} />");
    expect(src('live/OwnRobot.tsx')).toContain("<Runs evidence={connected ? 'EXTERNAL' : null} />");
    // and no other component writes it
    const users = (readdirSync(fileURLToPath(SRC), { recursive: true }) as string[]).filter((f) => f.endsWith('.tsx') && /<(Runs evidence|EvidenceLabel )/.test(src(f)));
    expect(users.sort()).toEqual(['arena/InspectPage.tsx', 'compare/CompareWorkspace.tsx', 'design/EvidenceLabel.tsx', 'drive/Hud.tsx', 'lesson/Chapter.tsx', 'live/InsideRos2.tsx', 'live/OwnRobot.tsx', 'workbench/WorkbenchApp.tsx']);
  });

  it('in the race, the label is for the COCO that one drives, and only driving freely can go live', () => {
    expect(src('drive/Round.tsx')).toContain('The see-through COCO is recorded: its real software, ROS 2 and Nav2, driving in Gazebo.');
    expect(src('game/PlayGame.tsx')).toContain('if (round) return;   // only driving freely goes live');
    expect(src('game/PlayGame.tsx').match(/openPage\(csWait \? 'waiting' : 'connect'\)/g)).toHaveLength(1);
  });
});
