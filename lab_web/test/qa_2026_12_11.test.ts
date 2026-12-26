// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

// QA 2026-12-11: the live page claimed LIVE with nothing connected.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { LAB_WEB } from './helpers';

const src = (p: string) => readFileSync(join(LAB_WEB, p), 'utf8');

describe('the live pages’ label follows the connection', () => {
  it('says LIVE or REMOTE only while a stack is connected, and what a visitor’s own robot sends is said to be theirs', () => {
    expect(src('src/live/InsideRos2.tsx')).toContain("setLive(conn === 'open' ? (isLocal(url) ? 'LIVE' : 'REMOTE') : null); return () => setLive(null);");
    expect(src('src/live/OwnRobot.tsx')).toContain("setLive(connected ? 'EXTERNAL' : null); return () => setLive(null);");
    // before that the page has no label at all, and the page that leads there says what its picture is
    expect(src('src/live/InsideRos2.tsx')).toContain("<Runs evidence={connected ? isLocal(url) ? 'LIVE' : 'REMOTE' : null} />");
    expect(src('src/shell/RunRealRos2.tsx')).toMatch(/Recorded ROS(&nbsp;| )2: COCO’s place, laser and path in the picture above/);
  });
});
