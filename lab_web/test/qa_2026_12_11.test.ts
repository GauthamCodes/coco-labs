// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

// QA 2026-12-11 regressions: the Live page claimed LIVE with nothing connected, and Learn's
// Observe step for an experiment was only a link to a new tab.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { LAB_WEB } from './helpers';

const src = (p: string) => readFileSync(join(LAB_WEB, p), 'utf8');

describe('Live page badges follow the connection', () => {
  it('the nav badge says LIVE/REMOTE only once a stack is connected', () => {
    const app = src('src/ui/LiveApp.tsx');
    expect(app).toMatch(/evidence=\{connected \? \(local \? 'LIVE' : 'REMOTE'\) : undefined\}/);
    expect(app).toMatch(/onConnected=\{setConnected\}/);
    expect(app).not.toMatch(/evidence=\{local \? 'LIVE' : 'REMOTE'\}/);
    expect(src('src/ui/LiveView.tsx')).toMatch(/onConnected\?\.\(conn === 'open'\)/);
  });

  it('no page rule is named .live, which the LIVE evidence badge (class "evidence-badge live") would match', () => {
    for (const css of ['src/ui/style.css', 'src/shell/shell.css', 'src/course/course.css']) {
      expect(src(css)).not.toMatch(/(^|[\s,}])\.live\s*[{,]/m);
    }
    expect(src('src/ui/LiveView.tsx')).not.toMatch(/className="live"/);
  });
});

describe("Learn's Observe step runs its experiment in the lesson", () => {
  it('an experiment Observe step renders the inline run, with the Workbench link kept as secondary', () => {
    const course = src('src/course/CourseApp.tsx');
    expect(course).toMatch(/\{spec && <ObserveRun spec=\{spec\} \/>\}/);
    expect(course).toMatch(/new ExperimentPool\(/);
    expect(course).toMatch(/data-testid="observe-run-table"/);
  });
});
