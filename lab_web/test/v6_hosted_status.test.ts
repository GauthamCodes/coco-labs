// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { HOSTED_SESSIONS } from '../site.config';
import { headline, minutes, type BrokerStatus } from '../src/shell/HostedStatus';
import { route } from '../src/landing';

const base: BrokerStatus = { open: true, closed_reason: null, cap: 1, active: 0, queued: 0, session_s: 600,
  wait_estimate_s: 60, next_slot_s: null, version: '1', utc: '2026-12-12T00:00:00Z' };

describe('V6.1 hosted sessions status page', () => {
  it('points at the approved host only, over https, and the unconfigured words stay honest', () => {
    expect(HOSTED_SESSIONS).toBeNull();   // V7: V6.5's Azure host is parked (site.config.ts says how to offer it again)
    expect(headline({ kind: 'unconfigured' })).toMatch(/not running yet/);
  });
  it('says plainly whether a real session is free, busy or closed', () => {
    expect(headline({ kind: 'ok', s: base })).toBe('A real ROS 2 session is free now.');
    expect(headline({ kind: 'ok', s: { ...base, active: 1, wait_estimate_s: 420 } }))
      .toBe('All 1 session is in use; the wait is about 7 minutes.');
    expect(headline({ kind: 'ok', s: { ...base, open: false, closed_reason: 'the monthly budget of $15.00 is used up' } }))
      .toMatch(/closed: the monthly budget .* browser model/);
    expect(headline({ kind: 'offline', why: 'HTTP 502' })).toMatch(/switched off .* on demand.* browser model/);
  });
  it('rounds waits for people', () => {
    expect(minutes(30)).toBe('under a minute');
    expect(minutes(89)).toBe('about 1 minute');
    expect(minutes(null)).toBe('unknown');
  });
  it('has its own view', () => {
    expect(route('?view=status', 'arena', null)).toEqual({ app: 'status' });
  });
});
