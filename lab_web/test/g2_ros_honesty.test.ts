// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * G2 honesty about ROS (the G2 prompt §0, "critical"): the browser runs a ROS 2-shaped Python
 * model, not ROS 2. So no text the site ships says the browser runs ROS 2; every ROS-looking
 * surface carries its label (MODEL, or STACK for recordings); no shipped asset is a ROS, Gazebo,
 * RViz, Nav2, MoveIt or NVIDIA logo (they are named in plain text only).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { REPO } from './helpers';

const SRC = join(REPO, 'lab_web', 'src');
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(tsx?|css|html|json)$/.test(f) ? [p] : [];
  });
}
const ALL = files(SRC).map((p) => ({ p: p.slice(REPO.length + 1), text: readFileSync(p, 'utf-8') }));
/** what is shown or saved: string literals and JSX text, not comments */
const shown = (t: string) => t.replace(/&nbsp;/g, ' ').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

describe('the browser never claims to run ROS 2', () => {
  it('no shipped text says the browser runs ROS 2', () => {
    const bad = /\b(running|runs|run on|powered by) ROS ?2\b|\bROS ?2 (is )?running\b|\breal ROS ?2 in (your|the) browser\b/i;
    const hits = ALL.flatMap(({ p, text }) => shown(text).split('\n').filter((l) => bad.test(l) && !/\bnot\b|\bno ROS 2\b|\bnever\b/i.test(l)).map((l) => `${p}: ${l.trim()}`));
    expect(hits).toEqual([]);
  });

  it('the ROS-looking surfaces say MODEL', () => {
    const must: [string, RegExp][] = [
      // V9: everything driven is on Drive's one screen. Its label stands in the corner in every view of it, the RViz-style
      // one too, and the ROS 2 data behind Pause says in words whose messages they are
      ['lab_web/src/game/PlayGame.tsx', /<Corner evidence=\{liveOn \? 'LIVE' : 'MODEL'\}/],
      ['lab_web/src/drive/Data.tsx', /'These are the model’s own messages, in the same format as in ROS 2\. ROS 2 is not running\.'/],
      ['lab_web/src/drive/Round.tsx', /The see-through COCO is recorded: its real software, ROS 2 and Nav2, driving in Gazebo\./],
      ['lab_web/src/ros/bag.ts', /\['evidence', 'MODEL'\]/],
      // V10: the label stands on every screen where COCO drives; Home says in words what its two pictures are
      // Gautham, 2026-12-24: visitors read it in words, Research in the project's own
      ['lab_web/src/design/EvidenceLabel.tsx', /MODEL: \{\s*name: 'Browser model'/],
      ['lab_web/src/design/EvidenceLabel.tsx', /\{kinds\.map\(\(k, i\) => <span key=\{k\}>\{i \? `and \$\{EVIDENCE\[k\]\.name\.toLowerCase\(\)\.replace\('ros', 'ROS'\)\}` : EVIDENCE\[k\]\.name\}<\/span>\)\}/],
      ['lab_web/src/home/FirstScene.tsx', /COCO is a simulated warehouse robot\. It runs in your browser/],
      ['lab_web/src/home/Home.tsx', /Recorded ROS 2: COCO’s place, laser and path in this picture come from a drive of that software in Gazebo/],
    ];
    for (const [p, re] of must) expect(re.test(ALL.find((f) => f.p === p)!.text), `${p} ${re}`).toBe(true);
  });

  it('the model graph is labelled MODEL where it comes from', () => {
    const g = JSON.parse(readFileSync(join(REPO, 'docs', 'v2', 'm6', 'data', 'ros_graph.json'), 'utf-8')) as { evidence: string };
    expect(g.evidence).toBe('MODEL');
  });

  it('no shipped asset is a ROS, Gazebo, RViz, Nav2, MoveIt or NVIDIA logo', () => {
    const m = JSON.parse(readFileSync(join(REPO, 'docs', 'v2', 'DESIGN_ASSETS.json'), 'utf-8')) as { assets: unknown };
    const names = JSON.stringify(m.assets).toLowerCase();
    for (const brand of ['ros-logo', 'ros_logo', 'gazebo', 'rviz', 'nav2', 'moveit', 'nvidia', 'isaac']) expect(names, brand).not.toContain(brand);
    const pub = join(REPO, 'lab_web', 'public');
    const shipped = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? shipped(join(d, f)) : [f.toLowerCase()]));
    // V10: scene/ros2-wide and -tall are no logo: they are a moment of a drive recorded with ROS 2, drawn by the site itself (the page of real ROS 2)
    const imgs = shipped(pub).filter((f) => /\.(png|svg|jpe?g|webp|avif|ico)$/.test(f) && !/^ros2-(wide|tall)\.(webp|avif)$/.test(f));
    expect(imgs.filter((f) => /ros|gazebo|rviz|nav2|moveit|nvidia|isaac/.test(f))).toEqual([]);
  });
});
