// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1, beyond the order's table: eight checkers held the pages that nobody had looked at against something that is not our own code (docs/v8.0.1/STUDENTS.md, "The
 * rest of the site"). Each sentence that was wrong is held here to what shows that it is right now.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SAFARI } from '../src/live/labels';

const REPO = join(process.cwd(), '..'), read = (file: string) => readFileSync(join(REPO, file), 'utf-8'), page = (file: string) => read(`lab_web/src/${file}`).replace(/<[^>]+>/g, '');

describe('what the pages say about ROS 2', () => {
  it('Safari lets no website reach the reader’s own computer: said wherever one does', () => {
    expect(SAFARI).toMatch(/Safari never.*Chrome, Edge or Firefox/);
    for (const [file, times] of [['shell/RunRealRos2.tsx', 1], ['drive/Connect.tsx', 1], ['live/InsideRos2.tsx', 1], ['live/OwnRobot.tsx', 3]] as const) {
      const s = read(`lab_web/src/${file}`), asks = s.split('\n').filter((l) => /(asks whether|ask whether|ask if) this site may reach|allowed to reach this computer/.test(l));
      expect([file, asks.length, asks.every((l) => l.includes('{SAFARI}'))]).toEqual([file, times, true]);
    }
    expect(read('docs/guide/docker-live.md')).toMatch(/Safari never lets a website do that/);
  });
  it('the switch before the wheels is an agreement between COCO’s programs', () => {
    expect(page('lesson/Moving.tsx')).toContain('none of COCO’s other programs sends anything to the wheels. ROS 2 itself does not enforce that.');
    // (it happened: a client of the bridge became a second one)
    expect(read('docker/coco-ros2/foxglove_bridge.yaml')).toMatch(/second\s+(#\s*)?wheel publisher/);
  });
  it('frames: every part has one, the wheels’ is called base_footprint, and the laser has its own place', () => {
    const talk = page('lesson/Talk.tsx'), urdf = read('gazebo_models/urdf/coco_robo2.xacro');
    expect(new Set([...urdf.matchAll(/<link name="([^"]+)"/g)].map((m) => m[1])).size).toBeGreaterThan(10);
    expect(talk).toContain('Every part of a robot has one, and three of them say where the robot is.');
    expect(read('gazebo_models/urdf/coco_controllers.yaml')).toMatch(/base_frame_id:\s*"?base_footprint/);
    expect(talk).toMatch(/COCO’s own file calls it base_footprint/);
    const { mount } = JSON.parse(read('lab_web/src/lesson/data/one_scan.json')).scan as { mount: [number, number] };
    expect(talk).toContain(`The laser sits ${Math.round(100 * Math.hypot(...mount))} centimetres from there`);
  });
  it('a zone that is closed is closed: Nav2 writes the cost of a wall there', () => {
    expect(page('lesson/Blocked.tsx')).toContain('to it, a zone is as closed as a wall.');
    expect(page('lesson/write_pages.tsx')).toContain('Then every planner keeps out of them');
  });
  it('the map: slam_toolbox counts, only the browser adds and takes away; and AMCL draws lots', () => {
    const w = page('lesson/write_pages.tsx');
    expect(read('gazebo_models/launch/slam.launch.py')).toContain('slam_toolbox');
    expect(w).toContain('These are the numbers of COCO’s map in the browser. In ROS 2, COCO draws its map with slam_toolbox, which counts instead');
    expect(w).toContain('it draws lots for every copy, and it changes how many guesses there are');
    const amcl = read('gazebo_models/config/nav2_params.yaml'); expect([/min_particles: (\d+)/.exec(amcl)![1], /max_particles: (\d+)/.exec(amcl)![1]]).toEqual(['500', '2000']);
  });
  it('a node is no program', () => { expect(read('lab_web/course/glossary.yaml')).toMatch(/term: "Node".*one program can hold several/); });
});
