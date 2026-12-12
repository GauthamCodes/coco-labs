// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { HOSTED_SESSIONS } from '../site.config';

const home = readFileSync('src/shell/TitleScreen.tsx', 'utf-8');
const doors = home.slice(home.indexOf('function Doors'), home.indexOf('function RobotClip'));

describe('V6.6 home: one door for each kind of visitor, nothing removed', () => {
  it('Play, the algorithms path and the URDF Studio each have one door', () => {
    expect(doors).toMatch(/BASE \+ '\?view=play'} data-testid="door-play"/);
    expect(doors).toMatch(/BASE \+ '\?view=algorithms'} data-testid="door-algorithms"/);
    expect(doors).toMatch(/BASE \+ '\?view=urdf'} data-testid="door-urdf"/);
    expect(doors.match(/data-testid="door-/g)).toHaveLength(3);
  });

  it('every door carries MODEL · kinematic', () => {
    expect(doors.match(/<b>MODEL · kinematic<\/b>/g)).toHaveLength(3);
  });

  it('real ROS 2 points to the status page once hosted sessions exist, and says coming otherwise', () => {
    expect(HOSTED_SESSIONS).not.toBeNull();   // V6.5: the host exists; it is not always on, so the door says 'see status'
    expect(doors).toMatch(/HOSTED_SESSIONS \? 'Real ROS 2 in Gazebo: see status\.'/);
    expect(doors).toMatch(/HOSTED_SESSIONS \? .* : 'Real ROS 2 in Gazebo, nothing to install: coming \(hosted sessions\)\.'/);
  });

  it('the earlier ways in are still on the page, below the doors', () => {
    for (const id of ['play', 'concepts', 'learn', 'research', 'connect']) expect(home).toContain(`id: '${id}'`);
    expect(home).toContain('data-testid={`intent-${id}`}');
    expect(home).toContain('data-testid="intent-develop"');
    expect(home.indexOf('<Doors />')).toBeLessThan(home.indexOf('className="home-starts"'));
  });
});
